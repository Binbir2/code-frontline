/* ==========================================================================
   局域网联机 v1.2.0 —— 房主即主机（同源 Node 服务），其余玩家通过局域网地址加入
   ========================================================================== */
const MP = {
  base: '', net: null, roomId: '', pid: '', host: false, room: null,
  inMatch: false, remotes: new Map(), discTimer: 0, stateTimer: 0, posTimer: 0,
  lastShots: 0, lastKillT: 0, resultShown: false, busy: false, lastPos: 0, deadUntil: 0
};

function mpIsHttp() { return /^https?:$/.test(location.protocol); }

MP.api = async function (path, opt) {
  const base = MP.base || (mpIsHttp() ? location.origin : '');
  if (!base) throw new Error('no-base');
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 3000);
  const init = { signal: ctrl.signal, cache: 'no-store' };
  if (opt && opt.body) {
    init.method = 'POST';
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(opt.body);
  }
  try {
    const r = await fetch(base + path, init);
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.json();
  } finally { clearTimeout(to); }
};

MP.nick = function () {
  const pf = (save && save.profile) || {};
  const n = (pf && pf.name ? String(pf.name).trim() : '');
  /* 资料名保持默认时视为“未命名”，由服务器用局域网 IP 代替 */
  return (!n || n === '指挥官') ? '' : n.slice(0, 12);
};

MP.avatar = function () {
  const pf = (save && save.profile) || {};
  return (pf && pf.avatar) ? pf.avatar : '';
};

MP.teamName = function (t) { return t === 'B' ? '红队' : '蓝队'; };
MP.teamColor = function (t) { return t === 'B' ? 0xe0574b : 0x3aa0ff; };

/* ---------- 大厅：发现 ---------- */
MP.fillMe = function () {
  const pf = (save && save.profile) || {};
  const ava = $('lanMeAva'), nm = $('lanMeName');
  if (ava) ava.innerHTML = pf && pf.avatar ? `<img src="${pf.avatar}" alt="">` : escapeHtml(((pf && pf.name) || '指').slice(0, 1));
  if (nm) nm.textContent = MP.nick() || '未命名 · 用局域网 IP';
};

MP.open = function (focusJoin) {
  MP.hideAll();
  MP.fillMe();
  $('lanScreen').classList.remove('hidden');
  if (!MP.base) MP.base = mpIsHttp() ? location.origin : 'http://127.0.0.1:27015';
  $('lanAddr').textContent = '搜索中…';
  MP.discover();
  clearInterval(MP.discTimer);
  MP.discTimer = setInterval(MP.discover, 2500);
  if (focusJoin) setTimeout(() => { const i = $('lanAddrInput'); if (i) i.focus(); }, 60);
};

MP.hideAll = function () {
  ['lanScreen', 'roomScreen'].forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
};

