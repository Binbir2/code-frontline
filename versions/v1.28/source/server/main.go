package main

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os/exec"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed web/index.html
var indexHTML []byte

const (
	maxTeam   = 5
	tickMs    = 100
	respawnMs = 3000
	staleMs   = 30000
)

type Player struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Avatar    string  `json:"avatar"`
	Team      string  `json:"team"` // "A" 蓝 / "B" 红
	Ready     bool    `json:"ready"`
	Host      bool    `json:"host"`
	Alive     bool    `json:"alive"`
	HP        float64 `json:"hp"`
	X         float64 `json:"x"`
	Y         float64 `json:"y"`
	Z         float64 `json:"z"`
	Yaw       float64 `json:"yaw"`
	Crouch    float64 `json:"c"`
	Slide     bool    `json:"sl"`
	ShotSeq   int     `json:"shotSeq"`
	Kills     int     `json:"kills"`
	Deaths    int     `json:"deaths"`
	RespawnAt int64   `json:"respawnAt"`
	lastSeen  int64
	lastPos   int64
}

type Kill struct {
	T    int64  `json:"t"`
	K    string `json:"k"`
	V    string `json:"v"`
	Head bool   `json:"head"`
}

type Room struct {
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	Map        string    `json:"map"`
	ScoreLimit int       `json:"scoreLimit"`
	State      string    `json:"state"` // lobby / playing / ended
	Players    []*Player `json:"players"`
	ScoreA     int       `json:"-"`
	ScoreB     int       `json:"-"`
	Score      Score     `json:"score"`
	LastKill   *Kill     `json:"lastKill"`
	created    int64
}

type Score struct {
	A int `json:"A"`
	B int `json:"B"`
}

type RoomBrief struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Map        string `json:"map"`
	Count      int    `json:"count"`
	ScoreLimit int    `json:"scoreLimit"`
	State      string `json:"state"`
	Addr       string `json:"addr"`
	Local      bool   `json:"local"`
}

/* 局域网里其他机器上的服务器 */
type Remote struct {
	Base  string
	Rooms []RoomBrief
	Last  int64
}

type Server struct {
	mu      sync.Mutex
	rooms   map[string]*Room
	remotes map[string]*Remote
	proxies map[string]string /* pid -> 远端 base */
	port    int
	seq     int64
}

var srv = &Server{rooms: map[string]*Room{}, remotes: map[string]*Remote{}, proxies: map[string]string{}, port: 27015}

func now() int64 { return time.Now().UnixMilli() }

func randID(prefix string) string {
	srv.seq++
	return prefix + strconv.FormatInt(now()%100000000, 36) + strconv.FormatInt(srv.seq, 36)
}

func teamCount(r *Room, team string) int {
	n := 0
	for _, p := range r.Players {
		if p.Team == team {
			n++
		}
	}
	return n
}

func findPlayer(r *Room, pid string) *Player {
	for _, p := range r.Players {
		if p.ID == pid {
			return p
		}
	}
	return nil
}

func (r *Room) syncScore() { r.Score = Score{A: r.ScoreA, B: r.ScoreB} }

func pickTeam(r *Room) string {
	na, nb := teamCount(r, "A"), teamCount(r, "B")
	if na < nb && na < maxTeam {
		return "A"
	}
	if nb < maxTeam {
		return "B"
	}
	if na < maxTeam {
		return "A"
	}
	return ""
}

func resetMatch(r *Room) {
	r.ScoreA, r.ScoreB = 0, 0
	r.syncScore()
	r.LastKill = nil
	for _, p := range r.Players {
		p.Alive = true
		p.HP = 100
		p.Kills, p.Deaths = 0, 0
		p.RespawnAt = 0
		p.ShotSeq = 0
	}
}

/* ---------- 网络工具 ---------- */

func isSelfAddr(a string) bool {
	host, port, err := net.SplitHostPort(a)
	if err != nil {
		return false
	}
	if port != strconv.Itoa(srv.port) {
		return false
	}
	if host == "127.0.0.1" || host == "localhost" {
		return true
	}
	for _, ip := range lanIPs() {
		if ip == host {
			return true
		}
	}
	return false
}

