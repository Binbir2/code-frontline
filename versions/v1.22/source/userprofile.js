/* ===== v1.20 玩家资料 · 加密存档 ===== */
(function () {
  'use strict';

  /* ---------- SHA-256 ---------- */
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  function sha256(bytes) {
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const l = bytes.length, bits = l * 8;
    const n = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(n); m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(n - 4, bits >>> 0); dv.setUint32(n - 8, Math.floor(bits / 4294967296));
    const w = new Uint32Array(64);
    for (let off = 0; off < n; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    const out = new Uint8Array(32), o = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) o.setUint32(i * 4, H[i]);
    return out;
  }

  const ENC = new TextEncoder(), DEC = new TextDecoder();
  const ITER = 15000;
  const PW_KEY = 'codefront_pw_v1', OK_KEY = 'codefront_pw_ok_v1';

  const u8 = s => ENC.encode(s);
  const cat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  const b64 = a => { let s = ''; a.forEach(x => s += String.fromCharCode(x)); return btoa(s); };
  const unb64 = s => { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
  const rnd = n => { const o = new Uint8Array(n); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(o); else for (let i = 0; i < n; i++) o[i] = (Math.random() * 256) | 0; return o; };

  function kdf(pw, salt, iter) {
    let k = sha256(cat(u8(pw), salt));
    for (let i = 0; i < iter; i++) k = sha256(cat(k, salt));
    return k;
  }
  function keystream(key, nonce, len) {
    const out = new Uint8Array(len);
    let off = 0, ctr = 0;
    while (off < len) {
      const c = new Uint8Array(4), dv = new DataView(c.buffer); dv.setUint32(0, ctr++);
      const blk = sha256(cat(cat(key, nonce), c));
      out.set(blk.subarray(0, Math.min(32, len - off)), off);
      off += 32;
    }
    return out;
  }
  function seal(text, pw) {
    const salt = rnd(16), nonce = rnd(12);
    const key = kdf(pw, salt, ITER);
    const data = u8(text), ks = keystream(key, nonce, data.length);
    const ct = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) ct[i] = data[i] ^ ks[i];
    const tag = sha256(cat(key, ct)).subarray(0, 16);
    return { iter: ITER, salt: b64(salt), nonce: b64(nonce), data: b64(ct), tag: b64(tag) };
  }
  function openBox(pkt, pw) {
    try {
      const salt = unb64(pkt.salt), nonce = unb64(pkt.nonce), ct = unb64(pkt.data);
      const key = kdf(pw, salt, pkt.iter || ITER);
      const tag = sha256(cat(key, ct)).subarray(0, 16);
      const want = unb64(pkt.tag);
      for (let i = 0; i < 16; i++) if (tag[i] !== want[i]) return null;
      const ks = keystream(key, nonce, ct.length);
      const pt = new Uint8Array(ct.length);
      for (let i = 0; i < ct.length; i++) pt[i] = ct[i] ^ ks[i];
      return DEC.decode(pt);
    } catch (e) { return null; }
  }

  /* ---------- 资料 ---------- */
  function prof() {
    if (!save.profile || typeof save.profile !== 'object') save.profile = { name: '指挥官', avatar: '' };
    if (typeof save.profile.name !== 'string' || !save.profile.name) save.profile.name = '指挥官';
    if (typeof save.profile.avatar !== 'string') save.profile.avatar = '';
    return save.profile;
  }

  function paintAva(el, p) {
    if (!el) return;
    el.innerHTML = '';
    if (p.avatar) {
      const img = new Image(); img.src = p.avatar; img.alt = p.name;
      el.appendChild(img);
    } else {
      el.textContent = (p.name || '指').slice(0, 1);
    }
  }
  function renderCard() {
    const p = prof();
    const nameEl = document.getElementById('pcName');
    if (nameEl) { nameEl.textContent = p.name; nameEl.title = p.name; }
    paintAva(document.getElementById('pcAva'), p);
  }

  /* ---------- 密码 ---------- */
  function pwGet() { try { const r = localStorage.getItem(PW_KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function pwSet(pw) {
    try {
      if (!pw) { localStorage.removeItem(PW_KEY); localStorage.removeItem(OK_KEY); return; }
      const salt = rnd(16), hash = kdf(pw, salt, ITER);
      localStorage.setItem(PW_KEY, JSON.stringify({ iter: ITER, salt: b64(salt), hash: b64(hash) }));
      localStorage.removeItem(OK_KEY);
    } catch (e) {}
  }
  function pwVerify(pw) {
    const r = pwGet();
    if (!r) return true;
    return b64(kdf(pw, unb64(r.salt), r.iter || ITER)) === r.hash;
  }
  function unlocked() {
    const r = pwGet();
    if (!r) return true;
    try { return localStorage.getItem(OK_KEY) === r.hash; } catch (e) { return false; }
  }
  function markUnlocked() { const r = pwGet(); if (r) { try { localStorage.setItem(OK_KEY, r.hash); } catch (e) {} } }

  /* ---------- 通用弹窗 ---------- */
  const modal = document.getElementById('cfModal');
  const card = document.getElementById('cfCard');
  let escHandler = null;
  function closeModal() {
    if (!modal) return;
    modal.hidden = true; card.innerHTML = '';
    if (escHandler) { document.removeEventListener('keydown', escHandler); escHandler = null; }
  }
  function showModal(html, onMount) {
    card.innerHTML = html;
    modal.hidden = false;
    setTimeout(() => { const f = card.querySelector('input:not([type=file]),button.on'); if (f) f.focus(); }, 60);
    escHandler = e => { if (e.key === 'Escape') closeModal(); };
    document.addEventListener('keydown', escHandler);
    if (onMount) onMount(card);
  }
  function ask(title, desc, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      showModal(
        '<h3>' + title + '</h3><p class="cf-desc">' + desc + '</p>' +
        '<label class="cf-field"><input id="cfAskIn" class="cf-in" type="' + (opts.type || 'password') + '" maxlength="32" placeholder="' + (opts.ph || '密码') + '"></label>' +
        '<div class="cf-row"><button class="cf-btn" id="cfCancel">取消</button><button class="cf-btn on" id="cfOk">' + (opts.ok || '确定') + '</button></div>',
        el => {
          const done = v => { closeModal(); resolve(v); };
          el.querySelector('#cfOk').onclick = () => done(el.querySelector('#cfAskIn').value);
          el.querySelector('#cfCancel').onclick = () => done(null);
          el.querySelector('#cfAskIn').onkeydown = e => { if (e.key === 'Enter') done(el.querySelector('#cfAskIn').value); };
        }
      );
    });
  }
  const tip = (msg, bad) => { try { toast(msg, bad === true ? 'bad' : 'ok'); } catch (e) { try { toast(msg); } catch (e2) {} } };

  /* ---------- 资料编辑 ---------- */
  function openProfile() {
    const p = prof(), sens = Number(save.sensitivity) || 1;
    showModal(
      '<h3>玩家资料</h3><p class="cf-desc">名字与头像显示在主界面左上角，随存档一起导出。</p>' +
      '<div class="cf-ava-row"><div class="cf-ava" id="cfAva"></div><div class="cf-ava-btns">' +
      '<button class="cf-mini" id="cfPick">上传头像</button><button class="cf-mini" id="cfClear">清除头像</button></div></div>' +
      '<label class="cf-field"><span>名字</span><input id="cfName" class="cf-in" maxlength="12" value="' + p.name.replace(/"/g, '&quot;') + '"></label>' +
      '<label class="cf-field"><span>灵敏度 <i class="cf-val" id="cfSensVal">' + sens.toFixed(2) + '</i></span>' +
      '<input id="cfSens" class="cf-slider" type="range" min="0.3" max="3" step="0.05" value="' + sens + '"></label>' +
      '<input id="cfFile" type="file" accept="image/*" hidden>' +
      '<div class="cf-row"><button class="cf-btn" id="cfCancel">取消</button><button class="cf-btn on" id="cfOk">保存</button></div>',
      el => {
        let ava = p.avatar;
        const avaEl = el.querySelector('#cfAva');
        const draw = () => {
          avaEl.innerHTML = '';
          if (ava) { const im = new Image(); im.src = ava; avaEl.appendChild(im); }
          else avaEl.textContent = (el.querySelector('#cfName').value || '指').slice(0, 1);
        };
        draw();
        el.querySelector('#cfName').oninput = draw;
        el.querySelector('#cfSens').oninput = e => el.querySelector('#cfSensVal').textContent = Number(e.target.value).toFixed(2);
        el.querySelector('#cfPick').onclick = () => el.querySelector('#cfFile').click();
        el.querySelector('#cfFile').onchange = e => {
          const f = e.target.files && e.target.files[0]; if (!f) return;
          const rd = new FileReader();
          rd.onload = () => {
            const im = new Image();
            im.onload = () => {
              const S = 96, cv = document.createElement('canvas'); cv.width = S; cv.height = S;
              const ctx = cv.getContext('2d');
              const r = Math.min(im.width, im.height);
              ctx.drawImage(im, (im.width - r) / 2, (im.height - r) / 2, r, r, 0, 0, S, S);
              ava = cv.toDataURL('image/jpeg', 0.86); draw();
            };
            im.src = rd.result;
          };
          rd.readAsDataURL(f);
        };
        el.querySelector('#cfClear').onclick = () => { ava = ''; draw(); };
        el.querySelector('#cfCancel').onclick = closeModal;
        el.querySelector('#cfOk').onclick = () => {
          p.name = (el.querySelector('#cfName').value || '').trim().slice(0, 12) || '指挥官';
          p.avatar = ava;
          save.sensitivity = Number(el.querySelector('#cfSens').value) || 1;
          persist(); renderCard();
          const sld = document.getElementById('sensSlider'), sv = document.getElementById('sensVal');
          if (sld) sld.value = save.sensitivity;
          if (sv) sv.textContent = save.sensitivity.toFixed(1);
          closeModal(); tip('资料已保存');
        };
      }
    );
  }

  /* ---------- 更改密码 ---------- */
  function openPassword() {
    const has = !!pwGet();
    showModal(
      '<h3>存档密码</h3><p class="cf-desc">' + (has
        ? '设置密码后，这台电脑下次打开需要输入密码才能进入。'
        : '当前未设置密码。设置后每次在这台电脑打开都需要输入。') + '</p>' +
      (has ? '<label class="cf-field"><span>当前密码</span><input id="cfOld" class="cf-in" type="password" maxlength="32"></label>' : '') +
      '<label class="cf-field"><span>新密码</span><input id="cfNew" class="cf-in" type="password" maxlength="32" placeholder="留空表示不修改"></label>' +
      '<label class="cf-field"><span>确认新密码</span><input id="cfNew2" class="cf-in" type="password" maxlength="32"></label>' +
      '<div class="cf-row">' + (has ? '<button class="cf-btn ghost" id="cfOff">取消密码</button>' : '') +
      '<button class="cf-btn" id="cfCancel">关闭</button><button class="cf-btn on" id="cfOk">保存</button></div>',
      el => {
        el.querySelector('#cfCancel').onclick = closeModal;
        const off = el.querySelector('#cfOff');
        if (off) off.onclick = () => {
          if (!pwVerify(el.querySelector('#cfOld').value)) { tip('当前密码不正确', true); return; }
          pwSet(''); closeModal(); tip('已取消密码');
        };
        el.querySelector('#cfOk').onclick = () => {
          const oldV = has ? el.querySelector('#cfOld').value : '';
          const nv = el.querySelector('#cfNew').value, nv2 = el.querySelector('#cfNew2').value;
          if (has && !pwVerify(oldV)) { tip('当前密码不正确', true); return; }
          if (!nv) { closeModal(); return; }
          if (nv.length < 4) { tip('密码至少 4 位', true); return; }
          if (nv !== nv2) { tip('两次输入不一致', true); return; }
          pwSet(nv); markUnlocked(); closeModal(); tip('密码已更新');
        };
      }
    );
  }

  /* ---------- 导出 ---------- */
  function download(text, filename) {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  async function doExport() {
    const has = !!pwGet();
    const pw = await ask(
      has ? '导出资料' : '设置密码并导出',
      has ? '输入存档密码，导出文件将用它加密；在别的电脑导入时需要同一个密码。'
          : '还没有设置密码。请输入一个新密码，它既是本机登录密码，也是导出文件的加密密码。',
      { ok: '导出' }
    );
    if (pw === null) return;
    if (!pw || pw.length < 4) { tip('密码至少 4 位', true); return; }
    if (has && !pwVerify(pw)) { tip('密码不正确', true); return; }
    if (!has) pwSet(pw);
    const p = prof();
    const payload = {
      app: 'codefront-profile', schema: 2, ver: '1.22', savedAt: new Date().toISOString(),
      profile: { name: p.name, avatar: p.avatar },
      state: { sensitivity: save.sensitivity, weapon: save.weapon, sound: save.sound, preset: save.preset,
        activeSlot: save.activeSlot, mode: save.mode, map: save.map, presets: save.presets }
    };
    const box = seal(JSON.stringify(payload), pw);
    box.app = 'codefront-profile'; box.schema = 2; box.ver = '1.20'; box.enc = 'sha256-ctr+hmac';
    const safe = (p.name || 'player').replace(/[\\/:*?"<>|]/g, '_');
    download(JSON.stringify(box, null, 1), 'C++交火_资料_' + safe + '.cfp');
    tip('资料已导出');
  }

  /* ---------- 导入 ---------- */
  function applyPayload(obj) {
    if (!obj || (obj.schema !== 2 && obj.schema !== 1)) throw new Error('schema');
    const st = obj.state || obj.save || {};
    const pf = obj.profile || st.profile || {};
    const base = defaultSave();
    base.sensitivity = Number.isFinite(st.sensitivity) ? st.sensitivity : 1;
    base.weapon = WEAPONS[st.weapon] ? st.weapon : 'rifle';
    base.sound = st.sound !== false;
    base.activeSlot = st.activeSlot || 's1';
    if (st.mode === 'practice' || st.mode === 'endless') base.mode = st.mode;
    if (st.map === 'town' || st.map === 'yard') base.map = st.map;
    if (Array.isArray(st.presets)) st.presets.slice(0, 3).forEach((p, i) => {
      if (!p) return;
      if (typeof p.name === 'string' && p.name) base.presets[i].name = p.name.slice(0, 24);
      if (p.alloc) Object.keys(base.presets[i].alloc).forEach(k => {
        if (Number.isFinite(p.alloc[k])) base.presets[i].alloc[k] = clamp(p.alloc[k], 0, 20);
      });
      if (p.slots) SLOT_KEYS.forEach(k => {
        if (!p.slots[k]) return;
        const dst = base.presets[i].slots[k];
        if (MODES[p.slots[k].mode]) dst.mode = p.slots[k].mode;
        if (Array.isArray(p.slots[k].blocks)) dst.blocks = migrateBlocks(p.slots[k].blocks);
      });
    });
    base.preset = 0;
    base.profile = { name: (typeof pf.name === 'string' && pf.name.trim() ? pf.name.trim() : '指挥官').slice(0, 12), avatar: typeof pf.avatar === 'string' ? pf.avatar : '' };
    save = base;
    save.presets.forEach(p => SLOT_KEYS.forEach(k => ensureMain(p.slots[k])));
    persist();
  }

  function doImport() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.cfp,.json,application/json';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      let pkt;
      try { pkt = JSON.parse(await f.text()); } catch (e) { tip('文件无法读取', true); return; }
      if (!pkt || pkt.app !== 'codefront-profile') { tip('不是本游戏的资料文件', true); return; }
      let text = null, used = '';
      if (pkt.enc) {
        used = await ask('导入资料', '该文件已加密，请输入导出时设置的密码。', { ok: '导入' });
        if (used === null) return;
        text = openBox(pkt, used);
        if (!text) { tip('密码错误或文件损坏', true); return; }
      } else {
        text = pkt.data;
      }
      let obj = null;
      try { obj = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { tip('资料内容损坏', true); return; }
      try { applyPayload(obj); } catch (e) { tip('资料版本不兼容', true); return; }
      if (used) { pwSet(used); markUnlocked(); }
      tip('导入成功，正在重载');
      setTimeout(() => location.reload(), 700);
    };
    inp.click();
  }

  /* ---------- 绑定 ---------- */
  function bind() {
    renderCard();
    const fab = document.getElementById('saveFab'), menu = document.getElementById('saveMenu');
    if (fab && menu) {
      const close = () => { menu.classList.remove('open'); fab.classList.remove('open'); };
      fab.onclick = e => {
        e.stopPropagation();
        const on = menu.classList.toggle('open');
        fab.classList.toggle('open', on);
      };
      menu.onclick = e => {
        const b = e.target.closest('[data-save]'); if (!b) return;
        close();
        const act = b.dataset.save;
        if (act === 'export') doExport();
        else if (act === 'import') doImport();
        else if (act === 'pw') openPassword();
      };
      document.addEventListener('click', e => {
        if (!menu.contains(e.target) && !fab.contains(e.target)) close();
      });
    }
    const pc = document.getElementById('profileCard');
    if (pc) pc.onclick = openProfile;
    const lock = document.getElementById('lockScreen');
    if (lock) {
      if (unlocked()) { lock.hidden = true; }
      else {
        const p = prof();
        document.getElementById('lockName').textContent = p.name;
        paintAva(document.getElementById('lockAva'), p);
        lock.hidden = false;
        const inp = document.getElementById('lockInput'), tipEl = document.getElementById('lockTip');
        const go = () => {
          if (pwVerify(inp.value)) { markUnlocked(); lock.hidden = true; }
          else { tipEl.textContent = '密码不正确'; inp.value = ''; inp.focus(); }
        };
        document.getElementById('lockOk').onclick = go;
        inp.onkeydown = e => { if (e.key === 'Enter') go(); };
        setTimeout(() => inp.focus(), 120);
      }
    }
  }
  window.CFProfile = { render: renderCard, openProfile, openPassword, export: doExport, import: doImport, hasPassword: () => !!pwGet() };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
