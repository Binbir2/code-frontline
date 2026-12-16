#!/usr/bin/env node
/**
 * C++交火 · 局域网联机服务器
 * 零依赖：只用 Node 内置模块。启动后同一局域网内的玩家打开终端里打印的地址即可。
 *   node server.js            默认端口 27015
 *   node server.js 8080       指定端口
 */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const url = require('url');

const PORT = Number(process.argv[2]) || 27015;
const ROOT = __dirname;

const rooms = new Map();   // id -> room
let seq = 1;
const rid = () => 'R' + String(seq++).padStart(3, '0');

function lanIPs() {
  const out = [];
  const nics = os.networkInterfaces();
  for (const k of Object.keys(nics)) {
    for (const ni of nics[k] || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

function newRoom(name, map, scoreLimit, spawns, hostName) {
  const id = rid();
  const room = {
    id, name: String(name || '房间').slice(0, 18),
    map: map === 'yard' ? 'yard' : 'town',
    scoreLimit: Math.max(5, Math.min(99, Number(scoreLimit) || 20)),
    state: 'lobby',
    spawns: Array.isArray(spawns) ? spawns : [],
    host: null,
    players: new Map(),
    score: { A: 0, B: 0 },
    created: Date.now(),
    tick: 0
  };
  rooms.set(id, room);
  return room;
}

function playerView(p) {
  return {
    id: p.id, name: p.name, team: p.team, ready: p.ready,
    hp: p.hp, kills: p.kills, deaths: p.deaths, alive: p.alive,
    x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
    yaw: +p.yaw.toFixed(2), host: !!p.host, respawnAt: p.respawnAt || 0,
    shotSeq: p.shotSeq || 0, spawnReady: !!p.spawn
  };
}

function roomView(r) {
  return {
    id: r.id, name: r.name, map: r.map, scoreLimit: r.scoreLimit,
    state: r.state, score: r.score, tick: r.tick, lastKill: r.lastKill || null,
    players: [...r.players.values()].map(playerView)
  };
}

function json(res, obj, code) {
  const body = JSON.stringify(obj);
  res.writeHead(code || 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(body);
}

function body(req, cb) {
  let d = '';
  req.on('data', c => { d += c; if (d.length > 2e6) req.destroy(); });
  req.on('end', () => {
    try { cb(d ? JSON.parse(d) : {}); } catch (e) { cb({}); }
  });
}

function spawnFor(room, team) {
  const list = room.spawns.filter(s => !s.team || s.team === team);
  const pool = list.length ? list : room.spawns;
  if (!pool.length) return { x: 0, y: 0, z: 0 };
  return pool[Math.floor(Math.random() * pool.length)];
}

function respawn(room, p) {
  const s = p.spawn || spawnFor(room, p.team);
  p.x = s.x; p.y = s.y || 0; p.z = s.z;
  p.hp = 100; p.alive = true; p.respawnAt = 0;
  room.tick++;
}

const server = http.createServer((req, res) => {
  const u = url.parse(req.url, true);
  const p = u.pathname;

  if (req.method === 'OPTIONS') return json(res, { ok: true });

  /* ---- 静态页面 ---- */
  if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
    const file = path.join(ROOT, 'index.html');
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(500); res.end('index.html 缺失'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(buf);
    });
    return;
  }
  if (req.method === 'GET' && p === '/favicon.ico') { res.writeHead(204); res.end(); return; }

  /* ---- 服务器信息 / 发现 ---- */
  if (p === '/api/info') {
    return json(res, {
      ok: true, name: 'C++交火', version: '1.2.0',
      port: PORT, ips: lanIPs(),
      rooms: [...rooms.values()].map(r => ({
        id: r.id, name: r.name, map: r.map, scoreLimit: r.scoreLimit,
        state: r.state, count: r.players.size, max: 8
      }))
    });
  }
  if (p === '/api/rooms') {
    return json(res, {
      ok: true, rooms: [...rooms.values()].map(r => ({
        id: r.id, name: r.name, map: r.map, scoreLimit: r.scoreLimit,
        state: r.state, count: r.players.size, max: 8
      }))
    });
  }

  /* ---- 建房 ---- */
  if (p === '/api/create' && req.method === 'POST') {
    return body(req, d => {
      if (rooms.size > 32) return json(res, { ok: false, err: '房间太多了' });
      const room = newRoom(d.name, d.map, d.score, d.spawns, d.player);
      const pid = 'P' + Math.random().toString(36).slice(2, 8);
      const host = {
        id: pid, name: String(d.player || '房主').slice(0, 12), team: d.team || 'A',
        ready: true, hp: 100, kills: 0, deaths: 0, alive: true,
        x: 0, y: 0, z: 0, yaw: 0, host: true, seen: Date.now()
      };
      room.players.set(pid, host);
      room.host = pid;
      json(res, { ok: true, roomId: room.id, pid, host: true, port: PORT, ips: lanIPs(), room: roomView(room) });
    });
  }

  /* ---- 加入 ---- */
  if (p === '/api/join' && req.method === 'POST') {
    return body(req, d => {
      const room = rooms.get(String(d.roomId || '').toUpperCase());
      if (!room) return json(res, { ok: false, err: '房间不存在或已关闭' });
      if (room.players.size >= 8) return json(res, { ok: false, err: '房间已满（8 人）' });
      if (room.state === 'playing') return json(res, { ok: false, err: '这局已经开打了，等下一局' });
      const pid = 'P' + Math.random().toString(36).slice(2, 8);
      const teamA = [...room.players.values()].filter(x => x.team === 'A').length;
      const teamB = room.players.size - teamA;
      const pl = {
        id: pid, name: String(d.player || '玩家').slice(0, 12),
        team: teamA <= teamB ? 'A' : 'B', ready: false,
        hp: 100, kills: 0, deaths: 0, alive: true,
        x: 0, y: 0, z: 0, yaw: 0, host: false, seen: Date.now()
      };
      room.players.set(pid, pl);
      room.tick++;
      json(res, { ok: true, roomId: room.id, pid, room: roomView(room) });
    });
  }

  /* ---- 轮询状态 ---- */
  if (p === '/api/state') {
    const room = rooms.get(String(u.query.room || '').toUpperCase());
    if (!room) return json(res, { ok: false, err: '房间已关闭' });
    const pid = String(u.query.pid || '');
    const me = room.players.get(pid);
    if (me) me.seen = Date.now();
    return json(res, { ok: true, room: roomView(room), now: Date.now() });
  }

  /* ---- 房间动作 ---- */
  if (p === '/api/act' && req.method === 'POST') {
    return body(req, d => {
      const room = rooms.get(String(d.room || '').toUpperCase());
      if (!room) return json(res, { ok: false, err: '房间已关闭' });
      const me = room.players.get(String(d.pid || ''));
      if (!me) return json(res, { ok: false, err: '你不在这个房间' });
      me.seen = Date.now();
      const act = d.act;

      if (act === 'pos') {
        me.x = Number(d.x) || 0; me.y = Number(d.y) || 0; me.z = Number(d.z) || 0;
        me.yaw = Number(d.yaw) || 0;
        if (room.state === 'playing' && !me.spawn && (me.x || me.z)) me.spawn = { x: me.x, z: me.z };
        if (d.s) me.shotSeq = (me.shotSeq || 0) + 1;
        if (room.state === 'playing' && me.alive) me.seen = Date.now();
        return json(res, { ok: true });
      }
      if (act === 'ready') { me.ready = !!d.ready; room.tick++; return json(res, { ok: true }); }
      if (act === 'team') {
        if (room.state !== 'lobby') return json(res, { ok: false, err: '对局中不能换阵营' });
        const t = d.team === 'B' ? 'B' : 'A';
        const cnt = [...room.players.values()].filter(x => x.team === t && x.id !== me.id).length;
        if (cnt >= 4) return json(res, { ok: false, err: '该阵营已满' });
        me.team = t; me.ready = false; room.tick++;
        return json(res, { ok: true });
      }
      if (act === 'settings') {
        if (me.id !== room.host) return json(res, { ok: false, err: '只有房主能改设置' });
        if (d.map) room.map = d.map === 'yard' ? 'yard' : 'town';
        if (d.scoreLimit) room.scoreLimit = Math.max(5, Math.min(99, Number(d.scoreLimit) || 20));
        room.tick++;
        return json(res, { ok: true });
      }
      if (act === 'start') {
        if (me.id !== room.host) return json(res, { ok: false, err: '只有房主能开始' });
        const list = [...room.players.values()];
        if (list.length < 1) return json(res, { ok: false, err: '还没有玩家' });
        if (list.some(x => !x.ready)) return json(res, { ok: false, err: '还有玩家没准备' });
        room.state = 'playing'; room.score = { A: 0, B: 0 };
        list.forEach(x => { x.kills = 0; x.deaths = 0; x.spawn = null; x.hp = 100; x.alive = true; x.respawnAt = 0; });
        room.tick++;
        return json(res, { ok: true, room: roomView(room) });
      }
      if (act === 'hit') {
        if (room.state !== 'playing') return json(res, { ok: false });
        const t = room.players.get(String(d.target || ''));
        if (!t || !t.alive || t.team === me.team) return json(res, { ok: false });
        const dmg = Math.max(1, Math.min(120, Number(d.dmg) || 20));
        t.hp -= dmg;
        if (t.hp <= 0) {
          t.hp = 0; t.alive = false; t.deaths++;
          me.kills++;
          room.score[me.team] = (room.score[me.team] || 0) + 1;
          room.lastKill = { k: me.name, v: t.name, t: Date.now(), team: me.team, head: !!d.head };
          t.respawnAt = Date.now() + 3000;
          if (room.score[me.team] >= room.scoreLimit) room.state = 'ended';
        }
        room.tick++;
        return json(res, { ok: true, room: roomView(room) });
      }
      if (act === 'back') {
        if (me.id === room.host) { room.state = 'lobby'; room.score = { A: 0, B: 0 }; room.tick++; }
        return json(res, { ok: true });
      }
      if (act === 'leave') {
        room.players.delete(me.id);
        if (me.id === room.host || !room.players.size) {
          rooms.delete(room.id);
          return json(res, { ok: true, closed: true });
        }
        room.tick++;
        if (!room.players.size) rooms.delete(room.id);
        return json(res, { ok: true });
      }
      return json(res, { ok: false, err: '未知动作' });
    });
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404');
});

/* 每秒维护：重生、清理掉线 */
setInterval(() => {
  const now = Date.now();
  for (const [id, r] of rooms) {
    let changed = false;
    for (const [pid, p] of r.players) {
      if (now - p.seen > 60000) { r.players.delete(pid); changed = true; }
      else if (r.state === 'playing' && !p.alive && p.respawnAt && now >= p.respawnAt) {
        respawn(r, p); changed = true;
      }
    }
    if (changed) r.tick++;
    if (!r.players.size && now - r.created > 120000) rooms.delete(id);
  }
}, 1000);

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanIPs();
  console.log('');
  console.log('  C++交火 · 局域网联机服务器已启动');
  console.log('  本机：  http://127.0.0.1:' + PORT + '/');
  ips.forEach(ip => console.log('  局域网：http://' + ip + ':' + PORT + '/'));
  console.log('');
  console.log('  把上面「局域网」地址发给同一 WiFi 下的朋友即可加入。');
  console.log('  首次运行如果 Windows 弹出防火墙提示，选「允许访问」。');
  console.log('');
});
server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.log('端口 ' + PORT + ' 已被占用，换一个试试：node server.js ' + (PORT + 1));
  } else console.log('启动失败：', err.message);
  process.exit(1);
});