func lanIPs() []string {
	var out []string
	ifs, err := net.Interfaces()
	if err != nil {
		return out
	}
	for _, it := range ifs {
		if it.Flags&net.FlagUp == 0 || it.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := it.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			ipn, ok := a.(*net.IPNet)
			if !ok {
				continue
			}
			ip4 := ipn.IP.To4()
			if ip4 == nil || ip4.IsLoopback() || ip4.IsLinkLocalUnicast() {
				continue
			}
			out = append(out, ip4.String())
		}
	}
	sort.Strings(out)
	return out
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return host
	}
	return r.RemoteAddr
}

func writeJSON(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(v)
}

func decode(w http.ResponseWriter, r *http.Request, v interface{}) bool {
	/* 限制请求体大小，避免异常大包拖垮主机 */
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "请求格式错误"})
		return false
	}
	return true
}

/* ---------- 跨机器加入：经本机服务器转发 ---------- */

func proxyJSON(method, url string, body interface{}) (map[string]interface{}, bool) {
	cli := &http.Client{Timeout: 4 * time.Second}
	var rd io.Reader
	if body != nil {
		buf, _ := json.Marshal(body)
		rd = bytes.NewReader(buf)
	}
	req, err := http.NewRequest(method, url, rd)
	if err != nil {
		return nil, false
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := cli.Do(req)
	if err != nil {
		return nil, false
	}
	defer resp.Body.Close()
	var out map[string]interface{}
	if json.NewDecoder(resp.Body).Decode(&out) != nil {
		return nil, false
	}
	return out, true
}

func (s *Server) proxyOf(pid string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.proxies[pid]
}

/* ---------- 房间生命周期 ---------- */

func roomView(r *Room) *Room {
	cp := *r
	cp.Players = make([]*Player, len(r.Players))
	for i, p := range r.Players {
		q := *p
		cp.Players[i] = &q
	}
	cp.syncScore()
	return &cp
}

func (s *Server) reap() {
	s.mu.Lock()
	defer s.mu.Unlock()
	t := now()
	for id, r := range s.rooms {
		alive := r.Players[:0]
		for _, p := range r.Players {
			if t-p.lastSeen > staleMs {
				continue
			}
			alive = append(alive, p)
		}
		r.Players = alive
		if len(r.Players) == 0 {
			delete(s.rooms, id)
			continue
		}
		// 房主断线则移交
		hasHost := false
		for _, p := range r.Players {
			if p.Host {
				hasHost = true
			}
		}
		if !hasHost {
			r.Players[0].Host = true
		}
		// 重生
		if r.State == "playing" {
			for _, p := range r.Players {
				if !p.Alive && p.RespawnAt > 0 && t >= p.RespawnAt {
					p.Alive = true
					p.HP = 100
					p.RespawnAt = 0
				}
			}
		}
	}
}

/* ---------- 局域网房间发现 ---------- */

func localNets() [][2]net.IP {
	var out [][2]net.IP
	ifs, err := net.Interfaces()
	if err != nil {
		return out
	}
	for _, it := range ifs {
		if it.Flags&net.FlagUp == 0 || it.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := it.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			ipn, ok := a.(*net.IPNet)
			if !ok {
				continue
			}
			ip4 := ipn.IP.To4()
			mask := ipn.Mask
			if ip4 == nil || len(mask) != 4 {
				continue
			}
			ones, bits := mask.Size()
			if bits != 32 || ones < 22 {
				continue
			}
			out = append(out, [2]net.IP{ip4, net.IP(mask)})
		}
	}
	return out
}

func fetchInfo(base string) ([]RoomBrief, bool) {
	cli := &http.Client{Timeout: 900 * time.Millisecond}
	resp, err := cli.Get(base + "/api/info?local=1")
	if err != nil {
		return nil, false
	}
	defer resp.Body.Close()
	var j struct {
		Rooms []RoomBrief `json:"rooms"`
	}
	if json.NewDecoder(resp.Body).Decode(&j) != nil {
		return nil, false
	}
	return j.Rooms, true
}

