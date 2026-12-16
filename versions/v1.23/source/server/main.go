package main

import (
	_ "embed"
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"net/http"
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
}

type Server struct {
	mu    sync.Mutex
	rooms map[string]*Room
	port  int
	seq   int64
}

var srv = &Server{rooms: map[string]*Room{}, port: 27015}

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
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		writeJSON(w, map[string]interface{}{"ok": false, "err": "请求格式错误"})
		return false
	}
	return true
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

/* ---------- HTTP 处理 ---------- */

func handleInfo(w http.ResponseWriter, r *http.Request) {
	srv.mu.Lock()
	defer srv.mu.Unlock()
	rooms := make([]RoomBrief, 0, len(srv.rooms))
	for _, rm := range srv.rooms {
		rooms = append(rooms, RoomBrief{rm.ID, rm.Name, rm.Map, len(rm.Players), rm.ScoreLimit, rm.State})
	}
	sort.Slice(rooms, func(i, j int) bool { return rooms[i].Name < rooms[j].Name })
	writeJSON(w, map[string]interface{}{"ips": lanIPs(), "port": srv.port, "rooms": rooms})
}

func handleCreate(w http.ResponseWriter, r *http.Request) {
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
	var body struct {
		RoomID string `json:"roomId"`
		Player string `json:"player"`
		Avatar string `json:"avatar"`
	}
	if !decode(w, r, &body) {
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
	roomID := r.URL.Query().Get("room")
	pid := r.URL.Query().Get("pid")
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

func handleAct(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Room       string  `json:"room"`
		PID        string  `json:"pid"`
		Act        string  `json:"act"`
		Ready      bool    `json:"ready"`
		Team       string  `json:"team"`
		Map        string  `json:"map"`
		ScoreLimit int     `json:"scoreLimit"`
		Target     string  `json:"target"`
		Dmg        float64 `json:"dmg"`
		Head       bool    `json:"head"`
		X          float64 `json:"x"`
		Y          float64 `json:"y"`
		Z          float64 `json:"z"`
		Yaw        float64 `json:"yaw"`
		S          int     `json:"s"`
	}
	if !decode(w, r, &body) {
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
		if body.S > 0 {
			me.ShotSeq++
		}
		me.lastPos = now()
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
	fmt.Println("    C++交火  局域网联机服务  ·  v1.23")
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
