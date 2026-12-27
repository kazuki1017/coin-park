'use strict';

/*
 * 電光サーカス（7階 ゲームセンター）。昔のメダルゲームの、光が枠をまわる台。
 * 26の枠を光がまわり、止まった枠の絵を選んでいれば、その倍率で払う。絵ごとの枠の数と倍率の積は24。残り2つは、テントが閉まっている。
 */
const Denko = (() => {
  const MARK = [['玉', 2], ['輪', 4], ['星', 8], ['王冠', 12], ['ペンギン', 24]];
  const RING = [0, 1, 0, 2, 0, 1, 0, 3, 0, 1, 0, 4, 0, 5, 0, 1, 2, 0, 3, 0, 1, 0, 2, 0, 1, 5];      // 5: 閉まったテント
  const draw = (rnd = Math.random) => Math.floor(rnd() * RING.length);
  return { MARK, RING, draw };
})();

(() => {
  const { MARK, RING } = Denko, N = RING.length, KEY = 'coinpark.denko'; let V = null, pick = new Set(store.get(KEY, [0]).filter((i) => i >= 0 && i < 5)), run = null, at = 0, won = -1, last = 0; if (!pick.size) pick.add(0);
  const keys = MARK.map(([n, m], i) => { const e = Booth.btn('seg dk-key', ''); e.append(Booth.mk('i', 'dk-ic i' + i), Booth.mk('b', '', '×' + m)); e.setAttribute('aria-label', `${n} ${m}倍`); e.addEventListener('click', () => toggle(i)); return e; });
  const row = Booth.row('dk-row', '賭ける絵', ...keys);
  let b = null; b = Booth.open('denko', {
    lead: '絵を選んで回す。光が止まった絵が当たり。', w: 300, h: 262, bets: [10, 50, 100, 500], go: '回す', panel: [row], cost: () => b0().bet * pick.size, start,
    rules: ['絵を1つから5つまで選べます。賭け金は、選んだ絵の数だけかかります。', '光が枠を回り、止まった枠の絵を選んでいれば、1つ分の賭け金に倍率をかけて払います。', `枠は26。${MARK.map(([n, m], i) => `${n}が${RING.filter((v) => v === i).length}枠で${m}倍`).join('、')}。残り2枠は、テントが閉まっていて外れです。`, '光は、止まる前にゆっくりになります。最後に、もう1枠すべることもあります。'], build,
  });
  function b0() { return b || { bet: 10 }; }
  function toggle(i) { if (b.busy) return; if (pick.has(i)) { if (pick.size > 1) pick.delete(i); else { b.say('1つは選んでください'); return; } } else pick.add(i); store.set(KEY, [...pick]); Sfx.lamp(0.6); paintKeys(); b.refresh(); }
  function paintKeys() { keys.forEach((e, i) => { const on = pick.has(i); e.classList.toggle('active', on); e.setAttribute('aria-pressed', String(on)); }); }
  function start() {
    if (b.busy || !b.stake()) return; b.lock(true); keys.forEach((e) => { e.disabled = true; }); const to = Denko.draw(), slip = Math.random() < 0.34, steps = N * 2 + ((to - at + N) % N) + (((to - at + N) % N) < 8 ? N : 0);
    run = { to, left: steps, n: steps, t: 0.12, d: 0.12, slip, hold: 0 }; won = -1; last = 0; b.show(); b.say('光がまわる'); Sfx.lever(); Progress.event('denkoPlay');
  }
  // 1マス進む間隔。はじめは速くなり、終わりの12マスで、だんだん遅くなる
  const pace = (r) => { const l = r.left - (r.slip ? 1 : 0), go = r.n - r.left; return l > 12 ? Math.max(0.035, 0.13 - go * 0.012) : 0.05 + (13 - Math.max(1, l)) ** 2 * 0.0031; };
  function step(dt) {
    const r = run; if (!r) return; if (r.hold > 0) { r.hold -= dt; if (r.hold <= 0) settle(); return; }
    r.t -= dt; while (r.t <= 0 && r.left > 0) {
      at = (at + 1) % N; r.left--; const slow = r.left < 12; Sfx.chip('square', slow ? 520 + (12 - r.left) * 26 : 760, slow ? 500 : 720, slow ? 0.07 : 0.03, slow ? 0.05 : 0.028); if (V) V.hop();
      if (r.left === 9) { Thrill.on(1); b.say('どこに止まる'); } if (r.left === 3) Thrill.on(2);
      if (r.left === 1 && r.slip) r.t += 0.95; else if (!r.left) { r.hold = 0.9; Haptics.buzz(20); Sfx.clunk(0.5); } else r.t += pace(r);
    }
  }
  function settle() {
    const m = RING[at], hit = pick.has(m), k = hit ? MARK[m][1] : 0, one = b.cost / pick.size; run = null; won = hit ? at : -2; Thrill.off(); const got = b.pay(one * k); last = got;
    if (hit) { b.say(`${MARK[m][0]} ×${k}　${Booth.num(got)}枚`, got >= b.cost ? 'win' : ''); b.pop(`×${k}`, 0, 0.9, 1, k >= 8 ? 'hit' : 'big'); if (k >= 8) { Sfx.crowd(); if (V) V.cheer(k); } } else { b.say(m === 5 ? 'テントは、閉まっていた' : `${MARK[m][0]}。選んでいない絵だった`, 'lose'); }
    b.after(hit ? 1.5 : 0.8, () => { keys.forEach((e) => { e.disabled = false; }); b.lock(false); });
  }

  /* ───── 絵 ───── */
  const ICON = [
    (x) => { for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#f6ead0' : '#d8402a'; x.beginPath(); x.moveTo(50, 50); x.arc(50, 50, 32, (i / 6) * 6.283, ((i + 1) / 6) * 6.283); x.fill(); } x.fillStyle = '#e9b53a'; x.beginPath(); x.arc(50, 50, 8, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(38, 34, 9, 5, -0.7, 0, 7); x.fill(); },
    (x) => { x.lineWidth = 11; x.strokeStyle = '#e9902a'; x.beginPath(); x.ellipse(50, 52, 24, 31, 0, 0, 7); x.stroke(); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, X = 50 + Math.cos(a) * 26, Y = 52 + Math.sin(a) * 33; x.fillStyle = i % 2 ? '#d8402a' : '#ffd24a'; x.beginPath(); x.moveTo(X - 6, Y + 4); x.quadraticCurveTo(X - 6, Y - 8, X + 2, Y - 15); x.quadraticCurveTo(X + 9, Y - 4, X + 6, Y + 4); x.fill(); } },
    (x) => { x.fillStyle = '#ffd24a'; x.strokeStyle = '#a8641c'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 16 : 37; x.lineTo(50 + Math.cos(a) * r, 53 + Math.sin(a) * r); } x.closePath(); x.fill(); x.stroke(); },
    (x) => { x.fillStyle = '#e9b53a'; x.strokeStyle = '#7a4414'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); x.moveTo(18, 76); x.lineTo(13, 34); x.lineTo(33, 52); x.lineTo(50, 22); x.lineTo(67, 52); x.lineTo(87, 34); x.lineTo(82, 76); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#c8322a'; x.fillRect(20, 66, 60, 8); for (const [a, b, c] of [[13, 32, '#3f8fc4'], [50, 20, '#d8402a'], [87, 32, '#3f8fc4']]) { x.fillStyle = c; x.beginPath(); x.arc(a, b, 6, 0, 7); x.fill(); } },
    (x) => { x.fillStyle = '#26304a'; x.beginPath(); x.ellipse(50, 60, 28, 32, 0, 0, 7); x.fill(); x.beginPath(); x.arc(50, 38, 22, 0, 7); x.fill(); x.fillStyle = '#f6efdc'; x.beginPath(); x.ellipse(50, 66, 19, 23, 0, 0, 7); x.fill(); for (const s of [-1, 1]) { x.beginPath(); x.ellipse(50 + s * 9, 40, 9, 10, 0, 0, 7); x.fill(); } x.fillStyle = '#1a1a22'; for (const s of [-1, 1]) { x.beginPath(); x.arc(50 + s * 7, 39, 3.4, 0, 7); x.fill(); } x.fillStyle = '#e8862a'; x.beginPath(); x.moveTo(43, 46); x.lineTo(57, 46); x.lineTo(50, 54); x.fill(); x.fillStyle = '#c8322a'; x.fillRect(34, 4, 32, 14); x.fillRect(26, 16, 48, 5); x.fillStyle = '#e9b53a'; x.fillRect(34, 12, 32, 4); },
    (x) => { x.fillStyle = '#5a5668'; x.beginPath(); x.moveTo(50, 18); x.lineTo(86, 52); x.lineTo(80, 84); x.lineTo(20, 84); x.lineTo(14, 52); x.fill(); x.fillStyle = '#44404e'; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(50, 18); x.lineTo(24 + i * 22, 84); x.lineTo(32 + i * 22, 84); x.fill(); } x.strokeStyle = '#8a8698'; x.lineWidth = 4; x.beginPath(); x.moveTo(34, 60); x.lineTo(66, 80); x.moveTo(66, 60); x.lineTo(34, 80); x.stroke(); },
  ];
  ICON.slice(0, 5).forEach((f, i) => { const c = document.createElement('canvas'); c.width = c.height = 100; f(c.getContext('2d')); $('.dk-ic', keys[i]).append(c); });
  const cellTex = (i) => Stage.paint(200, 200, (x) => { x.scale(2, 2); const g = x.createRadialGradient(50, 48, 8, 50, 50, 70), c = [['#fff2cc', '#e8c884'], ['#d4ecdc', '#6fae98'], ['#cfe2f4', '#6a94c4'], ['#f6d4c4', '#d0745a'], ['#fff8e0', '#e8b83a'], ['#a8a4b4', '#5c586a']][i]; g.addColorStop(0, c[0]); g.addColorStop(1, c[1]); x.fillStyle = g; x.fillRect(0, 0, 100, 100); ICON[i](x); x.fillStyle = '#2a1a14'; if (i < 5) { x.font = `900 19px ${Type.pop}`; x.textAlign = 'right'; x.textBaseline = 'alphabetic'; x.lineWidth = 5; x.strokeStyle = '#fff6e0'; x.strokeText('×' + MARK[i][1], 96, 95); x.fillText('×' + MARK[i][1], 96, 95); } });
  // 枠のならび：左上から時計まわりに、横8・縦7
  const POS = (() => { const l = []; for (let i = 0; i < 8; i++) l.push([i, 0]); for (let j = 1; j < 7; j++) l.push([7, j]); for (let i = 6; i >= 0; i--) l.push([i, 6]); for (let j = 5; j > 0; j--) l.push([0, j]); return l.map(([i, j]) => [(i - 3.5) * 0.98, (3 - j) * 0.92]); })();

  function build() {
    const { scene, camera } = Craft.scene({ fov: 30, w: 300, h: 262, cam: [0, 0.05, 15.2], at: [0, 0.1, 0], r: 7, bg: 0x2a1c22, hemi: 0.7, k: 1.1, sun: [-5, 9, 11] }), q = Craft.seeded(4);
    Matsuri.back(scene, 34, 18, 0, -3, (x, w, h, r) => { for (let i = 0; i < 26; i++) Craft.cut(x, [[(i / 26) * w * 1.6 - w * 0.3, h], [w / 2 + (i - 13) * 6, -h * 0.35], [w / 2 + (i - 12) * 6, -h * 0.35], [((i + 1) / 26) * w * 1.6 - w * 0.3, h]], i % 2 ? '#5a2228' : '#7a4a2e', r, 4); });
    const P = Stage.bin(), G = Stage.bin(); P.add(Stage.slab(8.7, 7.4, 0.6, 0.34, 0.08), 0x8a2a22, 0, 0, -0.42).add(Stage.slab(5.7, 4.4, 0.3, 0.16, 0.04), 0x1f1a24, 0, 0, -0.16); for (const s of [-1, 1]) G.add(Stage.box(8.5, 0.09, 0.2), 0xd8a848, 0, s * 3.62, 0).add(Stage.box(0.09, 7.2, 0.2), 0xd8a848, s * 4.27, 0, 0).add(Stage.box(5.8, 0.07, 0.22), 0xd8a848, 0, s * 2.24, 0).add(Stage.box(0.07, 4.5, 0.22), 0xd8a848, s * 2.88, 0, 0);
    P.mesh(Stage.mat.plastic({ roughness: 0.3, envMapIntensity: 0.8 }), scene); G.mesh(Stage.mat.metal({ roughness: 0.25 }), scene);
    // 看板（枠の上）と、まんなかの舞台
    const tent = Stage.plane(5.5, 4.2, new THREE.MeshStandardMaterial({ map: Stage.paint(1100, 840, (x, w, h) => { const r = Craft.seeded(9); x.fillStyle = '#241c30'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = i % 5 ? 'rgba(255,236,190,.5)' : '#ffe8b0'; x.beginPath(); x.arc(r() * w, r() * h * 0.5, 1 + r() * 2.4, 0, 7); x.fill(); } for (let i = 0; i < 12; i++) { const a = 40 + (i / 12) * (w - 80), c = a + (w - 80) / 12; Craft.cut(x, [[w / 2 + (i - 6) * 9, 96], [w / 2 + (i - 5) * 9, 96], [c, 330], [a, 330]], i % 2 ? '#f0e2c0' : '#c8382a', r, 3); Craft.cut(x, [[a, 330], [c, 330], [c - 14, h], [a + 14, h]], i > 3 && i < 8 ? '#1a1420' : i % 2 ? '#d8c8a4' : '#a02c22', r, 3); x.fillStyle = i % 2 ? '#c8382a' : '#f0e2c0'; x.beginPath(); x.arc((a + c) / 2, 332, (c - a) / 2, 0, Math.PI); x.fill(); } Craft.kanban(x, '電光サーカス', w / 2, 236, 104, '#fff2c8', '#7a1a16', r); x.fillStyle = '#e8b83a'; x.beginPath(); x.moveTo(w / 2, 14); x.lineTo(w / 2 + 70, 36); x.lineTo(w / 2, 60); x.fill(); x.fillRect(w / 2 - 4, 12, 7, 88); Craft.tooth(x, w, h, r); }), roughness: 0.9, envMapIntensity: 0.3, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }), scene, 0, 0, 0.02);
    const boss = Matsuri.pen(scene, { body: 0x26304a }, 0.62, 0, -2.06, 0.62, 0, [['happi', 0xb8321f], ['hat'], ['bow', 0xe0a93a]]), bl = Matsuri.pen(scene, { body: 0x5a4a44, color: 0xe0a93a }, 0.4, -1.75, -2.06, 0.6, 0.3), br = Matsuri.pen(scene, { body: 0x2f5f5a }, 0.4, 1.75, -2.06, 0.6, -0.3); for (const s of [-1, 1]) { const o = Stage.ball(0.3, 24, 16), g = Stage.bin(); g.add(o, s < 0 ? 0xd8402a : 0x3f8fc4, 0, 0, 0).mesh(Craft.mat('paint'), scene).position.set(s * 1.05, -1.78, 0.75); }
    const T = [0, 1, 2, 3, 4, 5].map(cellTex), cell = RING.map((k, i) => { const m = new THREE.MeshBasicMaterial({ map: T[k], toneMapped: false, fog: false }), p = Stage.plane(0.86, 0.8, m, scene, POS[i][0], POS[i][1], -0.06); p.receiveShadow = false; return { m, v: 0.4, k }; });
    const ds = Stage.bulbs(scene, Stage.frameSpots(8.62, 7.32, 0.02, 0.5), 0.085), coins = Stage.medalShower(scene, 0.17, 90, -4.4, 20), frame = new THREE.Mesh(Retro.ring(0.98, 0.92, 0.84, 0.78, 0.08, 0.1, 0.02), new THREE.MeshBasicMaterial({ color: 0xfff0b0, toneMapped: false, fog: false })); scene.add(frame);
    V = { hop() { V.k = 1; }, cheer(k) { coins.emit(k * 5, [0, 4.6, 1.4], { spread: [6, 0.4, 0.5], up: 3, out: 2, life: 2 }); }, k: 0 }; paintKeys();
    return { scene, camera, glow: 0.5, vig: 0.2, update(dt, t) {
      step(dt); const slow = run && run.left < 10, res = won !== -1 && !run, hold = run && run.hold > 0;
      cell.forEach((c, i) => { const on = i === at && (run || res), pk = pick.has(c.k); let v = on ? (hold ? 1.25 + Math.sin(t * 22) * 0.2 : 1.35) : slow || hold ? 0.2 : run ? 0.34 : pk ? 0.72 + Math.sin(t * 3 - i * 0.24) * 0.1 : 0.3; if (res && won === at && c.k === RING[at] && b.busy) v = Math.floor(t * 8) % 2 ? 1.5 : 0.5; if (!run && !b.busy && i === at) v = 0.8; c.v += (v - c.v) * Math.min(1, dt * (v > c.v ? 60 : 9)); c.m.color.setScalar(c.v ** 1.6); });
      V.k = Math.max(0, V.k - dt * 6); frame.visible = !!run || b.busy; frame.position.set(POS[at][0], POS[at][1], 0.02); frame.scale.setScalar(1 + V.k * 0.08 + (hold ? Math.abs(Math.sin(t * 9)) * 0.06 : 0)); frame.material.color.setRGB(1.3, res && won === -2 ? 0.4 : 1.1, res && won === -2 ? 0.3 : 0.5);
      if (ds) { ds.mode = run ? 'run' : res && won >= 0 && b.busy ? 'win' : 'idle'; ds.tick(dt, t); }
      const j = res && won >= 0 && b.busy; for (const [p, o] of [[boss, 0], [bl, 1], [br, 2]]) { p.pose(j ? 'win' : 'idle', t + o, dt); p.root.rotation.y = (o ? (o > 1 ? -0.3 : 0.3) : 0) + (run ? Math.atan2(POS[at][0], 6) * 0.9 : 0); } coins.tick(dt); camera.position.z = 15.2 - (slow || hold ? Math.min(0.9, (V.z = (V.z || 0) + dt * 0.7)) : (V.z = 0));
    } };
  }
  paintKeys(); b.refresh(); Object.assign(Games.denko, { b, run: () => run, at: () => at, pick: () => pick });
})();
