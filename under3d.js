'use strict';

/*
 * 地下メダル場と、VIPルーム（フロアの3D）。歩き方・カメラ・お客の動きは hall3d.js と同じ。
 *   areas : 広さと、台の置き場所。door のある所は扉（at: 出てくる先の扉）。vip: 高い賭け金で開く
 *   build(フロア, ...) : 部屋と、そのフロアだけの台の模型
 */
const Under3D = (() => {
  const { TAU, INK, lin } = Stage, PI = Math.PI;
  const areas = {
    under: {
      id: 'under', name: '地下メダル場', x0: -11, x1: 11, z0: -8, z1: 6,
      spots: [
        { id: 'fuse', name: '導火線', x: 0, z: -2.4, ry: 0, w: 2.6, d: 2.0, h: 2.9 },
        { id: 'cups', name: 'カップ当て', x: -9.5, z: 0.2, ry: PI / 2, w: 2.8, d: 2.0, h: 2.8 },
        { id: 'arm', name: '腕ずもう', x: 9.5, z: 0.2, ry: -PI / 2, w: 2.8, d: 2.2, h: 2.9 },
        { id: 'udice', like: 'dice', name: 'チンチロ', x: -6.0, z: -6.4, ry: 0, w: 3.0, d: 2.6, h: 2.9 },
        { id: 'vip', name: 'VIPルーム', x: 5.6, z: -7.55, ry: 0, w: 2.8, d: 0.9, h: 3.0, door: 'vip', at: 'vout', verb: '入る', face: [7.15, 1.55, -7.2] },
        { id: 'up', name: '上のフロア', x: 0, z: 5.5, ry: PI, w: 2.6, d: 1.0, h: 3.0, door: 'hall', at: 'down', verb: '戻る' },
      ],
      props: [[-9.9, 4.6, 0.8, 0.9], [9.6, 4.4, 1.1, 1.1], [-3.9, 5.2, 1.2, 0.45], [9.9, -6.6, 0.8, 0.9], [2.0, -7.2, 0.5, 0.5]],
    },
    vip: {
      id: 'vip', name: 'VIPルーム', x0: -7.5, x1: 7.5, z0: -6, z1: 5,
      spots: [
        { id: 'baccarat', name: 'バカラ', x: 0, z: -3.5, ry: 0, w: 3.8, d: 2.4, h: 2.8 },
        { id: 'vroulette', like: 'roulette', name: '高額ルーレット', x: -5.5, z: 0, ry: PI / 2, w: 3.4, d: 2.8, h: 2.9, vip: true },
        { id: 'vpoker', like: 'poker', name: '高額ポーカー', x: 5.7, z: 0, ry: -PI / 2, w: 3.2, d: 2.4, h: 2.8, vip: true },
        { id: 'vout', name: '地下メダル場', x: 0, z: 4.6, ry: PI, w: 2.4, d: 0.8, h: 3.0, door: 'under', at: 'vip', verb: '戻る' },
      ],
      props: [[-6.6, -4.9, 0.7, 0.8], [6.6, -4.9, 0.7, 0.8], [-4.6, 4.2, 1.5, 0.6], [4.6, 4.2, 1.5, 0.6]],
    },
  };


  /* ───── 扉 ───── */
  const plate = (g, s, bg, c, w, h, x, y, z, k = 0.7) => { const p = Stage.plane(w, h, Stage.mat.lit(Stage.paint(Math.round(420 * w / h), 420, (q, W, H) => { const r = Craft.seeded(4); Craft.wash(q, 0, 0, W, H, [bg, bg], r, 60); q.strokeStyle = c; q.lineWidth = 16; q.strokeRect(22, 22, W - 44, H - 44); Craft.kanban(q, s, W / 2, H / 2, Math.min(230, (W * 0.8) / [...s].length), c, bg, r); }), k), g, x, y, z); p.receiveShadow = false; return p; };
  // 1階の奥の、鉄の扉
  const down = (K, ticks) => (g, b, m) => {
    const T = Stage.bin(), { slab, box, cyl } = Stage; T.add(box(2.5, 3.0, 0.3), 0x6d6a66, 0, 1.5, -0.2); T.add(slab(1.5, 2.3, 0.14, 0.03, 0.02), 0x4a5a58, 0, 1.16, 0.02); T.add(slab(1.3, 0.9, 0.05, 0.03, 0.01), 0x566866, 0, 1.75, 0.1); T.add(slab(1.3, 0.9, 0.05, 0.03, 0.01), 0x566866, 0, 0.65, 0.1); T.add(cyl(0.035, 0.34, 10), 0xc79a45, 0.55, 1.18, 0.16); for (let i = 0; i < 10; i++) T.add(Stage.ball(0.035, 8, 6), 0x8d9a96, (i % 2 ? 1 : -1) * 0.69, 0.25 + Math.floor(i / 2) * 0.46, 0.1);
    T.mesh(Craft.mat('tin'), g); b.add(box(2.4, 0.05, 0.9), lin(0x3a3634), 0, 0.03, 0.35);
    Ura.neon(g, '地下', '#ff5a3c', 0.62, -0.1, 2.66, 0.0); const ar = Ura.neon(g, '↓', '#7fe0d0', 0.5, 0.92, 2.66, 0.0); ticks.push((t) => { ar.position.y = 2.66 - (t * 1.2 % 1) * 0.08; });
    plate(g, 'ワル以外 立入注意', '#d9c39a', '#8f2415', 0.95, 0.26, 0, 2.05, 0.14, 0.35);
  };

  /* ───── 台の模型 ───── */
  const pen = (g, o, wear, s, x, y, z, ry) => { const p = Figures.penguin(o); Ura.dress(p, wear); p.root.scale.setScalar(s); p.root.position.set(x, y, z); p.root.rotation.y = ry; g.add(p.root); return p; };
  const barrel = (W, M, x, z, r, h, y = 0) => { W.add(Stage.lathe([[0.001, 0], [r * 0.86, 0], [r, h * 0.5], [r * 0.86, h], [0.001, h]], 20), 0x8a5f3a, x, y, z); for (const k of [0.12, 0.88]) M.add(new THREE.TorusGeometry(r * 0.9, 0.02, 6, 28), 0x5a5650, x, y + h * k, z, PI / 2); };
  const back = (K, g, id, w, y, z) => { const q = K.lit(g, Stage.paint(720, 208, (x) => { x.scale(2, 2); Decor.signs[id](x, 360, 104); }), w, w * 0.289, 0, y, z - 0.23, 0.8); q.rotation.y = PI; };
  const MODELS = (K, ticks) => ({
    down: down(K, ticks),
    fuse(g, b) {                                            // 木箱の上の大きな爆弾。火花が、ぐるぐる近づく
      const W = Stage.bin(), T = Stage.bin(), P = Stage.bin(), { slab, box, cyl, ball } = Stage; W.add(box(1.7, 0.7, 1.3), 0x9a7048, 0, 0.35, 0.1); for (const y of [0.12, 0.35, 0.58]) W.add(box(1.76, 0.03, 1.36), 0x5b3c26, 0, y, 0.1); for (const s of [-1, 1]) { W.add(box(0.12, 0.72, 1.38), 0x7a5638, s * 0.8, 0.36, 0.1); W.add(cyl(0.05, 2.7, 8), 0x5b3c26, s * 1.18, 1.35, -0.7); } W.mesh(Craft.mat('wood'), g);
      P.add(ball(0.52, 30, 22), 0x34353c, 0, 1.18, 0); P.add(cyl(0.15, 0.16, 18), 0x4c4e56, 0, 1.72, 0); P.mesh(Craft.mat('paint'), g); K.lit(g, Stage.paint(200, 200, (x) => { x.clearRect(0, 0, 200, 200); Craft.kanban(x, '危', 100, 104, 150, '#e8dcc0', '#34353c', Craft.seeded(2)); }), 0.5, 0.5, 0, 1.18, 0.53, 0.2).material.transparent = true;
      const pts = [[0, 1.78, 0], [0.05, 1.98, 0], [0.3, 2.06, 0.1], [0.52, 1.86, 0.3], [0.62, 1.3, 0.55], [0.4, 0.78, 0.62], [-0.3, 0.76, 0.66], [-0.7, 0.75, 0.4]], cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); T.add(new THREE.TubeGeometry(cv, 50, 0.022, 7), 0xcdb68a); T.mesh(Craft.mat('cloth'), g);
      const sp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: lin(0xffc860).multiplyScalar(2), toneMapped: false })); g.add(sp); ticks.push((t) => { const k = 1 - ((t * 0.12) % 0.92); cv.getPoint(k, sp.position); sp.scale.setScalar(0.7 + Math.abs(Math.sin(t * 31)) * 0.7); sp.rotation.set(t * 9, t * 7, 0); });
      const p = pen(g, { body: 0x3a3f4e }, ['goggles', 'jacket'], 0.4, 0.98, 0, 0.35, -0.7); ticks.push((t, dt) => { p.pose(t % 8.3 < 1.5 ? 'lose' : 'watch', t, dt); }); K.head(g, b, 'fuse', 2.3, 2.62, -0.55); back(K, g, 'fuse', 2.3, 2.62, -0.55);
    },
    cups(g, b) {                                            // 木箱の上で、カップが入れかわる
      const W = Stage.bin(), F = Stage.bin(), { box, cyl } = Stage; W.add(box(2.3, 0.74, 1.0), 0x8a5f3a, 0, 0.37, 0.25); for (const s of [-1, 0, 1]) W.add(box(0.08, 0.76, 1.06), 0x5b3c26, s * 1.05, 0.38, 0.25); for (const s of [-1, 1]) W.add(cyl(0.05, 2.5, 8), 0x5b3c26, s * 1.25, 1.25, -0.7); W.mesh(Craft.mat('wood'), g); F.add(box(2.1, 0.03, 0.96), 0x7c2a20, 0, 0.76, 0.27); F.mesh(Craft.mat('cloth'), g);
      const CG = Stage.bin().add(Stage.lathe([[0.17, 0], [0.18, 0.02], [0.12, 0.34], [0.001, 0.35]], 24), 0xc8903e).geo(), cm = Craft.mat('tin'), cup = [0, 1, 2].map(() => { const c = new THREE.Mesh(CG, cm); c.castShadow = true; g.add(c); return c; });
      ticks.push((t) => { const u = (t * 1.3) % 6, i = Math.floor(u), k = Math.min(1, (u - i) * 1.4), S = [[0, 1], [1, 2], [0, 2], [0, 1], [1, 2], [0, 2]], pos = [0, 1, 2]; for (let j = 0; j < i; j++) { const [a, c] = S[j]; [pos[a], pos[c]] = [pos[c], pos[a]]; } cup.forEach((c, n) => { const s = pos.indexOf(n), [a, d] = S[i], to = s === a ? d : s === d ? a : s, e = k * k * (3 - 2 * k); c.position.set((s + (to - s) * e - 1) * 0.6, 0.78, 0.32 + (to === s ? 0 : Math.sin(e * PI) * (s === a ? 0.22 : -0.22))); }); });
      const p = pen(g, { body: 0x4a4038 }, ['bandana', 'patch', 'jacket'], 0.5, 0, 0.12, -0.55, 0); ticks.push((t, dt) => p.pose(t % 9 < 1.4 ? 'win' : 'watch', t, dt)); K.head(g, b, 'cups', 2.2, 2.42, -0.6); back(K, g, 'cups', 2.2, 2.42, -0.6);
    },
    arm(g, b) {                                             // たるの上で、組み合う2羽
      const W = Stage.bin(), M = Stage.bin(); barrel(W, M, 0, 0.1, 0.55, 0.85); for (const s of [-1, 1]) W.add(Stage.cyl(0.05, 2.6, 8), 0x5b3c26, s * 1.28, 1.3, -0.8); W.mesh(Craft.mat('wood', { axis: 'y' }), g); M.mesh(Craft.mat('tin'), g);
      const A = pen(g, { body: 0x2a3550 }, ['regent', 'jacket'], 0.47, -0.95, 0, 0.1, PI / 2), B = pen(g, { body: 0x5a4a44 }, ['mohawk', 'jacket', 'scar'], 0.47, 0.95, 0, 0.1, -PI / 2), arm = new THREE.Group(), n = Stage.bin(); for (const [s, c] of [[-1, 0x2a2426], [1, 0x2a2426]]) n.add(Stage.ball(1, 16, 12), c, s * 0.24, 0.22, 0, 0, 0, s * 0.75, [0.1, 0.38, 0.11]); n.add(Stage.ball(0.13, 16, 12), 0x33405c, -0.03, 0.44, 0.03); n.add(Stage.ball(0.12, 16, 12), 0x5a4a44, 0.05, 0.46, -0.04); n.mesh(Craft.mat('paint'), arm); arm.position.set(0, 0.86, 0.1); g.add(arm);
      ticks.push((t, dt) => { const k = Math.sin(t * 0.9) * 0.45 + Math.sin(t * 13) * 0.03; arm.rotation.x = k; for (const [p, s] of [[A, 1], [B, -1]]) { p.pose('idle', t, dt); p.tilt.rotation.x = 0.28; p.tilt.rotation.z = s * k * 0.35; p.head.rotation.y = 0; } }); K.head(g, b, 'arm', 2.2, 2.52, -0.65); back(K, g, 'arm', 2.2, 2.52, -0.65);
    },
    up(g, b) {                                              // 上りの階段
      const T = Stage.bin(); for (let i = 0; i < 9; i++) T.add(Stage.box(1.9, 0.2, 0.2), i % 2 ? 0x8a867e : 0x7c7872, 0, 0.1 + i * 0.2, 0.3 - i * 0.09); T.add(Stage.box(0.25, 3.1, 0.9), 0x6d6a66, -1.12, 1.55, 0); T.add(Stage.box(0.25, 3.1, 0.9), 0x6d6a66, 1.12, 1.55, 0); T.add(Stage.box(2.5, 0.4, 0.9), 0x6d6a66, 0, 3.0, 0); T.mesh(Craft.mat('snow'), g); for (const s of [-1, 1]) Stage.bin().add(Stage.cyl(0.03, 2.2, 8), 0xc79a45, s * 0.86, 1.5, 0.05, -0.42).mesh(Craft.mat('tin'), g);
      const w = Stage.plane(1.95, 1.1, new THREE.MeshBasicMaterial({ map: Stage.paint(200, 120, (x) => { const q = x.createLinearGradient(0, 0, 0, 120); q.addColorStop(0, '#ffe2a6'); q.addColorStop(1, '#a8764a'); x.fillStyle = q; x.fillRect(0, 0, 200, 120); }) }), g, 0, 2.3, -0.44); w.receiveShadow = false; Ura.neon(g, '上へ', '#7fe0d0', 0.42, 0, 2.99, 0.5);
    },
    vip(g, b, m) {                                          // 赤い二枚扉と、用心棒
      const { slab, box, cyl, ball } = Stage; b.add(box(2.7, 3.0, 0.2), lin(0x3b1a1c), 0, 1.5, -0.3); for (const s of [-1, 1]) { b.add(slab(0.86, 2.3, 0.12, 0.03, 0.02), lin(0x8f2430), s * 0.45, 1.17, -0.16); for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) m.add(ball(0.03, 8, 6), K.GD, s * 0.45 + (i - 0.5) * 0.4, 0.45 + j * 0.48, -0.09); m.add(cyl(0.025, 0.5, 10), K.GD, s * 0.1, 1.15, -0.05); m.add(slab(0.1, 2.5, 0.2, 0.03, 0.02), K.GD, s * 0.98, 1.25, -0.14); } m.add(slab(2.06, 0.1, 0.2, 0.03, 0.02), K.GD, 0, 2.45, -0.14);
      K.lit(g, Stage.paint(520, 200, (x) => { x.fillStyle = '#3b1a1c'; x.fillRect(0, 0, 520, 200); Stage.letters(x, 'VIP', 260, 104, 150, '#f0cf86', '#6b4a16', '#1b0f09'); }), 1.3, 0.5, 0, 2.74, -0.18, 0.7);
      for (const s of [-1, 1]) { m.add(cyl(0.035, 0.95, 12), K.GD, s * 0.85, 0.48, 0.55); m.add(cyl(0.15, 0.04, 20), K.GD, s * 0.85, 0.02, 0.55); m.add(ball(0.06, 12, 8), K.GD, s * 0.85, 0.98, 0.55); } b.add(box(1.7, 0.02, 1.5), lin(0x7c2030), 0, 0.02, 0.5);
      const p = pen(g, { body: 0x23262e }, ['suit', 'shades', ['bow', 0x2a2a30]], 0.62, 1.55, 0, 0.35, -0.15); ticks.push((t, dt) => p.pose('idle', t, dt));
    },
    baccarat(g, b, m) {                                     // 腎臓形の、緑の卓
      const { slab, box, cyl } = Stage; b.add(slab(3.7, 2.0, 0.16, 0.95, 0.04), lin(0x4a2417), 0, 0.84, 0.1, PI / 2); b.add(slab(3.4, 1.7, 0.17, 0.82, 0.02), lin(0x1f6048), 0, 0.848, 0.1, PI / 2); b.add(slab(2.0, 0.78, 0.8, 0.1, 0.04), lin(0x4a2417), 0, 0.4, 0.05); m.add(new THREE.TorusGeometry(0.5, 0.012, 6, 40), K.GD, 0, 0.94, 0.45, PI / 2, 0, 0, [2.4, 0.7, 1]);
      for (const [x, c] of [[-0.75, 0], [-0.4, 12], [0.4, 8], [0.75, 26]]) Stage.plane(0.3, 0.42, Stage.mat.print(Games.poker.face(c), { roughness: 0.4 }), g, x, 0.945, 0.2, -PI / 2); for (let i = 0; i < 24; i++) m.add(cyl(0.07, 0.022, 16), [K.GD, lin(0xb0322a), lin(0x2f5f86)][Math.floor(i / 8)], -0.3 + Math.floor(i / 8) * 0.3, 0.95 + (i % 8) * 0.023, 0.72);
      const p = pen(g, { body: 0x2a2f3e }, ['wine', 'bow'], 0.52, 0, 0.2, -0.95, 0); ticks.push((t, dt) => p.pose(t % 7 < 1.2 ? 'throw' : 'watch', t, dt)); for (const s of [-1, 1]) m.add(cyl(0.04, 2.6, 10), K.GD, s * 1.5, 1.3, -1.0); K.head(g, b, 'baccarat', 2.4, 2.45, -0.85);
    },
    vout(g, b, m) {
      const { slab, box, cyl } = Stage; b.add(box(2.3, 2.9, 0.2), lin(0x3b1a1c), 0, 1.45, -0.25); for (const s of [-1, 1]) { b.add(slab(0.86, 2.3, 0.12, 0.03, 0.02), lin(0x8f2430), s * 0.45, 1.17, -0.12); m.add(cyl(0.025, 0.5, 10), K.GD, s * 0.1, 1.15, -0.02); m.add(slab(0.1, 2.5, 0.2, 0.03, 0.02), K.GD, s * 0.98, 1.25, -0.1); } m.add(slab(2.06, 0.1, 0.2, 0.03, 0.02), K.GD, 0, 2.45, -0.1); plate(g, '出口', '#1f5c48', '#f4ecda', 0.8, 0.3, 0, 2.72, -0.13);
    },
  });

  /* ───── 地下の部屋 ───── */
  function under(A, scene, K, ticks) {
    const W = A.x1 - A.x0, D = A.z1 - A.z0, MZ = (A.z0 + A.z1) / 2, { box, cyl, slab, ball } = Stage;
    scene.background = lin(0x17130f); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0x2a211c), 16, 40); scene.add(new THREE.HemisphereLight(lin(0xffe8cc), lin(0x4a3c3a), 0.5)); Stage.sun(scene, { pos: [3, 14, 6], at: [0, 0, -1], r: 13, far: 40, k: 0.62, color: 0xffdcb0, nb: 0.03 });
    [[0xff5a4a, -6, 2.7, -6.2, 2.2], [0xffb868, 0, 2.7, -0.4, 2.6], [0x58d8c8, 9, 2.6, -2.2, 2.0], [0xffa04a, -8.6, 2.6, 0.6, 2.2], [0xff4f7a, 1.5, 2.6, -6.6, 1.8]].forEach(([c, x, y, z, k]) => Stage.lamp(scene, c, k, 8, x, y, z));
    const f = Ura.floorTex().clone(); f.needsUpdate = true; f.repeat.set(5, 3.2); Stage.plane(W, D, Stage.mat.print(f, { color: lin(0x84898e), roughness: 0.5, envMapIntensity: 0.5 }), scene, 0, 0, MZ, -PI / 2);
    const wm = (n, s) => { const t = Ura.wallTex(s).clone(); t.needsUpdate = true; t.repeat.set(n, 1); return Stage.mat.print(t, { color: lin(0xc4b8ac), roughness: 0.92 }); };
    Stage.plane(W, 3.8, wm(3, 5), scene, 0, 1.9, A.z0); Stage.plane(W, 3.8, wm(3, 7), scene, 0, 1.9, A.z1, 0, PI); Stage.plane(D, 3.8, wm(2, 9), scene, A.x0, 1.9, MZ, 0, PI / 2); Stage.plane(D, 3.8, wm(2, 5), scene, A.x1, 1.9, MZ, 0, -PI / 2);
    Stage.plane(W, D, new THREE.MeshBasicMaterial({ color: lin(0x241f1d) }), scene, 0, 3.8, MZ, PI / 2);
    // 梁・配管・裸電球
    const P = Stage.bin(), C = Stage.bin(); for (const z of [-5.5, -1.5, 2.5]) C.add(box(W, 0.26, 0.34), 0x6d6a66, 0, 3.66, z); for (const x of [-10.7, -10.4]) P.add(cyl(0.07, D, 12), x < -10.5 ? 0x8a4a32 : 0x7a7468, x, 3.3, MZ, PI / 2); for (const z of [-7.7, -7.4]) P.add(cyl(0.08, W, 12), z < -7.5 ? 0x7a7468 : 0x9a6a3a, 0, 3.4, z, 0, 0, PI / 2); for (let i = 0; i < 6; i++) P.add(cyl(0.11, 0.1, 12), 0xb09a70, -9 + i * 3.6, 3.4, -7.4, 0, 0, PI / 2); P.add(cyl(0.09, 3.8, 12), 0x8a4a32, 10.8, 1.9, -4.2); P.add(new THREE.TorusGeometry(0.2, 0.035, 8, 24), 0xb0322a, 10.62, 1.5, -4.2, 0, PI / 2); C.mesh(Craft.mat('snow'), scene); P.mesh(Craft.mat('tin'), scene);
    const L = []; for (const x of [-7.5, -3.8, 0, 3.8, 7.5]) for (const z of [-5.2, -1.2, 2.8]) L.push([x, 2.98, z]); const bb = Stage.bulbs(scene, L, 0.085), cd = Stage.bin(); for (const [x, , z] of L) { cd.add(cyl(0.012, 0.75, 6), 0x2b2320, x, 3.4, z); cd.add(cyl(0.05, 0.1, 10), 0x2b2320, x, 3.06, z); } cd.mesh(K.plasM, scene); ticks.push((t) => bb.tick(t));
    // ネオン
    const n1 = Ura.neon(scene, 'ウラ口', '#ff4f6a', 0.85, 2.7, 2.75, A.z0 + 0.12); Ura.neon(scene, '勝負', '#ffb23a', 0.85, A.x0 + 0.12, 2.75, -4.2, PI / 2); Ura.neon(scene, 'ツッパリ', '#6fe0d0', 0.75, A.x1 - 0.12, 2.75, -3.2, -PI / 2); ticks.push((t) => { n1.material.opacity = t % 7 < 0.12 || (t % 7 > 0.25 && t % 7 < 0.32) ? 0.35 : 1; });
    [[0, -9.6, -7.9, 0], [3, -2.6, -7.9, 0], [2, 8.6, -7.9, 0], [1, A.x0 + 0.1, 3.4, PI / 2], [4, A.x0 + 0.1, -6.4, PI / 2], [3, A.x1 - 0.1, 3.0, -PI / 2], [0, 3.4, A.z1 - 0.1, PI], [1, -7.2, A.z1 - 0.1, PI]].forEach(([n, x, z, r], i) => Ura.bill(scene, n, 0.95, x, 2.15 + (i % 3) * 0.12, z, r, ((i % 3) - 1) * 0.06));
    Ura.spray(scene, '夜露死苦', '#e8e0d0', 1.1, A.x1 - 0.08, 0.98, 3.4, -PI / 2); Ura.spray(scene, 'ペン魂', '#ff8a4a', 1.0, -3.6, 0.95, A.z0 + 0.08); Ura.spray(scene, 'さかな命', '#7fe0d0', 1.0, 6.4, 1.1, A.z1 - 0.08, PI);
    // ドラム缶・木箱・タイヤ・ソファ
    const T = Stage.bin(), B = Stage.bin(), S = Stage.bin(), drum = (x, z, c, y = 0) => { T.add(cyl(0.36, 0.98, 24), c, x, y + 0.49, z); for (const k of [0.02, 0.34, 0.66, 0.97]) T.add(new THREE.TorusGeometry(0.365, 0.022, 6, 28), c, x, y + k, z, PI / 2); }, crate = (x, z, s, y = 0, r = 0) => { B.add(box(s, s, s), 0x9a7048, x, y + s / 2, z, 0, r, 0); for (const k of [0.08, 0.92]) B.add(box(s * 1.04, s * 0.1, s * 1.04), 0x6b4a30, x, y + s * k, z, 0, r, 0); };
    drum(-10.2, 5.3, 0x8f3a26); drum(-10.3, 4.3, 0x3f6a68); drum(-9.5, 4.9, 0xb98a3c); drum(1.9, -7.4, 0x3f6a68); drum(10.4, -6.0, 0x8f3a26); crate(9.8, -7.1, 0.8, 0, 0.2); crate(9.75, -7.1, 0.55, 0.8, -0.2); T.mesh(Craft.mat('tin'), scene);
    S.add(slab(2.3, 0.3, 0.8, 0.1, 0.05), 0x6a2a2a, -3.9, 0.36, 5.2); S.add(slab(2.3, 0.62, 0.22, 0.1, 0.05), 0x742f2e, -3.9, 0.72, 5.6); for (const s of [-1, 1]) S.add(slab(0.24, 0.5, 0.8, 0.08, 0.04), 0x5c2424, -3.9 + s * 1.1, 0.42, 5.2); S.mesh(Craft.mat('cloth'), scene); B.mesh(Craft.mat('wood'), scene);
    // 自慢のバイク
    { const g = new THREE.Group(), k = Stage.bin(), d = Stage.bin(), q = Stage.bin(); for (const s of [-1, 1]) { k.add(new THREE.TorusGeometry(0.36, 0.1, 10, 30), 0x2a2624, s * 0.72, 0.46, 0); d.add(cyl(0.12, 0.12, 16), 0xb8b2a6, s * 0.72, 0.46, 0, PI / 2); for (let i = 0; i < 6; i++) d.add(cyl(0.012, 0.6, 5), 0xb8b2a6, s * 0.72, 0.46, 0, 0, 0, (i / 6) * PI); } q.add(ball(1, 24, 16), 0xb0322a, 0.14, 0.98, 0, 0, 0, -0.08, [0.42, 0.2, 0.2]); q.add(slab(0.8, 0.14, 0.32, 0.06, 0.03), 0x2a2624, -0.5, 0.98, 0, 0, 0, 0.12); q.add(slab(0.16, 0.9, 0.24, 0.06, 0.03), 0x2a2624, -0.98, 1.42, 0, 0, 0, 0.28); q.add(ball(1, 20, 14), 0xb0322a, -0.75, 0.86, 0, 0, 0, 0.1, [0.4, 0.1, 0.14]); d.add(slab(0.5, 0.42, 0.3, 0.05, 0.03), 0x8f8a80, 0, 0.56, 0); for (let i = 0; i < 4; i++) d.add(box(0.44, 0.03, 0.36), 0xb8b2a6, 0, 0.5 + i * 0.08, 0); for (const s of [-1, 1]) { d.add(cyl(0.03, 0.95, 8), 0xb8b2a6, 0.62, 0.86, s * 0.13, 0, 0, 0.32); d.add(Stage.tube([[0.4, 1.3, 0], [0.3, 1.5, s * 0.2], [0.05, 1.55, s * 0.42]], 0.02, 14, 6), 0xb8b2a6); d.add(cyl(0.05, 1.1, 12, 0.07), 0xd0cabd, -0.55, 0.34, s * 0.2, 0, 0, PI / 2 + 0.06); } d.add(cyl(0.15, 0.14, 20), 0xe8d9a8, 0.62, 1.18, 0, 0, 0, PI / 2); k.mesh(Craft.mat('cloth'), g); d.mesh(Craft.mat('tin'), g); q.mesh(Stage.mat.plastic({ roughness: 0.25 }), g); g.position.set(9.5, 0, 4.5); g.rotation.set(0, 2.5, 0); scene.add(g); }
    return { MODEL: { ...K.MODEL, ...MODELS(K, ticks) }, exposure: 1.12, people: [{ i: 6, body: 0x2a3550, wear: ['regent', 'jacket', 'bone'] }, { i: 7, body: 0x3a2f4e, wear: ['shades', 'jacket', 'chain'] }, { i: 8, body: 0x4a5a52, wear: [['mohawk', 0x2f8a6f], 'jacket', 'scar'] }, { i: 9, body: 0x5a4a44, wear: [['bandana', 0x2f5f86], 'patch'] }].slice(0, Stage.small ? 3 : 4) };
  }

  /* ───── VIPルーム ───── */
  function vip(A, scene, K, ticks) {
    const W = A.x1 - A.x0, D = A.z1 - A.z0, MZ = (A.z0 + A.z1) / 2, { box, cyl, slab, ball, lathe } = Stage, P = Stage.bin(), M = Stage.bin(), H = 4.2;
    scene.background = lin(0x1a0d0c); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0x3a1c18), 18, 44); scene.add(new THREE.HemisphereLight(lin(0xfff0d8), lin(0x7a3a34), 1.1)); Stage.sun(scene, { pos: [2, 13, 5], at: [0, 0, -0.5], r: 10, far: 36, k: 1.05, color: 0xfff0d0, nb: 0.03 }); Stage.lamp(scene, 0xffcf8a, 1.3, 12, 0, 3.0, -0.4); Stage.lamp(scene, 0xffb070, 0.8, 8, 0, 2.6, -4.6);
    const f = Stage.paint(1024, 1024, (x, w) => { const q = Craft.seeded(12); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const c = (i + j) % 2 ? ['#e6dcc8', '#ded3bd', '#ece3d1'] : ['#4a2028', '#53252d', '#421c24']; x.save(); x.beginPath(); x.rect(i * 256, j * 256, 256, 256); x.clip(); Craft.wash(x, i * 256, j * 256, 256, 256, c, q, 60); x.strokeStyle = (i + j) % 2 ? 'rgba(150,120,90,.5)' : 'rgba(230,180,150,.25)'; x.lineWidth = 2; for (let k = 0; k < 4; k++) { let a = i * 256 + q() * 256, b = j * 256; x.beginPath(); x.moveTo(a, b); for (let n = 0; n < 7; n++) { a += (q() - 0.5) * 70; b += 40; x.lineTo(a, b); } x.stroke(); } x.restore(); } x.strokeStyle = '#c79a45'; x.lineWidth = 5; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, w); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); } }); f.wrapS = f.wrapT = THREE.RepeatWrapping; f.repeat.set(3, 2.2); Stage.plane(W, D, Stage.mat.print(f, { roughness: 0.3, envMapIntensity: 0.6 }), scene, 0, 0, MZ, -PI / 2);
    const wt = Ura.velvet();
    const wm = (n) => { const t = wt.clone(); t.needsUpdate = true; t.repeat.set(n, 1); return Stage.mat.print(t, { roughness: 0.75 }); }; Stage.plane(W, H, wm(2), scene, 0, H / 2, A.z0); Stage.plane(W, H, wm(2), scene, 0, H / 2, A.z1, 0, PI); Stage.plane(D, H, wm(1.5), scene, A.x0, H / 2, MZ, 0, PI / 2); Stage.plane(D, H, wm(1.5), scene, A.x1, H / 2, MZ, 0, -PI / 2); Stage.plane(W, D, new THREE.MeshBasicMaterial({ color: lin(0x6a4a34) }), scene, 0, H, MZ, PI / 2);
    // 金の柱と、シャンデリア
    for (const x of [-7.1, -2.5, 2.5, 7.1]) for (const z of [A.z0 + 0.25, A.z1 - 0.25]) { P.add(cyl(0.17, 3.5, 20), 0xe6dcc8, x, 2.05, z); M.add(lathe([[0.3, 0], [0.3, 0.14], [0.2, 0.24], [0.18, 0.32]], 24), 0xd9ad58, x, 0, z); M.add(lathe([[0.18, 0], [0.26, 0.16], [0.32, 0.22], [0.32, 0.34]], 24), 0xd9ad58, x, 3.7, z); }
    const L = []; [[0.95, 3.0, 14], [0.6, 3.3, 9]].forEach(([r, y, n]) => { M.add(new THREE.TorusGeometry(r, 0.03, 8, 48), 0xd9ad58, 0, y, -0.2, PI / 2); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; L.push([Math.cos(a) * r, y + 0.1, -0.2 + Math.sin(a) * r]); M.add(new THREE.OctahedronGeometry(0.05), 0xf0dca8, Math.cos(a) * r, y - 0.12, -0.2 + Math.sin(a) * r, 0, 0, 0, [0.7, 1.7, 0.7]); } }); M.add(cyl(0.03, 1.0, 10), 0xd9ad58, 0, 3.75, -0.2); for (let i = 0; i < 4; i++) M.add(cyl(0.015, 1.9, 6), 0xd9ad58, 0, 3.0, -0.2, PI / 2, 0, (i / 4) * PI); M.add(lathe([[0.001, 0], [0.14, 0.12], [0.1, 0.3], [0.03, 0.5]], 20), 0xd9ad58, 0, 2.75, -0.2);
    for (let i = 0; i < 26; i++) L.push([A.x0 + 0.5 + i * 0.56, 3.95, A.z0 + 0.12], [A.x0 + 0.5 + i * 0.56, 3.95, A.z1 - 0.12]); const bb = Stage.bulbs(scene, L, 0.055); ticks.push((t) => bb.tick(t * 0.5));
    // 額縁の肖像・ソファ・金のメダルの山
    [['peng', -4.7, '#1f4a48', '初代オーナー'], ['seven', 4.7, '#27365c', '伝説の一夜']].forEach(([id, x, c, s]) => { M.add(slab(1.7, 1.6, 0.1, 0.06, 0.04), 0xd9ad58, x, 2.35, A.z0 + 0.06); Stage.plane(1.42, 1.32, Stage.mat.print(Stage.paint(430, 400, (g, w, h) => { const q = Craft.seeded(17); Craft.wash(g, 0, 0, w, h, [c, c], q, 50); g.save(); g.translate(w / 2, h * 0.44); Slot3D.sym(g, id, 230); g.restore(); g.fillStyle = '#e6d2a0'; g.fillRect(70, h - 74, w - 140, 50); Craft.kanban(g, s, w / 2, h - 48, 32, '#3b2114', '#e6d2a0', q); Craft.tooth(g, w, h, q); }), { roughness: 0.6 }), scene, x, 2.35, A.z0 + 0.13); });
    const S = Stage.bin(); for (const s of [-1, 1]) { S.add(slab(2.7, 0.34, 0.95, 0.12, 0.06), 0x8a2434, s * 4.6, 0.36, 4.15); S.add(slab(2.7, 0.8, 0.26, 0.2, 0.08), 0x942a3a, s * 4.6, 0.84, 4.6); for (const k of [-1, 1]) S.add(slab(0.28, 0.56, 0.95, 0.12, 0.06), 0x7a1e2c, s * 4.6 + k * 1.3, 0.48, 4.15); for (let i = 0; i < 6; i++) M.add(ball(0.028, 8, 6), 0xe0b04a, s * 4.6 - 1 + i * 0.4, 0.95, 4.46); P.add(cyl(0.5, 0.9, 24), 0x4a2417, s * 6.6, 0.45, -4.9); M.add(cyl(0.54, 0.05, 28), 0xd9ad58, s * 6.6, 0.92, -4.9); for (let i = 0; i < 46; i++) { const r = Math.sqrt((i * 0.618) % 1) * 0.4, a = i * 2.4; M.add(cyl(0.09, 0.022, 16), i % 3 ? 0xe8b84c : 0xf2cf74, s * 6.6 + Math.cos(a) * r, 0.97 + (0.42 - r) * 0.9 * ((i % 5) / 5), -4.9 + Math.sin(a) * r, Math.sin(i) * 0.4, 0, Math.cos(i) * 0.4); } } S.mesh(Craft.mat('cloth'), scene); P.mesh(K.plasM, scene); M.mesh(K.metM, scene);
    return { MODEL: { ...K.MODEL, ...MODELS(K, ticks) }, exposure: 1.1, people: [{ i: 10, body: 0x2a2f3e, wear: ['white', 'hat', 'chain'] }, { i: 11, body: 0x4a3a5a, wear: ['wine', 'shades', ['bow', 0xe0b04a]] }] };
  }
  return { areas, down, build: (A, ...a) => (A.id === 'vip' ? vip : under)(A, ...a) };
})();