func (s *Server) scanLAN() {
	ports := []int{s.port}
	if s.port != 27015 {
		ports = append(ports, 27015)
	}
	var targets []string
	for _, n := range localNets() {
		ip := n[0]
		mask := net.IPMask(n[1])
		network := ip.Mask(mask)
		ones, _ := mask.Size()
		hosts := 1 << uint(32-ones)
		if hosts > 1024 {
			continue
		}
		v0 := uint32(network[0])<<24 | uint32(network[1])<<16 | uint32(network[2])<<8 | uint32(network[3])
		for i := 1; i < hosts-1; i++ {
			v := v0 + uint32(i)
			cand := net.IPv4(byte(v>>24), byte(v>>16), byte(v>>8), byte(v)).To4()
			if cand.Equal(ip) {
				continue
			}
			for _, pt := range ports {
				targets = append(targets, "http://"+net.JoinHostPort(cand.String(), strconv.Itoa(pt)))
			}
		}
	}
	if len(targets) == 0 {
		/* 没有可用局域网地址（例如离线/仅回环）：至少把本机其他实例找出来 */
		for _, pt := range ports {
			if pt != s.port {
				targets = append(targets, "http://127.0.0.1:"+strconv.Itoa(pt))
			}
		}
	}

	found := map[string]*Remote{}
	var mu sync.Mutex
	var wg sync.WaitGroup
	sem := make(chan struct{}, 96)
	for _, base := range targets {
		wg.Add(1)
		go func(base string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			rooms, ok := fetchInfo(base)
			if !ok {
				return
			}
			for i := range rooms {
				rooms[i].Addr = strings.TrimPrefix(base, "http://")
				rooms[i].Local = false
			}
			mu.Lock()
			found[base] = &Remote{Base: base, Rooms: rooms, Last: now()}
			mu.Unlock()
		}(base)
	}
	wg.Wait()
	s.mu.Lock()
	for k, v := range found {
		srv.remotes[k] = v
	}
	for k, v := range srv.remotes {
		if now()-v.Last > 45000 {
			delete(srv.remotes, k)
		}
	}
	s.mu.Unlock()
}

/* ---------- HTTP 处理 ---------- */

func cors(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
}

func handleInfo(w http.ResponseWriter, r *http.Request) {
	cors(w)
	ips := lanIPs()
	self := "127.0.0.1:" + strconv.Itoa(srv.port)
	if len(ips) > 0 {
		self = ips[0] + ":" + strconv.Itoa(srv.port)
	}
	onlyLocal := r.URL.Query().Get("local") == "1"
	srv.mu.Lock()
	rooms := make([]RoomBrief, 0, len(srv.rooms)+8)
	for _, rm := range srv.rooms {
		rooms = append(rooms, RoomBrief{rm.ID, rm.Name, rm.Map, len(rm.Players), rm.ScoreLimit, rm.State, self, true})
	}
	if !onlyLocal {
		for _, rv := range srv.remotes {
			for _, b := range rv.Rooms {
				rooms = append(rooms, b)
			}
		}
	}
	srv.mu.Unlock()
	sort.Slice(rooms, func(i, j int) bool {
		if rooms[i].Local != rooms[j].Local {
			return rooms[i].Local
		}
		return rooms[i].Name < rooms[j].Name
	})
	writeJSON(w, map[string]interface{}{"ips": ips, "port": srv.port, "self": self, "rooms": rooms})
}

