'use strict';

/*
 * もちつき：手返しのペンギンの手が引っこんだところで、きねを落とす。だんだん速くなる。3回しくじったら終わり。
 */
const Mochi = (() => {
  const span = (n) => 0.3 + 0.7 * Math.exp(-n / 42);                   // 1回の長さ（秒）
  const win = (n) => Math.max(0.04, 0.135 - n * 0.0007);               // 合ったとみなすずれ（秒）
  const NEAR = 0.38;                                                  // ずれが、この割合より小さければ「ぴたり」
  // t: 次につく時刻まで（0 がちょうど。正なら、まだ早い）
  const make = () => ({ n: 0, pt: 0, life: 3, t: 1.6, T: span(0), run: 0, over: false, rest: 0 });
  const next = (r, wait = 0) => { r.T = span(r.n); r.t += r.T + wait; if (r.t < r.T * 0.6) r.t = r.T; };
  function miss(r, why) { r.life--; r.run = 0; r.rest = 1; if (r.life < 1) r.over = true; r.t = 0; next(r, 0.75); return why; }
  // きねを落とした。'just' ぴたり / 'good' / 'hand' 手をついた / 'early' 空振り
  function hit(r) {
    const e = Math.abs(r.t), w = win(r.n);
    if (e <= w) { const j = e <= w * NEAR; r.n++; r.run++; r.pt += j ? 2 : 1; r.rest = 0; next(r); return j ? 'just' : 'good'; }
    const k = r.t / r.T; return miss(r, k > 0.22 && k < 0.8 ? 'hand' : 'early');
  }
  function tick(r, dt) { r.t -= dt; return r.t < -win(r.n) ? miss(r, 'late') : ''; }
  function sim(sd, slip, rnd = Math.random) {
    const r = make(), g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283);
    while (!r.over && r.pt < 3000) { const e = g() * sd * (rnd() < slip ? 5 : 1); if (e < -win(r.n)) { r.t = 0; tick(r, 1); } else { r.t = e; hit(r); } }
    return r.pt;
  }
  return { span, win, make, hit, tick, sim };
})();

