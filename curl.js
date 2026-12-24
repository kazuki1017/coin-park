'use strict';

/*
 * やかんカーリング：凍った池で、やかんを滑らせて、的のまん中に近づける。1つずつ採点して片づけ、5つの合計を競う。
 */
const Yakan = (() => {
  const D = 17, R = 2.6, RAD = 0.46, HALF = 3.1, N = 5, MU = 1.75, SWING = 0.17, AT = 2.6, UP = 1.25;      // D: 的までの距離 / R: 的の半径 / HALF: 池の幅の半分 / AT: 向きがひと回りする秒数 / UP: 力がたまりきる秒数
  const reach = (p) => 9.5 + 15 * p, JUST = (D - 9.5) / 15;                                                  // 力（0〜1）と、届く距離
  const angle = (t) => Math.sin((t / AT) * Math.PI * 2) * SWING, power = (t) => { const k = (t / UP) % 2; return k < 1 ? k : 2 - k; };
  const make = () => ({ s: [], ev: [] });
  function shoot(r, ang, p) { const v = Math.sqrt(2 * MU * reach(p)); r.s.push({ x: 0, y: 0, vx: Math.sin(ang) * v, vy: Math.cos(ang) * v, on: true, i: r.s.length, a: 0 }); }
  const moving = (r) => r.s.some((s) => s.on && (s.vx || s.vy));
  function step(r, dt) {
    for (const s of r.s) if (s.on && (s.vx || s.vy)) {
      const v = Math.hypot(s.vx, s.vy), n = Math.max(0, v - MU * dt); s.vx *= n / v; s.vy *= n / v; s.x += s.vx * dt; s.y += s.vy * dt; s.a += dt * (0.5 + n * 0.12);
      if (Math.abs(s.x) > HALF - RAD) { s.x = Math.sign(s.x) * (HALF - RAD); s.vx *= -0.45; r.ev.push(['wall', v]); }
      if (s.y > D + 6.4) { s.on = false; s.vx = s.vy = 0; r.ev.push(['out', s]); }
    }
    for (let i = 0; i < r.s.length; i++) for (let j = i + 1; j < r.s.length; j++) {
      const a = r.s[i], b = r.s[j]; if (!a.on || !b.on) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= RAD * 2 || !d) continue;
      const nx = dx / d, ny = dy / d, o = RAD * 2 - d; a.x -= nx * o / 2; a.y -= ny * o / 2; b.x += nx * o / 2; b.y += ny * o / 2;
      const k = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (k <= 0) continue; const q = k * 0.93; a.vx -= q * nx; a.vy -= q * ny; b.vx += q * nx; b.vy += q * ny; r.ev.push(['hit', k]);
    }
  }
  const point = (s) => { if (!s.on) return 0; const d = Math.hypot(s.x, s.y - D); return d < R ? Math.max(1, Math.round(100 * (1 - d / R))) : 0; };
  // 止まったやかんを採点して、片づける
  function take(r) { const s = r.s[r.s.length - 1], p = point(s); s.on = false; s.p = p; return p; }
  const total = (r) => r.s.reduce((n, s) => n + (s.p || 0), 0);
  function sim(sd, rnd = Math.random) {
    const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283), r = make();
    for (let i = 0; i < N; i++) { shoot(r, angle(g() * sd), Math.max(0, Math.min(1, power(JUST * UP + g() * sd)))); let n = 0; while (moving(r) && n++ < 3000) step(r, 1 / 90); take(r); }
    return total(r);
  }
  return { D, R, RAD, HALF, N, JUST, angle, power, reach, make, shoot, moving, step, point, take, total, sim };
})();