MP.discover = async function () {
  if (state === 'playing' || MP.inMatch) return;
  try {
    const j = await MP.api('/api/info');
    MP.net = j;
    const self = j.self || ((j.ips && j.ips[0] ? j.ips[0] : '127.0.0.1') + ':' + (j.port || 27015));
    MP.selfAddr = self;
    $('lanAddr').textContent = self;
    const se = $('lanSelf');
    if (se) se.textContent = self + '（发给队友即可加入）';
    $('lanStatus').textContent = '已连接服务器 · ' + (j.rooms ? j.rooms.length : 0) + ' 个房间可加入';
    MP.renderRooms(j.rooms || []);
    const cb = $('lanCreate'); if (cb) cb.disabled = false;
  } catch (e) {
    const cb = $('lanCreate'); if (cb) cb.disabled = true;
    MP.renderRooms(null);
    $('lanAddr').textContent = MP.base.replace(/^https?:\/\//, '');
    $('lanStatus').textContent = mpIsHttp() && location.protocol === 'https:'
      ? '当前是线上版本，无法发现局域网房间'
      : '未连上服务器：请先在自己电脑运行 server.js';
  }
};

MP.renderRooms = function (rooms) {
  const box = $('lanRooms');
  if (!box) return;
  if (!rooms) { box.innerHTML = '<p class="lan-empty">连不上服务器。<br>确认已运行 server.js，或在上方输入房主地址。</p>'; return; }
  if (!rooms.length) { box.innerHTML = '<p class="lan-empty">同一网络里还没有房间，可以先创建一个。</p>'; return; }
  box.innerHTML = '';
  rooms.forEach(r => {
    const d = document.createElement('div');
    d.className = 'room-item';
    d.innerHTML = `<div><b>${escapeHtml(r.name)}<span class="rm-addr-tag">${r.local ? '本机' : escapeHtml(r.addr || '')}</span></b>
      <small>${r.map === 'yard' ? '3V3 训练场' : '5V5 别墅小镇'} · ${r.count}/10 人 · ${r.scoreLimit} 分制 · ${r.state === 'playing' ? '对局中' : r.state === 'ended' ? '待结算' : '等待中'}</small></div>`;
    const b = document.createElement('button');
    b.textContent = r.state === 'playing' ? '对局中' : '加入';
    b.disabled = r.state === 'playing';
    if (r.state === 'playing') b.style.opacity = .45;
    b.addEventListener('click', () => MP.join(r.id, r.addr));
    d.appendChild(b);
    box.appendChild(d);
  });
};

MP.connect = async function (addr) {
  let a = String(addr || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!a) return;
  if (!/:\d+$/.test(a)) a += ':27015';
  $('lanStatus').textContent = '正在搜索 ' + a + ' …';
  try {
    const j = await MP.api('/api/info');
    const list = j.rooms || [];
    const hit = list.find(r => (r.addr || '') === a) ||
                list.find(r => r.local && (j.self || '') === a);
    if (!hit) {
      $('lanStatus').textContent = '没找到 ' + a + ' 上的房间（房主需先建房）';
      toast('没找到这个房间');
      return;
    }
    $('lanStatus').textContent = '已找到 ' + a;
    MP.join(hit.id, hit.local ? '' : hit.addr);
  } catch (e) {
    $('lanStatus').textContent = '连不上 ' + a + '（检查地址/防火墙）';
    toast('连不上这个地址');
  }
};

/* ---------- 建房 / 加入 ---------- */
MP.create = async function () {
  if (MP.busy) return;
  MP.busy = true;
  try {
    const j = await MP.api('/api/create', { body: {
      name: ($('lanRoomName').value || '我的房间').slice(0, 18),
      map: $('lanMap').value, score: +$('lanScore').value || 20, player: MP.nick(), avatar: MP.avatar()
    } });
    if (!j.ok) { toast(j.err || '建房失败'); return; }
    MP.roomId = j.roomId; MP.pid = j.pid; MP.host = true; MP.room = j.room;
    MP.roomAddr = MP.selfAddr || MP.base.replace(/^https?:\/\//, '');
    MP.enterRoom();
  } catch (e) { toast('建房失败，服务器没响应'); }
  finally { MP.busy = false; }
};

MP.join = async function (id, addr) {
  if (MP.busy || !id) return;
  MP.busy = true;
  try {
    const j = await MP.api('/api/join', { body: { roomId: id, player: MP.nick(), avatar: MP.avatar(), addr: addr || '' } });
    if (!j.ok) { toast(j.err || '加入失败'); return; }
    MP.roomId = j.roomId; MP.pid = j.pid; MP.host = false; MP.room = j.room;
    MP.roomAddr = addr || MP.selfAddr || '';
    MP.enterRoom();
  } catch (e) { toast('加入失败'); }
  finally { MP.busy = false; }
};

MP.enterRoom = function () {
  clearInterval(MP.discTimer); MP.discTimer = 0;
  MP.hideAll();
  $('roomScreen').classList.remove('hidden');
  MP.resultShown = false;
  clearInterval(MP.stateTimer);
  MP.stateTimer = setInterval(MP.poll, 150);
  MP.poll();
};

/* 位置上报闸门：同一时刻只允许一条 pos 在途，避免弱网下请求堆积 */
MP.posBusy = false;

MP.act = async function (body) {
  const o = { room: MP.roomId, pid: MP.pid };
  Object.assign(o, body);
  try { return await MP.api('/api/act', { body: o }); } catch (e) { return { ok: false, err: '网络中断' }; }
};

/* ---------- 房间轮询 ---------- */
MP.pollBusy = false;

MP.poll = async function () {
  if (!MP.roomId || MP.pollBusy) return;
  MP.pollBusy = true;
  let j;
  try { j = await MP.api('/api/state?room=' + encodeURIComponent(MP.roomId) + '&pid=' + encodeURIComponent(MP.pid)); }
  catch (e) {
    MP.pollBusy = false;
    $('rmTip').textContent = '与主机失去联系，正在重试…';
    MP.failN = (MP.failN || 0) + 1;
    const tt = performance.now();
    if (MP.inMatch && MP.failN >= 3 && (!MP.warnT || tt - MP.warnT > 6000)) {
      MP.warnT = tt; toast('网络不稳，正在重连…');
    }
    return;
  }
  MP.pollBusy = false; MP.failN = 0;
  if (!j.ok) {
    toast(j.err || '房间已关闭');
    MP.leave(true);
    return;
  }
  const prev = MP.room;
  MP.room = j.room;
  if (MP.inMatch && !j.room.players.some(p => p.id === MP.pid)) {
    toast('已离开对局');
    MP.inMatch = false; MP.exitGameUI();
    MP.roomId = ''; MP.pid = ''; MP.room = null; MP.host = false;
    MP.hideAll(); showScreen('menu'); $('lanScreen').classList.remove('hidden');
    return;
  }
  MP.renderRoom();
  if (j.room.lastKill && j.room.lastKill.t !== MP.lastKillT) {
    MP.lastKillT = j.room.lastKill.t;
    if (MP.inMatch) MP.feedKill(j.room.lastKill);
  }
  if (MP.inMatch) {
    MP.scoreBar(true);
    MP.syncSelf(j.room);
    if (j.room.state === 'ended' && !MP.resultShown) MP.showResult();
    if (j.room.state === 'lobby' && MP.resultShown) { MP.exitGameUI(); MP.inMatch = false; MP.resultShown = false; MP.removeAllAvatars(); MP.hideAll(); state = 'lobby'; $('roomScreen').classList.remove('hidden'); }
  } else if (j.room.state === 'playing' && !MP.inMatch) {
    MP.beginMatch();
  }
  if (!MP.inMatch && prev && prev.state === 'playing' && j.room.state === 'lobby') MP.renderRoom();
};

MP.me = function () { return MP.room ? MP.room.players.find(p => p.id === MP.pid) : null; };

MP.renderRoom = function () {
  const r = MP.room;
  if (!r) return;
  $('rmName').textContent = r.name;
  const me = MP.me();
  const allReady = r.players.every(p => p.ready || p.host);
  $('rmMeta').textContent = (r.map === 'yard' ? '3V3 训练场' : '5V5 别墅小镇') + ' · ' + r.scoreLimit + ' 分制' +
    ' · ' + r.players.length + '/10 人' + (r.state === 'playing' ? ' · 对局中' : r.state === 'ended' ? ' · 已结束' : '');
  const hostAddr = MP.roomAddr || (MP.base ? MP.base.replace(/^https?:\/\//, '') : '--');
  $('rmAddr').textContent = hostAddr;
  const portEl = $('rmPort');
  if (portEl) portEl.textContent = '端口 ' + (hostAddr.split(':')[1] || (MP.net && MP.net.port) || 27015) + (MP.host ? ' · 你开的房' : ' · 房主开的房');
  $('rmScoreA').textContent = r.score.A || 0;
  $('rmScoreB').textContent = r.score.B || 0;

  const box = $('rmPlayers');
  /* 只有玩家数据真的变化时才重建列表：避免 150ms 轮询导致头像重载与闪烁 */
  const sig = r.state + '|' + r.players.map(p => [p.id, p.name, p.team, p.ready ? 1 : 0, p.host ? 1 : 0,
    p.alive === false ? 0 : 1, p.kills, p.deaths, p.avatar].join('~')).join(';');
  if (box.__sig !== sig) {
  box.__sig = sig;
  box.innerHTML = '';
  ['A', 'B'].forEach(team => {
    const list = r.players.filter(p => p.team === team);
    const h = document.createElement('div');
    h.className = 'rm-teamhead ' + (team === 'B' ? 'b' : 'a');
    h.textContent = (team === 'B' ? '红队' : '蓝队') + ' · ' + list.length + '/5';
    box.appendChild(h);
    list.forEach(p => {
      const d = document.createElement('div');
      d.className = 'rm-player team' + p.team + (p.id === MP.pid ? ' mine' : '');
      const ava = p.avatar
        ? `<span class="ava"><img src="${p.avatar}" alt=""></span>`
        : `<span class="ava">${escapeHtml((p.name || '?').slice(0, 1))}</span>`;
      const kd = (r.state === 'playing' || r.state === 'ended') && p.kills !== undefined
        ? `${p.kills}/${p.deaths}` : '';
      d.innerHTML = `${ava}<span class="dot"></span>
        <span class="who"><b>${escapeHtml(p.name)}${p.host ? ' · 房主' : ''}${p.id === MP.pid ? '（你）' : ''}</b>
        <small>${p.alive === false ? '阵亡 · 待重生' : '存活'}</small></span>
        <span class="kd">${kd}</span>
        <span class="badge ${p.ready || p.host ? 'ready' : 'wait'}">${p.host ? '房主' : (p.ready ? '已准备' : '未准备')}</span>`;
      box.appendChild(d);
    });
    if (list.length < 5) {
      const e = document.createElement('div');
      e.className = 'rm-player empty';
      e.innerHTML = '<span class="dot"></span><b>空位 ×' + (5 - list.length) + '</b>';
      box.appendChild(e);
    }
  });

  }
  const host = MP.host;
  $('rmMapSel').disabled = !host; $('rmScoreIn').disabled = !host;
  if (document.activeElement !== $('rmMapSel')) $('rmMapSel').value = r.map;
  if (document.activeElement !== $('rmScoreIn')) $('rmScoreIn').value = r.scoreLimit;
  $('rmTip').textContent = host
    ? (allReady ? (r.players.length < 2 ? '1 人也可直接开始 · 也可等人齐' : '全部准备完毕，可以开始') : '等待其他玩家准备…')
    : (me && me.ready ? '已准备，等房主开始' : '点“准备”，等房主开始');
  $('rmTeam').classList.toggle('hidden', r.state === 'playing');
  $('rmReady').classList.toggle('hidden', r.state === 'playing' || MP.host);
  $('rmStart').classList.toggle('hidden', !host || r.state === 'playing');
  $('rmStart').disabled = !allReady;
  $('rmBack').classList.toggle('hidden', !host || r.state !== 'playing');
  $('rmReady').textContent = me && me.ready ? '取消准备' : '准备';
  $('rmReady').disabled = r.state === 'playing';
  $('rmLeave').textContent = host ? '解散并离开' : '离开房间';
};

MP.toggleReady = async function () {
  const me = MP.me(); if (!me) return;
  const j = await MP.act({ act: 'ready', ready: !me.ready });
  if (!j.ok) toast(j.err || '操作失败'); else MP.poll();
};
MP.toggleTeam = async function () {
  const me = MP.me(); if (!me) return;
  const j = await MP.act({ act: 'team', team: me.team === 'A' ? 'B' : 'A' });
  if (!j.ok) toast(j.err || '操作失败'); else MP.poll();
};
MP.settings = async function () {
  if (!MP.host) return;
  const j = await MP.act({ act: 'settings', map: $('rmMapSel').value, scoreLimit: +$('rmScoreIn').value || 20 });
  if (!j.ok) toast(j.err || '设置失败'); else MP.poll();
};
MP.start = async function () {
  if (!MP.host) return;
  const j = await MP.act({ act: 'start' });
  if (!j.ok) { toast(j.err || '无法开始'); return; }
  MP.poll();
};
MP.leave = function (silent) {
  clearInterval(MP.stateTimer); MP.stateTimer = 0;
  if (MP.roomId && !silent) MP.act({ act: 'leave' });
  if (MP.inMatch) MP.exitGameUI();
  MP.inMatch = false; MP.resultShown = false;
  MP.removeAllAvatars();
  MP.roomId = ''; MP.pid = ''; MP.room = null; MP.host = false;
  MP.hideAll();
  showScreen('menu');
  $('lanScreen').classList.remove('hidden');
  MP.discover();
  clearInterval(MP.discTimer);
  MP.discTimer = setInterval(MP.discover, 2500);
};
MP.backToRoom = async function () {
  if (MP.host) await MP.act({ act: 'back' });
  MP.exitGameUI();
  MP.inMatch = false; MP.resultShown = false;
  MP.removeAllAvatars();
  MP.hideAll();
  state = 'lobby';
  $('roomScreen').classList.remove('hidden');
  MP.poll();
};

/* ---------- 进入对局 ---------- */
MP.spawnPoint = function () {
  const me = MP.me();
  const team = me ? me.team : 'A';
  const same = (MP.room ? MP.room.players : []).filter(p => p.team === team);
  const idx = Math.max(0, same.findIndex(p => p.id === MP.pid));
  let base = { x: MAP.spawn.x, z: MAP.spawn.z };
  if (team === 'B') {
    let best = { x: 0, z: -10 }, bd = -1;
    (MAP.enemySpots.length ? MAP.enemySpots : [[0, -9.5]]).forEach(s => {
      const d = Math.hypot(s[0] - MAP.spawn.x, s[1] - MAP.spawn.z);
      if (d > bd) { bd = d; base = { x: s[0], z: s[1] }; }
    });
  }
  /* 队伍朝场心展开：同队按序号横向排开，落点做一次可站性校正 */
  const cx = (MAP.minX + MAP.maxX) / 2, cz = (MAP.minZ + MAP.maxZ) / 2;
  let ix = cx - base.x, iz = cz - base.z;
  const il = Math.hypot(ix, iz) || 1; ix /= il; iz /= il;
  const px = -iz, pz = ix;
  const off = (idx - (same.length - 1) / 2) * 1.45;
  const tries = [
    [px * off, pz * off],
    [px * off * 0.6 - ix * 0.9, pz * off * 0.6 - iz * 0.9],
    [px * off * 1.35, pz * off * 1.35],
    [0, 0]
  ];
  for (const [dx, dz] of tries) {
    const x = base.x + dx, z = base.z + dz;
    const y = supportY(x, z, 2.6);
    if (y > 0.2 && !blockedCircle(x, z, y, 0.4)) return { x, z };
  }
  return { x: base.x + px * off, z: base.z + pz * off };
};

MP.beginMatch = function () {
  MP.inMatch = true; MP.resultShown = false; MP.lastShots = KDA.shots;
  MP.hideAll();
  save.mode = 'online';
  save.map = MP.room.map || 'town';
  const myTeam = (MP.me() && MP.me().team === 'B') ? '红队' : '蓝队';
  toast(`${save.map === 'yard' ? '3V3 训练场' : '5V5 别墅小镇'} · ${MP.room.scoreLimit} 分制 · 你是${myTeam}`);
  startGame();
};

MP.placeSelf = function () {
  if (!player) return;
  const s = MP.spawnPoint();
  const y = supportY(s.x, s.z, 2.2);
  player.pos.set(s.x, y, s.z);
  player.vy = 0; player.onGround = true;
  player.yaw = openYawAt(s.x, s.z); player.pitch = 0;
  camera.position.copy(player.pos).add(_v3.set(0, EYE, 0));
  player.camY = player.pos.y;
};

MP.exitGameUI = function () {
  MP.scoreBar(false);
  if (document.pointerLockElement) document.exitPointerLock();
  document.body.classList.remove('playing');
  purgeUI();
  state = 'lobby';
};

/* ---------- 同步自己的人 / 血 / 重生 ---------- */
MP.syncSelf = function (room) {
  const me = room.players.find(p => p.id === MP.pid);
  if (!me || !player) return;
  if (me.alive && me.hp < player.hp - 0.5) {
    player.hp = me.hp; player.hitReact = .25; shake = Math.min(.05, shake + .02);
    Sfx.hurt(); $('dmgOverlay').style.opacity = 1;
    setTimeout(() => { const el = $('dmgOverlay'); if (el) el.style.opacity = 0; }, 90);
  }
  if (!me.alive && player.alive) MP.localDie(me);
  else if (me.alive && !player.alive) MP.localRespawn(me);
};

MP.localDie = function (me) {
  player.alive = false; player.hp = 0;
  const el = $('mpDeath');
  if (el) el.classList.remove('hidden');
  MP.tickDeath(me);
};

MP.tickDeath = function (me) {
  clearInterval(MP.deadTimer);
  const upd = () => {
    const el = $('mpDeathTip');
    if (!el) return;
    const left = Math.max(0, Math.ceil(((me && me.respawnAt) || 0) - Date.now()) / 1000);
    el.textContent = left > 0 ? left.toFixed(0) + ' 秒后重生' : '重生中…';
    if (left <= 0) clearInterval(MP.deadTimer);
  };
  upd(); MP.deadTimer = setInterval(upd, 250);
};

MP.localRespawn = function (me) {
  clearInterval(MP.deadTimer);
  $('mpDeath').classList.add('hidden');
  player.alive = true;
  player.hp = Math.max(30, me.hp || 100);
  /* 回到队伍出生点集合，避免在死亡点被连续击杀 */
  const sp = MP.spawnPoint();
  const x = sp.x, z = sp.z;
  const y = supportY(x, z, 2.2);
  player.pos.set(x, y, z); player.vy = 0; player.onGround = true;
  camera.position.copy(player.pos).add(_v3.set(0, EYE, 0));
  player.camY = player.pos.y;
  graceT = 1.2;
  Sfx.resume && Sfx.resume();
  toast('已重生');
};

/* ---------- 远程玩家 ---------- */
MP.avatarOf = function (p) {
  let r = MP.remotes.get(p.id);
  if (r) return r;
  const g = new THREE.Group();
  const col = p.team === 'A' ? 0x2f7fd0 : 0xd6453a;
  const dark = 0x1d2733;
  const mat = new THREE.MeshLambertMaterial({ color: col });
  const matDark = new THREE.MeshLambertMaterial({ color: dark });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.92, 10), mat);
  body.position.y = 0.78; body.castShadow = true; g.add(body);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.3), matDark);
  chest.position.y = 1.16; g.add(chest);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), new THREE.MeshLambertMaterial({ color: 0xe9c7a1 }));
  head.position.y = 1.5; head.castShadow = true; g.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.06), new THREE.MeshBasicMaterial({ color: 0x22303f }));
  visor.position.set(0, 1.53, 0.16); g.add(visor);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.16), matDark);
  legL.position.set(-0.12, 0.22, 0); g.add(legL);
  const legR = legL.clone(); legR.position.x = 0.12; g.add(legR);
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.62), new THREE.MeshLambertMaterial({ color: 0x2b3441 }));
  gun.position.set(0.24, 1.1, 0.34); g.add(gun);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshLambertMaterial({ color: col }));
  helmet.position.y = 1.55; g.add(helmet);
  const padL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.28), mat);
  padL.position.set(-0.3, 1.28, 0); g.add(padL);
  const padR = padL.clone(); padR.position.x = 0.3; g.add(padR);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.16), matDark);
  pack.position.set(0, 1.06, -0.22); g.add(pack);

  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const cx = cv.getContext('2d');
  cx.font = 'bold 62px system-ui,"Microsoft YaHei",sans-serif';
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.lineWidth = 9; cx.strokeStyle = 'rgba(8,16,26,.85)';
  cx.strokeText(p.name, 256, 64);
  cx.fillStyle = p.team === 'A' ? '#cfe8ff' : '#ffd2cc';
  cx.fillText(p.name, 256, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  tag.position.y = 2.28; tag.scale.set(1.9, 0.48, 1); g.add(tag);

  const hpBg = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.09), new THREE.MeshBasicMaterial({ color: 0x0b1622, transparent: true, opacity: .8 }));
  hpBg.position.y = 1.99; g.add(hpBg);
  const hpBar = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.06), new THREE.MeshBasicMaterial({ color: p.team === 'A' ? 0x63b8ff : 0xff8578 }));
  hpBar.position.set(0, 1.99, 0.004); g.add(hpBar);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.5, 22),
    new THREE.MeshBasicMaterial({ color: p.team === 'A' ? 0x4aa8ff : 0xff5b4d, transparent: true, opacity: .55, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);

  const pos = new THREE.Vector3(+p.x || 0, +p.y || 0, +p.z || 0);
  g.position.copy(pos);
  scene.add(g);
  g.rotation.y = (p.yaw || 0) + Math.PI;
  g.rotation.order = 'YXZ';
  const rec = { id: p.id, name: p.name, team: p.team, group: g, pos, hpBar, tag, alive: p.alive,
    yaw: +p.yaw || 0, shotSeq: p.shotSeq || 0, flashT: 0, isRemote: true,
    sx: pos.x, sz: pos.z, sampleT: 0, vx: 0, vz: 0,
    crouch: +p.c || 0, slide: !!p.sl, poseC: 0, poseS: 0,
    parts: { body, chest, head, legL, legR, gun, helmet, padL, padR, pack } };
  MP.remotes.set(p.id, rec);
  return rec;
};

