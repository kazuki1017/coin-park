'use strict';

/*
 * フロアの操作：歩く（キー・画面のスティック・床を押す）、見回す（スワイプ・マウス）、台を選ぶ、案内図。
 * 3Dが使えないときは、フロアを出さず、これまでの看板のボタンで選ぶ。
 */
(() => {
  const box = $('#hallBox'), prompt = $('#hallGo'), map = $('#hallMap');
  const mctx = setupCanvas(map, 132, 104);
  const portrait = () => window.innerWidth < 620;
  const full = () => document.body.classList.contains('full') && box.clientHeight > 0;
  const shape = () => (full() ? [box.clientWidth, box.clientHeight] : portrait() ? [360, 450] : [960, 540]);
  let shown = false, timer = 0, last = null, amb = 0;

  Hall3D.init({ w: shape()[0], h: shape()[1], enter: (id, high) => { if (window.App && App.current === 'hall') { App.select(id); if (high && App.current === id) { Booth.high = id; Games[id].hide(); Games[id].show(); } } }, talk: (n) => talkTo(n), leave: () => Talk.close(), door: go });

  /* ───── 別のフロアへ。VIPルームは、持ち金が足りないと、用心棒に止められる ───── */
  const fade = Booth.mk('div', 'hall-fade'); box.append(fade);
  function go(s) {
    if (!shown) return;
    if (s.door === 'vip' && !Booth.vip.ok()) { Hall3D.stay(s.id); Sfx.thud(0.6, 0.6); talkTo(null, 'vip', `ごめんね。この先は、${Booth.vip.need.toLocaleString('ja-JP')}枚もってる人だけなんだ。きみは、いま${Wallet.get().toLocaleString('ja-JP')}枚だね。`); return; }
    fade.classList.add('on'); Sfx.gate(); held.clear(); drop();
    setTimeout(() => {
      if (!shown) { fade.classList.remove('on'); return; }
      last = who = null; prompt.hidden = talkBtn.hidden = true; hideTip(); Hall3D.travel(s.door, s.at); place(); setTimeout(() => fade.classList.remove('on'), 60);
      if (s.door === 'vip') { Progress.event('vipIn'); Sfx.gold(); }
    }, Stage.calm ? 0 : 280);
  }
  const place = () => { $('#floorName').textContent = Hall3D.area.name; };

  /* ───── ペンギンと話す ───── */
  let who = null;                                              // 目の前の、話せる相手 { n: お客 } / { id: 台にいるペンギン }
  const talkBtn = $('#hallTalk'), nameOf = (w) => (w.n ? Talk.guest(w.n.i) : Talk.staff(w.id)).name;
  function talkTo(n, id, first) {
    if (!shown || Talk.on || !Hall3D.ok) return; unlock(); held.clear(); drop(); Hall3D.talkTo(n, id); prompt.hidden = talkBtn.hidden = true;
    Talk.open(n ? Talk.guest(n.i).id : id, { play: n ? n.s.name : '', going: !!n && n.path.length > 0, mood: Hall3D.mood, first, go: (g) => Hall3D.goTo(g), end: () => { Hall3D.endTalk(); last = who = null; } });
  }
  const chatHere = () => { if (who) talkTo(who.n, who.id); };
  talkBtn.addEventListener('click', () => { if (swiped) { swiped = false; return; } chatHere(); });

  /* ───── 見回す・押す ─────
   * 指：スティックのほかは、どこからでもスワイプで見回す（右へなぞると右を向く）。押すと、そこへ歩く。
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
    if (e.target.closest('.hall-pad, .hall-say') || drag) return;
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
    if (Talk.on) { if (!d.far) Talk.next(); return; }          // 話しているあいだに画面を押したら、言葉を最後まで出す
    if (locked()) {
      const r = box.getBoundingClientRect();
      if (Hall3D.ok && !Hall3D.tap({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })) { const s = Hall3D.facing(); if (s) Hall3D.enter(s.id); }
    } else if (d.far || d.onButton) return;
    else if (d.mouse && box.requestPointerLock) lock({ clientX: e.clientX, clientY: e.clientY });
    else walkTo(e);
  });
  /* 指でなぞったり長押ししたりしても、文字の選択・コピーの吹き出し・拡大鏡を出さない（「遊ぶ」は、押したことが伝わるよう残す） */
  box.addEventListener('touchstart', (e) => { if (e.cancelable && !e.target.closest('#hallGo, #hallTalk, .hall-say')) e.preventDefault(); }, { passive: false });
  box.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  box.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => { if (shown && !(e.target instanceof Element && e.target.closest('input, textarea'))) e.preventDefault(); });
  box.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) drag = null; });

  /* ───── キー ───── */
  const K = Hall3D.key, held = new Set(), stick = { id: null, x: 0, y: 0, k: 0 };
  const MAP = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', d: 'r', arrowleft: 'tl', arrowright: 'tr', q: 'tl' };
  const sync = () => { const h = (k) => (held.has(k) ? 1 : 0); K.f = h('f') - h('b'); K.s = h('r') - h('l'); K.t = h('tl') - h('tr'); K.tilt = 0; if (stick.k) { K.f = -stick.y; K.s = stick.x; K.tilt = stick.k; } };
  const typing = (e) => e.target instanceof Element && e.target.closest('input, textarea, select, .modal');
  window.addEventListener('keydown', (e) => {
    if (!shown || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    const k = e.key.toLowerCase();
    K.run = e.shiftKey;
    if (Talk.on) { if (k === 'escape') { e.preventDefault(); Talk.close(); return; } if (/^[1-3]$/.test(k)) { e.preventDefault(); Talk.answer(k - 1); return; } if ((k === 'e' || k === ' ' || k === 't') && !e.repeat) { e.preventDefault(); Talk.next(); return; } if (k === 'enter') return; if (MAP[k]) Talk.close(); }
    if (MAP[k]) { e.preventDefault(); held.add(MAP[k]); sync(); return; }
    if (k === 't' && !e.repeat && who) { e.preventDefault(); chatHere(); return; }
    if ((k === 'e' || k === 'enter') && !e.repeat && !(k === 'enter' && e.target.closest && e.target.closest('button'))) { const s = Hall3D.facing(); if (s) { e.preventDefault(); Hall3D.enter(s.id); } else if (who) { e.preventDefault(); chatHere(); } }
  });
  window.addEventListener('keyup', (e) => { K.run = e.shiftKey; const k = MAP[e.key.toLowerCase()]; if (k) { held.delete(k); sync(); } });
  window.addEventListener('blur', () => { held.clear(); drop(); });
  /* ───── スティック ─────
   * 倒した向きへ、倒した分だけの速さで歩く。左右は、向きを変えずに横へ歩く（向きは、もう片方の指でなぞって変える）。
   * 押した所が中心になるので、だいたいの場所に親指を置けばよい。 */
  const pad = $('#hallPad'), base = pad.firstElementChild, knob = base.firstElementChild, REACH = 40, DEAD = 0.14;
  const lean = () => {
    base.style.transform = stick.id === null ? '' : `translate(${stick.ox}px, ${stick.oy}px)`;
    knob.style.transform = stick.id === null ? '' : `translate(${stick.x * REACH}px, ${stick.y * REACH}px)`;
  };
  function drop() { stick.id = null; stick.x = stick.y = stick.k = 0; pad.classList.remove('on'); lean(); sync(); }
  function tilt(e) {
    if (e.pointerId !== stick.id) return;
    let x = (e.clientX - stick.hx - stick.ox) / REACH, y = (e.clientY - stick.hy - stick.oy) / REACH;
    const L = Math.hypot(x, y);
    if (L > 1) { x /= L; y /= L; }
    stick.x = x; stick.y = y; stick.k = Math.max(0, (Math.min(1, L) - DEAD) / (1 - DEAD));      // 中心の近くは、あそび
    lean(); sync();
  }
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (stick.id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const r = pad.getBoundingClientRect(), cl = (v) => Math.max(-20, Math.min(20, v));
    stick.id = e.pointerId; stick.hx = r.left + r.width / 2; stick.hy = r.top + r.height / 2;
    stick.ox = cl(e.clientX - stick.hx); stick.oy = cl(e.clientY - stick.hy);
    pad.classList.add('on');
    try { pad.setPointerCapture(e.pointerId); } catch { /* 取れなくても動く */ }
    tilt(e);
  });
  pad.addEventListener('pointermove', tilt);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, (e) => { if (e.pointerId === stick.id) drop(); });
  prompt.addEventListener('click', () => { if (swiped) { swiped = false; return; } if (last) Hall3D.enter(last.id); });

  /* ───── 案内図 ───── */
  function drawMap() {
    const c = mctx, m = Hall3D.me, A = Hall3D.area, w0 = A.x1 - A.x0, d0 = A.z1 - A.z0, S = Math.min(124 / w0, 96 / d0), X = (v) => 66 + (v - (A.x0 + A.x1) / 2) * S, Z = (v) => 52 + (v - (A.z0 + A.z1) / 2) * S;
    c.clearRect(0, 0, 132, 104);
    c.fillStyle = 'rgba(18,10,6,.82)'; c.fillRect(0, 0, 132, 104);
    c.strokeStyle = '#c79a45'; c.lineWidth = 1.5; c.strokeRect(X(A.x0), Z(A.z0), w0 * S, d0 * S);
    for (const s of Hall3D.SPOTS) {
      const t = Math.abs(Math.sin(s.ry)) > 0.5, w = (t ? s.d : s.w) * S, d = (t ? s.w : s.d) * S;
      c.fillStyle = last && last.id === s.id ? '#ffd46a' : s.door ? '#4fb3a4' : '#a5442c'; c.fillRect(X(s.x) - w / 2, Z(s.z) - d / 2, w, d);
    }
    c.fillStyle = '#7fb8c8'; for (const g of Hall3D.guests) { c.beginPath(); c.arc(X(g.x), Z(g.z), 2, 0, 7); c.fill(); }
    c.save(); c.translate(X(m.x), Z(m.z)); c.rotate(-m.yaw); c.fillStyle = '#fff6dc'; c.beginPath(); c.moveTo(0, -6); c.lineTo(4, 4.5); c.lineTo(0, 2.4); c.lineTo(-4, 4.5); c.fill(); c.restore();
  }

  /* ───── はじめの案内（数回だけ。歩き出すか、少したつと消える） ───── */
  const tip = $('#hallTip'); let tipT = 0, tipAt = null;
  const hideTip = () => { clearTimeout(tipT); tip.hidden = true; tipAt = null; };
  function showTip() {
    const n = store.get('coinpark.halltip', 0);
    if (!Hall3D.ok || !(n < 3)) return;
    store.set('coinpark.halltip', n + 1); tip.hidden = false; tipAt = [Hall3D.me.x, Hall3D.me.z]; tipT = setTimeout(hideTip, 9000);
  }

  /* ───── 目の前の台の案内と、近くの台の音 ───── */
  function tick() {
    if (!Hall3D.ok) { fallback(); return; }
    if (tipAt && (Talk.on || Math.hypot(Hall3D.me.x - tipAt[0], Hall3D.me.z - tipAt[1]) > 1.5)) hideTip();
    if (Talk.on) { drawMap(); return; }
    const s = Hall3D.facing(), n = Hall3D.guestNear(), w = n ? { n } : s && Talk.staff(s.id) ? { id: s.id } : null;
    if (!w !== !who || (w && (w.n !== who.n || w.id !== who.id))) { talkBtn.hidden = !w; if (w) $('#hallWho').textContent = nameOf(w); }
    who = w; talkBtn.classList.toggle('up', !!s);
    if (s !== last) { last = s; prompt.hidden = !s; if (s) { $('#hallName').textContent = s.name; $('#hallVerb').textContent = s.verb || '遊ぶ'; Sfx.ball(); } }
    drawMap();
    if (++amb % 9 === 0) {
      const m = Hall3D.me, vol = (id) => { const p = Hall3D.SPOTS.find((q) => q.id === id || q.like === id); return !p ? 0 : Math.max(0, 1 - Math.hypot(p.x - m.x, p.z - m.z) / 7); };
      const a = vol('pusher'), b = vol('slot'), c = vol('bingo'), d = Hall3D.area.id;
      if (d === 'under' && Math.random() < 0.1) Sfx.wood(0.12, 0.6 + Math.random() * 0.5); else if (d === 'vip' && Math.random() < 0.16) Sfx.clink(0.1, 1.2, 0, true); else if (d === 'ennichi') hayashi();
      if (a > 0.1 && Math.random() < 0.7) Sfx.clink(a * 0.16, 0.9 + Math.random() * 0.5, Math.random() * 0.4, true);
      if (b > 0.25 && Math.random() < 0.12) Sfx.lamp(0.35);
      if (c > 0.25 && Math.random() < 0.3) Sfx.ball();
    }
  }
  // 縁日：遠くのおはやし。ときどき、ひとふし
  let haya = 0;
  function hayashi() { const n = haya++ % 14, k = [[880, 0.4], 0, [1046.5, 0.25], [1174.7, 0.25], [1318.5, 0.6], 0, [1174.7, 0.3], [1046.5, 0.3], [880, 0.7]][n]; if (n % 2 === 0) Sfx.don(0.12); else if (n % 4 === 1) Sfx.ka(0.09); if (k) Sfx.fue(k[0], k[1], 0.12); }
  function fallback() {
    if (!shown) return;
    document.body.classList.add('no-hall'); Decor.hang();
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
      shown = true; Booth.high = ''; last = who = null; prompt.hidden = talkBtn.hidden = true; fit(false);
      if (!Hall3D.show()) { fallback(); return; }
      Hall3D.shape(...shape()); place();
      clearInterval(timer); timer = setInterval(tick, 100); tick(); showTip();
    },
    hide() { shown = false; hideTip(); Talk.close(); unlock(); held.clear(); drop(); drag = null; clearInterval(timer); Hall3D.hide(); },
    from: (id) => Hall3D.from(id),
    // 一覧の「行き先」から、そのフロアへ
    visit(id) { const s = { hall: { door: 'hall', at: 'deguchi' }, ennichi: { door: 'ennichi', at: 'modoru' }, under: { door: 'under', at: 'up' } }[id]; if (s) go(s); },
  });
})();