/* ───── 台 ───── */
(() => {
  const { D, R, RAD, HALF, N, JUST } = Yakan;
  const S = { st: 'aim', t: 0, ang: 0, p: 0, wait: 0, slow: 0 };          // st: aim 向き / pow 力 / run 滑っている / stop 止まったあと
  let V = null, r = Yakan.make();
  const act = Booth.btn('primary bt-hold', '押して向きを決める');
  const a = Arcade.open('curl', {
    lead: 'やかんを滑らせて、的のまん中を狙う。押すと向きが決まり、押しつづけて力をため、離すと投げる。',
    w: 400, h: 310, go: '投げる', hello: 'ベットを決めて、5つのやかんを投げる。', swap: act, release: up, space: false, unit: '点', at: [0, 2, -D],
    table: [[100, 0.2], [170, 0.5], [230, 0.8], [280, 1], [320, 1.3], [355, 1.7], [390, 2.2], [420, 3], [445, 4], [465, 5]], house: [448, 405, 350, 270, 150],
    rules: ['矢印が左右にゆれます。押したときの向きで決まり、押しているあいだ力がたまります。離すと投げます（スペースキー、画面を押しても同じ）。', '力の目もりの赤いところで離すと、的のまん中まで届きます。ためすぎると、力は下がりはじめます。', `点は、まん中が100点で、外へ行くほど下がり、的の外は0点。${N}つの合計が、スコアです。`, '止まったやかんは、採点したら片づけます。'],
    begin() { reset(); bar.hidden = false; }, ready() { reset(); bar.hidden = true; }, live: resume, build,
  }), b = a.b;
  const bar = Booth.mk('div', 'ar-bar pow'), fill = Booth.mk('i'), good = Booth.mk('u'); good.style.left = `${(JUST - 0.035) * 100}%`; good.style.width = '7%'; bar.append(good, fill); b.hud.append(bar); bar.hidden = true;
  function reset() { r = Yakan.make(); Object.assign(S, { st: 'aim', t: 0, p: 0, wait: 0, slow: 0 }); act.textContent = '押して向きを決める'; if (V) V.reset(); }
  function next() { S.st = 'aim'; S.t = Math.random() * 2; S.p = 0; act.disabled = false; act.textContent = '押して向きを決める'; b.say(`${r.s.length + 1}つ目　あと${N - r.s.length}`); }
  // 「はじめ」と「再開」の両方で呼ばれる。滑っているやかんがあれば、その続きから
  function resume() { if (S.st === 'run' || S.st === 'stop') { act.disabled = true; b.say('続き'); } else next(); }
  function down() { if (a.live() && S.st === 'aim') { S.st = 'pow'; S.t = 0; act.textContent = '離して投げる'; Sfx.wood(0.3, 1.4); } }
  function up() { if (S.st !== 'pow' || a.ph !== 'play' || a.wait > 0) return; S.p = Yakan.power(S.t); S.st = 'run'; S.slow = 0; act.disabled = true; Yakan.shoot(r, S.ang, S.p); Sfx.thud(0.4, 1.3); Haptics.buzz(20); V.go(); b.say(Math.abs(S.p - JUST) < 0.035 ? 'いい力' : S.p < JUST ? '少し弱い' : '少し強い'); }
  b.hold(act, down, up); b.hold(b.box, down, up); a.keys('Space', down, up);

  function village(x, w, h) {                               // 雪の村
    const q = Craft.seeded(44), { cut, brush, wash, tooth } = Craft, G = h * 0.74;
    wash(x, 0, 0, w, h * 0.34, ['#a9b7b4', '#b3bfb8', '#9fafae'], q, 60); wash(x, 0, h * 0.3, w, h * 0.5, ['#d6cfb4', '#dcd5ba', '#cdc6ae'], q, 60);
    cut(x, [[0, h * 0.5], [w * 0.09, h * 0.33], [w * 0.17, h * 0.44], [w * 0.27, h * 0.24], [w * 0.38, h * 0.42], [w * 0.5, h * 0.3], [w * 0.62, h * 0.46], [w * 0.75, h * 0.26], [w * 0.88, h * 0.44], [w, h * 0.34], [w, G], [0, G]], '#8f9f9d', q, 8);
    for (const [u, v, s] of [[0.27, 0.24, 1.2], [0.75, 0.26, 1.1], [0.5, 0.3, 0.8], [0.09, 0.33, 0.8]]) cut(x, [[u * w, v * h], [u * w + 80 * s, v * h + 86 * s], [u * w + 44 * s, v * h + 72 * s], [u * w + 14 * s, v * h + 108 * s], [u * w - 22 * s, v * h + 70 * s], [u * w - 66 * s, v * h + 84 * s]], '#eeeadb', q, 5);
    cut(x, [[0, h * 0.6], [w * 0.2, h * 0.52], [w * 0.42, h * 0.59], [w * 0.63, h * 0.53], [w * 0.85, h * 0.58], [w, h * 0.52], [w, G + 20], [0, G + 20]], '#6d7f72', q, 10); for (let i = 0; i < 90; i++) { const u = q() * w, v = h * (0.57 + q() * 0.1), s = 14 + q() * 16; cut(x, [[u, v - s * 1.7], [u + s * 0.6, v], [u - s * 0.6, v]], i % 3 ? '#4d6257' : '#5b7064', q, 3); brush(x, u - s * 0.2, v - s * 1.2, u + s * 0.3, v - s * 0.7, 5, '#e6e4d6', q, 0.5); }
    wash(x, 0, h * 0.67, w, h * 0.33, ['#e4e0d0', '#dcd8c8', '#ebe8da'], q, 40);
    for (const [u, s] of [[0.13, 1], [0.33, 0.8], [0.64, 0.85], [0.9, 1.05]]) {      // かやぶきの家
      const X = u * w, Y = h * 0.72; x.fillStyle = '#8a6c4c'; x.fillRect(X - 78 * s, Y - 66 * s, 156 * s, 70 * s); for (let i = 0; i < 9; i++) brush(x, X - 74 * s + i * 18 * s, Y - 66 * s, X - 74 * s + i * 18 * s, Y, 5, 'rgba(50,30,18,.35)', q, 0.2); x.fillStyle = '#e6d39a'; x.fillRect(X - 34 * s, Y - 50 * s, 46 * s, 32 * s); x.fillStyle = '#4a3222'; x.fillRect(X - 12 * s, Y - 50 * s, 4, 32 * s); x.fillRect(X - 34 * s, Y - 35 * s, 46 * s, 4); x.fillRect(X + 30 * s, Y - 52 * s, 30 * s, 56 * s);
      cut(x, [[X - 112 * s, Y - 56 * s], [X - 46 * s, Y - 150 * s], [X + 46 * s, Y - 150 * s], [X + 112 * s, Y - 56 * s]], '#7d6a4a', q, 4); cut(x, [[X - 100 * s, Y - 72 * s], [X - 44 * s, Y - 156 * s], [X + 44 * s, Y - 156 * s], [X + 100 * s, Y - 72 * s], [X + 60 * s, Y - 88 * s], [X, Y - 78 * s], [X - 56 * s, Y - 92 * s]], '#f0eddf', q, 5); brush(x, X - 48 * s, Y - 154 * s, X + 48 * s, Y - 154 * s, 9, '#5b4630', q, 0);
    }
    { const X = w * 0.49, Y = h * 0.74; for (const s of [-1, 1]) brush(x, X + s * 26, Y, X + s * 12, Y - 196, 8, '#4a3428', q, 0); for (let i = 0; i < 5; i++) brush(x, X - 24 + i * 2, Y - 24 - i * 36, X + 24 - i * 2, Y - 40 - i * 36, 5, '#4a3428', q, 0); cut(x, [[X - 34, Y - 190], [X, Y - 232], [X + 34, Y - 190]], '#a83a26', q, 3); x.fillStyle = '#b98a3a'; x.beginPath(); x.arc(X, Y - 176, 9, 0, 7); x.fill(); }      // 火の見やぐら
    { const X = w * 0.775, Y = h * 0.8, br = (u, v, a, l, k) => { const c = u + Math.cos(a) * l, d = v + Math.sin(a) * l; brush(x, u, v, c, d, k * 3.2, '#4a3528', q, 0); if (k > 1) for (const o of [-0.55, 0.12, 0.62]) br(c, d, a + o + (q() - 0.5) * 0.3, l * 0.72, k - 1); else if (q() < 0.62) { x.fillStyle = '#d0702a'; x.beginPath(); x.arc(c, d + 7, 9, 0, 7); x.fill(); x.fillStyle = '#4d6257'; x.fillRect(c - 4, d - 3, 8, 4); } }; br(X, Y, -1.6, 74, 4); }      // 柿の木
    tooth(x, w, h, q, 1.1);
  }
  function build() {
    const { box, cyl, ball, lathe, slab, plane, paint, lin, TAU, tube } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 34, w: 400, h: 310, cam: [0, 4.4, 8.4], at: [0, 0.4, -5], r: 15, bg: 0xb3bfb8, sun: [-9, 16, -2], k: 1.15, hemi: 0.95 });
    const sun = scene.children.find((o) => o.isDirectionalLight), back = plane(110, 55, new THREE.MeshBasicMaterial({ map: paint(2048, 1024, village) }), scene, 0, 12.4, -50); back.receiveShadow = false;
    // 池の氷。的は、はけで描いてある
    const L = 30, PX = 1024 / (HALF * 2 + 0.6), iceT = paint(1024, 4096, (x, w, h) => {
      const q = Craft.seeded(5); Craft.wash(x, 0, 0, w, h, ['#8fb2ba', '#9bbcc1', '#83a8b2'], q, 70); const cy = h - ((D + 3.6) / L) * h, cx = w / 2, sy = (h / L) / PX;
      x.save(); x.translate(cx, cy); x.scale(1, sy); for (const [k, c] of [[1, '#2f5f86'], [0.72, '#d9e2dc'], [0.45, '#a83a26'], [0.16, '#e6e8dc']]) { const rr = R * PX * k; x.fillStyle = c; x.globalAlpha = 0.86; x.beginPath(); for (let i = 0; i <= 90; i++) { const a2 = (i / 90) * TAU, o = rr * (1 + Math.sin(a2 * 3 + k * 9) * 0.006) + (q() - 0.5) * 5; x.lineTo(Math.cos(a2) * o, Math.sin(a2) * o); } x.fill(); x.globalAlpha = 1; for (let i = 0; i < rr * 0.6; i++) { const a2 = q() * TAU, o = rr * (1 - q() * 0.24); x.strokeStyle = q() < 0.5 ? 'rgba(210,226,224,.28)' : 'rgba(20,30,40,.13)'; x.lineWidth = 1 + q() * 3; x.beginPath(); x.arc(0, 0, o, a2, a2 + 0.1 + q() * 0.4); x.stroke(); } } x.restore();
      Craft.brush(x, cx, 0, cx, h, 6, 'rgba(47,95,134,.4)', q, 0.3); Craft.brush(x, 40, h - (6.6 / L) * h, w - 40, h - (6.6 / L) * h, 16, '#a83a26', q, 0.3);
      for (let i = 0; i < 26; i++) { x.strokeStyle = 'rgba(240,248,246,.5)'; x.lineWidth = 1 + q() * 2; let u = q() * w, v = q() * h, t = q() * 6; x.beginPath(); x.moveTo(u, v); for (let k = 0; k < 7; k++) { t += (q() - 0.5) * 1.1; u += Math.cos(t) * 46; v += Math.sin(t) * 46; x.lineTo(u, v); } x.stroke(); } Craft.tooth(x, w, h, q, 0.8);
    });
    plane(HALF * 2 + 0.6, L, new THREE.MeshStandardMaterial({ map: iceT, roughness: 0.5, envMapIntensity: 0.4 }), scene, 0, 0, 3.6 - L / 2, -Math.PI / 2);
    const snow = mat('snow'), B = Stage.bin(), q = Craft.seeded(17); B.add(box(120, 1, 70), 0xb9beb8, 0, -0.56, -20); for (let i = 0; i < 62; i++) { const s = i % 2 ? 1 : -1, z = 7 - (i >> 1) * 1.22; B.add(ball(1, 14, 10), i % 3 ? 0xc6cac2 : 0xb4bcb8, s * (HALF + 1.5 + q() * 1.5), -0.2, z, 0, q() * 3, 0, [1.5 + q() * 1.1, 0.34 + q() * 0.4, 1.5 + q() * 0.9]); } for (let i = 0; i < 7; i++) B.add(ball(1, 14, 10), 0xc6cac2, -6 + i * 2, -0.1, 3.6 - L - 0.6, 0, 0, 0, [1.6, 0.9 + q() * 0.4, 1]); B.mesh(snow, scene);
    const W = Stage.bin(); for (const s of [-1, 1]) for (let i = 0; i < 10; i++) W.add(slab(2.9, 0.34 + (i % 3) * 0.03, 0.12, 0.03, 0.02), i % 4 === 1 ? 0x7d5a3a : 0x9a7048, s * (HALF + 0.24), 0.12, 2.2 - i * 3, 0, Math.PI / 2, (i % 3 - 1) * 0.012); W.mesh(mat('wood', { axis: 'z' }), scene);
    // やかん：アルマイトと、ほうろう。色は1つずつ違う
    const kettle = (c, tin) => { const g = new THREE.Group(), k = Stage.bin(), o = Stage.bin(); k.add(lathe([[0.001, 0.02], [0.42, 0.02], [0.47, 0.08], [0.46, 0.24], [0.36, 0.46], [0.2, 0.55], [0.001, 0.56]], 34), c); k.add(tube([[0.38, 0.2, 0], [0.6, 0.3, 0], [0.68, 0.5, 0], [0.78, 0.54, 0]], 0.07, 14, 10), c); k.add(cyl(0.205, 0.03, 26), c, 0, 0.56, 0); k.mesh(tin ? mat('tin') : mat('paint', { roughness: 0.55, envMapIntensity: 0.6 }), g); o.add(ball(0.06, 12, 8), 0x1c1512, 0, 0.63, 0); o.add(tube([[-0.34, 0.46, 0], [-0.33, 0.8, 0], [0, 0.98, 0], [0.33, 0.8, 0], [0.34, 0.46, 0]], 0.026, 22, 7), tin ? 0x8a8170 : 0x3a3532); o.add(cyl(0.05, 0.36, 10), 0x5b3520, 0, 0.98, 0, 0, 0, Math.PI / 2); o.mesh(mat('paint'), g); Craft.blob(g, 0.72); scene.add(g); return g; };
    const kt = [[0xd0a03a, 1], [0x9c2f22, 0], [0x2f5f86, 0], [0x4d7a4a, 0], [0xe4dcc6, 0]].map((c) => kettle(...c)), chips = Craft.bits(scene, new THREE.DodecahedronGeometry(0.06, 0), new THREE.MeshStandardMaterial({ color: lin(0xeef2ec), roughness: 1 }), 70);
    // 矢印（氷に描いたような、かすれた筆）
    const arrow = new THREE.Group(); { const m = plane(0.8, 7.5, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(128, 768, (x, w, h) => { const z = Craft.seeded(2); Craft.brush(x, w / 2, h, w / 2, 90, 34, '#a83a26', z, 0.35); Craft.brush(x, 12, 128, w / 2, 14, 24, '#a83a26', z, 0.1); Craft.brush(x, w - 12, 128, w / 2, 14, 24, '#a83a26', z, 0.1); }) }), arrow, 0, 0.025, -5.0, -Math.PI / 2); m.receiveShadow = false; } scene.add(arrow);
    // 投げる人・ほうきで掃く人・見物人
    const pen = (o, s, x, z, ry) => { const p = Figures.penguin(o); Craft.hariko(p.root); p.root.scale.setScalar(s); p.root.position.set(x, 0, z); p.root.rotation.y = ry; scene.add(p.root); return p; };
    const me = pen({ body: 0x2a3550, color: 0xb23a26 }, 0.62, -1.15, 0.7, 2.7), sw = pen({ body: 0x3a3f4e, color: 0x4d7a4a }, 0.56, 1.3, -1.8, 0), fan = [[0x4a3428, 0xd2a02f, -5.3, -D + 1.6, 1.2], [0x2f4a5a, 0xb23a26, 5.1, -D - 0.6, -1.3], [0x2a3550, 0x2f5f86, 5.4, -D + 2.2, -1.5]].map(([body, color, x, z, ry]) => { const p = pen({ body, color }, 0.72, x, z, ry); p.root.position.y = 0.25; return p; });
    const broom = new THREE.Group(), bb = Stage.bin(); bb.add(cyl(0.035, 2, 8), 0xb98f52, 0, 1.15, 0); for (let i = 0; i < 9; i++) bb.add(cyl(0.02, 0.6, 5), 0x8a6a3a, (i - 4) * 0.045, 0.2, (i % 3 - 1) * 0.04, (i % 3 - 1) * 0.1, 0, (i - 4) * -0.09); bb.mesh(mat('wood', { axis: 'y' }), broom); scene.add(broom);
    let cz = 0, swz = -1.8, lastPt = -1, slide = 0;
    V = { reset() { kt.forEach((g, i) => { g.lift = 0; g.visible = i === 0; g.position.set(0, 0, 0); }); }, go() { slide = 0; } }; V.reset();
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0), cur = r.s[r.s.length - 1];
        if (dt) {
          S.t += dt;
          if (S.st === 'aim') S.ang = Yakan.angle(S.t); else if (S.st === 'pow') { S.p = Yakan.power(S.t); fill.style.width = `${S.p * 100}%`; }
          else if (S.st === 'run') {
            const n = Math.max(1, Math.ceil(dt / 0.008)); for (let i = 0; i < n; i++) Yakan.step(r, dt / n);
            for (const [k, v] of r.ev) { if (k === 'hit') { Sfx.clink(Math.min(1, 0.3 + v * 0.14), 0.55, 0, true); Sfx.thud(Math.min(0.8, v * 0.16), 1.2); Haptics.buzz(25); } else if (k === 'wall') Sfx.wood(0.5, 0.7); else { Sfx.thud(0.4, 0.7); b.say('池の外へ出た', 'lose'); chips.emit(14, v.x, 0.3, -v.y, 2, 4); } } r.ev.length = 0;
            const v = cur.on ? Math.hypot(cur.vx, cur.vy) : 0; slide -= dt; if (v > 0.4 && slide <= 0) { slide = 0.16; if (v > 1) chips.emit(1, cur.x, 0.05, -cur.y + 0.4, 0.6, 0.8); }
            if (v > 0 && v < 2.6 && Yakan.D - cur.y < 3.4 && !S.slow) { S.slow = 1; Thrill.on(1, 5000); }      // 的の手前で遅くなったら、鼓動
            if (!Yakan.moving(r)) { S.st = 'stop'; S.wait = 0.55; Thrill.off(); }
          } else if (S.st === 'stop' && (S.wait -= dt) <= 0) {
            if (S.wait > -5) { const seen = cur.on, p = Yakan.take(r); S.wait = -9; if (seen) kt[cur.i].lift = 1; if (p) { b.pop(`${p}点`, cur.x, 1.7, -cur.y, p >= 80 ? 'big' : ''); if (p >= 80) { Sfx.gold(); Sfx.crowd(0.2); } else Sfx.lamp(); } else { b.pop('0点', seen ? cur.x : 0, 1.7, seen ? -Math.min(cur.y, D + 3) : -D, 'bad'); Sfx.thud(0.3, 0.6); } a.set(Yakan.total(r)); lastPt = p; S.t = 0; }
            else if (S.t > 1.15) { S.t = 0; if (r.s.length >= N) a.finish('5つ、投げおわった', '', 0.9); else { next(); kt[r.s.length].visible = true; kt[r.s.length].position.set(0, 0, 0); } }
          }
        }
        r.s.forEach((s, i) => { const g = kt[i]; if (s.on) { g.position.set(s.x, 0, -s.y); g.rotation.y = s.a; } else if (g.lift) { g.lift += dt0; if (g.lift > 1.75) { g.position.y += dt0 * 9; if (g.position.y > 7) g.visible = false; } } else { g.position.y -= dt0 * 1.5; if (g.position.y < -1) g.visible = false; } });
        const running = S.st === 'run' || S.st === 'stop', play = a.ph === 'play', far = a.ph === 'end' || a.ph === 'idle' ? D - 6.5 : running && cur ? Math.min(D - 5.2, Math.max(0, cur.y - 1.5)) : 0; cz += (far - cz) * Math.min(1, dt0 * (far > cz ? 5 : 3.2));
        const top = a.ph === 'play' ? Math.max(0, (cz - 8) / 6) : 1; camera.position.set(Math.sin(t * 0.2) * 0.1, 4.4 + top * 1.5, 8.4 - cz); camera.lookAt(0, 0.4 - top * 0.6, -5 - cz - top * 0.6); sun.position.set(-9, 16, -2 - cz); sun.target.position.set(0, 0.4, -5 - cz); back.position.z = -50 - cz * 0.25;
        arrow.visible = play && (S.st === 'aim' || S.st === 'pow'); arrow.rotation.y = -S.ang; bar.classList.toggle('on', S.st === 'pow'); if (S.st === 'aim') fill.style.width = '0%';
        me.pose(running && lastPt > 60 ? 'win' : 'idle', t, dt0); me.tilt.rotation.x = S.st === 'pow' && play ? 0.35 + S.p * 0.2 : me.tilt.rotation.x;
        const chase = S.st === 'run' && cur && cur.on, tz = chase ? -cur.y - 1.7 : S.st === 'stop' ? swz : -1.8; swz += (tz - swz) * Math.min(1, dt0 * 6); const sx = (chase ? cur.x : 0.35) + 0.95; sw.root.position.x += (sx - sw.root.position.x) * Math.min(1, dt0 * 5); sw.root.position.z = swz; sw.pose('watch', t, dt0); sw.root.rotation.y = chase ? 0.5 : -0.4; sw.root.rotation.z = chase ? Math.sin(t * 18) * 0.08 : 0; broom.position.set(sw.root.position.x - 0.75, 0.02, swz + 0.35); broom.rotation.set(-0.25, 0, -0.38 + (chase ? Math.sin(t * 22) * 0.16 : 0));
        fan.forEach((p, i) => p.pose(S.st === 'stop' && lastPt >= 60 && play ? 'win' : S.st === 'run' ? 'watch' : 'idle', t + i, dt0)); chips.tick(dt0, 0.02);
      },
    };
  }
  Games.curl.a = a; Games.curl.S = S; Games.curl.run = () => r; Games.curl.down = down; Games.curl.up = up; Games.curl.sim = Yakan.sim;
})();