MP.removeAllAvatars = function () {
  MP.remotes.forEach(r => { if (r.group.parent) r.group.parent.remove(r.group); });
  MP.remotes.clear();
};

MP.syncAvatars = function (dt) {
  if (!MP.room) return;
  const seen = new Set();
  MP.room.players.forEach(p => {
    if (p.id === MP.pid) return;
    seen.add(p.id);
    const r = MP.avatarOf(p);
    r.alive = p.alive;
    r.group.visible = !!p.alive;
    const tx = +p.x || 0, ty = +p.y || 0, tz = +p.z || 0;
    const tnow = performance.now();
    /* 服务端采样更新：顺带估计水平速度 */
    if (r.sx !== tx || r.sz !== tz) {
      const ds = r.sampleT ? (tnow - r.sampleT) / 1000 : 0;
      if (ds > 0.03 && ds < 0.4) {
        const cap = 12;
        const nvx = Math.max(-cap, Math.min(cap, (tx - r.sx) / ds));
        const nvz = Math.max(-cap, Math.min(cap, (tz - r.sz) / ds));
        r.vx = r.vx * 0.65 + nvx * 0.35;
        r.vz = r.vz * 0.65 + nvz * 0.35;
      }
      r.sx = tx; r.sz = tz; r.sampleT = tnow;
    }
    /* 两次采样之间的短程外推（≤55ms），避免目标 60ms 一跳造成的顿挫 */
    const ahead = r.sampleT ? Math.min(0.055, (tnow - r.sampleT) / 1000) : 0;
    const px = tx + r.vx * ahead, pz = tz + r.vz * ahead;
    const k = Math.min(1, dt * 16);
    r.pos.x += (px - r.pos.x) * k;
    r.pos.z += (pz - r.pos.z) * k;
    r.pos.y += (ty - r.pos.y) * Math.min(1, dt * 14);
    r.group.position.copy(r.pos);
    /* 蹲下 / 滑铲姿态平滑 */
    const tc = +p.c || 0, ts = p.sl ? 1 : 0;
    r.poseC += (tc - r.poseC) * Math.min(1, dt * 12);
    r.poseS += (ts - r.poseS) * Math.min(1, dt * 10);
    const crouch = r.poseC, slideP = r.poseS;
    r.group.scale.y = 1 - 0.26 * crouch - 0.10 * slideP;
    r.group.rotation.x = -0.10 * crouch - 0.34 * slideP;
    if (r.parts) {
      const legBend = 0.55 * crouch + 0.35 * slideP;
      r.parts.legL.rotation.x = legBend;
      r.parts.legR.rotation.x = legBend * 0.72;
      r.parts.body.rotation.x = 0.10 * crouch;
      r.parts.head.position.y = 1.5 - 0.05 * crouch;
      const tagY = 2.28 - 0.32 * crouch - 0.18 * slideP;
      r.tag.position.y = tagY;
      r.tag.scale.set(1.9, 0.48, 1);
      r.hpBar.position.y = 1.99 - 0.30 * crouch - 0.16 * slideP;
    }
    let dy = (p.yaw || 0) - r.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    r.yaw += dy * Math.min(1, dt * 10);
    r.group.rotation.y = r.yaw + Math.PI;
    const hp = Math.max(0, Math.min(100, p.hp || 0));
    r.hpBar.scale.x = Math.max(0.001, hp / 100);
    r.hpBar.position.x = -(1 - hp / 100) * 0.37;
    if (p.shotSeq > r.shotSeq) {
      r.shotSeq = p.shotSeq;
      if (r.alive && MP.playerDist(r.pos) < 45) {
        const mz = r.pos.clone(); mz.y += 1.15;
        const dir = new THREE.Vector3(-Math.sin(r.yaw), 0, -Math.cos(r.yaw));
        mz.addScaledVector(dir, 0.8);
        spawnTracer(mz.clone().addScaledVector(dir, 18), dir);
        Sfx.shot('rifle');
      }
    }
  });
  MP.remotes.forEach((r, id) => {
    if (!seen.has(id)) { if (r.group.parent) r.group.parent.remove(r.group); MP.remotes.delete(id); }
  });
};