func handleCreate(w http.ResponseWriter, r *http.Request) {
	cors(w)
	var body struct {
		Name   string `json:"name"`
		Map    string `json:"map"`
		Score  int    `json:"score"`
		Player string `json:"player"`
		Avatar string `json:"avatar"`
	}
	if !decode(w, r, &body) {
		return
	}
	if body.Map != "yard" && body.Map != "town" {
		body.Map = "town"
	}
	if body.Score != 20 && body.Score != 50 {
		body.Score = 20
	}
	name := strings.TrimSpace(body.Player)
	if name == "" {
		name = clientIP(r)
	}
	if len([]rune(name)) > 12 {
		name = string([]rune(name)[:12])
	}
	srv.mu.Lock()
	defer srv.mu.Unlock()
	id := randID("r")
	p := &Player{ID: randID("p"), Name: name, Avatar: body.Avatar, Team: "A", Host: true, Alive: true, HP: 100, lastSeen: now()}
	rm := &Room{ID: id, Name: strings.TrimSpace(body.Name), Map: body.Map, ScoreLimit: body.Score,
		State: "lobby", Players: []*Player{p}, created: now()}
	if rm.Name == "" {
		rm.Name = name + " 的房间"
	}
	rm.syncScore()
	srv.rooms[id] = rm
	writeJSON(w, map[string]interface{}{"ok": true, "roomId": id, "pid": p.ID, "room": roomView(rm)})
}

func handleJoin(w http.ResponseWriter, r *http.Request) {
	cors(w)
	var body struct {
		RoomID string `json:"roomId"`
		Player string `json:"player"`
		Avatar string `json:"avatar"`
		Addr   string `json:"addr"`
	}
	if !decode(w, r, &body) {
		return
	}
	/* 目标房间在别的机器上：转发加入请求，之后该玩家的状态也由本机代转 */
	if a := strings.TrimSpace(body.Addr); a != "" && !isSelfAddr(a) {
		base := "http://" + a
		out, ok := proxyJSON("POST", base+"/api/join", map[string]interface{}{
			"roomId": body.RoomID, "player": body.Player, "avatar": body.Avatar,
		})
		if !ok {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "连不上房主 " + a})
			return
		}
		if pid, _ := out["pid"].(string); pid != "" {
			srv.mu.Lock()
			srv.proxies[pid] = base
			srv.mu.Unlock()
		}
		writeJSON(w, out)
		return
	}
	srv.mu.Lock()
	defer srv.mu.Unlock()
	rm := srv.rooms[body.RoomID]
	if rm == nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "房间不存在"})
		return
	}
	if len(rm.Players) >= maxTeam*2 {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "房间已满（10 人）"})
		return
	}
	team := pickTeam(rm)
	if team == "" {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "两边都满了"})
		return
	}
	name := strings.TrimSpace(body.Player)
	if name == "" {
		name = clientIP(r)
	}
	if len([]rune(name)) > 12 {
		name = string([]rune(name)[:12])
	}
	p := &Player{ID: randID("p"), Name: name, Avatar: body.Avatar, Team: team, Alive: true, HP: 100, lastSeen: now()}
	rm.Players = append(rm.Players, p)
	writeJSON(w, map[string]interface{}{"ok": true, "roomId": rm.ID, "pid": p.ID, "room": roomView(rm)})
}

func handleState(w http.ResponseWriter, r *http.Request) {
	cors(w)
	roomID := r.URL.Query().Get("room")
	pid := r.URL.Query().Get("pid")
	if base := srv.proxyOf(pid); base != "" {
		out, ok := proxyJSON("GET", base+"/api/state?room="+url.QueryEscape(roomID)+"&pid="+url.QueryEscape(pid), nil)
		if !ok {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "与房主失去联系"})
			return
		}
		writeJSON(w, out)
		return
	}
	srv.mu.Lock()
	defer srv.mu.Unlock()
	rm := srv.rooms[roomID]
	if rm == nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "房间已关闭"})
		return
	}
	p := findPlayer(rm, pid)
	if p == nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "你已离开房间"})
		return
	}
	p.lastSeen = now()
	writeJSON(w, map[string]interface{}{"ok": true, "room": roomView(rm)})
}

/*
flexBool 兼容旧客户端可能发来的 bool / 0-1 数字 / "true" 字符串，

	避免单个字段类型不符导致整个请求反序列化失败（曾造成位置上报全部 400）。
*/
type flexBool bool

