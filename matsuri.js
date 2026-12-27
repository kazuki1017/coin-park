'use strict';

/*
 * 縁日（フロアの外）。日の落ちた神社の参道に、6つの屋台がならぶ。
 *   Matsuri.dusk / town / maku : 台のうしろに描く、夕やけと町なみ、紅白の幕
 *   Matsuri.yatai / lanterns   : 屋台とちょうちんの模型
 *   Matsuri.pads               : 遊んでいるあいだの、色つきの大きいボタン
 *   Matsuri.area / build       : 歩けるフロア（hall3d.js から使う）
 */
const Matsuri = (() => {
  const { TAU, lin, paint } = Stage, { mat, cut, brush, wash, tooth, kanban, seeded } = Craft, PI = Math.PI;
  const M = {}, once = (k, f) => M[k] || (M[k] = f());

  /* ───── 絵 ───── */
  // 夕やけの空。上から下へ、色を塗りかさねる
  function dusk(x, w, h, q, G = 0.7) {
    const cs = [['#50567c', '#595e84', '#494f74'], ['#80698a', '#8a708c', '#765f82'], ['#bd7c74', '#c98679', '#b1716e'], ['#e39a5f', '#eba868', '#d98c58'], ['#f0bd78', '#f4c885', '#e9b06c']], H = (h * G) / cs.length;
    cs.forEach((c, i) => wash(x, 0, i * H, w, H + 3, c, q, Math.max(26, H * 0.4)));
    for (let i = 1; i < cs.length; i++) for (let k = 0; k < 9; k++) { const a = q() * w, y = i * H + (q() - 0.5) * H * 0.5; brush(x, a, y, a + 180 + q() * 380, y + (q() - 0.5) * 8, 12 + q() * 16, cs[i - (k % 2)][0], q, 0.6); }
    for (let i = 0; i < 6; i++) { const a = q() * w, y = h * (0.1 + q() * 0.34); for (let k = 0; k < 3; k++) brush(x, a + k * 30, y + k * 9, a + 200 + k * 44, y + k * 9 - 5, 9, ['#d98f86', '#a77688', '#e8ab80'][k], q, 0.7); }
  }
  // 遠くの山と、屋根と、森
  function town(x, w, h, q, G = 0.7) {
    const y = h * G; cut(x, [[0, y - h * 0.1], [w * 0.16, y - h * 0.18], [w * 0.34, y - h * 0.09], [w * 0.6, y - h * 0.2], [w * 0.8, y - h * 0.1], [w, y - h * 0.16], [w, y + 9], [0, y + 9]], '#6a5a78', q, 9);
    for (let i = 0; i < 15; i++) { const a = (i / 15) * w + q() * 20, b = w * (0.05 + q() * 0.03), t = y - h * (0.045 + q() * 0.05); cut(x, [[a, y + 9], [a, t], [a + b * 0.5, t - h * 0.032], [a + b, t], [a + b, y + 9]], ['#3f3a52', '#4a4058', '#37344a'][i % 3], q, 3); if (i % 2) { x.fillStyle = '#f2c063'; x.fillRect(a + b * 0.3, t + h * 0.012, b * 0.16, h * 0.014); x.fillRect(a + b * 0.54, t + h * 0.012, b * 0.16, h * 0.014); } }
    for (const [u, k] of [[0.02, 1], [0.93, 1.15], [0.99, 0.8]]) for (let i = 0; i < 20; i++) { const r = h * 0.06 * k; x.fillStyle = ['#2c3a3a', '#334441', '#263233'][i % 3]; x.beginPath(); x.ellipse(w * u + (q() - 0.5) * r * 4, y - r * (0.4 + q() * 4), r * (0.6 + q() * 0.5), r * (0.5 + q() * 0.4), 0, 0, TAU); x.fill(); }
  }
  // 紅白の幕。n: 縦じまの数
  function maku(x, px, py, w, h, q, n = 12, a = '#b8331f', b = '#efe6d2') {
    const s = w / n; for (let i = 0; i < n; i++) { const X = px + i * s, d = Math.sin(i * 1.7) * h * 0.02; cut(x, [[X, py], [X + s + 1, py], [X + s + 1, py + h + d], [X + s / 2, py + h - h * 0.02 + d], [X, py + h + d]], i % 2 ? b : a, q, 3); brush(x, X + s * 0.72, py + 8, X + s * 0.68, py + h - 10, s * 0.2, i % 2 ? 'rgba(150,120,96,.3)' : 'rgba(70,14,6,.34)', q, 0.4); brush(x, X + s * 0.24, py + 8, X + s * 0.26, py + h * 0.86, s * 0.12, i % 2 ? 'rgba(255,252,240,.5)' : 'rgba(224,92,64,.4)', q, 0.5); }
    brush(x, px - 6, py + 4, px + w + 6, py + 4, 13, '#3a2a44', q, 0);
  }
  // 台のうしろの、大きな絵。draw(x, w, h, q)
  function back(scene, W, H, y, z, draw, seed = 7) { const p = Stage.plane(W, H, new THREE.MeshBasicMaterial({ map: paint(2048, Math.round((2048 * H) / W), (x, w, h) => { const q = seeded(seed); draw(x, w, h, q); tooth(x, w, h, q, 1.1); }), fog: false }), scene, 0, y, z); p.receiveShadow = false; return p; }
  // 板や紙に、筆で書いた字
  const board = (s, w, h, bg, c, size, o = {}) => paint(w, h, (x) => { const q = seeded(o.seed || s.length + 2); wash(x, 0, 0, w, h, bg, q, 34); if (o.line) { x.strokeStyle = o.line; x.lineWidth = Math.max(4, h * 0.03); x.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12); } const L = [].concat(s); L.forEach((v, i) => kanban(x, v, w / 2, h / 2 + (i - (L.length - 1) / 2) * size * 1.15, size, c, bg[0], q)); tooth(x, w, h, q); });

  /* ───── 模型 ───── */
  const paper = () => once('paper', () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }));
  // ちょうちん。list: [[x, y, z, 色の番号], ...]  r: 大きさ
  function lanterns(parent, list, r = 0.16) {
    const b = Stage.bin(), k = Stage.bin(), C = [0xe0482a, 0xf0d9a4, 0xe89a3a];
    for (const [x, y, z, c = 0] of list) { b.add(Stage.lathe([[r * 0.42, 0], [r * 0.82, r * 0.3], [r, r * 0.95], [r * 0.82, r * 1.6], [r * 0.42, r * 1.9]], 14), C[c], x, y - r * 0.95, z); for (const s of [0, 1]) k.add(Stage.cyl(r * 0.46, r * 0.2, 14), 0x2b1c18, x, y + (s ? 1 : -1) * r, z); for (const t of [-0.5, 0, 0.5]) k.add(new THREE.TorusGeometry(r * (0.98 - Math.abs(t) * 0.2), r * 0.022, 4, 18), [0x9c2a16, 0xb89a62, 0xa8641c][c], x, y + t * r, z, PI / 2); }
    const m = b.mesh(paper(), parent); m.castShadow = m.receiveShadow = false; k.mesh(mat('cloth'), parent).castShadow = false; return m;
  }
  // 糸にさがった、ちょうちんの列
  function string(parent, a, b, n, r, sag = 0.5) { const L = [], P = []; for (let i = 0; i <= n; i++) { const k = i / n, p = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k); p[1] -= Math.sin(k * PI) * sag; P.push(p); if (i && i < n) L.push([p[0], p[1] - r * 1.5, p[2], i % 2]); } Stage.bin().add(Stage.tube(P, r * 0.08, 40, 5), 0x2b1c18).mesh(mat('cloth'), parent).castShadow = false; return lanterns(parent, L, r); }
  // 屋台の屋根と柱。前にたれる布に、字を書く
  function yatai(g, o) {
    const { w, d = 1.7, h = 2.5, c = [0xb8331f, 0xefe6d2], word, z = 0 } = o, W = Stage.bin(), T = Stage.bin(), n = 9; for (const s of [-1, 1]) for (const e of [-1, 1]) W.add(Stage.box(0.09, h, 0.09), 0x7d5a36, s * w * 0.48, h / 2, z + e * d * 0.44); W.add(Stage.box(w, 0.08, 0.08), 0x8a653f, 0, h - 0.04, z + d * 0.44); W.mesh(mat('wood', { axis: 'y' }), g);
    for (let i = 0; i < n; i++) for (const e of [-1, 1]) T.add(Stage.box(w * 1.1 / n, 0.04, d * 0.68), c[i % 2], (i - (n - 1) / 2) * w * 1.1 / n, h + 0.24, z + e * d * 0.31, e * 0.42); T.mesh(mat('cloth'), g);
    const p = Stage.plane(w * 1.1, 0.52, new THREE.MeshStandardMaterial({ map: once('no' + word, () => paint(1024, 240, (x, a, b) => { const q = seeded(word.length + 3), C = [...word], bg = '#' + c[0].toString(16).padStart(6, '0'); wash(x, 0, 0, a, b, [bg, bg], q, 40); kanban(x, word, a / 2, b * 0.47, Math.min(170, (a * 0.8) / C.length), '#f3e8cc', bg, q, 0.12); for (let i = 0; i <= 12; i++) { x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc((i / 12) * a, b + 6, 26, 0, TAU); x.fill(); } x.globalCompositeOperation = 'source-over'; tooth(x, a, b, q); })), transparent: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.25, emissive: lin(0x4a2a18), emissiveIntensity: 0.5 }), g, 0, h - 0.18, z + d * 0.62); p.rotation.x = 0.08;
    return p;
  }
  // 台の場面。光は、夕方の横からの光と、ちょうちんの明かり
  function scene(o) { const s = Craft.scene({ fov: 30, w: 400, h: 310, r: 8, bg: 0x8a6f84, sun: [-7, 10, 9], k: 1.15, hemi: 0.95, ...o }); if (o.warm !== 0) Stage.lamp(s.scene, 0xffb060, o.warm || 1.1, 16, 0, 5.4, 4); return s; }
  const pen = (parent, o, s, x, y, z, ry, wear) => { const p = Figures.penguin(o); if (wear) Ura.dress(p, wear); else Craft.hariko(p.root); p.root.scale.setScalar(s); p.root.position.set(x, y, z); p.root.rotation.y = ry; parent.add(p.root); return p; };

  /* ───── ボタン ───── */
  // list: [[字, 色の名前], ...]  down(i) / up(i): 押した・離した
  function pads(list, down, up = () => {}) {
    const row = Booth.mk('div', 'mt-pads n' + list.length), el = list.map(([s, c], i) => { const e = Booth.btn('primary mt-pad ' + c, s); e.addEventListener('pointerdown', (v) => { if (e.disabled) return; v.preventDefault(); try { e.setPointerCapture(v.pointerId); } catch { /* 合成した操作 */ } down(i); }); for (const n of ['pointerup', 'pointercancel']) e.addEventListener(n, () => up(i)); e.addEventListener('contextmenu', (v) => v.preventDefault()); e.addEventListener('keydown', (v) => { if (v.key === 'Enter' && !v.repeat) down(i); }); e.addEventListener('keyup', (v) => { if (v.key === 'Enter') up(i); }); return e; });
    row.append(...el); row.el = el; return row;
  }

  /* ───── フロア ───── */
  const area = {
    ennichi: {
      id: 'ennichi', name: '縁日', x0: -11, x1: 11, z0: -8, z1: 7,
      spots: [
        { id: 'taiko', name: '太鼓', x: -4.8, z: -6.0, ry: 0, w: 3.2, d: 2.2, h: 3.0 },
        { id: 'korobu', name: 'だるまさんがころんだ', x: 4.8, z: -6.0, ry: 0, w: 3.0, d: 2.0, h: 3.0 },
        { id: 'kingyo', name: '金魚すくい', x: -9.4, z: -1.4, ry: PI / 2, w: 3.2, d: 2.0, h: 2.9 },
        { id: 'hajiki', name: 'メダルはじき', x: -9.4, z: 3.4, ry: PI / 2, w: 3.0, d: 1.8, h: 2.9 },
        { id: 'janken', name: 'じゃんけん', x: 9.4, z: -1.4, ry: -PI / 2, w: 3.0, d: 1.8, h: 2.9 },
        { id: 'hata', name: '旗あげ', x: 9.4, z: 3.4, ry: -PI / 2, w: 3.0, d: 1.8, h: 2.9 },
        { id: 'obakein', name: 'おばけ屋敷', x: -9.7, z: -6.3, ry: PI / 2, w: 2.6, d: 1.3, h: 3.0, door: 'obake', at: 'deru', verb: '入る' },
        { id: 'modoru', name: '店の中', x: 0, z: 6.6, ry: PI, w: 2.6, d: 0.8, h: 3.0, door: 'hall', at: 'deguchi', verb: '戻る' },
      ],
      props: [[0, -7.0, 1.5, 0.9], [-3.6, 5.6, 1.0, 0.45], [3.6, 5.6, 1.0, 0.45]],
    },
  };
  // 1階の壁の、のれんの出口
  const deguchi = (K) => (g, b) => {
    const W = Stage.bin(); for (const s of [-1, 1]) W.add(Stage.box(0.16, 2.9, 0.3), 0x6b4a30, s * 1.12, 1.45, 0); W.add(Stage.box(2.7, 0.2, 0.36), 0x6b4a30, 0, 2.86, 0); W.add(Stage.box(2.4, 0.06, 0.5), 0x8a653f, 0, 0.03, 0.1); W.mesh(mat('wood', { axis: 'y' }), g);
    K.lit(g, paint(480, 600, (x, w, h) => { const q = seeded(4); dusk(x, w, h, q, 0.78); town(x, w, h, q, 0.74); wash(x, 0, h * 0.76, w, h * 0.24, ['#8a7058', '#94795f', '#7d644e'], q, 26); for (let i = 0; i < 9; i++) { x.fillStyle = ['#e0482a', '#f3dca8'][i % 2]; x.beginPath(); x.ellipse(28 + i * 53, 176 + Math.sin(i * 0.8) * 24, 15, 19, 0, 0, TAU); x.fill(); } tooth(x, w, h, q); }), 2.1, 2.75, 0, 1.4, -0.18, 0.75);
    for (let i = 0; i < 4; i++) Stage.plane(0.5, 0.92, new THREE.MeshStandardMaterial({ map: paint(150, 276, (x, w, h) => { const q = seeded(i + 2); wash(x, 0, 0, w, h, ['#27476b', '#2d5078', '#223f60'], q, 30); if (i === 1 || i === 2) kanban(x, '縁日'[i - 1], w / 2, h * 0.5, 118, '#f3e8cc', '#27476b', q); tooth(x, w, h, q); }), roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.3 }), g, (i - 1.5) * 0.525, 2.3, 0.12 + (i % 2) * 0.03);
    lanterns(g, [[-1.36, 2.3, 0.3, 0], [1.36, 2.3, 0.3, 0]], 0.2);
  };
  const MODELS = (K, ticks) => {
    const table = (g, w, d, h, c, z = 0.2) => { const W = Stage.bin(); W.add(Stage.box(w, 0.1, d), c, 0, h, z); W.add(Stage.box(w * 0.98, h * 0.84, 0.05), 0x9a7048, 0, h * 0.5, z + d * 0.46); for (const s of [-1, 1]) W.add(Stage.box(0.08, h, d * 0.9), 0x6b4a30, s * w * 0.46, h / 2, z); W.mesh(mat('wood'), g); };
    return {
      taiko(g) {
        const W = Stage.bin(), D = drum(g, 0.62); D.position.set(0, 1.25, 0.25); for (const s of [-1, 1]) { W.add(Stage.box(0.1, 1.15, 0.1), 0x5b3c26, s * 0.5, 0.52, 0.25, 0, 0, s * -0.2); W.add(Stage.box(0.12, 0.1, 1.2), 0x5b3c26, s * 0.62, 0.05, 0.25); } W.add(Stage.box(3.0, 0.24, 1.9), 0x9a7048, 0, 0.0, 0); W.mesh(mat('wood'), g); yatai(g, { w: 2.9, word: '太鼓', c: [0x8f2415, 0xe6b04a], d: 1.9, h: 2.75 });
        const p = pen(g, { body: 0x2a3550, band: true }, 0.46, -0.95, 0.12, 0.1, 0.9); ticks.push((t, dt) => { p.pose('idle', t, dt); const k = Math.abs(Math.sin(t * 4.2)); p.R.rotation.x = -1.5 - k * 0.9; p.L.rotation.x = -1.5 - Math.abs(Math.cos(t * 4.2)) * 0.9; D.scale.z = 1 + (k < 0.12 ? 0.04 : 0); });
      },
      korobu(g) {
        const T = Stage.bin(); T.add(Stage.cyl(0.3, 2.9, 14, 0.44), 0x6b4a34, 0, 1.45, -0.5); for (const [x, y, r] of [[-0.8, 2.9, 0.7], [0.8, 3.0, 0.75], [0, 3.35, 0.9], [-0.3, 2.7, 0.55], [0.4, 2.6, 0.5]]) T.add(new THREE.DodecahedronGeometry(r, 1), [0x4a6a44, 0x55774c, 0x3f5c3a][Math.floor(r * 10) % 3], x, y, -0.5); T.mesh(mat('paint'), g); Stage.bin().add(new THREE.TorusGeometry(0.42, 0.06, 8, 24), 0xd9c48c, 0, 1.7, -0.5, PI / 2).mesh(mat('cloth'), g);
        const s = K.lit(g, board('だるまさんがころんだ', 760, 120, ['#e6dcc6', '#ece3cf'], '#a83a26', 66), 2.5, 0.4, 0, 0.5, 0.75, 0.25); s.rotation.x = -0.1;
        const p = pen(g, { body: 0x3a2f4e, color: 0xc4391f }, 0.5, 0, 0, 0.12, PI), a = pen(g, { body: 0x22304e }, 0.36, -1.0, 0, 0.75, PI), c = pen(g, { body: 0x5a4a44 }, 0.36, 1.0, 0, 0.75, PI); ticks.push((t, dt) => { const k = t % 5, see = k > 3.4; for (const q of [p, a, c]) q.pose('idle', t, dt); p.root.rotation.y += ((see ? 0 : PI) - p.root.rotation.y) * Math.min(1, dt * 14); if (!see) { p.L.rotation.x = p.R.rotation.x = -2.2; for (const q of [a, c]) q.root.position.y = Math.abs(Math.sin(t * 8)) * 0.05; } else { a.root.rotation.z = 0.2; c.root.rotation.z = -0.16; a.root.position.y = c.root.position.y = 0; } });
      },
      kingyo(g) {
        const W = Stage.bin(); W.add(Stage.box(2.7, 0.5, 1.5), 0x3f7f9a, 0, 0.45, 0.15); W.add(Stage.box(2.86, 0.1, 1.66), 0xe6dcc6, 0, 0.7, 0.15); W.mesh(mat('paint'), g); const wa = Stage.plane(2.55, 1.35, new THREE.MeshStandardMaterial({ color: lin(0x6fb2bf), roughness: 0.12, envMapIntensity: 1 }), g, 0, 0.755, 0.15, -PI / 2); yatai(g, { w: 3.0, word: '金魚すくい', c: [0x1f5c78, 0xefe6d2], d: 1.9 }); wa.receiveShadow = false;
        const F = Array.from({ length: 9 }, (_, i) => { const m = fish(i % 4 === 3 ? 1 : i % 5 === 4 ? 2 : 0); m.root.scale.setScalar(0.34); g.add(m.root); return m; }); ticks.push((t) => F.forEach((m, i) => { const a = t * (0.4 + (i % 3) * 0.12) * (i % 2 ? 1 : -1) + i * 2.1; m.root.position.set(Math.cos(a) * (0.5 + (i % 4) * 0.2), 0.78, 0.15 + Math.sin(a) * (0.24 + (i % 3) * 0.12)); m.root.rotation.y = -a + (i % 2 ? PI : 0); m.wag(t * 9 + i); }));
        const p = pen(g, { body: 0x2f5f5a, band: true }, 0.46, 0, 0.1, -0.85, 0); ticks.push((t, dt) => p.pose('watch', t, dt));
      },
      hajiki(g) {
        table(g, 2.5, 1.0, 0.75, 0xa67c50); yatai(g, { w: 2.8, word: 'メダルはじき', c: [0x2f6e4c, 0xefe6d2] }); const B = Stage.bin(); B.add(Stage.box(1.6, 1.25, 0.14), 0x8a5f3a, 0, 1.45, 0.1, -0.16); B.mesh(mat('wood'), g); Stage.plane(1.44, 1.1, new THREE.MeshStandardMaterial({ map: paint(520, 400, (x, w, h) => { const q = seeded(8); wash(x, 0, 0, w, h, ['#d9e2c8', '#e2e9d2', '#cfd9bd'], q, 40); for (let i = 0; i < 5; i++) { const y = 60 + i * 72; brush(x, 30, y + (i % 2 ? 14 : 0), w - 30, y + (i % 2 ? 0 : 14), 12, '#8f2415', q, 0); x.fillStyle = '#e0a93a'; x.beginPath(); x.arc(110 + ((i * 137) % 300), y - 16, 13, 0, TAU); x.fill(); } tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.3 }), g, 0, 1.462, 0.18, -0.16);
        const c = new THREE.Mesh(Stage.medalGeo(0.075, 0.02, 18), Stage.medalMat(1)); g.add(c); ticks.push((t) => { const u = (t * 0.45) % 5, i = Math.floor(u), k = u - i, s = i % 2 ? 1 : -1; c.position.set(s * 0.6 * (1 - 2 * Math.min(1, k * 1.5)), 1.9 - i * 0.2 - Math.max(0, k - 0.7) * 0.6, 0.27); c.rotation.set(PI / 2, 0, t * 6); });
        const p = pen(g, { body: 0x4a3428, color: 0xe0a93a }, 0.42, 1.0, 0.1, -0.35, -0.3); ticks.push((t, dt) => p.pose(t % 7 < 1.3 ? 'win' : 'watch', t, dt));
      },
      janken(g) {
        table(g, 2.5, 1.0, 0.85, 0x8a5f3a); yatai(g, { w: 2.8, word: 'じゃんけん', c: [0xc9752a, 0xefe6d2] }); const p = pen(g, { body: 0x3a3f4e, band: true, color: 0xc4391f }, 0.56, 0, 0.25, -0.3, 0), H = [0, 1, 2].map((i) => { const m = Stage.plane(0.62, 0.62, new THREE.MeshStandardMaterial({ map: hand(i), transparent: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.3 }), g, 0.62, 1.62, 0.35); return m; });
        ticks.push((t, dt) => { const u = t % 3, n = Math.floor(t / 3) % 3; p.pose(u > 2 ? 'win' : 'idle', t, dt); H.forEach((m, i) => { m.visible = u > 1.2 && i === n; m.position.y = 1.62 + (u < 1.4 ? (u - 1.2) * 0.8 - 0.16 : 0); }); });
      },
      hata(g) {
        table(g, 2.6, 0.9, 0.35, 0x9a7048); yatai(g, { w: 2.8, word: '旗あげ', c: [0xefe6d2, 0xb8331f].reverse() }); const p = pen(g, { body: 0x22304e, color: 0xe9e2d0 }, 0.55, 0, 0.38, 0.1, 0), F = [flag(0xc8321e), flag(0xf3ecd8)]; F.forEach((f, i) => { f.scale.setScalar(0.62); f.position.set((i ? 1 : -1) * 0.52, 1.15, 0.25); g.add(f); }); ticks.push((t, dt) => { p.pose('idle', t, dt); F.forEach((f, i) => { const up = Math.sin(t * 1.7 + i * 2.2) > 0; f.rotation.z += ((up ? 0 : (i ? -1 : 1) * 2.1) - f.rotation.z) * Math.min(1, dt * 10); p[i ? 'R' : 'L'].rotation.z = (i ? 1 : -1) * (up ? 2.2 : 0.5); }); });
      },
      modoru(g, b) { const W = Stage.bin(); W.add(Stage.box(2.9, 3.0, 0.3), 0x5b3c26, 0, 1.5, -0.2); W.mesh(mat('wood', { axis: 'y' }), g); K.lit(g, paint(420, 480, (x, w, h) => { const q = seeded(6); wash(x, 0, 0, w, h, ['#f0b45a', '#f6c26a', '#e6a64e'], q, 40); x.fillStyle = '#5a2b22'; for (const u of [0, 0.485, 0.97]) x.fillRect(w * u, 0, w * 0.03, h); x.fillRect(0, h * 0.3, w, 9); for (let i = 0; i < 3; i++) cut(x, [[40 + i * 130, h * 0.98], [50 + i * 130, h * 0.62], [120 + i * 130, h * 0.62], [130 + i * 130, h * 0.98]], ['#a83a26', '#2f6e6a', '#a87c22'][i], q, 4); }), 2.1, 2.3, 0, 1.2, -0.03, 0.75); K.lit(g, board('コインパーク', 620, 130, ['#8f2415', '#992a1a'], '#f3e8cc', 84), 2.4, 0.5, 0, 2.7, -0.02, 0.6); },
    };
  };
  function build(A, scene, K, ticks) {
    const W = A.x1 - A.x0, D = A.z1 - A.z0, MZ = (A.z0 + A.z1) / 2, { box, cyl } = Stage, q = seeded(19);
    scene.background = lin(0xc98f70); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0xc08a78), 22, 60); scene.add(new THREE.HemisphereLight(lin(0xffe0c4), lin(0x6a5468), 1.15)); Stage.sun(scene, { pos: [-9, 11, 5], at: [0, 0, -1], r: 13, far: 40, k: 1.0, color: 0xffc890, nb: 0.03 }); for (const [x, z] of [[-7, 0], [7, 0], [0, -5]]) Stage.lamp(scene, 0xffa850, 1.5, 9, x, 2.7, z);
    const ground = paint(1024, 1024, (x, w, h) => { const r = seeded(3); wash(x, 0, 0, w, h, ['#b09070', '#ba9a78', '#a58566'], r, 80); for (let i = 0; i < 900; i++) { x.fillStyle = ['#8f7258', '#c9ac8a', '#7d644e'][i % 3]; x.beginPath(); x.ellipse(r() * w, r() * h, 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0, TAU); x.fill(); } tooth(x, w, h, r); }); ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.repeat.set(4, 3); Stage.plane(W + 34, D + 34, Stage.mat.print(ground, { roughness: 1, envMapIntensity: 0.2 }), scene, 0, 0, MZ, -PI / 2);
    // 石だたみの参道
    const S = Stage.bin(); for (let j = 0; j < 17; j++) for (let i = 0; i < 3; i++) S.add(Stage.slab(0.92, 0.78, 0.08, 0.04, 0.02), [0x9a948c, 0xa8a298, 0x8c8780, 0xb0a99c][Math.floor(q() * 4)], (i - 1) * 0.97 + (q() - 0.5) * 0.04, 0.0, A.z0 + 0.8 + j * 0.86, -PI / 2, 0, 0); S.mesh(mat('snow'), scene).castShadow = false;
    // まわりの夕やけ。四方に、遠い絵を立てる
    const sky = paint(2048, 820, (x, w, h) => { const r = seeded(21); dusk(x, w, h, r, 0.8); town(x, w, h, r, 0.86); wash(x, 0, h * 0.87, w, h * 0.13, ['#8c6f62', '#96796a', '#806456'], r, 30); tooth(x, w, h, r); }), sm = new THREE.MeshBasicMaterial({ map: sky, fog: false }); for (const [x, z, r] of [[0, -23, 0], [0, 23, PI], [-26, MZ, PI / 2], [26, MZ, -PI / 2]]) Stage.plane(54, 21.6, sm, scene, x, 7.4, z, 0, r).receiveShadow = false; const top = Stage.plane(70, 70, new THREE.MeshBasicMaterial({ color: lin(0x50567c), fog: false }), scene, 0, 17.6, 0, PI / 2); top.receiveShadow = false;
    // 鳥居と、石段と、社
    const T = Stage.bin(); for (const s of [-1, 1]) { T.add(cyl(0.16, 3.7, 18, 0.19), 0xc0401f, s * 1.9, 1.85, -7.4); T.add(cyl(0.24, 0.35, 18), 0x33282a, s * 1.9, 0.17, -7.4); } T.add(box(4.9, 0.22, 0.26), 0xc0401f, 0, 3.05, -7.4); T.add(box(5.6, 0.24, 0.34), 0xc0401f, 0, 3.78, -7.4); T.add(box(6.0, 0.13, 0.44), 0x33282a, 0, 3.97, -7.4); T.add(box(0.5, 0.6, 0.1), 0x33282a, 0, 3.42, -7.3); T.mesh(mat('paint'), scene);
    const R = Stage.bin(), H = Stage.bin(); for (let i = 0; i < 7; i++) R.add(box(4.4, 0.22, 0.5), i % 2 ? 0x8f8a82 : 0x9b958b, 0, 0.11 + i * 0.22, -8.6 - i * 0.48); R.mesh(mat('snow'), scene); H.add(box(5.4, 2.4, 2.6), 0x7d5a3c, 0, 2.7, -13.6); H.add(box(7.6, 0.3, 5), 0x4f5a5c, 0, 4.2, -13.2, 0.16); H.add(new THREE.ConeGeometry(4.6, 1.9, 4), 0x465153, 0, 5.1, -13.8, 0, PI / 4, 0, [1.15, 1, 0.8]); for (const s of [-1, 1]) H.add(cyl(0.13, 2.4, 12), 0x5b3c26, s * 2.3, 2.7, -12); H.mesh(mat('wood'), scene);
    Stage.bin().add(Stage.tube([[-1.8, 2.75, -7.25], [-0.9, 2.5, -7.2], [0, 2.42, -7.18], [0.9, 2.5, -7.2], [1.8, 2.75, -7.25]], 0.08, 40, 8), 0xd6c18a).mesh(mat('cloth'), scene); for (const x of [-1.1, -0.35, 0.4, 1.15]) Stage.bin().add(box(0.17, 0.2, 0.01), 0xf4efe0, x, 2.32, -7.15, 0, 0, 0.12).add(box(0.17, 0.2, 0.01), 0xf4efe0, x + 0.07, 2.14, -7.15, 0, 0, -0.12).mesh(mat('cloth'), scene);
    // 森・石どうろう・ベンチ・のぼり
    const F = Stage.bin(), tree = (x, z, k) => { F.add(cyl(0.2 * k, 3.6 * k, 10, 0.3 * k), 0x5a4236, x, 1.8 * k, z); for (let i = 0; i < 7; i++) F.add(new THREE.DodecahedronGeometry((0.9 + q() * 0.7) * k, 1), [0x3f5a4a, 0x4a6650, 0x34493f][i % 3], x + (q() - 0.5) * 2.4 * k, (3.2 + q() * 1.9) * k, z + (q() - 0.5) * 2 * k); }; for (const [x, z, k] of [[-13.4, -8, 1.2], [-9.8, -10.6, 1.5], [-6.3, -11.2, 1.25], [6.6, -11, 1.35], [10.2, -10.4, 1.5], [13.6, -7, 1.2], [-13.8, 1, 1.15], [13.8, 1.8, 1.2], [-13, 7.4, 1.2], [13, 8, 1.1]]) tree(x, z, k); F.mesh(mat('paint'), scene);
    const L = Stage.bin(); for (const s of [-1, 1]) for (const z of [-4.6, 1.4]) { L.add(cyl(0.24, 0.14, 6), 0x8f8a82, s * 2.2, 0.07, z); L.add(cyl(0.11, 0.8, 10), 0x9b958b, s * 2.2, 0.54, z); L.add(cyl(0.24, 0.1, 6), 0x8f8a82, s * 2.2, 0.98, z); L.add(box(0.28, 0.26, 0.28), 0x9b958b, s * 2.2, 1.16, z); L.add(new THREE.ConeGeometry(0.38, 0.26, 6), 0x7d7870, s * 2.2, 1.42, z); } L.mesh(mat('snow'), scene); const fire = Stage.bin(); for (const s of [-1, 1]) for (const z of [-4.6, 1.4]) for (const e of [-1, 1]) fire.add(box(0.15, 0.15, 0.01), 0xffd488, s * 2.2, 1.16, z + e * 0.146); fire.mesh(paper(), scene).castShadow = false;
    const B = Stage.bin(); for (const s of [-1, 1]) { B.add(Stage.slab(1.9, 0.75, 0.09, 0.03, 0.02), 0xa83a26, s * 3.6, 0.44, 5.6, PI / 2); for (const e of [-1, 1]) B.add(box(0.1, 0.42, 0.6), 0x6b4a30, s * 3.6 + e * 0.75, 0.21, 5.6); } B.mesh(mat('cloth'), scene);
    const pole = Stage.bin(); for (const s of [-1, 1]) for (const z of [-3.4, 1.0, 5.4]) pole.add(cyl(0.05, 3.5, 8), 0x7d5a36, s * 7.4, 1.75, z); pole.mesh(mat('wood', { axis: 'y' }), scene);
    for (const z of [-3.4, 1.0, 5.4]) string(scene, [-7.4, 3.45, z], [7.4, 3.45, z], 14, 0.17, 0.42); for (const s of [-1, 1]) string(scene, [s * 7.4, 3.4, -3.4], [s * 7.4, 3.4, 5.4], 9, 0.15, 0.25);
    [['氷', '#f0ead8', '#b8331f', -2.7, 4.2], ['わたあめ', '#d88a92', '#f6efdf', 2.7, -2.0], ['大漁', '#27476b', '#f3e8cc', -2.7, -2.0], ['祭', '#b8331f', '#f3e8cc', 2.7, 4.2]].forEach(([s, bg, c, x, z], i) => { const p = Stage.plane(0.5, 1.7, new THREE.MeshStandardMaterial({ map: paint(150, 510, (g, w, h) => { const r = seeded(i + 5), C = [...s]; wash(g, 0, 0, w, h, [bg, bg], r, 30); C.forEach((v, k) => kanban(g, v, w / 2, h / 2 + (k - (C.length - 1) / 2) * Math.min(120, 440 / C.length), Math.min(112, 420 / C.length), c, bg, r)); tooth(g, w, h, r); }), side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.3 }), scene, x + 0.28, 1.45, z); Stage.bin().add(cyl(0.02, 2.5, 8), 0x7d5a36, x, 1.25, z).mesh(mat('wood', { axis: 'y' }), scene); ticks.push((t) => { p.rotation.y = Math.sin(t * 1.3 + i) * 0.12; }); });
    return { MODEL: { ...K.MODEL, ...MODELS(K, ticks) }, exposure: 1.05, people: [{ i: 12, body: 0x2a4a5a, wear: [['happi', 0xb8331f], 'omen'] }, { i: 13, body: 0x4a3428, band: true, wear: [['happi', 0x27476b]] }, { i: 14, body: 0x3a2f4e, wear: [['happi', 0xd88a92]] }].slice(0, Stage.small ? 2 : 3) };
  }

  /* ───── いくつかの場所で使う、小さな模型 ───── */
  // 太鼓。皮が +z を向く。r: 半径
  function drum(parent, r) {
    const g = new THREE.Group(), b = Stage.bin(); b.add(Stage.lathe([[r * 0.94, 0], [r * 1.14, r * 0.5], [r * 1.14, r * 0.9], [r * 0.94, r * 1.4]], 40), 0x7a3a22, 0, 0, -r * 1.4, PI / 2); b.mesh(mat('wood', { axis: 'z' }), g); const t = Stage.bin(); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; t.add(Stage.ball(r * 0.045, 8, 6), 0x2b2320, Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99, -r * 0.09); } t.mesh(mat('tin'), g);
    const k = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 48), new THREE.MeshStandardMaterial({ map: once('skin', () => paint(512, 512, (x, w) => { const q = seeded(5); wash(x, 0, 0, w, w, ['#e6d4b0', '#ecdcbb', '#decaa4'], q, 60); x.save(); x.translate(w / 2, w / 2); for (let i = 0; i < 3; i++) { x.rotate(TAU / 3); x.fillStyle = '#4a3226'; x.beginPath(); x.arc(0, -72, 50, 0, TAU); x.fill(); x.beginPath(); x.moveTo(-50, -76); x.quadraticCurveTo(-66, 26, 26, 46); x.quadraticCurveTo(-18, 4, 20, -36); x.fill(); } x.restore(); tooth(x, w, w, q, 1.4); })), roughness: 0.9, envMapIntensity: 0.3 })); k.receiveShadow = true; g.add(k); parent.add(g); g.skin = k; return g;
  }
  // 金魚。kind: 0 赤 / 1 黒の出目金 / 2 大きい更紗。頭が +x
  function fish(kind) {
    const root = new THREE.Group(), C = [[0xd8452a, 0xf0a070], [0x2e2a34, 0x4a4452], [0xefe4d2, 0xd8452a]][kind], b = Stage.bin(), k = [1, 1.1, 1.5][kind]; b.add(Stage.ball(1, 18, 12), C[0], 0, 0, 0, 0, 0, 0, [0.34 * k, 0.17 * k, 0.2 * k]); b.add(Stage.ball(1, 14, 10), C[1], 0.1 * k, 0.05 * k, 0, 0, 0, 0, [0.2 * k, 0.14 * k, 0.15 * k]); for (const s of [-1, 1]) { b.add(Stage.ball(1, 10, 8), kind === 1 ? 0x2e2a34 : 0xf6efe0, 0.24 * k, 0.06 * k, s * 0.13 * k, 0, 0, 0, (kind === 1 ? 0.08 : 0.045) * k); b.add(Stage.ball(1, 8, 6), 0x15110f, 0.27 * k, 0.09 * k, s * 0.155 * k, 0, 0, 0, 0.026 * k); b.add(Stage.ball(1, 10, 6), C[1], 0.02, -0.02, s * 0.24 * k, 0, s * 0.5, 0, [0.12 * k, 0.02, 0.07 * k]); } b.mesh(mat('paint'), root);
    const tail = new THREE.Group(), t = Stage.bin(); for (const s of [-1, 0, 1]) t.add(Stage.ball(1, 12, 8), C[kind === 2 ? 1 : 0], -0.17 * k, 0, s * 0.09 * k, 0, s * 0.55, 0, [0.22 * k, 0.025 * k, 0.09 * k]); t.mesh(mat('paint'), tail); tail.position.x = -0.28 * k; root.add(tail); return { root, kind, wag(a) { tail.rotation.y = Math.sin(a) * 0.5; } };
  }
  // 手旗。根もとが原点
  function flag(c) { const g = new THREE.Group(); Stage.bin().add(Stage.cyl(0.028, 1.5, 8), 0xb98f56, 0, 0.62, 0).add(Stage.ball(0.05, 10, 8), 0xd9ad58, 0, 1.38, 0).mesh(mat('wood', { axis: 'y' }), g); const p = new THREE.PlaneGeometry(1.0, 0.66, 10, 1), v = p.attributes.position; for (let i = 0; i < v.count; i++) v.setZ(i, Math.sin((v.getX(i) + 0.5) * 6) * 0.045); p.computeVertexNormals(); const m = new THREE.Mesh(p, new THREE.MeshStandardMaterial({ color: lin(c), side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.3 })); m.position.set(0.52, 1.02, 0); m.castShadow = true; g.add(m); g.cloth = m; return g; }
  // じゃんけんの手（切り紙）。0 グー / 1 チョキ / 2 パー
  function hand(n) {
    return once('hand' + n, () => paint(320, 320, (x, w) => {
      x.clearRect(0, 0, w, w); const q = seeded(n + 11), bg = ['#a83a26', '#2f6e4c', '#27476b'][n], S = '#f3e2c4', E = '#6b3a22'; x.fillStyle = bg; x.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, r = 150 + (q() - 0.5) * 6; x.lineTo(160 + Math.cos(a) * r, 160 + Math.sin(a) * r); } x.fill();
      const finger = (a, l, k = 30) => { x.save(); x.translate(160, 196); x.rotate(a); x.fillStyle = S; x.strokeStyle = E; x.lineWidth = 6; x.beginPath(); x.roundRect(-k / 2, -l, k, l, k / 2); x.fill(); x.stroke(); x.restore(); };
      if (n === 2) { [[-0.5, 118], [-0.18, 136], [0.13, 134], [0.42, 114]].forEach(([a, l]) => finger(a, l)); finger(-1.15, 98, 32); } if (n === 1) { finger(-0.26, 142, 34); finger(0.24, 142, 34); }
      x.fillStyle = S; x.strokeStyle = E; x.lineWidth = 6; x.beginPath(); x.roundRect(98, n ? 158 : 104, 124, n ? 92 : 134, 38); x.fill(); x.stroke(); if (n === 2) { x.fillRect(106, 154, 108, 16); } else { for (let i = 0; i < 4; i++) { x.beginPath(); x.roundRect(98 + i * 31, n ? 160 : 100, 31, 62, 15); x.fill(); x.stroke(); } x.beginPath(); x.roundRect(86, n ? 206 : 158, 92, 34, 17); x.fill(); x.stroke(); }
      tooth(x, w, w, q);
    }));
  }
  return { dusk, town, maku, back, board, lanterns, string, yatai, scene, pen, pads, drum, fish, flag, hand, area, deguchi, build, paper, MODELS };
})();
