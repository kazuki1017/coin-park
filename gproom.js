'use strict';

/*
 * レース場（ペンギンGP だけの部屋。フロアの3D）。歩き方・カメラ・お客の動きは hall3d.js と同じ。
 *   area  : 広さと、台の置き場所。1階の左てまえの扉（id: pitin）から入る
 *   doors : 1階の入口と、部屋の中の出口の模型
 *   build : 部屋。大きい窓の向こうにコース、展示車、表彰台、コースの看板、スタートの信号
 *   show  : 1階に置く、見本の車
 */
const GPRoom = (() => {
  const { TAU, FONT, lin, paint } = Stage, { mat, wash, cut, kanban, tooth, seeded } = Craft, PI = Math.PI;
  const X = 10, Z0 = -8, Z1 = 7, H = 5, CARS = Stage.small ? [['inazuma', -6.4, -1.6, 0.7], ['hino', 6.4, -1.6, -0.7]] : [['inazuma', -6.6, -2.4, 0.7], ['hino', 6.6, -2.4, -0.7], ['suberi', -6.6, 2.4, 1.2]];
  const area = { circuit: { id: 'circuit', name: 'レース場', x0: -X, x1: X, z0: Z0, z1: Z1,
    spots: [{ id: 'gp', name: 'ペンギンGP', x: 0, z: -2.6, ry: 0, w: 3.0, d: 4.2, h: 3.4 }, { id: 'pitout', name: '1階', x: 0, z: 6.6, ry: PI, w: 2.8, d: 0.8, h: 3.0, door: 'hall', at: 'pitin', verb: '戻る' }],
    props: [...CARS.map(([, x, z]) => [x, z, 1.7, 1.7]), [0, -7.2, 3.4, 0.8], [-8.9, -7, 1.1, 1.0], [8.9, -7, 1.1, 1.0], [9.2, 3.0, 0.8, 2.0], [-9.3, 6.2, 0.7, 0.7], [-4.2, 6.5, 1.4, 0.5], [4.6, 6.5, 1.4, 0.5]] } };

  const check = (x, x0, y0, w, h, n) => { const s = h / n; for (let j = 0; j < n; j++) for (let i = 0; i * s < w; i++) { x.fillStyle = (i + j) % 2 ? '#f3ecd9' : '#1e1815'; x.fillRect(x0 + i * s, y0 + j * s, Math.min(s, w - i * s), s); } };
  const plate = (s, w, h, bg, c, size) => paint(w, h, (x) => { const r = seeded(s.length * 7 + 1); wash(x, 0, 0, w, h, bg, r, 60); x.strokeStyle = c; x.lineWidth = h * 0.045; x.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14); kanban(x, s, w / 2, h / 2, size, c, bg[0], r); tooth(x, w, h, r); });

  /* ───── 扉 ───── */
  // 1階から：半分あいたシャッターの下に、コースが見える
  const pitin = (K, ticks) => (g) => {
    const { box, slab, cyl } = Stage, T = Stage.bin(), P = Stage.bin(); P.add(box(2.6, 3.0, 0.2), 0x8f2415, 0, 1.5, -0.28); for (const s of [-1, 1]) P.add(slab(0.22, 2.5, 0.3, 0.03, 0.02), 0x5a1a10, s * 1.08, 1.25, -0.1); P.mesh(mat('paint'), g);
    K.lit(g, paint(520, 560, (x, w, h) => { view(x, w, h * 0.62, 0, 5); const q = seeded(3); wash(x, 0, h * 0.62, w, h * 0.38, ['#77716a', '#6c665f'], q, 40); cut(x, [[w * 0.44, h * 0.62], [w * 0.56, h * 0.62], [w * 0.95, h], [w * 0.05, h]], '#5b5855', q, 2); check(x, w * 0.2, h * 0.86, w * 0.6, h * 0.08, 2); }), 1.94, 2.2, 0, 1.1, -0.15, 0.95);
    for (let i = 0; i < 6; i++) T.add(box(1.96, 0.1, 0.05), i % 2 ? 0xb9b4aa : 0xa8a399, 0, 2.18 - i * 0.105, -0.08 - (i % 2) * 0.012); T.add(cyl(0.12, 2.0, 18), 0x8d887e, 0, 2.3, -0.08, 0, 0, PI / 2); T.mesh(mat('tin'), g);
    K.lit(g, plate('レース場', 560, 150, ['#1e1815', '#27201c'], '#f4c542', 92), 1.95, 0.52, 0, 2.7, -0.15, 0.95);
    const L = []; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) L.push([s * 1.08, 0.35 + i * 0.4, 0.08]); const bb = Stage.bulbs(g, L, 0.045); ticks.push((t) => bb.tick(t));
  };
  const pitout = (K) => (g) => { const P = Stage.bin(); P.add(Stage.box(2.8, 3.0, 0.2), 0x2f5f86, 0, 1.5, -0.25); P.add(Stage.box(2.1, 2.4, 0.06), 0x27476b, 0, 1.2, -0.13); P.add(Stage.box(0.02, 2.4, 0.08), 0x1b3048, 0, 1.2, -0.12); P.mesh(mat('paint'), g); for (const s of [-1, 1]) K.lit(g, paint(120, 160, (x, w, h) => { x.fillStyle = '#f0d8a0'; x.fillRect(0, 0, w, h); wash(x, 0, h * 0.6, w, h * 0.4, ['#a5542e', '#96482a'], seeded(4), 20); }), 0.5, 0.66, s * 0.52, 1.7, -0.09, 0.9); K.lit(g, plate('1階へ', 420, 140, ['#f3ecd9', '#ece2ca'], '#27476b', 88), 1.4, 0.46, 0, 2.7, -0.13, 0.9); };
  const doors = (K, ticks) => ({ pitin: pitin(K, ticks), pitout: pitout(K) });

  /* ───── 窓の向こうの、サーキット ───── */
  function view(x, w, h, off, seed) {
    const q = seeded(seed), s = x.createLinearGradient(0, 0, 0, h * 0.62); s.addColorStop(0, '#3f86bd'); s.addColorStop(0.6, '#9fcbdc'); s.addColorStop(1, '#f2dcb4'); x.fillStyle = s; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w / 170; i++) { const cx = q() * w, cy = h * (0.1 + q() * 0.26), r = h * (0.05 + q() * 0.05); for (let j = 0; j < 9; j++) { x.fillStyle = j < 4 ? 'rgba(222,214,214,.8)' : 'rgba(255,250,238,.92)'; x.beginPath(); x.ellipse(cx + (j - 4) * r * 0.75 + q() * r, cy - (j > 3 ? r * 0.3 : 0) - Math.sin((j / 8) * PI) * r * 0.6, r * (0.8 + q() * 0.5), r * 0.62, 0, 0, TAU); x.fill(); } }
    const ridge = (y, a, c, n) => { const p = [[0, h]]; for (let i = 0; i <= n; i++) p.push([(i / n) * w, h * (y - a * (0.3 + 0.7 * q()))]); p.push([w, h]); cut(x, p, c, q, 3); }; ridge(0.6, 0.16, '#8fa9b4', Math.ceil(w / 90)); ridge(0.63, 0.09, '#6f9080', Math.ceil(w / 60)); wash(x, 0, h * 0.62, w, h * 0.38, ['#7ea04a', '#729542', '#88a852'], q, 34);
    for (let i = 0; i < w / 16; i++) { const a = q() * w, b = h * (0.61 + q() * 0.03), r = h * (0.018 + q() * 0.02); x.fillStyle = ['#3f6b3a', '#4c7a40', '#365f36'][i % 3]; x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }
  }
  const panorama = (w, h) => paint(w, h, (x) => {
    const q = seeded(21); view(x, w, h, 0, 12);
    // 観客席
    cut(x, [[w * 0.1, h * 0.7], [w * 0.1, h * 0.5], [w * 0.36, h * 0.46], [w * 0.36, h * 0.7]], '#d9cfba', q, 2); for (let j = 0; j < 7; j++) for (let i = 0; i < 74; i++) { const u = i / 74, a = w * (0.108 + u * 0.246), b = h * (0.52 - u * 0.03 + j * 0.021); x.fillStyle = ['#c4391f', '#22304e', '#e0a93a', '#2f7f86', '#f3ecd9', '#3a2f4e'][Math.floor(q() * 6)]; x.beginPath(); x.arc(a + q() * 4, b, h * 0.0075, 0, TAU); x.fill(); } cut(x, [[w * 0.09, h * 0.49], [w * 0.09, h * 0.465], [w * 0.37, h * 0.42], [w * 0.37, h * 0.445]], '#b83018', q, 2);
    // コース：奥から手前へ
    const road = (o, c) => { x.strokeStyle = c; x.lineCap = 'butt'; for (let i = 0; i < 90; i++) { const u = i / 90, v = (i + 1.6) / 90, f = (k) => [w * (0.98 - 0.86 * k + 0.13 * Math.sin(k * 7)), h * (0.69 + 0.2 * k * k + 0.03 * Math.sin(k * 5))], [a, b] = f(u), [c2, d] = f(v); x.lineWidth = h * (0.022 + 0.085 * u * u) * o; x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); } }; road(1.32, '#efe6d2'); road(1.16, '#5f5c59'); road(0.05, '#f3ecd9');
    [[0.3, '#c4391f'], [0.42, '#2f6ea0'], [0.47, '#e0a93a'], [0.72, '#2f7f5c'], [0.8, '#f3ecd9']].forEach(([k, c]) => { const a = w * (0.98 - 0.86 * k + 0.13 * Math.sin(k * 7)), b = h * (0.69 + 0.2 * k * k + 0.03 * Math.sin(k * 5)), s = h * (0.016 + 0.05 * k * k); x.fillStyle = 'rgba(30,24,20,.4)'; x.fillRect(a - s * 1.5, b - s * 0.05, s * 3, s * 0.3); x.fillStyle = c; x.beginPath(); x.ellipse(a, b - s * 0.35, s * 1.5, s * 0.42, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(a, b - s * 0.8, s * 0.38, 0, TAU); x.fill(); x.fillStyle = '#1e1815'; for (const e of [-0.9, 0.9]) { x.beginPath(); x.arc(a + e * s, b, s * 0.36, 0, TAU); x.fill(); } });
    tooth(x, w, h, q);
  });

  /* ───── コースの看板：全部のコースの形 ───── */
  const courses = () => paint(1500, 700, (x, w, h) => {
    const q = seeded(8); wash(x, 0, 0, w, h, ['#23483f', '#1f4239', '#274e45'], q, 70); x.strokeStyle = '#a5713c'; x.lineWidth = 26; x.strokeRect(13, 13, w - 26, h - 26); x.lineJoin = 'round';
    GPCourse.LIST.forEach((c, i) => { const T = GP.shape(c.id), n7 = Math.ceil(GPCourse.LIST.length / 2), cx = w / 2 + ((i % n7) - (n7 - 1) / 2) * (1400 / n7), cy = 170 + Math.floor(i / n7) * 320, [a, b, d, e] = [Math.min(...T.X), Math.max(...T.X), Math.min(...T.Z), Math.max(...T.Z)], k = Math.min(164 / (b - a), 150 / (e - d)); for (const [l, s] of c.long ? [[9, 'rgba(0,0,0,.35)'], [5, '#f3ecd9']] : [[15, 'rgba(0,0,0,.35)'], [8, '#f3ecd9']]) { x.lineWidth = l; x.strokeStyle = s; x.beginPath(); for (let n = 0; n < T.n; n += Math.round(T.n / 180)) x.lineTo(cx + (T.X[n] - (a + b) / 2) * k, cy + (T.Z[n] - (d + e) / 2) * k); x.closePath(); x.stroke(); } x.fillStyle = '#e0482a'; x.beginPath(); x.arc(cx + (T.X[0] - (a + b) / 2) * k, cy + (T.Z[0] - (d + e) / 2) * k, 11, 0, TAU); x.fill(); x.font = `900 34px ${FONT}`; x.textAlign = 'center'; x.fillStyle = '#f4d488'; x.fillText(c.name, cx, cy + 128); });
  });

  /* ───── 1階に置く、見本の車 ───── */
  function show(scene, ticks, x, z) {
    const { cyl } = Stage, M = Stage.bin(), R = Stage.bin(); R.add(cyl(1.42, 0.16, 48), 0x8f2415, 0, 0.08, 0); R.add(cyl(1.3, 0.03, 48), 0x2b2320, 0, 0.175, 0); const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); R.mesh(mat('paint'), g);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; M.add(cyl(0.03, 0.8, 10), 0xd9ad58, Math.cos(a) * 1.72, 0.4, Math.sin(a) * 1.72); M.add(cyl(0.12, 0.04, 18), 0xd9ad58, Math.cos(a) * 1.72, 0.02, Math.sin(a) * 1.72); const b = a + TAU / 6, p = []; for (let j = 0; j <= 6; j++) { const u = j / 6; p.push([(Math.cos(a) * (1 - u) + Math.cos(b) * u) * 1.72, 0.76 - Math.sin(u * PI) * 0.13, (Math.sin(a) * (1 - u) + Math.sin(b) * u) * 1.72]); } R.add(Stage.tube(p, 0.022, 14, 6), 0xb83018); } M.mesh(mat('tin'), g); R.mesh(mat('cloth'), g);
    const c = Race3D.car(Race3D.CARS[7]); c.root.scale.setScalar(0.56); c.flat(0, 0.19, 0, 0); c.blob.visible = false; const t0 = new THREE.Group(); t0.add(c.root); g.add(t0); ticks.push((t) => { t0.rotation.y = t * 0.25; });
  }

  /* ───── 部屋 ───── */
  function build(A, scene, K, ticks) {
    const { box, cyl, slab, plane } = Stage, W = X * 2, D = Z1 - Z0, MZ = (Z0 + Z1) / 2, small = Stage.small, P = Stage.bin(), T = Stage.bin(), C = Stage.bin(), V = Stage.bin();
    scene.background = lin(0xbfd6de); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0xe6dcc8), 26, 60); scene.add(new THREE.HemisphereLight(lin(0xf4f6ff), lin(0x86786a), 0.92)); Stage.sun(scene, { pos: [-5, 12, 3], at: [0, 0, -1], r: 12, far: 40, k: 1.35, color: 0xfff0d6, nb: 0.03 }); Stage.lamp(scene, 0xffe2b0, 0.9, 12, 0, 4.2, -2);
    // 床：みがいたコンクリート。まん中に、スタートの線と、ならぶ位置のしるし
    const fl = paint(small ? 1024 : 2048, small ? 768 : 1536, (x, w, h) => { const q = seeded(15), k = w / 20; wash(x, 0, 0, w, h, ['#918d86', '#89857e', '#98948c', '#8e8a83'], q, 80); x.strokeStyle = 'rgba(70,64,58,.35)'; x.lineWidth = k * 0.03; for (let i = 5; i < 20; i += 5) { x.beginPath(); x.moveTo(i * k, 0); x.lineTo(i * k, h); x.moveTo(0, i * k); x.lineTo(w, i * k); x.stroke(); } x.fillStyle = '#6a6661'; x.fillRect(k * 7, 0, k * 6, h); wash(x, k * 7, 0, k * 6, h, ['#65615c', '#6b6762', '#5f5b57'], q, 40); for (const s of [7, 12.8]) for (let j = 0; j < 30; j++) { x.fillStyle = j % 2 ? '#efe6d2' : '#b83018'; x.fillRect(k * s, j * k * 0.5, k * 0.2, k * 0.5); } check(x, k * 7.2, k * 8.4, k * 5.6, k * 0.9, 3); x.strokeStyle = '#efe6d2'; x.lineWidth = k * 0.09; for (const [a, b] of [[7.9, 10.0], [10.6, 11.0]]) { x.beginPath(); x.moveTo(k * a, k * (b + 1.6)); x.lineTo(k * a, k * b); x.lineTo(k * (a + 1.6), k * b); x.lineTo(k * (a + 1.6), k * (b + 1.6)); x.stroke(); } x.strokeStyle = 'rgba(24,20,18,.42)'; x.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = k * (8.3 + q() * 3.2), b = k * (9.4 + q() * 2); x.lineWidth = k * 0.16; for (const e of [0, 0.75]) { x.beginPath(); x.moveTo(a + e * k, b); x.quadraticCurveTo(a + (e + q() * 0.3) * k, b + k * 1.6, a + (e + 0.2 - q() * 0.6) * k, b + k * 3.4); x.stroke(); } } tooth(x, w, h, q); });
    plane(W, D, Stage.mat.print(fl, { roughness: 0.32, envMapIntensity: 0.7 }), scene, 0, 0, MZ, -PI / 2);
    // 壁：下は赤と白のしま、上は白いレンガ
    const wall = (len, x, z, ry, sd) => { const n = Math.round(len * (small ? 60 : 90)), t = paint(n, Math.round(n * H / len), (c, w, h) => { const q = seeded(sd), k = h / H; c.fillStyle = '#e4dccb'; c.fillRect(0, 0, w, h); for (let j = 0; j * 0.22 < H; j++) for (let i = -1; i * 0.5 < len; i++) { const v = q(); c.fillStyle = v < 0.3 ? '#ece5d5' : v < 0.7 ? '#e6decd' : '#ddd4c2'; c.fillRect((i * 0.5 + (j % 2) * 0.25) * k + 1, j * 0.22 * k + 1, 0.5 * k - 2, 0.22 * k - 2); } wash(c, 0, h - 1.1 * k, w, 1.1 * k, ['#a92a1a', '#b5301e', '#9f2616'], q, 46); check(c, 0, h - 1.34 * k, w, 0.24 * k, 2); tooth(c, w, h, q); }); plane(len, H, Stage.mat.print(t, { roughness: 0.9 }), scene, x, H / 2, z, 0, ry); };
    wall(W, 0, Z0, 0, 1); wall(W, 0, Z1, PI, 2); wall(D, -X, MZ, PI / 2, 3); wall(D, X, MZ, -PI / 2, 4); plane(W, D, new THREE.MeshLambertMaterial({ color: lin(0x6f7478), emissive: lin(0x4a4e52), emissiveIntensity: 0.5 }), scene, 0, H, MZ, PI / 2);
    // 屋根の骨組みと、天井の明かり
    for (let i = 0; i < 5; i++) { const z = Z0 + 1.5 + i * 3; for (const y of [H - 0.12, H - 0.6]) V.add(box(W, 0.09, 0.12), 0xc8402a, 0, y, z); for (let k = 0; k < 20; k++) V.add(box(0.05, 0.68, 0.05), 0xb83822, -X + 0.5 + k, H - 0.36, z, 0, 0, k % 2 ? 0.76 : -0.76); } for (const x of [-X + 0.12, X - 0.12]) for (const i of [0, 1, 3, 4]) V.add(box(0.2, H, 0.24), 0x9f2f1e, x, H / 2, Z0 + 1.5 + i * 3); V.mesh(mat('paint'), scene);
    { const tube = new THREE.MeshBasicMaterial({ color: lin(0xfff4dc).multiplyScalar(1.7), toneMapped: false }), b = []; for (const x of [-6, 0, 6]) for (const z of [-3.5, 2.5]) { T.add(box(2.5, 0.07, 0.4), 0xb9b4aa, x, H - 0.72, z); b.push([x, z]); } const m = new THREE.InstancedMesh(box(2.3, 0.05, 0.1), tube, b.length * 2), d = new THREE.Object3D(); b.forEach(([x, z], i) => [-0.1, 0.1].forEach((e, k) => { d.position.set(x, H - 0.78, z + e); d.updateMatrix(); m.setMatrixAt(i * 2 + k, d.matrix); })); scene.add(m); }
    // 大きい窓と、向こうのコース
    { const v = plane(15.4, 2.7, Stage.mat.lit(panorama(small ? 1400 : 2600, small ? 246 : 456), 1.0), scene, 0, 3.05, Z0 + 0.05); v.receiveShadow = false; for (let i = 0; i <= 6; i++) P.add(box(0.12, 2.8, 0.16), 0x3a4a52, -7.7 + i * (15.4 / 6), 3.05, Z0 + 0.1); for (const y of [1.66, 4.44]) P.add(box(15.6, 0.14, 0.2), 0x3a4a52, 0, y, Z0 + 0.1); }
    // 表彰台：上位の3羽
    [[0, 0.75, '1', 0xe0b04a], [-2.0, 0.5, '2', 0xb9bcc0], [2.0, 0.34, '3', 0xb87a4a]].forEach(([x, h, n, c], i) => { P.add(slab(1.9, h, 1.3, 0.05, 0.02), 0xf0e8d6, x, h / 2, -7.15); P.add(box(1.94, 0.07, 1.34), c, x, h, -7.15); K.lit(scene, paint(160, 160, (q) => { q.clearRect(0, 0, 160, 160); kanban(q, n, 80, 84, 140, '#b83018', '#f0e8d6', seeded(i + 2)); }), Math.min(0.42, h * 0.8), Math.min(0.42, h * 0.8), x, h / 2, -6.49, 0.2).material.transparent = true;
      const p = Figures.penguin({ body: [0x22304e, 0x3a2f4e, 0x2f4a5a][i], color: [0xc4391f, 0x2f7f86, 0xe0a93a][i] }); Ura.dress(p, ['goggles']); p.root.scale.setScalar(0.46); p.root.position.set(x, h + 0.04, -7.15); scene.add(p.root); ticks.push((t, dt) => p.pose((t + i * 2.3) % 7 < (i ? 1.6 : 3) ? 'win' : 'idle', t + i, dt)); });
    { const G = Stage.bin(); G.add(Stage.lathe([[0.001, 0], [0.16, 0], [0.16, 0.05], [0.04, 0.09], [0.035, 0.22], [0.13, 0.32], [0.17, 0.5], [0.15, 0.5], [0.001, 0.34]], 26), 0xe8bc50, 0.62, 0.79, -6.85); for (const s of [-1, 1]) G.add(new THREE.TorusGeometry(0.075, 0.014, 8, 20), 0xe8bc50, 0.62 + s * 0.18, 1.18, -6.85); G.mesh(K.metM, scene); }
    // 展示車：ゆっくり回る台
    CARS.forEach(([kind, x, z, ry], i) => { P.add(cyl(1.62, 0.2, 52), 0xf0e8d6, x, 0.1, z); P.add(cyl(1.64, 0.06, 52), 0xb83018, x, 0.05, z); const g = new THREE.Group(); g.position.set(x, 0.205, z); scene.add(g); const c = Race3D.car({ ...(Race3D.CARS.find((o) => o.kind === kind) || Race3D.CARS[i]), kind }); c.root.scale.setScalar(0.68); c.flat(0, 0, 0, 0); g.add(c.root); ticks.push((t) => { g.rotation.y = ry + Math.sin(t * 0.18 + i * 2) * 0.9; }); });
    // タイヤの山・工具だな・ドラム缶
    const tyre = (x, y, z, c = 0x2a2624) => { C.add(new THREE.TorusGeometry(0.33, 0.135, 12, 30), c, x, y + 0.135, z, PI / 2); T.add(cyl(0.2, 0.18, 20), 0xc9c4b8, x, y + 0.135, z); }; for (const s of [-1, 1]) for (const [x, z, n] of [[8.4, -7.3, 5], [9.3, -7.2, 4], [8.8, -6.4, 3]]) for (let j = 0; j < n; j++) tyre(s * x + Math.sin(j * 3 + x) * 0.03, j * 0.27, z, j % 2 ? 0x2a2624 : 0x35302d);
    P.add(slab(1.1, 1.0, 1.5, 0.05, 0.02), 0xb83018, 9.3, 0.62, 2.0); for (let i = 0; i < 4; i++) { P.add(box(0.03, 0.19, 1.34), 0xcf4a30, 8.73, 0.28 + i * 0.23, 2.0); T.add(box(0.04, 0.03, 0.7), 0xd8d2c4, 8.7, 0.33 + i * 0.23, 2.0); } T.add(cyl(0.3, 0.9, 24), 0x2f5f86, 9.4, 0.45, 3.7); T.add(cyl(0.3, 0.9, 24), 0xd9a93a, 9.3, 0.45, 4.5); for (const z of [3.7, 4.5]) for (const y of [0.02, 0.32, 0.6, 0.88]) T.add(new THREE.TorusGeometry(0.305, 0.018, 6, 28), 0x9a958a, z > 4 ? 9.3 : 9.4, y, z, PI / 2); C.add(new THREE.ConeGeometry(0.2, 0.6, 20), 0xe0602a, -9.3, 0.33, 6.2); C.add(box(0.46, 0.05, 0.46), 0xe0602a, -9.3, 0.03, 6.2); C.add(cyl(0.125, 0.1, 20, 0.105), 0xf3ecd9, -9.3, 0.36, 6.2);
    for (const s of [-1, 1]) { const x = s > 0 ? 4.6 : -4.2; C.add(slab(2.6, 0.14, 0.6, 0.05, 0.03), 0x2f5f86, x, 0.48, 6.4); C.add(slab(2.6, 0.45, 0.1, 0.05, 0.03), 0x2f5f86, x, 0.86, 6.72, -0.1); for (const k of [-1, 1]) T.add(box(0.07, 0.44, 0.5), 0x9a958a, x + k * 1.05, 0.22, 6.4); }
    // コースの看板と、壁の札
    { const c = plane(5.4, 2.52, Stage.mat.print(courses(), { roughness: 0.85, emissive: lin(0xffffff), emissiveIntensity: 0 }), scene, X - 0.06, 2.75, -0.5, 0, -PI / 2); c.receiveShadow = true; plane(3.6, 0.96, Stage.mat.lit(plate('3周 勝負', 900, 240, ['#27476b', '#21405f'], '#f3ecd9', 150), 0.7), scene, -X + 0.06, 3.0, -0.5, 0, PI / 2); }
    [['カーブはドリフト', -5.6], ['前の車にくっつけ', 5.6]].forEach(([s, x], i) => plane(2.9, 0.78, Stage.mat.print(plate(s, 720, 194, i ? ['#f4c542', '#ecba36'] : ['#f3ecd9', '#ece2ca'], '#8f2415', 82), { roughness: 0.8 }), scene, x, 2.6, Z1 - 0.05, 0, PI));
    // 頭の上の、スタートの信号。順につき、消えたら、また最初から
    { const y = 3.5, z = 0.9; T.add(cyl(0.06, 6.4, 14), 0x8d887e, 0, y + 0.42, z, 0, 0, PI / 2); for (const s of [-1, 1]) T.add(cyl(0.05, H - y - 0.4, 12), 0x8d887e, s * 2.6, (H + y + 0.4) / 2, z); P.add(slab(3.2, 0.66, 0.24, 0.08, 0.03), 0x1e1815, 0, y, z); const ms = Array.from({ length: 5 }, (_, i) => { const m = new THREE.MeshBasicMaterial({ color: lin(0x3a1410), toneMapped: false }), q = new THREE.Mesh(new THREE.CircleGeometry(0.2, 28), m); q.position.set(-1.2 + i * 0.6, y, z + 0.13); scene.add(q); return m; }), on = lin(0xff3a20).multiplyScalar(1.5), off = lin(0x3a1410); ticks.push((t) => { const k = Math.floor(t % 8.5); ms.forEach((m, i) => m.color.copy(k > i && k < 6 ? on : off)); }); }
    // 三角の旗
    { const pts = []; for (const [z, sw] of [[-0.6, 0.5], [4.2, 0.6]]) for (let i = 0; i < 40; i++) { const u = (i % 20) / 20; pts.push([-X + (i / 40) * W, 4.1 - Math.sin(u * PI) * sw, z, i]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0.2, 0, 0, 0, -0.42, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 2, 1]); const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), pts.length), d = new THREE.Object3D(); pts.forEach((p, i) => m.setColorAt(i, lin([0xc4391f, 0xf3ecd9, 0x2f6ea0, 0xe8b23a][i % 4]))); ticks.push((t) => { pts.forEach(([x, y, z], i) => { d.position.set(x, y, z); d.rotation.set(Math.sin(t * 1.6 + i * 0.7) * 0.22, 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; }); m.frustumCulled = false; scene.add(m); }
    P.mesh(mat('paint'), scene); T.mesh(mat('tin'), scene); C.mesh(mat('cloth'), scene);
    return { MODEL: { ...K.MODEL, gp: (g) => { const q = new THREE.Group(), b = Stage.bin(); q.scale.setScalar(1.18); g.add(q); K.MODEL.gp(q, b); b.mesh(K.plasM, q); } }, exposure: 1.02, people: [{ i: 23, body: 0x22304e, color: 0xe0482a, wear: ['goggles'] }, { i: 24, body: 0x4a3428, color: 0xf0c040, band: 'hachimaki' }].slice(0, small ? 1 : 2) };
  }
  return { area, doors, show, build };
})();