func (b *flexBool) UnmarshalJSON(d []byte) error {
	s := strings.TrimSpace(string(d))
	switch s {
	case "", "null":
		*b = false
		return nil
	case "true", "1", "1.0":
		*b = true
		return nil
	case "false", "0", "0.0":
		*b = false
		return nil
	}
	if len(s) > 0 && s[0] == '"' {
		var v string
		if err := json.Unmarshal(d, &v); err == nil {
			switch strings.ToLower(strings.TrimSpace(v)) {
			case "1", "true", "yes", "on":
				*b = true
			default:
				*b = false
			}
			return nil
		}
	}
	var f float64
	if err := json.Unmarshal(d, &f); err == nil {
		*b = f != 0
		return nil
	}
	*b = false
	return nil
}

func (b flexBool) MarshalJSON() ([]byte, error) {
	if b {
		return []byte("true"), nil
	}
	return []byte("false"), nil
}

func handleAct(w http.ResponseWriter, r *http.Request) {
	cors(w)
	var body struct {
		Room       string   `json:"room"`
		PID        string   `json:"pid"`
		Act        string   `json:"act"`
		Ready      bool     `json:"ready"`
		Team       string   `json:"team"`
		Map        string   `json:"map"`
		ScoreLimit int      `json:"scoreLimit"`
		Target     string   `json:"target"`
		Dmg        float64  `json:"dmg"`
		Head       bool     `json:"head"`
		X          float64  `json:"x"`
		Y          float64  `json:"y"`
		Z          float64  `json:"z"`
		Yaw        float64  `json:"yaw"`
		C          float64  `json:"c"`
		Sl         flexBool `json:"sl"`
		S          int      `json:"s"`
	}
	if !decode(w, r, &body) {
		return
	}
	if base := srv.proxyOf(body.PID); base != "" {
		out, ok := proxyJSON("POST", base+"/api/act", body)
		if !ok {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "与房主失去联系"})
			return
		}
		writeJSON(w, out)
		return
	}
	srv.mu.Lock()
	defer srv.mu.Unlock()
	rm := srv.rooms[body.Room]
	if rm == nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "房间已关闭"})
		return
	}
	me := findPlayer(rm, body.PID)
	if me == nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "你已离开房间"})
		return
	}
	me.lastSeen = now()

	switch body.Act {
	case "ready":
		if rm.State != "playing" {
			me.Ready = body.Ready
		}
	case "team":
		if rm.State == "playing" {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "对局中不能换边"})
			return
		}
		want := body.Team
		if want != "A" && want != "B" {
			want = "A"
		}
		if want != me.Team {
			if teamCount(rm, want) >= maxTeam {
				writeJSON(w, map[string]interface{}{"ok": false, "err": "该阵营已满"})
				return
			}
			me.Team = want
		}
	case "settings":
		if !me.Host {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "只有房主能改设置"})
			return
		}
		if rm.State == "playing" {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "对局中不能改地图"})
			return
		}
		if body.Map == "yard" || body.Map == "town" {
			rm.Map = body.Map
		}
		if body.ScoreLimit == 20 || body.ScoreLimit == 50 {
			rm.ScoreLimit = body.ScoreLimit
		}
	case "start":
		if !me.Host {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "只有房主能开始"})
			return
		}
		if rm.State == "playing" {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "已经在进行中"})
			return
		}
		for _, p := range rm.Players {
			if !p.Host && !p.Ready {
				writeJSON(w, map[string]interface{}{"ok": false, "err": "还有玩家没准备"})
				return
			}
		}
		resetMatch(rm)
		rm.State = "playing"
	case "back":
		if !me.Host {
			writeJSON(w, map[string]interface{}{"ok": false, "err": "只有房主能回到房间"})
			return
		}
		rm.State = "lobby"
		resetMatch(rm)
		for _, p := range rm.Players {
			p.Ready = false
		}
	case "leave":
		out := rm.Players[:0]
		for _, p := range rm.Players {
			if p.ID != me.ID {
				out = append(out, p)
			}
		}
		rm.Players = out
		if len(rm.Players) == 0 {
			delete(srv.rooms, rm.ID)
		} else if me.Host {
			rm.Players[0].Host = true
		}
		writeJSON(w, map[string]interface{}{"ok": true})
		return
	case "pos":
		me.X, me.Y, me.Z, me.Yaw = body.X, body.Y, body.Z, body.Yaw
		me.Crouch, me.Slide = body.C, bool(body.Sl)
		if body.S > 0 {
			me.ShotSeq++
		}
		me.lastPos = now()
		/* 位置上报是高频请求（每人 16 次/秒）：只回执，不回传整个房间，
		   否则 10 人局每秒要序列化上千次房间快照 */
		writeJSON(w, map[string]interface{}{"ok": true})
		return
	case "hit":
		if rm.State != "playing" || !me.Alive {
			writeJSON(w, map[string]interface{}{"ok": false})
			return
		}
		tgt := findPlayer(rm, body.Target)
		if tgt == nil || tgt.Team == me.Team || !tgt.Alive {
			writeJSON(w, map[string]interface{}{"ok": false})
			return
		}
		dmg := body.Dmg
		if dmg < 1 {
			dmg = 1
		}
		if dmg > 120 {
			dmg = 120
		}
		tgt.HP -= dmg
		if tgt.HP <= 0 {
			tgt.HP = 0
			tgt.Alive = false
			tgt.Deaths++
			tgt.RespawnAt = now() + respawnMs
			me.Kills++
			if me.Team == "A" {
				rm.ScoreA++
			} else {
				rm.ScoreB++
			}
			rm.syncScore()
			rm.LastKill = &Kill{T: now(), K: me.Name, V: tgt.Name, Head: body.Head}
			if rm.ScoreA >= rm.ScoreLimit || rm.ScoreB >= rm.ScoreLimit {
				rm.State = "ended"
			}
		}
	default:
		writeJSON(w, map[string]interface{}{"ok": false, "err": "未知操作"})
		return
	}
	writeJSON(w, map[string]interface{}{"ok": true, "room": roomView(rm)})
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func banner(port int) {
	ips := lanIPs()
	fmt.Println()
	fmt.Println("  ==================================================")
	fmt.Println("    C++交火  局域网联机服务  ·  v1.28")
	fmt.Println("  ==================================================")
	fmt.Printf("    本机地址：http://127.0.0.1:%d\n", port)
	for _, ip := range ips {
		fmt.Printf("    局域网地址：http://%s:%d   ← 把这行发给队友\n", ip, port)
	}
	fmt.Println("  --------------------------------------------------")
	fmt.Println("    同一 WiFi / 局域网内的玩家，在浏览器打开上面的")
	fmt.Println("    局域网地址即可加入；关闭本窗口则服务器停止。")
	fmt.Println("  ==================================================")
	fmt.Println()
}