MP.playerDist = function (v) { return player ? player.pos.distanceTo(v) : 999; };

MP.rayTargets = function (origin, dir, tBest) {
  let hit = null, head = false, best = tBest;
  const myTeam = (MP.me() && MP.me().team) || 'A';
  MP.remotes.forEach(r => {
    if (!r.alive || r.group.visible === false) return;
    if (r.team === myTeam) return;   /* 队友不挡枪也不吃伤害 */
    /* 命中框随蹲姿 / 滑铲下沉，避免蹲下的人被"看不见的高框"打中 */
    const drop = 0.34 * (r.poseC || 0) + 0.16 * (r.poseS || 0);
    const bmin = { x: r.pos.x - 0.34, y: r.pos.y, z: r.pos.z - 0.34 };
    const bmax = { x: r.pos.x + 0.34, y: r.pos.y + 1.42 - drop, z: r.pos.z + 0.34 };
    const tb = rayAABB(origin, dir, bmin, bmax);
    const th = raySphere(origin, dir, new THREE.Vector3(r.pos.x, r.pos.y + 1.52 - drop, r.pos.z), 0.24);
    let t = null, hd = false;
    if (th !== null) { t = th; hd = true; }
    if (tb !== null && (t === null || tb < t)) { t = tb; hd = false; }
    if (t !== null && t > 0.2 && t < best) { best = t; hit = r; head = hd; }
  });
  return hit ? { rec: hit, t: best, head } : null;
};

