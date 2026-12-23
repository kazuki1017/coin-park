'use strict';

/*
 * フロアの操作：歩く（キー・画面の矢印・床を押す）、見回す（スワイプ・マウス）、台を選ぶ、案内図。
 * 3Dが使えないときは、フロアを出さず、これまでの看板のボタンで選ぶ。
 */
(() => {
  const box = $('#hallBox'), prompt = $('#hallGo'), map = $('#hallMap');
  const mctx = setupCanvas(map, 132, 104);
  const portrait = () => window.innerWidth < 620;
  const full = () => document.body.classList.contains('full') && box.clientHeight > 0;
  const shape = () => (full() ? [box.clientWidth, box.clientHeight] : portrait() ? [360, 450] : [960, 540]);
  let shown = false, timer = 0, last = null, amb = 0;

  Hall3D.init({ w: shape()[0], h: shape()[1], enter: (id) => { if (window.App && App.current === 'hall') App.select(id); } });

  /* ───── 見回す・押す ─────
   * 指：矢印のほかは、どこからでもスワイプで見回す（右へなぞると右を向く）。押すと、そこへ歩く。
   * マウス：クリックでマウスを預かり、動かすだけで見回す。もう一度クリックで、中央の台や床へ歩く。Esc で返す。
   * マウスを預かれないブラウザでは、ドラッグで見回し、クリックで歩く。 */
  let drag = null, swiped = false, everLocked = false;
  const locked = () => document.pointerLockElement === box;
  const cap = (v) => Math.max(-160, Math.min(160, v));         // まれに飛ぶ値をおさえる
  const unlock = () => { if (locked()) document.exitPointerLock(); };
  const walkTo = (e) => { if (Hall3D.ok) Hall3D.tap(e); };
  function lock(e) {
    const no = () => { if (!everLocked) walkTo(e); };   // 一度でも預かれたなら、Esc の直後で断られただけ
    try { const p = box.requestPointerLock(); if (p && p.catch) p.catch(no); } catch { no(); }
  }
  document.addEventListener('pointerlockchange', () => {
    const on = locked();
    if (on) everLocked = true;
    if (on && !shown) unlock();
    drag = null; box.classList.toggle('locked', on);
  });
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.hall-pad') || drag) return;
    const mouse = e.pointerType === 'mouse', onButton = !!e.target.closest('button');
    swiped = false;
    if (mouse && (e.button !== 0 || onButton)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, far: false, mouse, onButton };
    if (!onButton && !locked()) try { box.setPointerCapture(e.pointerId); } catch { /* 取れなくても動く */ }
  });
  box.addEventListener('pointermove', (e) => {
    if (locked()) { if (e.pointerType === 'mouse') Hall3D.turn(-cap(e.movementX) * 0.0024, -cap(e.movementY) * 0.0021); return; }
    if (!drag || e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.far = true;
    if (drag.far) Hall3D.turn((drag.x - e.clientX) * (drag.mouse ? 0.0046 : 0.0062), (drag.y - e.clientY) * (drag.mouse ? 0.0034 : 0.0044));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  box.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; swiped = d.far;
    if (locked()) {
      const r = box.getBoundingClientRect();
      if (Hall3D.ok && !Hall3D.tap({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })) { const s = Hall3D.facing(); if (s) Hall3D.enter(s.id); }
    } else if (d.far || d.onButton) return;
    else if (d.mouse && box.requestPointerLock) lock({ clientX: e.clientX, clientY: e.clientY });
    else walkTo(e);
  });
  /* 指でなぞったり長押ししたりしても、文字の選択・コピーの吹き出し・拡大鏡を出さない（「遊ぶ」は、押したことが伝わるよう残す） */
  box.addEventListener('touchstart', (e) => { if (e.cancelable && !e.target.closest('#hallGo')) e.preventDefault(); }, { passive: false });
  box.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  box.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => { if (shown && !(e.target instanceof Element && e.target.closest('input, textarea'))) e.preventDefault(); });
  box.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) drag = null; });

  /* ───── キー ───── */
  const K = Hall3D.key, held = new Set();
  const MAP = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', d: 'r', arrowleft: 'tl', arrowright: 'tr', q: 'tl' };
  const sync = () => { const h = (k) => (held.has(k) ? 1 : 0); K.f = h('f') - h('b'); K.s = h('r') - h('l'); K.t = h('tl') - h('tr'); };
  const typing = (e) => e.target instanceof Element && e.target.closest('input, textarea, select, .modal');
  window.addEventListener('keydown', (e) => {
    if (!shown || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    const k = e.key.toLowerCase();
    K.run = e.shiftKey;
    if (MAP[k]) { e.preventDefault(); held.add(MAP[k]); sync(); return; }
    if ((k === 'e' || k === 'enter') && !e.repeat && !(k === 'enter' && e.target.closest && e.target.closest('button'))) { const s = Hall3D.facing(); if (s) { e.preventDefault(); Hall3D.enter(s.id); } }
  });
  window.addEventListener('keyup', (e) => { K.run = e.shiftKey; const k = MAP[e.key.toLowerCase()]; if (k) { held.delete(k); sync(); } });
  window.addEventListener('blur', () => { held.clear(); sync(); });
  $$('#hallPad button').forEach((b) => {                     // 画面の矢印：押しているあいだ動く
    const k = b.dataset.k, off = () => { held.delete(k); sync(); b.classList.remove('on'); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); held.add(k); sync(); b.classList.add('on'); });
    for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  prompt.addEventListener('click', () => { if (swiped) { swiped = false; return; } if (last) Hall3D.enter(last.id); });

  /* ───── 案内図 ───── */
  const S = 5.1, X = (v) => 66 + v * S, Z = (v) => 53 + v * S;
  function drawMap() {
    const c = mctx, m = Hall3D.me;
    c.clearRect(0, 0, 132, 104);
    c.fillStyle = 'rgba(18,10,6,.82)'; c.fillRect(0, 0, 132, 104);
    c.strokeStyle = '#c79a45'; c.lineWidth = 1.5; c.strokeRect(X(-Hall3D.ROOM.x), Z(Hall3D.ROOM.z0), 24 * S, 18.5 * S);
    for (const s of Hall3D.SPOTS) {
      const t = Math.abs(Math.sin(s.ry)) > 0.5, w = (t ? s.d : s.w) * S, d = (t ? s.w : s.d) * S;
      c.fillStyle = last && last.id === s.id ? '#ffd46a' : '#a5442c'; c.fillRect(X(s.x) - w / 2, Z(s.z) - d / 2, w, d);
    }
    c.fillStyle = '#7fb8c8'; for (const g of Hall3D.guests) { c.beginPath(); c.arc(X(g.x), Z(g.z), 2, 0, 7); c.fill(); }
    c.save(); c.translate(X(m.x), Z(m.z)); c.rotate(-m.yaw); c.fillStyle = '#fff6dc'; c.beginPath(); c.moveTo(0, -6); c.lineTo(4, 4.5); c.lineTo(0, 2.4); c.lineTo(-4, 4.5); c.fill(); c.restore();
  }

  /* ───── 目の前の台の案内と、近くの台の音 ───── */
  function tick() {
    if (!Hall3D.ok) { fallback(); return; }
    const s = Hall3D.facing();
    if (s !== last) { last = s; prompt.hidden = !s; if (s) { $('#hallName').textContent = s.name; Sfx.ball(); } }
    drawMap();
    if (++amb % 9 === 0) {
      const m = Hall3D.me, vol = (id) => { const p = Hall3D.SPOTS.find((q) => q.id === id); return Math.max(0, 1 - Math.hypot(p.x - m.x, p.z - m.z) / 7); };
      const a = vol('pusher'), b = vol('slot'), c = vol('bingo');
      if (a > 0.1 && Math.random() < 0.7) Sfx.clink(a * 0.16, 0.9 + Math.random() * 0.5, Math.random() * 0.4, true);
      if (b > 0.25 && Math.random() < 0.12) Sfx.lamp();
      if (c > 0.25 && Math.random() < 0.3) Sfx.ball();
    }
  }
  function fallback() {
    if (!shown) return;
    document.body.classList.add('no-hall');
    setTimeout(() => { if (window.App && App.current === 'hall') App.select('pusher'); }, 0);
  }
  window.addEventListener('resize', () => { if (shown) fit(true); });
  let wide = null;
  function fit(live) {
    const s = shape(), k = s.join('x');
    if (k === wide) return;
    wide = k; Hall3D.shape(...s);
    box.classList.toggle('tall', portrait());
    if (live && Hall3D.ok) { Hall3D.show(); }
  }

  registerGame('hall', {
    show() {
      shown = true; last = null; prompt.hidden = true; fit(false);
      if (!Hall3D.show()) { fallback(); return; }
      Hall3D.shape(...shape());
      clearInterval(timer); timer = setInterval(tick, 100); tick();
    },
    hide() { shown = false; unlock(); held.clear(); sync(); drag = null; clearInterval(timer); Hall3D.hide(); },
    from: (id) => Hall3D.from(id),
  });
})();