/* ───── 台 ───── */
(() => {
  let V = null, r = Mochi.make(), down = 0, wet = 0, dent = 0, ow = 0, said = 0;
  const act = Booth.btn('primary bt-hold', 'つく');
  const a = Arcade.open('mochi', {
    lead: '相方の手が引っこんだら、きねを落とす。「はい」の声の、すぐあと。だんだん速くなる。',
    w: 400, h: 310, go: 'つきはじめる', hello: 'ベットを決めて、きねを持つ。', swap: act, space: false, unit: '点', at: [0, 4, 0],
    table: [[20, 0.2], [45, 0.5], [70, 0.8], [100, 1], [130, 1.3], [165, 1.7], [205, 2.2], [250, 3], [300, 4], [360, 5]], house: [268, 190, 130, 85, 40],
    rules: ['「つく」か、画面のどこかを押すと、きねが落ちます（スペースキーでも）。', '相方が手を出して、もちを返します。手が引っこんで、木の拍子が鳴るときが、つくところです。', '合えば1点、ぴたりなら2点。早すぎても、遅すぎても、相方の手をついても、しくじりです。3回で終わりです。', 'もちが10回分つけるごとに、右の板に丸もちが1つ並びます。'],
    begin() { reset(); }, ready() { reset(); }, live() { r.t = r.T * 1.5; }, build,
  }), b = a.b;
  function reset() { r = Mochi.make(); down = wet = dent = ow = 0; said = 0; if (V) V.reset(); }
  function pound() {
    if (!a.live() || r.over || down > 0.001 && down < 0.12) return;
    const q = Mochi.hit(r); down = 0.001; said = 0;
    if (q === 'just' || q === 'good') { Sfx.pettan(q === 'just' ? 0.85 : 0.6); Haptics.buzz(q === 'just' ? 26 : 14); dent = 1; if (q === 'just') { Sfx.wood(0.4, 1.5); b.pop(r.run > 4 ? `ぴたり ${r.run}` : 'ぴたり', 0.2, 3.5, 1); } a.set(r.pt); V.on(q); } else bad(q);
  }
  function bad(q) {
    Haptics.buzz([50, 30, 90]); ow = 1; V.lives(r.life); if (q === 'hand') { Sfx.thud(0.7, 1.4); Sfx.wood(0.8, 0.45); b.pop('いたい', 2.4, 3.6, 0.6, 'bad'); } else { Sfx.wood(0.6, 0.4); b.pop(q === 'late' ? '遅い' : '早い', 0, 3.6, 0.6, 'bad'); }
    if (r.over) a.finish(q === 'hand' ? '相方の手をついた' : 'もちが冷めた', 'lose', 1.2); else b.say(`しくじり　あと${r.life}回`, 'lose');
  }
  b.hold(act, pound, () => {}); b.box.addEventListener('pointerdown', pound); a.keys('Space', pound); a.keys('ArrowDown', pound);

  function yard(x, w, h) {                                  // 正月前の、農家の庭先
    const q = Craft.seeded(63), { cut, brush, wash, tooth, kanban } = Craft, G = h * 0.76;
    wash(x, 0, 0, w, h * 0.5, ['#b7c4bd', '#c0ccc2', '#acbab6'], q, 60); cut(x, [[0, h * 0.3], [w * 0.12, h * 0.2], [w * 0.25, h * 0.32], [w, h * 0.3], [w, G], [0, G]], '#8fa09a', q, 8);
    wash(x, w * 0.16, h * 0.3, w * 0.7, G - h * 0.3, ['#c2a878', '#cbb182', '#b89d6e'], q, 50);      // 土かべ
    cut(x, [[w * 0.1, h * 0.33], [w * 0.2, h * 0.02], [w * 0.82, h * 0.02], [w * 0.92, h * 0.33]], '#5c6466', q, 4); for (let i = 0; i < 46; i++) brush(x, w * (0.205 + i * 0.0134), h * 0.03, w * (0.112 + i * 0.0174), h * 0.325, 5, 'rgba(26,28,30,.45)', q, 0.15); cut(x, [[w * 0.12, h * 0.27], [w * 0.2, h * 0.0], [w * 0.82, h * 0.0], [w * 0.9, h * 0.27], [w * 0.7, h * 0.2], [w * 0.5, h * 0.25], [w * 0.3, h * 0.19]], '#eae7da', q, 9); brush(x, w * 0.1, h * 0.335, w * 0.92, h * 0.335, 16, '#4a3222', q, 0);
    for (const u of [0.2, 0.345, 0.5, 0.655, 0.82]) brush(x, w * u, h * 0.34, w * u, G, 24, '#5a3d29', q, 0);
    for (const [u, k] of [[0.212, 0.122], [0.357, 0.132], [0.667, 0.142]]) { const X = w * u, W = w * k, T = h * 0.4, H = G - T - 40; x.fillStyle = '#ece2ca'; x.fillRect(X, T, W, H); wash(x, X, T, W, H, ['#ece2ca', '#f0e8d3', '#e5dabf'], q, 36); x.fillStyle = '#6b4a30'; for (let i = 0; i <= 6; i++) x.fillRect(X + (W * i) / 6 - 2, T, i % 3 ? 4 : 9, H); for (let i = 0; i <= 5; i++) x.fillRect(X, T + (H * i) / 5 - 2, W, 4); }
    x.fillStyle = '#2f211a'; x.fillRect(w * 0.512, h * 0.4, w * 0.132, G - h * 0.4); for (let i = 0; i < 4; i++) { cut(x, [[w * (0.512 + i * 0.033), h * 0.445], [w * (0.5445 + i * 0.033), h * 0.445], [w * (0.5445 + i * 0.033), h * 0.55], [w * (0.512 + i * 0.033), h * 0.555]], '#2f5f86', q, 3); } kanban(x, 'もちや', w * 0.578, h * 0.5, 54, '#ece2ca', '#2f5f86', q);
    brush(x, w * 0.16, G - 26, w * 0.86, G - 26, 34, '#7a5638', q, 0.05); brush(x, w * 0.16, G - 6, w * 0.86, G - 6, 12, '#3e2a1e', q, 0);
    { const y = h * 0.375; for (let i = 0; i < 34; i++) { const X = w * (0.44 + i * 0.0083); brush(x, X, y + 12, X + 22, y - 12, 13, i % 2 ? '#a3823c' : '#86692c', q, 0); } for (let i = 0; i < 4; i++) { const X = w * (0.475 + i * 0.07); cut(x, [[X, y + 4], [X + 13, y + 4], [X + 13, y + 20], [X + 23, y + 20], [X + 23, y + 38], [X + 33, y + 38], [X + 33, y + 56], [X + 18, y + 56], [X + 18, y + 40], [X + 9, y + 40], [X + 9, y + 22], [X, y + 22]], '#f1ecdc', q, 2); } x.fillStyle = '#d98a2b'; x.beginPath(); x.arc(w * 0.578, y - 6, 17, 0, 7); x.fill(); }      // しめ縄
    for (let i = 0; i < 12; i++) { const X = w * (0.225 + (i % 6) * 0.021), Y = h * 0.36; brush(x, X, Y, X, Y + 60 + (i % 3) * 14, 3, '#5a3d29', q, 0); for (let k = 0; k < 4; k++) { x.fillStyle = ['#c86b3a', '#b9562c'][k % 2]; x.beginPath(); x.ellipse(X, Y + 18 + k * 19, 8, 10, 0, 0, 7); x.fill(); } }      // 干し柿
    for (const u of [0.115, 0.895]) { const X = w * u, Y = G + 26; for (const [o, t] of [[-20, 176], [0, 232], [20, 150]]) { brush(x, X + o, Y - 40, X + o, Y - t, 21, '#6f8a4e', q, 0); cut(x, [[X + o - 10, Y - t], [X + o + 10, Y - t - 26], [X + o + 10, Y - t + 6], [X + o - 10, Y - t + 14]], '#e6dfb8', q, 1); for (let k = 1; k < 4; k++) brush(x, X + o - 10, Y - 40 - k * 40, X + o + 10, Y - 40 - k * 40, 3, '#46602f', q, 0); } for (let i = 0; i < 26; i++) { const t = Math.PI * (0.05 + q() * 0.9); brush(x, X, Y - 74, X + Math.cos(t) * 62, Y - 74 - Math.sin(t) * 62, 4, '#3f5c3a', q, 0.1); } cut(x, [[X - 36, Y - 60], [X + 36, Y - 60], [X + 31, Y + 10], [X - 31, Y + 10]], '#b08a4e', q, 3); for (const v of [-46, -26, -6]) brush(x, X - 35, Y + v, X + 35, Y + v, 7, '#6b4a30', q, 0); }      // 門松
    wash(x, 0, G + 8, w, h - G, ['#b7a684', '#beae8c', '#ad9c7a'], q, 34); for (let i = 0; i < 16; i++) brush(x, q() * w, G + 20 + q() * 90, q() * w, G + 20 + q() * 90, 26, 'rgba(236,232,218,.55)', q, 0.7); tooth(x, w, h, q, 1.2);
  }
  function build() {
    const { box, cyl, ball, lathe, slab, plane, paint, lin } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 30, w: 400, h: 310, cam: [0, 4.2, 15.5], at: [0, 2.3, 0], r: 8, bg: 0xb7c4bd, sun: [-6, 13, 9], k: 1.15 });
    plane(40, 20, new THREE.MeshBasicMaterial({ map: paint(2048, 1024, yard) }), scene, 0, 4.7, -8.5).receiveShadow = false;
    const G = Stage.bin().add(box(60, 0.4, 24), 0xb3a27f, 0, -0.2, 2).mesh(mat('paint', { size: 3 }), scene); G.castShadow = false; const mu = plane(10, 5, new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.2, map: paint(1024, 512, (x, w, h) => { const q = Craft.seeded(9); x.fillStyle = '#c3a664'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 7) Craft.brush(x, i, 0, i, h, 6, i % 14 ? '#cdb172' : '#a98c4e', q, 0.1); for (let y = 30; y < h; y += 75) Craft.brush(x, 0, y, w, y, 5, '#7d6334', q, 0.1); Craft.tooth(x, w, h, q, 1.3); }) }), scene, 0, 0.012, 0.6, -Math.PI / 2); mu.receiveShadow = true;
    const woodY = mat('wood', { axis: 'y' }), woodX = mat('wood'), pt = mat('paint'), U = Stage.bin();
    U.add(lathe([[0.001, 0], [1.05, 0], [1.1, 0.1], [0.92, 0.55], [1.02, 0.95], [1.3, 1.5], [1.3, 1.62], [1.12, 1.62], [0.9, 1.3], [0.001, 1.2]], 40), 0xa67c50); U.mesh(woodY, scene); Stage.bin().add(cyl(1.02, 0.1, 40), 0x3e3a36, 0, 0.93, 0).add(cyl(0.97, 0.09, 40), 0x3e3a36, 0, 0.36, 0).mesh(mat('tin'), scene);
    const mo = new THREE.Mesh(ball(1, 40, 24), new THREE.MeshStandardMaterial({ color: lin(0xf0eadb), roughness: 0.7, envMapIntensity: 0.4 })), mv = mo.geometry.attributes.position, m0 = mv.array.slice(); mo.castShadow = mo.receiveShadow = true; mo.position.set(0, 1.42, 0); scene.add(mo);
    const kine = new THREE.Group(), kb = Stage.bin(); kb.add(cyl(0.075, 2.9, 12), 0xc7a068, 1.1, 0, 0, 0, 0, Math.PI / 2); kb.mesh(woodX, kine); Stage.bin().add(cyl(0.25, 1.35, 20, 0.29), 0xb98a56, 2.35, -0.3, 0).add(cyl(0.3, 0.16, 20), 0xe9e2d0, 2.35, -0.94, 0).mesh(woodY, kine); scene.add(kine);
    const pen = (o, s, x, z, ry) => { const p = Figures.penguin(o); Craft.hariko(p.root); p.root.scale.setScalar(s); p.root.position.set(x, 0, z); p.root.rotation.y = ry; scene.add(p.root); Craft.blob(scene, s * 1.4).position.set(x, 0.02, z); return p; };
    const A = pen({ body: 0x2a3550, band: true, color: 0xb23a26 }, 1.12, -2.75, 0.1, 1.15), B = pen({ body: 0x4a3428, color: 0x2f5f86 }, 0.98, 2.5, 0.1, -1.15);
    // せいろ・水おけ・もちの板
    const P = Stage.bin(); for (let i = 0; i < 3; i++) { P.add(cyl(0.95, 0.56, 34), i % 2 ? 0xc79c60 : 0xba8f54, -5.6, 0.75 + i * 0.58, -1.2); P.add(cyl(0.965, 0.09, 34), 0x7d5a36, -5.6, 0.56 + i * 0.58, -1.2); } P.add(cyl(1.02, 0.1, 34), 0xd1aa72, -5.6, 2.27, -1.2); P.add(cyl(0.62, 0.62, 28, 0.54), 0xb98f56, 3.3, 0.31, 2.3); for (const y of [0.16, 0.48]) P.add(cyl(0.6 + y * 0.05, 0.07, 28), 0x5a4632, 3.3, y, 2.3); P.mesh(woodY, scene); Stage.bin().add(cyl(0.55, 0.02, 28), 0x86a7a4, 3.3, 0.6, 2.3).add(cyl(1.02, 0.5, 20), 0x4a4540, -5.6, 0.25, -1.2).mesh(pt, scene);
    const T = Stage.bin(); T.add(slab(3.1, 0.12, 2, 0.04, 0.02), 0xc7a068, 6.0, 0.9, 0.2, 0.22); for (const [x, z] of [[4.7, 0.9], [7.3, 0.9], [4.7, -0.5], [7.3, -0.5]]) T.add(box(0.14, 0.8, 0.14), 0x7d5a36, x, 0.4, z); T.mesh(woodX, scene);
    const dai = Array.from({ length: 30 }, (_, i) => { const m = new THREE.Mesh(mo.geometry.clone(), mo.material); m.scale.set(0.2, 0.12, 0.2); const c = i % 6, w = Math.floor(i / 6); m.position.set(4.78 + c * 0.49, 1.03 - (w * 0.36 - 0.72) * 0.22, -0.5 + w * 0.36); m.castShadow = true; m.visible = false; scene.add(m); return m; });
    // のこりの回数：軒につるした、ひょうたん3つ
    const hy = [0, 1, 2].map((i) => { const g = Stage.bin(); g.add(ball(0.2, 18, 12), 0xc87a3a, 0, 0, 0); g.add(ball(0.13, 16, 10), 0xc87a3a, 0, 0.24, 0); g.add(cyl(0.02, 0.5, 6), 0x5a3d29, 0, 0.55, 0); const m = g.mesh(pt, scene); m.position.set(-4.9 + i * 0.55, 4.2, 0.6); return m; });
    const flour = Craft.bits(scene, new THREE.DodecahedronGeometry(0.06, 0), new THREE.MeshStandardMaterial({ color: lin(0xf0eadb), roughness: 1 }), 60);
    let hand = 0, k1 = 0;
    V = { reset() { dai.forEach((m) => { m.visible = false; }); hy.forEach((m) => { m.visible = true; }); }, lives(n) { hy.forEach((m, i) => { m.visible = i < n; }); }, on(q) { flour.emit(q === 'just' ? 9 : 4, 0, 1.75, 0.3, 2.2, 2.6); const n = Math.min(30, Math.floor(r.n / 10)); if (n && !dai[n - 1].visible) { dai[n - 1].visible = true; Sfx.clink(0.25, 1.4, 0.08, true); } } }; V.reset();
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0), play = a.ph === 'play';
        if (dt && !r.over) { const q = Mochi.tick(r, dt); if (q) { down = 0.001; bad(q); said = 0; } if (r.t < r.T * 0.5 && said < 1) { said = 1; Sfx.wood(0.28, 1.25); } if (r.t <= r.T * 0.02 && said < 2) { said = 2; Sfx.wood(0.42, 1.7); } }
        // きね：落とすと 0.05 秒で下り、もとの高さへ上がる
        if (down) { down += dt0; if (down > 0.34) down = 0; } const k = !down ? 1 : down < 0.05 ? 1 - down / 0.05 : down < 0.09 ? 0 : Stage.ease.out((down - 0.09) / 0.25); k1 += (k - k1) * Math.min(1, dt0 * 60);
        const lift = play ? k1 : 0.62; kine.position.set(-2.3, 2.7 + lift * 0.45, 0.35); kine.rotation.z = -0.02 + lift * 0.92;
        // 相方の手：つく時刻の、だいぶ前に入って、直前に引っこむ
        const ph = r.t / r.T, want = play && a.wait <= 0 && !r.over && ph > 0.2 && ph < 0.82 ? 1 : 0; hand += (want - hand) * Math.min(1, dt0 * (want ? 15 : 24)); ow = Math.max(0, ow - dt0 * 1.4); dent = Math.max(0, dent - dt0 * 2.6);
        A.pose(a.ph === 'end' ? (a.lv > 2 ? 'win' : 'lose') : 'idle', t, dt0); if (a.ph !== 'end') { A.tilt.rotation.x = 0.28 - lift * 0.42; A.L.rotation.x = A.R.rotation.x = -1.5 - lift * 0.5; A.root.rotation.z = 0; }
        B.pose(a.ph === 'end' ? (a.lv > 2 ? 'win' : 'lose') : 'idle', t, dt0); if (a.ph !== 'end') { B.tilt.rotation.x = 0.1 + hand * 0.5; B.L.rotation.x = B.R.rotation.x = -0.5 - hand * 1.15; B.root.position.x = 2.55 - hand * 0.42 + ow * 0.25; B.root.rotation.z = Math.sin(t * 30) * ow * 0.06; B.head.rotation.x = 0.15 + hand * 0.1; }
        // もち：つくと凹み、返すとふくらむ
        const s = dent * dent, v = mv.array; for (let i = 0; i < mv.count; i++) { const x = m0[i * 3], y = m0[i * 3 + 1], z = m0[i * 3 + 2], d = Math.hypot(x - 0.05, z), c = Math.max(0, 1 - d * 2.1); v[i * 3] = x * (0.86 + s * 0.1 - hand * 0.05) + hand * 0.12 * Math.max(0, y) * x; v[i * 3 + 1] = y * (0.42 + hand * 0.1) - (y > 0 ? c * c * s * 0.5 : 0) + (y > 0 ? Math.sin(x * 5 + r.n) * 0.025 : 0); v[i * 3 + 2] = z * (0.86 + s * 0.1); } mv.needsUpdate = true; mo.geometry.computeVertexNormals();
        flour.tick(dt0, 0.05); hy.forEach((m, i) => { m.rotation.z = Math.sin(t * 1.6 + i) * 0.05; });
      },
    };
  }
  Games.mochi.a = a; Games.mochi.run = () => r; Games.mochi.pound = pound; Games.mochi.sim = Mochi.sim;
})();