MP.sendHit = function (id, dmg, head) {
  MP.act({ act: 'hit', target: id, dmg: Math.round(dmg), head: !!head }).then(j => {
    if (j && j.room) MP.room = j.room;
  });
};

MP.feedKill = function (k) {
  const kf = document.createElement('div');
  kf.className = 'kf';
  kf.textContent = `${k.k}  [${k.head ? '爆头' : '击倒'}]  ${k.v}`;
  $('killfeed').appendChild(kf);
  setTimeout(() => kf.remove(), 3200);
};

/* ---------- 比分 / 结算 ---------- */
MP.aliveCount = function () {
  if (!MP.room) return 0;
  return MP.room.players.filter(p => p.alive).length;
};

MP.scoreBar = function (on) {
  let el = $('mpScore');
  if (!on) { if (el) el.classList.add('hidden'); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'mpScore';
    document.body.appendChild(el);
  }
  el.classList.remove('hidden');
  const r = MP.room || { score: {}, scoreLimit: 20 };
  const a = (r.score && r.score.A) || 0, b = (r.score && r.score.B) || 0;
  el.innerHTML = `<span class="sA">蓝 ${a}</span><em>${r.scoreLimit || 20} 分制</em><span class="sB">${b} 红</span>`;
};

MP.showResult = function () {
  MP.resultShown = true;
  const r = MP.room;
  if (document.pointerLockElement) document.exitPointerLock();
  document.body.classList.remove('playing');
  const a = r.score.A || 0, b = r.score.B || 0;
  const me = MP.me();
  const win = me && ((me.team === 'A' && a > b) || (me.team === 'B' && b > a));
  $('resultTitle').textContent = a === b ? '平局' : (win ? '胜利' : '失败');
  $('resultTitle').style.color = a === b ? '#a8701a' : (win ? '#0f9d63' : '#d64545');
  $('resultStats').textContent = `A 队 ${a} : ${b} B 队 · 比分上限 ${r.scoreLimit}`;
  const sub = $('resultSub');
  if (sub) sub.textContent = '本局结束。回到房间可换地图、调比分、再来一局。';
  ['btnReplay', 'btnExitResult'].forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
  ['mpBackRoom', 'mpLeaveMatch'].forEach(id => { const el = $(id); if (el) el.classList.remove('hidden'); });
  const back = $('mpBackRoom');
  if (back) back.classList.toggle('hidden', !MP.host);
  HUD_IDS.forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
  $('resultPanel').classList.remove('hidden');
  MP.remotes.forEach(r2 => { r2.group.visible = false; });
};

