'use strict';

/*
 * 観覧車くじ（屋上遊園地）。8つのゴンドラのうち、のりばに止まる色を当てる。
 * 止まるゴンドラは、8つとも同じ確率。先に決めて、そこへ止まるように回す。
 */
const Kanran = (() => {
  const RING = [0, 1, 0, 1, 0, 2, 0, 1], NAME = ['赤', '青', '金'], MULT = [1.9, 2.5, 7.6], COLOR = [0xc4422a, 0x35689a, 0xe6ac34], N = RING.length;
  const count = (c) => RING.filter((v) => v === c).length, rtp = MULT.map((m, c) => (m * count(c)) / N), draw = (rnd = Math.random) => Math.floor(rnd() * N);
  // 観覧車の模型（半径 2.55）。まんなかが原点。root をのばすと、大きさが変わる
  function toy(parent, s = 1) {
    const { TAU } = Stage, { mat } = Craft, R = 2.55, root = new THREE.Group(), w = new THREE.Group(), T = Stage.bin(), B = Stage.bin(); root.scale.setScalar(s); root.add(w); parent.add(root);
    for (const e of [-0.36, 0.36]) { T.add(new THREE.TorusGeometry(R, 0.06, 8, 64), 0xf0e6cc, 0, 0, e); T.add(new THREE.TorusGeometry(R * 0.5, 0.035, 6, 48), 0xc4422a, 0, 0, e); for (let i = 0; i < N; i++) { const a = (i / N) * TAU; T.add(Stage.cyl(0.035, R, 8), i % 2 ? 0xc4422a : 0xf0e6cc, (Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, e, 0, 0, a + Math.PI / 2); } }
    T.add(Stage.cyl(0.3, 0.95, 24), 0xe0a93a, 0, 0, 0, Math.PI / 2); T.mesh(mat('paint'), w); for (const e of [-0.6, 0.6]) for (const k of [-1, 1]) B.add(Stage.cyl(0.09, 3.7, 10), 0x3f7a8a, k * 0.72, -1.72, e, 0, 0, k * 0.4); B.mesh(mat('paint'), root);
    const gon = RING.map((c) => { const p = new THREE.Group(), b = Stage.bin(); b.add(Stage.cyl(0.42, 0.4, 20, 0.34), COLOR[c], 0, -0.62, 0); b.add(Stage.cyl(0.44, 0.05, 20), 0xf0e6cc, 0, -0.42, 0); b.add(new THREE.ConeGeometry(0.5, 0.26, 20), COLOR[c], 0, 0.06, 0); for (let k = 0; k < 4; k++) b.add(Stage.cyl(0.02, 0.44, 6), 0xf0e6cc, Math.cos(k * 1.571 + 0.78) * 0.37, -0.2, Math.sin(k * 1.571 + 0.78) * 0.37); const m = mat('paint').clone(); m.emissive = Stage.lin(0xffffff); m.emissiveIntensity = 0; b.mesh(m, p); p.userData.m = m; root.add(p); return p; });
    const V = { root, gon, turn(a, t = 0) { w.rotation.z = a; gon.forEach((p, i) => { const b = a + (i / N) * TAU; p.position.set(Math.cos(b) * R, Math.sin(b) * R, 0); p.rotation.z = Math.sin(t * 2.2 + i) * 0.05; }); } }; V.turn(0); return V;
  }
  return { RING, NAME, MULT, COLOR, N, count, rtp, draw, toy };
})();

(() => {
  const { TAU } = Stage, { num } = Booth, N = Kanran.N, UNIT = TAU / N, S = { ph: 'idle', pick: 0, to: 0, a: -Math.PI / 2, t: 0, from: 0, goal: 0, T: 7, slip: false, seen: 0 }; let V = null;
  const pads = Matsuri.pads(Kanran.NAME.map((n, i) => [`${n}\n×${Kanran.MULT[i]}`, ['red', 'blue', 'gold'][i]]), press);
  const b = Booth.open('kanran', {
    lead: 'のりばに止まるゴンドラの色を当てる。', w: 400, h: 310, bets: [10, 50, 100, 500], go: '回す', start() { press(S.pick); }, space: false, keys: [pads], build,
    rules: ['赤・青・金のどれかを押すと、観覧車が回ります（←↓→キーでも）。', `ゴンドラは8つ。${Kanran.NAME.map((n, c) => `${n}が${Kanran.count(c)}つで×${Kanran.MULT[c]}`).join('、')}です。`, 'どのゴンドラが止まるかは、8つとも同じ確率です。', `長く遊ぶと、入れた分の約95%が戻る台です。`],
  });
  const open = (on) => { b.go.hidden = !(S.ph === 'idle' && b.go.classList.contains('gift')); pads.hidden = !b.go.hidden; for (const e of pads.el) e.disabled = !on || Wallet.get() < b.bet; };
  Wallet.onChange(() => { if (S.ph === 'idle') open(true); });
  function press(c) {
    if (S.ph !== 'idle' || b.busy || !b.stake()) return; b.lock(true); S.ph = 'spin'; S.pick = c; S.to = Kanran.draw(); S.slip = Math.random() < 0.27; S.t = 0; S.T = 6.2 + Math.random() * 0.9; S.from = S.a; open(false); pads.el.forEach((e, i) => e.classList.toggle('picked', i === c));
    const end = -Math.PI / 2 - S.to * UNIT; S.goal = end - TAU * 3; while (S.goal > S.from - TAU * 3) S.goal -= TAU; S.stop = S.slip ? S.goal + UNIT : S.goal; S.seen = Math.floor(S.a / UNIT); b.say(`${Kanran.NAME[c]}に${num(b.cost)}枚`); Sfx.lever(); Haptics.buzz(14); V.go(c);
  }
  // 回りはじめは速く、だんだんゆっくり。最後の1つは、息をのむくらい遅い
  function step(dt) {
    if (S.ph === 'spin') {
      S.t += dt; const u = Math.min(1, S.t / S.T), e = 1 - Math.pow(1 - u, 3.3); S.a = S.from + (S.stop - S.from) * e; const k = Math.floor(S.a / UNIT - 0.02), left = (S.a - S.goal) / UNIT;
      if (k !== S.seen) { S.seen = k; Sfx.wood(0.34, left < 4 ? 0.7 : 1.15); if (left < 5) Haptics.buzz(8); } if (left < 6 && Thrill.level < 1) Thrill.on(1); if (left < 2.2 && Thrill.level < 2) Thrill.on(2);
      if (u >= 1) { S.t = 0; if (S.slip) { S.ph = 'hold'; b.say('止まった……？'); Sfx.gate(); } else { S.ph = 'wait'; } }
    } else if (S.ph === 'hold') { S.t += dt; if (S.t > 0.75) { S.ph = 'slip'; S.t = 0; b.say('もう1つ、動く'); Sfx.thud(0.8, 0.6); Haptics.buzz([20, 30, 20]); } }
    else if (S.ph === 'slip') { S.t += dt; const u = Math.min(1, S.t / 1.5); S.a = S.stop + (S.goal - S.stop) * Stage.ease.inOut(u); if (u >= 1) { S.ph = 'wait'; S.t = 0; } }
    else if (S.ph === 'wait') { S.t += dt; if (S.t > 0.55) settle(); }
  }
  function settle() {
    S.ph = 'show'; S.a = -Math.PI / 2 - S.to * UNIT; const c = Kanran.RING[S.to], win = c === S.pick; Thrill.off(); Sfx.reelStop(); Haptics.buzz(24); V.stop(S.to, win);
    b.after(0.45, () => { const got = b.pay(win ? b.cost * Kanran.MULT[c] : 0); b.say(win ? `${Kanran.NAME[c]}！　${num(got)}枚` : `止まったのは、${Kanran.NAME[c]}`, win ? 'win' : 'lose'); if (win) { b.pop(`×${Kanran.MULT[c]}`, 0, 3.0, 2, 'big'); V.coins(c === 2 ? 60 : 20); if (c === 2) Sfx.crowd(); } });
    b.after(2.1, () => { S.ph = 'idle'; b.lock(false); V.rest(); open(true); pads.el.forEach((e) => e.classList.remove('picked')); });
  }
  ['ArrowLeft', 'ArrowDown', 'ArrowRight'].forEach((k, i) => b.key(k, () => press(i))); b.key('Space', () => press(S.pick));

  function build() {
    const { box, cyl } = Stage, { mat, wash, seeded } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 4.0, 15.4], at: [0, 3.35, 0], warm: 0.3, bg: 0x9cc9d0, sun: [6, 13, 9], hemi: 1.05 });
    Matsuri.back(scene, 36, 18, 6.2, -10, (x, w, h, q) => { Floors3D.sora(x, w, h, q, 0.72); Floors3D.machi(x, w, h, q, 0.72); wash(x, 0, h * 0.72, w, h * 0.28, ['#c4b48f', '#cdbf9c', '#b9a985'], q, 40); }, 19);
    const F = Stage.bin(); for (let i = -7; i <= 7; i++) F.add(cyl(0.05, 1.5, 8), 0x3f7a68, i * 1.5, 0.75, -4); for (const y of [0.4, 0.95, 1.46]) F.add(cyl(0.035, 22, 6), 0x4a8a74, 0, y, -4, 0, 0, Math.PI / 2); F.add(box(26, 0.2, 14), 0xc4b48f, 0, -0.1, 0); F.mesh(mat('paint'), scene);
    // のりば。まんなかの矢印の所に止まったゴンドラが、当たり
    const D = Stage.bin(); D.add(box(3.4, 0.36, 2.2), 0xf0e6cc, 0, 0.18, 0.5); D.add(box(3.5, 0.1, 2.3), 0xc4422a, 0, 0.36, 0.5); for (const s of [-1, 1]) { D.add(cyl(0.06, 1.0, 10), 0xe0a93a, s * 0.95, 0.85, 1.3); D.add(Stage.ball(0.11, 14, 10), 0xe0a93a, s * 0.95, 1.38, 1.3); } D.mesh(mat('paint'), scene);
    const ar = Stage.bin().add(new THREE.ConeGeometry(0.24, 0.42, 4), 0xc4422a, 0, 0, 0, 0, 0.785, 0).mesh(mat('paint'), scene); const pl = Stage.plane(1.6, 0.5, new THREE.MeshStandardMaterial({ map: Matsuri.board('のりば', 460, 144, ['#f0e6cc', '#e7dcbf'], '#a83a26', 108), roughness: 1 }), scene, 0, 0.13, 1.66); pl.receiveShadow = false;
    const W = Kanran.toy(scene, 1.02); W.root.position.set(0, 4.35, 0.1); W.turn(S.a);
    const P = Matsuri.pen(scene, { body: 0x3a4a5e }, 0.8, -3.6, 0, 1.4, 0.5, [['happi', 0x3f8a7a], 'mugi']), Q = Matsuri.pen(scene, { body: 0x5a4a44, color: 0xe0a93a }, 0.6, 3.7, 0, 1.5, -0.45); const M = [0, 1, 2].map((c) => { const p = Stage.plane(0.95, 0.95, new THREE.MeshStandardMaterial({ map: Stage.paint(200, 200, (x) => { const q = seeded(c + 2), bg = ['#c4422a', '#35689a', '#e6ac34'][c]; x.fillStyle = bg; x.beginPath(); x.arc(100, 100, 96, 0, 7); x.fill(); Craft.kanban(x, Kanran.NAME[c], 100, 104, 128, '#fbf1d8', bg, q); Craft.tooth(x, 200, 200, q); }), transparent: true, roughness: 1 }), scene, 3.05, 2.5, 1.7); p.visible = false; p.receiveShadow = false; return p; });
    const coins = Stage.medalShower(scene, 0.2, 80, 0.4, 24); let look = 'idle', lit = -1, blink = 0, up = 0;
    V = { go(c) { look = 'watch'; lit = -1; M.forEach((m, i) => { m.visible = i === c; }); }, stop(i, win) { lit = i; blink = 1.8; look = win ? 'win' : 'lose'; }, rest() { look = 'idle'; lit = -1; M.forEach((m) => { m.visible = false; }); }, coins(n) { coins.emit(n, [0, 7.4, 1.4], { spread: [4, 0.3, 0.5], up: 4, out: 2, life: 2 }); } };
    return { scene, camera, exposure: 1.02, update(dt, t) { step(dt); if (S.ph === 'idle') S.a -= dt * 0.12; up += dt; W.turn(S.a, t); blink = Math.max(0, blink - dt); W.gon.forEach((g, i) => { const on = i === lit; g.userData.m.emissiveIntensity = on && (!blink || Math.floor(blink * 8) % 2) ? 0.4 : 0; g.scale.setScalar(on ? 1.12 : 1); }); ar.position.set(0, 0.62 + Math.sin(t * 4) * 0.05, 1.55); P.pose(look === 'lose' ? 'idle' : look, t, dt); Q.pose(look, t, dt); M.forEach((m) => { m.position.y = 2.35 + Math.sin(t * 2.4) * 0.05; }); coins.tick(dt); } };
  }
  open(true); Object.assign(Games.kanran, { S, press });
})();
