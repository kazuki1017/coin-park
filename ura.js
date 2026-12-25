'use strict';

/*
 * 地下メダル場の、共通の絵と衣装。
 *   Ura.dress(ペンギン, [...]) : サングラス・リーゼント・革ジャンなど
 *   Ura.wall / neon / room    : れんがとコンクリートの壁、ネオン管、台のうしろの景色
 */
const Ura = (() => {
  const { lin, paint, TAU } = Stage, { mat, cut, brush, wash, tooth, kanban, seeded } = Craft;
  const M = {}, once = (k, f) => M[k] || (M[k] = f());
  const cloth = () => once('cloth', () => mat('cloth', { size: 1, side: THREE.DoubleSide })), pt = () => once('paint', () => mat('paint')), tin = () => once('tin', () => mat('tin')), gloss = () => once('gloss', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, envMapIntensity: 1 }));

  /* ───── 衣装。ペンギンの頭は中心が原点で、半径およそ0.6。体は足もとが原点 ───── */
  const LEATHER = 0x2a2426;
  const jacket = (p, c, open = 0.62) => {                  // 前のあいた上着と、えり
    const pts = [[0.9, 0.5], [0.955, 0.74], [0.95, 1.02], [0.86, 1.4], [0.68, 1.76], [0.52, 1.98]].map((q) => new THREE.Vector2(...q)), b = Stage.bin();
    b.add(new THREE.LatheGeometry(pts, 36, open, TAU - open * 2), c, 0, 0, 0, 0, 0, 0, [1, 1, 0.95]);
    for (const s of [-1, 1]) b.add(Stage.slab(0.26, 0.62, 0.05, 0.06, 0.02), c, s * 0.42, 1.68, 0.56, -0.42, s * 0.55, s * 0.42);
    b.mesh(cloth(), p.tilt);
  };
  const WEAR = {
    jacket: (p) => jacket(p, LEATHER), suit: (p) => jacket(p, 0x23262e, 0.4), white: (p) => jacket(p, 0xe6dcc6, 0.45), wine: (p) => jacket(p, 0x6a2030, 0.45),
    shades(p) { const b = Stage.bin(); for (const s of [-1, 1]) { b.add(Stage.slab(0.33, 0.2, 0.06, 0.07, 0.02), 0x15131a, s * 0.2, 0.08, 0.6, -0.08, s * 0.28, s * 0.06); b.add(Stage.box(0.03, 0.04, 0.5), 0x15131a, s * 0.49, 0.12, 0.3, 0, s * -0.42, 0); } b.add(Stage.box(0.12, 0.035, 0.04), 0x15131a, 0, 0.12, 0.63); b.mesh(gloss(), p.head); },
    regent(p) { const b = Stage.bin(), c = 0x221a18; b.add(Stage.ball(1, 22, 16), c, 0, 0.5, 0.36, 0.2, 0, 0, [0.4, 0.24, 0.52]); b.add(Stage.ball(1, 20, 14), c, 0, 0.3, -0.18, 0, 0, 0, [0.6, 0.42, 0.5]); for (const s of [-1, 1]) b.add(Stage.ball(1, 14, 10), c, s * 0.5, 0.16, 0.04, 0, 0, s * -0.1, [0.13, 0.36, 0.34]); b.add(Stage.ball(1, 14, 10), 0x4a3a34, 0.08, 0.68, 0.5, 0.2, 0, 0, [0.2, 0.03, 0.2]); b.mesh(gloss(), p.head); },
    mohawk(p, c = 0xc4391f) { const b = Stage.bin(); for (let i = 0; i < 9; i++) { const a = -0.85 + i * 0.27; b.add(new THREE.ConeGeometry(0.13, 0.52, 7), i % 2 ? c : 0xe0703a, 0, Math.cos(a) * 0.72, -Math.sin(a) * 0.68, -a, 0, 0, [0.6, 1, 1.25]); } b.mesh(pt(), p.head); },
    bandana(p, c = 0xa83a26) { const b = Stage.bin(); b.add(Stage.lathe([[0.645, 0.1], [0.64, 0.24], [0.52, 0.45], [0.3, 0.59], [0.001, 0.64]], 28), c); for (let i = 0; i < 9; i++) { const a = i * 0.7; b.add(Stage.ball(0.035, 8, 6), 0xf1e6cc, Math.sin(a) * 0.62, 0.24 + (i % 2) * 0.1, Math.cos(a) * 0.6); } for (const s of [-1, 1]) b.add(Stage.slab(0.16, 0.4, 0.04, 0.03, 0.01), c, s * 0.1, 0.0, -0.66, 0.3, 0, s * 0.35); b.mesh(cloth(), p.head); },
    patch(p) { const b = Stage.bin(); b.add(Stage.ball(1, 16, 12), 0x1c1715, 0.225, 0.07, 0.55, 0, 0.35, 0, [0.15, 0.15, 0.07]); b.add(new THREE.TorusGeometry(0.62, 0.02, 6, 40), 0x1c1715, 0, 0.12, 0, Math.PI / 2, 0.24, 0); b.mesh(pt(), p.head); },
    scar(p) { const b = Stage.bin(); b.add(Stage.box(0.03, 0.26, 0.02), 0xb0563f, -0.4, 0.0, 0.47, 0, -0.7, 0.35); for (const y of [-0.06, 0.02, 0.1]) b.add(Stage.box(0.1, 0.02, 0.02), 0xb0563f, -0.4 - y * 0.3, y, 0.475, 0, -0.7, 0.35); b.mesh(pt(), p.head); },
    bone(p) { const b = Stage.bin(); b.add(Stage.cyl(0.016, 0.5, 6), 0xefe6d0, 0.24, -0.1, 0.82, 0, -0.5, Math.PI / 2); for (const k of [0, 1, 2]) b.add(Stage.cyl(0.011, 0.16 - k * 0.03, 5), 0xefe6d0, 0.3 + k * 0.07, -0.1, 0.8 - k * 0.04); b.mesh(pt(), p.head); },
    chain(p) { const b = Stage.bin(); for (let i = 0; i < 22; i++) { const a = -1.25 + (i / 21) * 2.5; b.add(new THREE.TorusGeometry(0.05, 0.018, 6, 12), 0xe0b04a, Math.sin(a) * 0.66, 1.42 + (1 - Math.cos(a)) * 0.55, Math.cos(a) * 0.62 + 0.18, i % 2 ? 1.2 : 0, a, 0); } b.add(Stage.medalGeo(0.17, 0.04, 20), 0xe8b84c, 0, 1.26, 0.9, 1.35); b.mesh(tin(), p.tilt); },
    bow(p, c = 0xb0321f) { const b = Stage.bin(); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.13, 0.26, 4), c, s * 0.13, 1.74, 0.66, 0, 0, s * Math.PI / 2, [1, 1, 0.5]); b.add(Stage.ball(0.055, 10, 8), c, 0, 1.74, 0.7); b.mesh(cloth(), p.tilt); },
    hat(p) { const b = Stage.bin(); b.add(Stage.cyl(0.78, 0.05, 30), 0x2a2830, 0, 0.42, 0); b.add(Stage.cyl(0.5, 0.42, 28, 0.55), 0x2a2830, 0, 0.64, 0); b.add(Stage.cyl(0.555, 0.11, 28), 0x8a3040, 0, 0.5, 0); b.mesh(cloth(), p.head); },
    happi(p, c = 0xb8331f) { jacket(p, c, 0.42); const b = Stage.bin(); for (const s of [-1, 1]) b.add(Stage.slab(0.13, 1.25, 0.04, 0.03, 0.01), 0xf1e6cc, s * 0.42, 1.28, 0.8, -0.2, s * 0.45, s * 0.05); b.add(new THREE.TorusGeometry(0.95, 0.055, 8, 40), 0x27304a, 0, 0.88, 0, Math.PI / 2, 0, 0, [1, 0.96, 1]); b.mesh(cloth(), p.tilt); },
    omen(p) { const b = Stage.bin(); b.add(Stage.ball(1, 20, 14), 0xf4efe2, 0.42, 0.42, 0.12, 0, 0, -0.5, [0.3, 0.34, 0.16]); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.09, 0.24, 6), 0xf4efe2, 0.42 + s * 0.17 + 0.12, 0.72 - s * 0.08, 0.12, 0, 0, -0.5); for (const s of [-1, 1]) b.add(Stage.box(0.1, 0.025, 0.02), 0xc4391f, 0.46 + s * 0.1, 0.44 - s * 0.05, 0.28, 0, 0, -0.5 + s * 0.3); b.mesh(pt(), p.head); },
    mugi(p) { const b = Stage.bin(); b.add(Stage.cyl(0.95, 0.05, 32), 0xe0c07a, 0, 0.36, 0); b.add(Stage.lathe([[0.62, 0], [0.58, 0.24], [0.4, 0.4], [0.001, 0.44]], 28), 0xe8ca86, 0, 0.36, 0); b.add(Stage.cyl(0.635, 0.13, 30), 0xb8402a, 0, 0.44, 0); b.mesh(cloth(), p.head); },
    tenugui(p) { const b = Stage.bin(); for (let i = 0; i < 3; i++) b.add(Stage.slab(0.62, 0.46, 0.1, 0.05, 0.03), i % 2 ? 0x8fb4c4 : 0xf4efe0, 0, 0.6 + i * 0.09, 0, Math.PI / 2, 0, 0.1); b.mesh(cloth(), p.head); },
    yukata(p, c = 0x3f6f9a) { jacket(p, c, 0.3); const b = Stage.bin(); b.add(new THREE.TorusGeometry(0.93, 0.13, 8, 40), 0xe6d2a0, 0, 0.98, 0, Math.PI / 2, 0, 0, [1, 0.96, 1.2]); for (let i = 0; i < 14; i++) { const a = 0.7 + i * 0.37; b.add(Stage.ball(0.08, 8, 6), 0xf1ead8, Math.sin(a) * 0.93, 1.28 + (i % 2) * 0.22 - (i % 2) * 0.02, Math.cos(a) * 0.88, 0, a, 0, [1, 1, 0.3]); } b.mesh(cloth(), p.tilt); },
    ukiwa(p) { const b = Stage.bin(); for (let i = 0; i < 10; i++) b.add(new THREE.TorusGeometry(1.0, 0.2, 12, 8, TAU / 10), i % 2 ? 0xc4422a : 0xf4efe0, 0, 0.92, 0, Math.PI / 2, 0, (i / 10) * TAU); b.mesh(cloth(), p.tilt); },
    suimen(p) { const b = Stage.bin(); b.add(Stage.slab(0.92, 0.4, 0.1, 0.16, 0.03), 0xe0a93a, 0, 0.36, 0.5, -0.55); b.add(Stage.slab(0.78, 0.27, 0.12, 0.11, 0.02), 0x3f7f94, 0, 0.365, 0.51, -0.55); b.add(new THREE.TorusGeometry(0.61, 0.04, 8, 36), 0x2a3a44, 0, 0.3, 0, Math.PI / 2 - 0.12); b.mesh(gloss(), p.head); },
    zukin(p) { const b = Stage.bin(); b.add(new THREE.TorusGeometry(0.6, 0.045, 8, 36), 0xf7f4ea, 0, 0.26, 0, Math.PI / 2 - 0.1); b.add(new THREE.ConeGeometry(0.26, 0.42, 3), 0xf7f4ea, 0, 0.5, 0.5, -0.35, Math.PI, 0, [1, 1, 0.25]); b.mesh(cloth(), p.head); },
    goggles(p) { const b = Stage.bin(); b.add(new THREE.TorusGeometry(0.61, 0.05, 8, 36), 0x4a3024, 0, 0.36, 0, Math.PI / 2 - 0.2); for (const s of [-1, 1]) { b.add(Stage.cyl(0.17, 0.12, 20), 0xb98a3c, s * 0.19, 0.42, 0.5, Math.PI / 2 - 0.4, 0, 0); b.add(Stage.cyl(0.13, 0.13, 20), 0x3a5a62, s * 0.19, 0.422, 0.505, Math.PI / 2 - 0.4, 0, 0); } b.mesh(gloss(), p.head); },
  };
  // 張り子の塗りにしてから、着せる。wear: ['jacket', 'shades', ['mohawk', 色]]
  function dress(p, wear) { Craft.hariko(p.root); for (const w of wear) { const [k, ...a] = [].concat(w); WEAR[k](p, ...a); } return p; }

  /* ───── 壁 ───── */
  // れんがの上の、はがれかけたしっくい。下は青緑の腰塗り
  function wall(x, w, h, seed = 5) {
    const q = seeded(seed), W = 62, H = 25;
    x.fillStyle = '#5a3d33'; x.fillRect(0, 0, w, h);
    for (let j = 0; j * H < h; j++) for (let i = -1; i * W < w; i++) { const px = i * W + (j % 2) * W * 0.5; cut(x, [[px + 2, j * H + 2], [px + W - 2, j * H + 2], [px + W - 2, (j + 1) * H - 2], [px + 2, (j + 1) * H - 2]], ['#a35a43', '#94503c', '#ad664c', '#8a4a39'][Math.floor(q() * 4)], q, 2); }
    const G = h * 0.58;
    for (let i = 0; i < 9; i++) {                            // しっくいの残り
      const cx = (i + 0.2 + q() * 0.6) * (w / 9), cy = h * (0.12 + q() * 0.34), rx = 90 + q() * 130, ry = 40 + q() * 56, P = Array.from({ length: 11 }, (_, k) => { const a = (k / 11) * TAU, r = 0.72 + q() * 0.5; return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; });
      cut(x, P.map(([a, b]) => [a + 3, b + 4]), 'rgba(50,28,20,.5)', q, 8); cut(x, P, ['#b9ab97', '#c4b6a0', '#afa390'][i % 3], q, 8);
    }
    wash(x, 0, G, w, h - G, ['#3f6a68', '#46726f', '#386160'], q, 34); x.fillStyle = '#d9a63f'; x.fillRect(0, G - 5, w, 9);
    for (let i = 0; i < 16; i++) { const px = q() * w, py = G + q() * (h - G); cut(x, [[px, py], [px + 14 + q() * 40, py + q() * 10], [px + 10 + q() * 30, py + 14 + q() * 16], [px - 6, py + 10]], '#8a8f88', q, 5); }
    tooth(x, w, h, q, 1.1);
  }
  const wallTex = (seed) => once(`wall${seed}`, () => { const t = paint(1024, 512, (x, w, h) => wall(x, w, h, seed)); t.wrapS = THREE.RepeatWrapping; return t; });
  // 打ちっぱなしの床。ひびと、水たまりのあと
  const floorTex = () => once('floor', () => { const t = paint(1024, 1024, (x, w, h) => {
    const q = seeded(31); wash(x, 0, 0, w, h, ['#7d7a74', '#86827b', '#74716c'], q, 70);
    for (let i = 0; i < 8; i++) { x.globalAlpha = 0.35; x.fillStyle = i % 2 ? '#5f6466' : '#948f85'; x.beginPath(); x.ellipse(q() * w, q() * h, 40 + q() * 80, 20 + q() * 44, q() * 3, 0, TAU); x.fill(); } x.globalAlpha = 1;
    x.strokeStyle = 'rgba(48,44,42,.6)'; x.lineWidth = 4; for (const p of [0, 512]) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, h); x.moveTo(0, p); x.lineTo(w, p); x.stroke(); }
    x.lineWidth = 2; for (let i = 0; i < 6; i++) { let a = q() * w, b = q() * h; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 6; k++) { a += (q() - 0.5) * 120; b += q() * 60; x.lineTo(a, b); } x.stroke(); }
    tooth(x, w, h, q);
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });

  // VIPルームの、えんじの壁紙と腰板
  const velvet = () => once('velvet', () => { const t = Stage.paint(1024, 512, (x, w, h) => { const q = Craft.seeded(14); Craft.wash(x, 0, 0, w, h, ['#7a2230', '#822836', '#701e2b'], q, 60); x.globalAlpha = 0.5; x.strokeStyle = '#c98a4a'; x.lineWidth = 3; for (let j = 0; j < 6; j++) for (let i = 0; i < 16; i++) { const a = (i + (j % 2) / 2) * 64 + 16, b = j * 58 + 30; x.beginPath(); x.moveTo(a, b - 22); x.quadraticCurveTo(a + 20, b, a, b + 22); x.quadraticCurveTo(a - 20, b, a, b - 22); x.stroke(); x.beginPath(); x.arc(a, b, 5, 0, TAU); x.stroke(); } x.globalAlpha = 1; x.save(); x.beginPath(); x.rect(0, h * 0.7, w, h); x.clip(); x.translate(0, h * 0.7); Stage.wood(x, w, h * 0.3, 23, '#4a2417'); x.restore(); for (let i = 0; i < 8; i++) { x.strokeStyle = '#c79a45'; x.lineWidth = 4; x.strokeRect(i * 128 + 14, h * 0.75, 100, h * 0.2); } x.fillStyle = '#d9ad58'; x.fillRect(0, h * 0.685, w, 10); x.fillRect(0, 0, w, 14); }); t.wrapS = THREE.RepeatWrapping; return t; });

  // 貼り紙。n: どれ
  const BILL = [['ワル歓迎', '#d9c39a', '#8f2415'], ['負けても\n泣かない', '#c9d0c0', '#27476b'], ['走るな\nすべるぞ', '#e0b75a', '#2b1a10'], ['夜ふかし\n9時まで', '#d8b8a0', '#5a2a3a'], ['さがしてます\nにぼし', '#d9d0b4', '#3a3a34']];
  function bill(parent, n, w, x, y, z, ry = 0, tilt = 0.05) {
    const [s, bg, c] = BILL[n], t = once(`bill${n}`, () => paint(260, 210, (q, W, H) => { const r = seeded(n + 3), L = s.split('\n'), m = Math.max(...L.map((v) => v.length)); q.clearRect(0, 0, W, H); cut(q, [[8, 8], [W - 8, 11], [W - 11, H - 8], [10, H - 12]], bg, r, 4); L.forEach((v, k) => kanban(q, v, W / 2, H / 2 + (k - (L.length - 1) / 2) * 68, Math.min(54, 220 / m), c, bg, r)); q.fillStyle = 'rgba(236,228,206,.8)'; q.fillRect(W / 2 - 30, 0, 60, 20); }));
    const p = Stage.plane(w, w * 0.81, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, envMapIntensity: 0.2 }), parent, x, y, z, 0, ry); p.rotation.z = tilt; return p;
  }
  // スプレーの落書き
  function spray(parent, s, c, h, x, y, z, ry = 0) {
    const n = [...s].length, t = paint(n * 150 + 60, 220, (q, W, H) => { const r = seeded(n); q.clearRect(0, 0, W, H); q.font = `900 140px ${Stage.FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; [...s].forEach((v, i) => { const px = 105 + i * 150, py = 96 + (r() - 0.5) * 18; q.save(); q.translate(px, py); q.rotate((r() - 0.5) * 0.2); q.shadowColor = c; q.shadowBlur = 16; q.fillStyle = c; q.fillText(v, 0, 0); q.restore(); for (let k = 0; k < 2; k++) { const a = px + (r() - 0.5) * 90; q.fillStyle = c; q.fillRect(a, py + 40, 4, 20 + r() * 60); } }); for (let i = 0; i < 260; i++) { q.globalAlpha = r() * 0.6; q.fillStyle = c; q.beginPath(); q.arc(r() * W, r() * H, r() * 2.4, 0, TAU); q.fill(); } });
    return Stage.plane((h * (n * 150 + 60)) / 220, h, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, envMapIntensity: 0.2, depthWrite: false }), parent, x, y, z, 0, ry);
  }

  /* ───── ネオン管。うしろに、黒い板 ───── */
  function neon(parent, text, color, size, x, y, z, ry = 0) {
    const n = [...text].length, w = n * 128 + 80, h = 210, t = paint(w, h, (c) => {
      c.clearRect(0, 0, w, h); c.font = `900 118px ${Stage.FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      [...text].forEach((s, i) => { const px = 104 + i * 128, py = h / 2 + 4; c.shadowColor = color; c.shadowBlur = 34; c.strokeStyle = color; c.lineWidth = 9; c.strokeText(s, px, py); c.shadowBlur = 12; c.lineWidth = 6; c.strokeText(s, px, py); c.shadowBlur = 0; c.strokeStyle = '#fff4e4'; c.lineWidth = 2.6; c.strokeText(s, px, py); });
    });
    const W = (size * w) / h, dark = new THREE.Mesh(Stage.slab(W * 0.98, size * 0.86, 0.06 * size, 0.05 * size, 0.01 * size), new THREE.MeshStandardMaterial({ color: lin(0x1a1417), roughness: 0.7 })); dark.position.set(x - Math.sin(ry) * size * 0.05, y, z - Math.cos(ry) * size * 0.05); dark.rotation.y = ry; parent.add(dark);
    const m = Stage.plane(W, size, new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false, fog: false }), parent, x, y, z, 0, ry); m.receiveShadow = false; return m;
  }

  // 台のうしろ：地下の壁と床。z: 壁の位置 / y: 床の高さ / u: 壁の高さ
  function room(scene, z, y, u, word = null, side = 0.37) {
    const t = wallTex(5).clone(); t.needsUpdate = true; t.repeat.set(2, 1); t.offset.x = 0.12;
    Stage.plane(u * 4, u, new THREE.MeshStandardMaterial({ map: t, color: lin(0xb4a79c), roughness: 0.95, envMapIntensity: 0.3 }), scene, 0, y + u / 2, z);
    const f = floorTex().clone(); f.needsUpdate = true; f.repeat.set(5, 2.5); Stage.plane(u * 4, u * 2, new THREE.MeshStandardMaterial({ map: f, color: lin(0xa09488), roughness: 0.9, envMapIntensity: 0.3 }), scene, 0, y, z + u, -Math.PI / 2);
    [[0, -0.5], [2, 0.7], [3, -0.95], [1, 1.05]].forEach(([k, q], i) => bill(scene, k, u * 0.17, u * q, y + u * (0.56 + (i % 2) * 0.06), z + 0.05, 0, (i - 1.5) * 0.05));
    const n = word && neon(scene, word[0], word[1], u * 0.12, u * side, y + u * 0.7, z + 0.2), P = Stage.bin(); P.add(Stage.cyl(u * 0.02, u * 4, 10), 0x6b5a4a, 0, y + u * 0.95, z + u * 0.04, 0, 0, Math.PI / 2); P.add(Stage.cyl(u * 0.013, u * 4, 10), 0x8a4a32, 0, y + u * 0.905, z + u * 0.03, 0, 0, Math.PI / 2); P.mesh(tin(), scene);
    return n;
  }
  return { dress, wall, wallTex, floorTex, velvet, neon, bill, spray, room };
})();