/* ---------- 每帧 ---------- */
MP.update = function (dt) {
  if (!MP.inMatch) return;
  MP.syncAvatars(dt);
  if (player && player.alive) {
    const now = performance.now();
    if (!MP.posBusy && now - MP.lastPos > 60) {
      MP.lastPos = now;
      MP.posBusy = true;
      const fired = KDA.shots !== MP.lastShots;
      MP.lastShots = KDA.shots;
      MP.act({
        act: 'pos',
        x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2),
        yaw: +player.yaw.toFixed(3), s: fired ? 1 : 0,
        c: +(player.stance || 0).toFixed(2),
        sl: (player.slidePose || 0) > 0.5
      }).then(() => { MP.posBusy = false; }, () => { MP.posBusy = false; });
    }
  }
};

/* ---------- 按钮接线 ---------- */
MP.init = function () {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', e => { e.preventDefault(); fn(); }); };
  on('btnLanCreate', () => MP.open(false));
  on('btnLanJoin', () => MP.open(true));
  on('lanCreate', MP.create);
  on('lanConnect', () => MP.connect($('lanAddrInput').value));
  on('lanAddrInput', () => {});
  on('lanClose', () => { clearInterval(MP.discTimer); MP.hideAll(); showScreen('menu'); });
  on('rmReady', MP.toggleReady);
  on('rmTeam', MP.toggleTeam);
  on('rmStart', MP.start);
  on('rmLeave', () => MP.leave(false));
  on('rmBack', MP.backToRoom);
  on('mpBackRoom', MP.backToRoom);
  on('mpLeaveMatch', () => MP.leave(false));
  const ms = $('rmMapSel'), sc = $('rmScoreIn');
  if (ms) ms.addEventListener('change', MP.settings);
  if (sc) sc.addEventListener('change', MP.settings);
  const ai = $('lanAddrInput');
  if (ai) ai.addEventListener('keydown', e => { if (e.key === 'Enter') MP.connect(ai.value); });
  const nm = $('lanRoomName');
  if (nm) nm.addEventListener('keydown', e => { if (e.key === 'Enter') MP.create(); });
};
MP.init();
