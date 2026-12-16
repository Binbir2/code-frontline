/* ===== v1.25 交互层：横向拖拽玻璃选择条 + 配装撤销栈 =====
   只做两件事：
   1) 给方案 / 技能选择条加「按住拖动 + 惯性滑动 + 滚轮横移」，外观改用高斯模糊玻璃胶囊；
   2) 监听 save.slots 的真实变化，维护一份撤销栈（最多 40 步），供「撤销」按钮回退。 */
(function () {
  'use strict';

  /* ---------- 1. 拖拽滚动 ---------- */
  function bindStrip(el) {
    if (!el || el.dataset.stripReady) return;
    el.dataset.stripReady = '1';
    el.classList.add('xstrip');

    let down = false, pid = null, startX = 0, startLeft = 0, lastX = 0, lastT = 0;
    let v = 0, moved = 0, raf = 0, captured = false;

    const overflow = () => el.scrollWidth > el.clientWidth + 2;
    const stopGlide = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

    /* 关键：按下时先不捕获指针，否则 click 会被重定向到容器，按钮点不动。
       只有横向位移超过 6px 才进入拖拽并捕获。 */
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (!overflow()) return;
      down = true; pid = e.pointerId; captured = false;
      startX = lastX = e.clientX; startLeft = el.scrollLeft; lastT = performance.now();
      moved = 0; v = 0; stopGlide();
    });

    const onMove = e => {
      if (!down || e.pointerId !== pid) return;
      const dx = e.clientX - startX;
      if (!captured && Math.abs(dx) > 6) {
        captured = true;
        el.classList.add('dragging');
        try { el.setPointerCapture(pid); } catch (err) {}
      }
      if (!captured) return;
      moved = Math.max(moved, Math.abs(dx));
      el.scrollLeft = startLeft - dx;
      const now = performance.now(), dt = now - lastT;
      if (dt > 0) { v = -(e.clientX - lastX) / dt; lastX = e.clientX; lastT = now; }
    };

    const finish = e => {
      if (!down) return;
      down = false;
      el.classList.remove('dragging');
      try { if (captured && pid !== null) el.releasePointerCapture(pid); } catch (err) {}
      pid = null; captured = false;
      if (Math.abs(v) > 0.12) {
        let last = performance.now();
        const glide = t => {
          const dt = Math.min(48, t - last); last = t;
          el.scrollLeft += v * dt;
          v *= Math.pow(0.94, dt / 16);
          if (Math.abs(v) > 0.02 && !down) raf = requestAnimationFrame(glide);
          else raf = 0;
        };
        raf = requestAnimationFrame(glide);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('blur', () => finish());

    /* 拖动后吞掉这一次点击，避免误触选中 */
    el.addEventListener('click', e => {
      if (moved > 6) { e.stopPropagation(); e.preventDefault(); moved = 0; }
    }, true);

    /* 竖向滚轮 → 横向滚动（仅在真的溢出时接管） */
    el.addEventListener('wheel', e => {
      if (!overflow()) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      stopGlide();
      el.scrollLeft += e.deltaY;
    }, { passive: false });

    /* 内容变化后同步边缘渐隐 */
    const syncEdge = () => {
      el.classList.toggle('edge-l', el.scrollLeft > 4);
      el.classList.toggle('edge-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    el.addEventListener('scroll', syncEdge, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(syncEdge).observe(el);
    setTimeout(syncEdge, 60);
  }

  function bindAllStrips() {
    ['loadoutPick', 'presetTabs', 'slotTabs', 'menuSlotTabs'].forEach(id => bindStrip(document.getElementById(id)));
  }

  /* ---------- 2. 撤销栈 ---------- */
  const UNDO_MAX = 40;
  const stack = [];
  let lastSig = '', restoring = false;

  function snap() {
    return {
      preset: save.preset,
      active: save.activeSlot,
      slots: JSON.parse(JSON.stringify(save.presets.map(p => p.slots)))
    };
  }
  const sigOf = o => JSON.stringify(o);

  function installUndo() {
    if (!window.persist || persist.__undoWrapped) return;
    const orig = persist;
    const wrapped = function () {
      if (!restoring) {
        const cur = snap(), curSig = sigOf(cur);
        if (lastSig && curSig !== lastSig) {
          stack.push(JSON.parse(lastSig));
          if (stack.length > UNDO_MAX) stack.shift();
        }
        lastSig = curSig;
      }
      return orig.apply(this, arguments);
    };
    wrapped.__undoWrapped = true;
    window.persist = wrapped;
    lastSig = sigOf(snap());
  }

  function undo() {
    const prev = stack.pop();
    if (!prev) { if (window.toast) toast('没有可撤销的编辑'); return; }
    restoring = true;
    try {
      save.preset = prev.preset;
      save.activeSlot = prev.active;
      prev.slots.forEach((slots, i) => {
        const dst = save.presets[i];
        if (!dst) return;
        dst.slots = slots;
      });
      if (typeof ensureSlots === 'function') ensureSlots();
      if (typeof renderSlotTabs === 'function') renderSlotTabs();
      if (typeof renderCanvas === 'function') renderCanvas();
      if (typeof renderCode === 'function') renderCode();
      if (typeof renderPresets === 'function') renderPresets();
      if (typeof syncMenuPicks === 'function') syncMenuPicks();
      if (typeof renderModeSwitch === 'function') renderModeSwitch();
    } catch (e) { console.warn('undo', e); }
    lastSig = sigOf(snap());
    restoring = false;
    persist();
    if (window.toast) toast('已撤销');
  }

  function boot() {
    bindAllStrips();
    installUndo();
    const btn = document.getElementById('btnUndo');
    if (btn) btn.addEventListener('click', e => { e.preventDefault(); undo(); });
    /* 每次重新渲染后，新按钮仍在同一容器里，拖拽监听挂在容器上无需重绑 */
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.CF_UNDO = undo;
})();

/* v1.28：右上资料条与右侧功能栏等宽，视觉上成为一个整体 */
(function () {
  function syncRail() {
    var p = document.getElementById('profileCard');
    var r = document.querySelector('.m-right');
    if (!p || !r) return;
    if (window.innerWidth > 900) {
      var w = r.getBoundingClientRect().width;
      if (w > 80) { p.style.width = w + 'px'; p.style.maxWidth = 'none'; }
    } else { p.style.width = ''; p.style.maxWidth = ''; }
  }
  window.addEventListener('resize', syncRail);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncRail);
  else syncRail();
  setTimeout(syncRail, 400);
})();