func main() {
	port := flag.Int("port", 27015, "监听端口")
	noOpen := flag.Bool("no-open", false, "不自动打开浏览器")
	flag.Parse()
	srv.port = *port

	go func() {
		for {
			time.Sleep(tickMs * time.Millisecond)
			srv.reap()
		}
	}()
	go func() {
		time.Sleep(600 * time.Millisecond)
		srv.scanLAN()
		for {
			time.Sleep(9 * time.Second)
			srv.scanLAN()
		}
	}()

	mux := http.NewServeMux()
	mux.HandleFunc("/api/info", handleInfo)
	mux.HandleFunc("/api/create", handleCreate)
	mux.HandleFunc("/api/join", handleJoin)
	mux.HandleFunc("/api/state", handleState)
	mux.HandleFunc("/api/act", handleAct)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(indexHTML)
	})

	addr := fmt.Sprintf(":%d", srv.port)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		fmt.Println("端口被占用，换一个：在命令行加  -port 27016")
		fmt.Println("错误：", err)
		fmt.Println("按回车退出…")
		fmt.Scanln()
		return
	}
	banner(srv.port)
	if !*noOpen {
		go func() { time.Sleep(350 * time.Millisecond); openBrowser(fmt.Sprintf("http://127.0.0.1:%d", srv.port)) }()
	}
	http.Serve(ln, mux)
}
