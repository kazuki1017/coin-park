'use strict';

/*
 * ソフビ人形風のフィギュア。
 *   penguin(o) : 動かせるペンギン（競馬の走者・チンチロの親）。足もとが原点、背の高さは約3
 *   make(id)   : 図鑑のキャラ20体（カプセルから出てくる人形）。id は collection.js の CHARS と同じ
 *   portrait() : 図鑑の1マスに貼る、写真
 */
const Figures = (() => {
  const { TAU, lin, paint, INK } = Stage;
  const cache = {};
  const once = (k, f) => cache[k] || (cache[k] = f());
  const vinyl = () => once('vinyl', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.55 }));
  const shiny = () => once('shiny', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, clearcoat: 1, envMapIntensity: 0.9 }));
  const gilt = () => once('gilt', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.1 }));
  const sph = () => once('sph', () => new THREE.SphereGeometry(1, 28, 20));

  /* ───── 動かせるペンギン ───── */
  // 胴の塗り分け：背中は紺、腹は生成り。境目は、筆で塗ったようにはっきり
  const bodyTex = (body, belly, o) => paint(512, 512, (x, w, h) => {
    x.fillStyle = body; x.fillRect(0, 0, w, h);
    x.fillStyle = belly; x.beginPath(); x.moveTo(w * 0.36, h * 0.1); x.bezierCurveTo(w * 0.33, h * 0.42, w * 0.3, h * 0.7, w * 0.38, h * 1.02); x.lineTo(w * 0.62, h * 1.02); x.bezierCurveTo(w * 0.7, h * 0.7, w * 0.67, h * 0.42, w * 0.64, h * 0.1); x.closePath(); x.fill();
    if (o.haramaki) { x.fillStyle = '#b9a06a'; x.fillRect(0, h * 0.5, w, h * 0.26); x.fillStyle = 'rgba(70,45,15,.28)'; for (let i = 0; i < w; i += 9) x.fillRect(i, h * 0.5, 3.4, h * 0.26); x.fillStyle = '#a3894f'; x.fillRect(0, h * 0.5, w, 7); x.fillRect(0, h * 0.76 - 7, w, 7); }
    if (o.no) {                                          // ゼッケン
      x.fillStyle = '#f7f2e4'; x.fillRect(w * 0.395, h * 0.34, w * 0.21, h * 0.27); x.fillStyle = o.color; x.fillRect(w * 0.395, h * 0.34, w * 0.21, h * 0.05);
      x.fillStyle = '#1c1512'; x.font = `900 ${h * 0.2}px "Arial Black", Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(w / 2, h * 0.505); x.scale(0.62, 1); x.fillText(String(o.no), 0, 0); x.restore();
    }
  });
  const headTex = (body, belly) => paint(512, 256, (x, w, h) => {
    x.fillStyle = body; x.fillRect(0, 0, w, h); x.fillStyle = belly;
    const cx = w * 0.25;
    for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 27, h * 0.47, 31, 38, s * 0.3, 0, TAU); x.fill(); }
    x.beginPath(); x.ellipse(cx, h * 0.66, 47, 34, 0, 0, TAU); x.fill();
    x.fillStyle = 'rgba(235,130,95,.4)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 47, h * 0.6, 10, 7, 0, 0, TAU); x.fill(); }
  });

  function penguin(o = {}) {
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    const body = o.body === undefined ? 0x22304e : o.body, belly = o.belly === undefined ? 0xf1ead8 : o.belly;
    const key = `${body}|${belly}|${o.haramaki ? 1 : 0}|${o.no || 0}`;
    const phys = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.5 });
    const bm = once('b' + key, () => phys(bodyTex(hex(body), hex(belly), o))), hm = once('h' + body + belly, () => phys(headTex(hex(body), hex(belly))));
    const root = new THREE.Group(), tilt = new THREE.Group(), head = new THREE.Group();
    root.add(tilt);
    const add = (geo, m, p, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
    const bg = once('bodyGeo', () => new THREE.LatheGeometry([[0.001, 0.1], [0.42, 0.12], [0.72, 0.28], [0.88, 0.62], [0.9, 0.98], [0.8, 1.38], [0.62, 1.74], [0.46, 1.98], [0.001, 2.1]].map((p) => new THREE.Vector2(...p)), 48, -Math.PI));
    add(bg, bm, tilt).scale.z = 0.94;
    head.position.set(0, 2.2, 0.02); tilt.add(head);
    const hd = add(sph(), hm, head); hd.scale.set(0.63, 0.59, 0.6);
    // 目・くちばし（1つの形にまとめる）
    const f = Stage.bin();
    for (const s of [-1, 1]) { f.add(sph(), 0x120d0b, s * 0.225, 0.06, 0.535, 0, 0, 0, [0.072, 0.094, 0.05]); f.add(sph(), 0xffffff, s * 0.225 + 0.03, 0.1, 0.58, 0, 0, 0, 0.024); }
    f.add(new THREE.ConeGeometry(0.13, 0.36, 20), 0xe8862a, 0, -0.06, 0.72, Math.PI / 2, 0, 0, [1.15, 1, 0.62]);
    f.add(new THREE.ConeGeometry(0.1, 0.22, 16), 0xc9661a, 0, -0.12, 0.66, Math.PI / 2, 0, 0, [1.1, 1, 0.5]);
    f.mesh(shiny(), head);
    // つばさ・足・しっぽ
    const wing = (s) => { const g = new THREE.Group(); g.position.set(s * 0.68, 1.72, 0); const b = Stage.bin(); b.add(sph(), body, s * 0.06, -0.52, 0, 0, 0, s * 0.06, [0.12, 0.62, 0.27]); b.add(sph(), belly, s * -0.02, -0.52, 0, 0, 0, s * 0.06, [0.1, 0.55, 0.22]); b.mesh(vinyl(), g); tilt.add(g); return g; };
    const foot = (s) => { const g = new THREE.Group(); g.position.set(s * 0.34, 0.1, 0.12); const b = Stage.bin(); for (const a of [-0.42, 0, 0.42]) b.add(sph(), 0xe8862a, Math.sin(a) * 0.24, -0.02, 0.14 + Math.cos(a) * 0.18, 0, a, 0, [0.09, 0.07, 0.25]); b.add(sph(), 0xe8862a, 0, 0.02, 0.06, 0, 0, 0, [0.2, 0.1, 0.2]); b.mesh(vinyl(), g); root.add(g); return g; };
    const L = wing(-1), Rr = wing(1), fl = foot(-1), fr = foot(1);
    const x = Stage.bin();
    x.add(new THREE.ConeGeometry(0.2, 0.42, 12), body, 0, 0.3, -0.82, -2.1, 0, 0, [1.3, 1, 0.5]);
    if (o.color) {                                       // マフラー
      x.add(new THREE.TorusGeometry(0.5, 0.13, 12, 32), lin(o.color), 0, 1.9, 0.02, Math.PI / 2, 0, 0, [1, 1, 0.9]);
      x.add(Stage.slab(0.24, 0.62, 0.09, 0.05, 0.03), lin(o.color), -0.3, 1.62, 0.66, -0.35, -0.3, -0.12);
    }
    x.mesh(vinyl(), tilt);
    if (o.band) {                                        // ねじり鉢巻
      const b = Stage.bin();
      for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; b.add(sph(), i % 2 ? 0xf4efe2 : 0x2f4f8f, Math.cos(a) * 0.6, 0.27, Math.sin(a) * 0.57, 0, -a, 0.7, [0.1, 0.085, 0.1]); }
      b.add(sph(), 0xf4efe2, 0.2, 0.36, 0.58, 0, 0, 0.7, [0.17, 0.07, 0.07]); b.add(sph(), 0xf4efe2, 0.36, 0.3, 0.52, 0, 0, -0.5, [0.17, 0.07, 0.07]);
      b.mesh(vinyl(), head);
    }

    let blink = 0;
    const to = (obj, ax, v, k) => { obj.rotation[ax] += (v - obj.rotation[ax]) * k; };
    return {
      root, tilt, head, L, R: Rr, fl, fr,
      // 座敷での動き
      pose(look, t, dt) {
        const k = Math.min(1, dt * 9);
        blink = (t * 0.31) % 1 < 0.03 ? 0.1 : 1;
        head.children[1].scale.y += (blink - head.children[1].scale.y) * Math.min(1, dt * 30);
        const hop = look === 'win' ? Math.abs(Math.sin(t * 7)) * 0.34 : 0;
        root.children[0].position.y += (hop - root.children[0].position.y) * Math.min(1, dt * 18);
        if (look === 'throw') { const w = Math.min(1, ((t * 1.7) % 1) * 2); to(Rr, 'x', -2.1 + w * 0.5, k * 1.6); to(Rr, 'z', 0.5, k); to(L, 'z', -0.2, k); to(tilt, 'x', 0.24, k); to(head, 'x', 0.16, k); }
        else if (look === 'watch') { to(tilt, 'x', 0.3, k); to(head, 'x', 0.3, k); to(head, 'y', Math.sin(t * 2.4) * 0.16, k); to(Rr, 'x', 0, k); to(Rr, 'z', 0.2, k); to(L, 'z', -0.2, k); }
        else if (look === 'win') { to(tilt, 'x', -0.1, k); to(head, 'x', -0.18, k); to(Rr, 'x', 0, k); to(Rr, 'z', 1.7 + Math.sin(t * 14) * 0.5, k * 2); to(L, 'z', -1.7 - Math.sin(t * 14) * 0.5, k * 2); }
        else if (look === 'lose') { to(tilt, 'x', 0.22, k * 0.6); to(head, 'x', 0.62, k * 0.6); to(head, 'y', Math.sin(t * 3) * 0.12, k); to(Rr, 'x', 0.1, k); to(Rr, 'z', 0.04, k); to(L, 'z', -0.04, k); }
        else { to(tilt, 'x', 0.05 + Math.sin(t * 1.6) * 0.02, k); to(head, 'x', 0.08, k); to(head, 'y', Math.sin(t * 0.7) * 0.3, k * 0.4); to(Rr, 'x', 0, k); to(Rr, 'z', 0.22 + Math.sin(t * 1.6) * 0.04, k); to(L, 'z', -0.22 - Math.sin(t * 1.6) * 0.04, k); }
      },
    };
  }

  /* ───── 図鑑のキャラ ───── */
  const C = { navy: 0x22304e, cream: 0xf1ead8, orange: 0xe8862a, red: 0xc4391f, teal: 0x2f7f86, gold: 0xe0a93a, brown: 0x6b432a, white: 0xf8f5ec, ice: 0xbfe0e6, pink: 0xe79a94, black: 0x15100d, grey: 0x9aa3a8, green: 0x2f6e4c };
  const cone = (r, h, n = 20) => new THREE.ConeGeometry(r, h, n);
  // 目：黒い球と、小さなハイライト
  const eyes = (g, x, y, z, r = 0.09) => { for (const s of [-1, 1]) { g.add(sph(), C.black, s * x, y, z, 0, 0, 0, [r * 0.85, r, r * 0.6]); g.add(sph(), 0xffffff, s * x + r * 0.32, y + r * 0.4, z + r * 0.42, 0, 0, 0, r * 0.28); } };
  const cheeks = (g, x, y, z, r = 0.09) => { for (const s of [-1, 1]) g.add(sph(), C.pink, s * x, y, z, 0, s * 0.5, 0, [r, r * 0.65, r * 0.3]); };
  const el = (g, c, p, s, r = [0, 0, 0]) => g.add(sph(), c, p[0], p[1], p[2], r[0], r[1], r[2], s);
  const santaHat = (g, y, z = 0, k = 1) => { g.add(new THREE.TorusGeometry(0.5 * k, 0.12 * k, 12, 28), C.white, 0, y, z, Math.PI / 2 - 0.15); g.add(cone(0.5 * k, 0.95 * k, 24), C.red, 0.06 * k, y + 0.46 * k, z - 0.04, -0.12, 0, -0.2); el(g, C.white, [0.28 * k, y + 0.93 * k, z - 0.1], 0.15 * k); };

  const seal = (g, body, belly) => {
    el(g, body, [0, 0.62, -0.15], [0.86, 0.6, 1.25], [-0.16, 0, 0]); el(g, belly, [0, 0.52, 0.1], [0.72, 0.5, 1.05], [-0.16, 0, 0]);
    el(g, body, [0, 1.12, 0.72], [0.62, 0.57, 0.56]);
    for (const s of [-1, 1]) { el(g, body, [s * 0.82, 0.28, 0.35], [0.42, 0.1, 0.24], [0, s * 0.5, s * -0.3]); el(g, body, [s * 0.24, 0.5, -1.4], [0.18, 0.09, 0.4], [0.4, s * 0.5, 0]); el(g, C.white, [s * 0.15, 0.95, 1.2], [0.19, 0.15, 0.13]); }
    el(g, C.black, [0, 1.06, 1.3], [0.09, 0.065, 0.06]); eyes(g, 0.27, 1.2, 1.16, 0.115); cheeks(g, 0.42, 1.0, 1.12);
  };
  const octo = (g, c) => {
    el(g, c, [0, 1.45, 0], [0.86, 0.92, 0.82]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; g.add(Stage.tube([[Math.cos(a) * 0.4, 0.95, Math.sin(a) * 0.4], [Math.cos(a) * 0.82, 0.42, Math.sin(a) * 0.82], [Math.cos(a) * 1.22, 0.14, Math.sin(a) * 1.22], [Math.cos(a + 0.22) * 1.5, 0.34, Math.sin(a + 0.22) * 1.5]], 0.17, 18, 10), c); el(g, c, [Math.cos(a + 0.22) * 1.5, 0.34, Math.sin(a + 0.22) * 1.5], 0.17); }
    eyes(g, 0.3, 1.45, 0.76, 0.12); cheeks(g, 0.52, 1.24, 0.66, 0.11);
    g.add(cyl(0.15, 0.2, 20), C.pink, 0, 1.18, 0.82, Math.PI / 2);
  };
  const cyl = (r, l, n = 20, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n);
  const fishBody = (g, top, under, y, k = 1) => { el(g, top, [0, y, 0], [0.58 * k, 0.62 * k, 1.42 * k]); el(g, under, [0, y - 0.1 * k, 0.05], [0.53 * k, 0.55 * k, 1.34 * k]); };
  const flukes = (g, c, y, z, k = 1) => { for (const s of [-1, 1]) el(g, c, [s * 0.38 * k, y, z], [0.46 * k, 0.07 * k, 0.22 * k], [0, s * 0.55, s * 0.16]); };

  const DEF = {
    sardine(g) { for (const [x, y, z, r] of [[-0.55, 0.75, 0.2, 0.15], [0.5, 1.15, -0.15, -0.1], [-0.05, 1.75, 0.1, 0.06]]) { const p = Stage.bin(); el(p, C.teal, [0, 0.03, 0], [0.21, 0.27, 0.85]); el(p, 0xdfe6e4, [0, -0.05, 0.02], [0.19, 0.23, 0.8]); eyes(p, 0.15, 0.06, 0.62, 0.06); p.add(cone(0.2, 0.42, 4), C.teal, 0, 0.02, -0.98, Math.PI / 2, 0, 0, [0.3, 1, 1.35]); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) el(p, C.navy, [s * 0.195, 0.09, 0.3 - i * 0.2], [0.02, 0.05, 0.05]); g.add(p.geo().rotateY(0.9 + r).translate(x, y, z), 0xffffff); } },
    crab(g) {
      el(g, C.red, [0, 0.78, 0], [1.02, 0.52, 0.76]); el(g, 0xf0c9a8, [0, 0.62, 0.12], [0.88, 0.4, 0.68]);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) { const z = 0.36 - i * 0.28; g.add(Stage.tube([[s * 0.7, 0.72, z], [s * 1.15, 0.95, z * 1.3], [s * 1.5, 0.08, z * 1.7]], 0.085, 14, 8), C.red); }
        g.add(Stage.tube([[s * 0.72, 0.9, 0.35], [s * 1.12, 1.2, 0.66], [s * 0.95, 1.56, 0.84]], 0.13, 14, 10), C.red);
        el(g, C.red, [s * 0.9, 1.78, 0.88], [0.3, 0.36, 0.2], [0, 0, s * 0.2]); g.add(cone(0.15, 0.5, 12), C.red, s * 1.0, 2.14, 0.9, 0, 0, s * -0.3); g.add(cone(0.12, 0.42, 12), C.red, s * 0.72, 2.08, 0.92, 0, 0, s * 0.4);
        g.add(cyl(0.05, 0.4, 10), C.red, s * 0.26, 1.35, 0.46); el(g, C.black, [s * 0.26, 1.58, 0.48], 0.12); el(g, 0xffffff, [s * 0.26 + 0.04, 1.63, 0.58], 0.035);
      }
      cheeks(g, 0.52, 0.92, 0.66, 0.1);
    },
    shell(g) {                                              // ほら貝：だんだん細くなる、うずまき
      for (let i = 0; i < 60; i++) { const k = i / 59, a = k * TAU * 3.4, r = 0.78 * Math.pow(1 - k, 1.1); el(g, i % 6 < 3 ? 0xe9c9a0 : 0xc98a5a, [Math.cos(a) * r * 0.66, 0.62 + k * 1.7, Math.sin(a) * r * 0.66], 0.52 * Math.pow(1 - k, 0.8) + 0.05); }
      el(g, 0xf0b9a4, [0.32, 0.55, 0.62], [0.34, 0.48, 0.24], [0, 0.4, 0.3]); el(g, 0x7a3f33, [0.36, 0.55, 0.76], [0.2, 0.34, 0.14], [0, 0.4, 0.3]);
      for (const [x, y] of [[0.3, 0.62], [0.48, 0.58]]) { el(g, C.white, [x, y, 0.9], 0.085); el(g, C.black, [x + 0.01, y, 0.96], 0.045); }
    },
    emperor: { peng: { body: 0x1d2433, belly: 0xf6efda }, extra(g) { for (const s of [-1, 1]) el(g, 0xf0b23a, [s * 0.5, 2.14, 0.16], [0.13, 0.2, 0.2]); el(g, 0xf3cf6a, [0, 1.72, 0.55], [0.34, 0.16, 0.1]); } },
    seal(g) { seal(g, 0xb9bfc1, 0xe2e3de); const p = [[-0.4, 1.0, -0.4], [0.35, 1.08, -0.2], [0.5, 0.85, -0.75], [-0.62, 0.8, 0.1], [0.05, 1.14, -0.6], [-0.2, 0.98, -1.0]]; for (const q of p) el(g, 0x6d7579, q, [0.12, 0.06, 0.1], [0.2, 0, -q[0]]); },
    snowman(g) {
      el(g, C.white, [0, 0.72, 0], [0.84, 0.74, 0.82]); el(g, C.white, [0, 1.8, 0], [0.62, 0.58, 0.6]);
      eyes(g, 0.2, 1.9, 0.56, 0.08); g.add(cone(0.09, 0.5, 14), C.orange, 0, 1.76, 0.78, Math.PI / 2); for (let i = 0; i < 5; i++) el(g, C.black, [(i - 2) * 0.1, 1.58 - Math.cos((i - 2) * 0.55) * 0.05, 0.55], 0.032);
      g.add(new THREE.TorusGeometry(0.52, 0.13, 12, 30), C.red, 0, 1.34, 0, Math.PI / 2); g.add(Stage.slab(0.26, 0.7, 0.1, 0.05, 0.03), C.red, 0.3, 1.0, 0.72, -0.15, 0.3, 0.1);
      for (const y of [0.95, 0.66]) el(g, C.black, [0, y, 0.8], 0.06);
      g.add(cyl(0.42, 0.5, 28), 0x33548a, 0, 2.55, 0); g.add(cyl(0.44, 0.1, 28, 0.36), 0x274271, 0, 2.82, 0); g.add(Stage.tube([[-0.4, 2.36, 0], [-0.7, 2.9, 0], [0, 3.15, 0], [0.7, 2.9, 0], [0.4, 2.36, 0]], 0.03, 24, 6), C.grey);
      for (const s of [-1, 1]) { g.add(Stage.tube([[s * 0.76, 1.0, 0.1], [s * 1.2, 1.35, 0.2], [s * 1.5, 1.7, 0.2]], 0.05, 10, 7), C.brown); el(g, C.red, [s * 1.52, 1.76, 0.2], 0.17); }
    },
    polar(g) {
      el(g, C.white, [0, 0.92, 0], [0.82, 0.92, 0.72]); el(g, 0xe9e3d2, [0, 0.82, 0.24], [0.56, 0.64, 0.54]); el(g, C.white, [0, 2.0, 0.08], [0.66, 0.58, 0.58]);
      for (const s of [-1, 1]) { el(g, C.white, [s * 0.48, 2.46, 0], [0.2, 0.2, 0.12]); el(g, C.pink, [s * 0.48, 2.46, 0.09], [0.11, 0.11, 0.06]); el(g, C.white, [s * 0.52, 0.24, 0.56], [0.3, 0.26, 0.38]); el(g, C.pink, [s * 0.52, 0.26, 0.92], [0.13, 0.13, 0.04]); el(g, C.white, [s * 0.76, 1.2, 0.34], [0.22, 0.46, 0.24], [-0.7, 0, s * 0.3]); }
      el(g, 0xf3eee0, [0, 1.86, 0.6], [0.28, 0.22, 0.22]); el(g, C.black, [0, 1.95, 0.8], [0.1, 0.07, 0.06]); eyes(g, 0.25, 2.12, 0.58, 0.075); cheeks(g, 0.42, 1.88, 0.54);
      const f = Stage.bin(); el(f, C.teal, [0, 0, 0], [0.16, 0.2, 0.52]); f.add(cone(0.18, 0.3, 4), C.teal, 0, 0, -0.6, Math.PI / 2, 0, 0, [0.3, 1, 1.3]); eyes(f, 0.12, 0.04, 0.38, 0.05); g.add(f.geo().rotateY(Math.PI / 2 - 0.1).translate(0, 1.12, 0.86), 0xffffff);
    },
    otter(g) {                                              // あおむけで、貝を割る
      el(g, C.brown, [0, 0.5, 0], [0.72, 0.5, 1.35]); el(g, 0xb58a62, [0, 0.66, 0.1], [0.56, 0.42, 1.12]); el(g, C.brown, [0, 0.9, 1.22], [0.54, 0.5, 0.5]); el(g, 0xe2cdb0, [0, 1.0, 1.42], [0.44, 0.42, 0.38]);
      for (const s of [-1, 1]) { el(g, C.brown, [s * 0.44, 1.3, 1.12], 0.11); el(g, C.white, [s * 0.1, 1.24, 1.64], [0.13, 0.11, 0.12]); el(g, C.brown, [s * 0.44, 1.02, 0.5], [0.13, 0.15, 0.36], [0.5, s * -0.7, 0]); el(g, C.brown, [s * 0.32, 0.95, -1.15], [0.2, 0.09, 0.36], [-0.8, s * 0.2, 0]); }
      el(g, C.black, [0, 1.36, 1.66], [0.09, 0.06, 0.06]); eyes(g, 0.2, 1.4, 1.5, 0.07); el(g, C.brown, [0, 0.4, -1.62], [0.22, 0.12, 0.55]);
      el(g, 0xe59a7c, [0, 1.3, 0.62], [0.3, 0.18, 0.28]); for (let i = -2; i < 3; i++) el(g, 0xb85a3c, [i * 0.1, 1.42, 0.62], [0.024, 0.07, 0.24]);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; el(g, C.ice, [Math.cos(a) * 1.25, 0.12, Math.sin(a) * 1.8], [0.3, 0.12, 0.3]); }
    },
    whale(g) {
      el(g, 0x2d5276, [0, 0.95, 0], [1.08, 0.92, 1.38]); el(g, C.cream, [0, 0.76, 0.14], [0.99, 0.76, 1.3]); for (let i = -4; i < 5; i++) g.add(new THREE.TorusGeometry(1.02, 0.018, 6, 40, 1.5), 0xb9b29c, i * 0.17, 0.74, 0.12, 0, Math.PI / 2, 0, [1.28, 0.76, 1]);
      g.add(Stage.tube([[0, 0.98, -1.1], [0, 1.2, -1.7], [0, 1.85, -2.0]], 0.3, 16, 14), 0x2d5276); flukes(g, 0x2d5276, 2.02, -2.06, 1.35);
      for (const s of [-1, 1]) el(g, 0x2d5276, [s * 1.12, 0.58, 0.45], [0.5, 0.09, 0.26], [0, s * 0.5, s * -0.5]);
      for (const s of [-1, 1]) { el(g, C.black, [s * 0.93, 1.08, 0.86], [0.05, 0.11, 0.09]); el(g, 0xffffff, [s * 0.98, 1.13, 0.9], 0.03); }
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.add(Stage.tube([[0, 1.8, 0.2], [Math.cos(a) * 0.12, 2.35, 0.2 + Math.sin(a) * 0.12], [Math.cos(a) * 0.5, 2.55, 0.2 + Math.sin(a) * 0.5], [Math.cos(a) * 0.66, 2.2, 0.2 + Math.sin(a) * 0.66]], 0.05, 14, 6), C.ice); }
    },
    octo(g) { octo(g, 0xc8432a); g.add(new THREE.TorusGeometry(0.74, 0.1, 10, 30), C.white, 0, 2.0, 0, Math.PI / 2 - 0.2); el(g, C.white, [0.34, 2.02, 0.7], [0.2, 0.08, 0.07], [0, 0, 0.6]); },
    shark(g) {
      fishBody(g, 0x56707f, C.white, 1.05, 1.02); g.add(cone(0.4, 0.8, 4), 0x56707f, 0, 1.86, -0.05, -0.36, Math.PI / 4, 0, [0.32, 1, 1.1]);
      g.add(cone(0.42, 1.0, 4), 0x56707f, 0, 1.5, -1.62, -0.75, Math.PI / 4, 0, [0.26, 1, 0.8]); g.add(cone(0.3, 0.6, 4), 0x56707f, 0, 0.78, -1.55, 3.6, Math.PI / 4, 0, [0.26, 1, 0.8]);
      for (const s of [-1, 1]) { el(g, 0x56707f, [s * 0.74, 0.66, 0.2], [0.5, 0.07, 0.24], [0, s * 0.7, s * -0.45]); el(g, C.black, [s * 0.44, 1.24, 0.95], [0.06, 0.1, 0.08]); el(g, 0xffffff, [s * 0.48, 1.29, 1.0], 0.028); for (let i = 0; i < 3; i++) el(g, 0x33444e, [s * 0.565, 1.04, 0.36 - i * 0.14], [0.02, 0.16, 0.025]); }
      el(g, 0x7a2018, [0, 0.8, 1.14], [0.36, 0.13, 0.26]); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.27; for (const u of [1, -1]) g.add(cone(0.05, 0.12, 4), C.white, Math.sin(a) * 0.35, 0.8 + u * 0.07, 1.13 + Math.cos(a) * 0.26, u > 0 ? Math.PI : 0); }
    },
    dolphin(g) {                                            // 輪くぐり
      const curve = [[0, 1.6, 1.25], [0, 1.95, 0.6], [0, 2.0, 0], [0, 1.7, -0.7], [0, 1.1, -1.25]]; const rs = [0.42, 0.52, 0.54, 0.42, 0.22];
      for (let i = 0; i <= 24; i++) { const k = (i / 24) * 4, a = Math.min(3, Math.floor(k)), f = k - a, m = (u, j) => curve[u][j] + (curve[u + 1][j] - curve[u][j]) * f, r = rs[a] + (rs[a + 1] - rs[a]) * f; el(g, 0x4c82a8, [0, m(a, 1), m(a, 2)], r); el(g, C.white, [0, m(a, 1) - 0.09, m(a, 2) + 0.05], r * 0.93); }
      el(g, 0x4c82a8, [0, 1.4, 1.68], [0.17, 0.12, 0.34], [0.35, 0, 0]); eyes(g, 0.33, 1.74, 1.4, 0.07); g.add(cone(0.24, 0.55, 4), 0x4c82a8, 0, 2.62, -0.1, -0.6, Math.PI / 4, 0, [0.35, 1, 1]); flukes(g, 0x4c82a8, 0.9, -1.45, 0.95);
      for (const s of [-1, 1]) el(g, 0x4c82a8, [s * 0.56, 1.55, 0.62], [0.36, 0.06, 0.17], [0, s * 0.6, s * -0.6]);
      g.add(new THREE.TorusGeometry(1.12, 0.09, 12, 48), C.gold, 0, 1.55, -0.1); g.add(cyl(0.07, 0.46, 10), C.gold, 0, 0.23, -0.1);
    },
    mammoth(g) {
      const f = 0x6a3d22; el(g, f, [0, 1.25, -0.3], [0.98, 0.92, 1.2]); el(g, f, [0, 1.85, 0.72], [0.72, 0.74, 0.62]); el(g, 0x52301b, [0, 2.45, 0.6], [0.42, 0.34, 0.42]);
      for (let i = 0; i < 56; i++) { const a = (i / 56) * TAU * 3.02, y = 0.62 + (i % 3) * 0.32; g.add(cone(0.13, 0.55, 6), i % 2 ? f : 0x7d4a2a, Math.cos(a) * 0.94, y, -0.3 + Math.sin(a) * 1.12, Math.PI + Math.sin(a) * 0.16, 0, Math.cos(a) * -0.16); }
      for (const s of [-1, 1]) { for (const z of [0.42, -1.0]) { g.add(cyl(0.3, 0.72, 16, 0.33), f, s * 0.5, 0.36, z); for (let i = -1; i < 2; i++) el(g, C.cream, [s * 0.5 + i * 0.15, 0.08, z + 0.29], [0.07, 0.08, 0.05]); } el(g, f, [s * 0.72, 1.86, 0.52], [0.13, 0.32, 0.27], [0, s * 0.3, 0]); g.add(Stage.tube([[s * 0.34, 1.5, 1.2], [s * 0.72, 0.86, 1.7], [s * 0.62, 0.72, 2.2], [s * 0.22, 1.16, 2.4]], 0.115, 24, 12), C.cream); }
      g.add(Stage.tube([[0, 1.72, 1.24], [0, 1.15, 1.6], [0, 0.6, 1.66], [0, 0.32, 1.94], [0, 0.5, 2.14]], 0.2, 24, 14), f); eyes(g, 0.36, 1.98, 1.2, 0.08); el(g, C.ice, [0.7, 0.18, 1.0], [0.34, 0.24, 0.3]);
    },
    icedragon: { ice: true, build(g) {
      const c = 0x8fc6d8, d = 0x4f93b0; const P = [[-0.2, 0.3, -1.0], [0.75, 0.34, -0.5], [0.72, 0.5, 0.5], [-0.5, 0.75, 0.62], [-0.75, 1.3, -0.1], [0, 1.85, -0.3], [0.1, 2.35, 0.25]];
      g.add(Stage.tube(P, 0.36, 70, 14), c); const cu = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p)));
      for (let i = 2; i < 26; i++) { const p = cu.getPoint(i / 26); g.add(cone(0.13, 0.42, 4), 0xe3f5f7, p.x, p.y + 0.42, p.z, 0, i, 0); }
      g.add(cone(0.3, 0.9, 8), c, -0.6, 0.26, -1.25, -1.3, 0.8, 0);
      el(g, c, [0.1, 2.5, 0.42], [0.5, 0.42, 0.52]); el(g, c, [0.1, 2.36, 0.86], [0.32, 0.22, 0.34]); el(g, C.white, [0.1, 2.2, 0.8], [0.27, 0.13, 0.3]);
      for (const s of [-1, 1]) { g.add(Stage.tube([[0.1 + s * 0.24, 2.82, 0.3], [0.1 + s * 0.5, 3.2, 0.05], [0.1 + s * 0.42, 3.55, -0.2]], 0.075, 14, 8), C.gold); g.add(Stage.tube([[0.1 + s * 0.24, 2.36, 1.08], [0.1 + s * 0.8, 2.3, 1.2], [0.1 + s * 1.05, 2.62, 0.95]], 0.03, 16, 6), C.gold); el(g, d, [0.1 + s * 0.13, 2.46, 1.14], 0.05); el(g, 0xf2d23c, [0.1 + s * 0.3, 2.64, 0.76], [0.09, 0.09, 0.07]); el(g, C.black, [0.1 + s * 0.31, 2.64, 0.82], [0.03, 0.075, 0.04]); }
      el(g, 0xf4fbff, [-0.62, 1.7, 0.72], 0.26);
    } },
    mermaid(g) {
      const sk = 0xf0c3a0, h = 0x2f6f8a; el(g, 0x6b7a80, [0, 0.4, -0.1], [1.0, 0.46, 0.8]); el(g, 0x7f8d92, [0.5, 0.3, 0.4], [0.5, 0.32, 0.44]);
      g.add(Stage.tube([[0, 1.16, 0], [0.15, 0.95, 0.5], [0.5, 0.55, 0.95], [0.95, 0.5, 1.1], [1.3, 0.85, 0.9]], 0.27, 30, 14), C.teal); for (let i = 0; i < 16; i++) { const k = i / 16; el(g, 0x5fb0a4, [0.1 + k * 0.9, 1.05 - k * 0.5, 0.5 + k * 0.72], [0.09, 0.05, 0.09]); }
      flukes(g, 0x5fb0a4, 0.98, 0.84, 0.8); el(g, sk, [0, 1.48, 0], [0.3, 0.42, 0.22]); el(g, sk, [0, 2.24, 0.04], [0.46, 0.46, 0.44]);
      for (const s of [-1, 1]) { el(g, 0xe08a6a, [s * 0.13, 1.56, 0.19], [0.13, 0.11, 0.08]); } g.add(Stage.tube([[-0.28, 1.7, 0], [-0.56, 1.35, 0.2], [-0.62, 1.0, 0.1]], 0.085, 12, 8), sk); g.add(Stage.tube([[0.28, 1.7, 0], [0.56, 1.62, 0.3], [0.4, 1.95, 0.52]], 0.085, 12, 8), sk);
      el(g, h, [0, 2.36, -0.1], [0.54, 0.5, 0.5]); for (let i = 0; i < 9; i++) { const a = Math.PI + (i / 8) * Math.PI; g.add(Stage.tube([[Math.cos(a) * 0.42, 2.3, Math.sin(a) * 0.36 - 0.05], [Math.cos(a) * 0.62, 1.7, Math.sin(a) * 0.5 - 0.1], [Math.cos(a) * 0.5, 1.1, Math.sin(a) * 0.52 - 0.14]], 0.13, 14, 8), h); }
      el(g, h, [-0.2, 2.56, 0.28], [0.32, 0.17, 0.17], [0, 0, 0.5]); el(g, h, [0.24, 2.56, 0.26], [0.3, 0.17, 0.17], [0, 0, -0.5]); eyes(g, 0.17, 2.24, 0.45, 0.075); cheeks(g, 0.29, 2.1, 0.4, 0.07); for (let i = 0; i < 5; i++) el(g, C.gold, [0.3 + Math.cos(i * 1.26) * 0.12, 2.72 + Math.sin(i * 1.26) * 0.12, 0.3], 0.065);
    },
    aurora: { peng: { body: 0x1a2a4a, belly: 0xf8f0da }, scale: 1.08, gold(g) {
      g.add(cyl(0.42, 0.26, 36, 0.38), C.gold, 0, 2.86, 0); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.add(cone(0.12, 0.42, 4), C.gold, Math.cos(a) * 0.39, 3.16, Math.sin(a) * 0.39); el(g, 0xffe9a8, [Math.cos(a) * 0.39, 3.4, Math.sin(a) * 0.39], 0.06); }
      g.add(cyl(0.045, 2.2, 12), C.gold, 1.12, 1.15, 0.5); el(g, C.gold, [1.12, 2.35, 0.5], 0.16);
    }, extra(g) {                                           // オーロラのマント
      ['#1f7f7a', '#46a58c', '#8fc7a0', '#d9dfae', '#e79a94'].forEach((c, k) => { for (let i = 0; i <= 26; i++) { const a = Math.PI + 0.35 + (i / 26) * (Math.PI - 0.7), r = 1.1 + Math.sin(i * 0.9 + k) * 0.07; el(g, lin(c), [Math.cos(a) * r, 1.72 - k * 0.36, Math.sin(a) * r * 0.95], [0.16, 0.25, 0.1], [0, -a + Math.PI / 2, 0]); } });
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; el(g, C.white, [Math.cos(a) * 0.66, 1.92, Math.sin(a) * 0.6], 0.15); } el(g, 0x7ad0e0, [1.12, 2.62, 0.5], [0.15, 0.22, 0.15]);
      for (let i = 0; i < 4; i++) el(g, [0xc4391f, 0x2f7f86, 0xc4391f, 0x2f7f86][i], [Math.cos(i * 0.6 + 0.67) * 0.43, 2.86, Math.sin(i * 0.6 + 0.67) * 0.43], 0.065);
    } },
    reindeer(g) {
      const f = 0x8a5a36; el(g, f, [0, 1.2, -0.25], [0.6, 0.56, 0.92]); el(g, 0xd8bf9c, [0, 1.02, -0.2], [0.46, 0.42, 0.78]); el(g, 0xe9dcc4, [0, 1.42, 0.52], [0.4, 0.5, 0.34]); el(g, f, [0, 2.02, 0.74], [0.48, 0.5, 0.46]); el(g, 0xd8bf9c, [0, 1.84, 1.1], [0.29, 0.24, 0.26]); el(g, C.red, [0, 1.95, 1.36], 0.13);
      for (const s of [-1, 1]) { for (const z of [0.38, -0.85]) { g.add(cyl(0.12, 0.8, 12, 0.1), f, s * 0.32, 0.46, z); g.add(cyl(0.11, 0.16, 12, 0.13), C.black, s * 0.32, 0.08, z); } el(g, f, [s * 0.56, 2.2, 0.6], [0.24, 0.1, 0.12], [0, 0, s * 0.4]); for (const p of [[[s * 0.2, 2.42, 0.66], [s * 0.42, 2.85, 0.55], [s * 0.66, 3.35, 0.6]], [[s * 0.38, 2.78, 0.57], [s * 0.72, 2.9, 0.75]], [[s * 0.52, 3.05, 0.56], [s * 0.84, 3.2, 0.42]]]) g.add(Stage.tube(p, 0.058, 12, 8), 0xe2cda4); }
      eyes(g, 0.24, 2.14, 1.13, 0.08); g.add(new THREE.TorusGeometry(0.4, 0.08, 10, 26), C.red, 0, 1.56, 0.6, Math.PI / 2 - 0.5); el(g, C.gold, [0, 1.4, 0.98], 0.12); el(g, 0xf4ecda, [0, 1.36, -1.14], 0.17);
    },
    xmastree(g) {                                           // 頭に、ツリー
      seal(g, 0xe7e2d2, C.white); for (let i = 0; i < 3; i++) g.add(cone(0.62 - i * 0.16, 0.62, 14), C.green, 0, 1.86 + i * 0.34, 0.66); g.add(cyl(0.1, 0.24, 10), C.brown, 0, 1.6, 0.66);
      for (let i = 0; i < 14; i++) { const k = i / 14, a = i * 2.2, r = 0.56 - k * 0.42; el(g, [C.red, C.gold, 0x7ad0e0][i % 3], [Math.cos(a) * r, 1.7 + k * 0.95, 0.66 + Math.sin(a) * r], 0.075); } for (let i = 0; i < 5; i++) el(g, 0xf4cf4a, [Math.cos(i * 1.257 + 0.31) * 0.12, 2.98 + Math.sin(i * 1.257 + 0.31) * 0.12, 0.66], 0.08);
    },
    santa: { peng: { body: 0x22304e }, extra(g) {
      g.add(new THREE.SphereGeometry(0.93, 40, 24, 0, TAU, 0.6, 1.35), C.red, 0, 1.02, 0, 0, 0, 0, [1, 1.12, 0.96]); g.add(new THREE.TorusGeometry(0.9, 0.13, 12, 40), C.white, 0, 0.62, 0, Math.PI / 2, 0, 0, [1, 0.95, 1]); g.add(new THREE.TorusGeometry(0.88, 0.075, 10, 40), C.black, 0, 1.02, 0, Math.PI / 2, 0, 0, [1, 0.95, 1]); g.add(Stage.slab(0.3, 0.22, 0.08, 0.04, 0.02), C.gold, 0, 1.02, 0.92);
      g.add(cyl(0.12, 0.7, 10), C.white, 0, 1.44, 0.72, 0.42); santaHat(g, 2.6); for (let i = 0; i < 11; i++) { const a = 0.3 + (i / 10) * (Math.PI - 0.6); el(g, C.white, [Math.cos(a) * 0.42, 2.0 - Math.sin(a) * 0.1, 0.24 + Math.sin(a) * 0.36], 0.15); }
      el(g, 0xe9d3a4, [-1.15, 0.7, -0.4], [0.62, 0.7, 0.58]); el(g, 0xe9d3a4, [-1.0, 1.42, -0.32], [0.2, 0.26, 0.2]); g.add(new THREE.TorusGeometry(0.2, 0.05, 8, 20), C.red, -1.03, 1.3, -0.34, Math.PI / 2);
    } },
    present(g) {                                            // 8本の腕に、箱
      octo(g, 0xd98a86); [C.red, C.teal, C.gold, C.green, 0x33548a, C.cream, C.red, C.teal].forEach((c, i) => { const a = (i / 8) * TAU + 0.61, x = Math.cos(a) * 1.5, z = Math.sin(a) * 1.5, r = i % 2 ? C.white : C.gold; g.add(Stage.slab(0.44, 0.44, 0.44, 0.05, 0.03), c, x, 0.72, z, 0, a, 0); g.add(Stage.box(0.46, 0.46, 0.1), r, x, 0.72, z, 0, a, 0); g.add(Stage.box(0.1, 0.46, 0.46), r, x, 0.72, z, 0, a, 0); el(g, r, [x, 1.0, z], [0.13, 0.07, 0.07]); }); santaHat(g, 2.2, 0, 0.95);
    },
  };

  // 台座つきの人形。locked: 影だけの、黒いかたまり
  function make(id) {
    const d = DEF[id], root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    if (typeof d === 'function') { const g = Stage.bin(); d(g); g.mesh(vinyl(), body); }
    else {
      if (d.peng) { const p = penguin(d.peng); p.L.rotation.z = -0.32; p.R.rotation.z = 0.32; if (id === 'aurora') { p.R.rotation.z = 1.05; p.R.rotation.x = -0.5; } body.add(p.root); }
      if (d.build) { const g = Stage.bin(); d.build(g); g.mesh(d.ice ? once('ice', () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.93, envMapIntensity: 1.2, emissive: lin(0x1f5f78), emissiveIntensity: 0.35 })) : vinyl(), body); }
      if (d.extra) { const g = Stage.bin(); d.extra(g); g.mesh(vinyl(), body); }
      if (d.gold) { const g = Stage.bin(); d.gold(g); g.mesh(gilt(), body); }
      if (d.scale) body.scale.setScalar(d.scale);
    }
    return { root, body };
  }

  const BASE = { N: 0xc9bfa4, R: 0x3a6ea5, SR: 0xd29a2e, UR: 0xb23a6e };
  let studio = null;
  function portrait(id, rarity, canvas, locked) {
    if (!Stage.usable) return false;
    if (!studio) {
      const scene = new THREE.Scene(); scene.environment = Stage.env('hall');
      scene.add(new THREE.HemisphereLight(0xffffff, lin(0x5a4632), 0.5));
      const k = new THREE.DirectionalLight(lin(0xfff1dc), 1.5); k.position.set(-3, 6, 5); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -3, right: 3, top: 3.5, bottom: -2, near: 1, far: 16 }); k.shadow.normalBias = 0.03;
      const b = new THREE.DirectionalLight(lin(0x9cc8ff), 0.8); b.position.set(4, 4, -5); scene.add(k, b);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.26, 56), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 })); ped.position.y = -0.13; ped.receiveShadow = true; scene.add(ped);
      const cam = new THREE.PerspectiveCamera(24, 1, 1, 40);
      studio = { scene, cam, ped, dark: new THREE.MeshBasicMaterial({ color: 0x0d0a08 }) };
    }
    const f = make(id), s = studio;
    f.root.rotation.y = -0.42; s.scene.add(f.root); s.ped.material.color = lin(BASE[rarity]);
    const bb = new THREE.Box3().setFromObject(f.root), hh = Math.max(bb.max.y, 1.6), ww = Math.max(3.8, (bb.max.x - bb.min.x));
    const dist = Math.max(hh + 0.7, ww) / (2 * Math.tan((12 * Math.PI) / 180)) + 1.2;
    s.cam.position.set(0, hh * 0.5 + dist * 0.2, dist); s.cam.lookAt(0, hh * 0.47 - 0.05, 0);
    if (locked) f.root.traverse((o) => { if (o.isMesh) o.material = s.dark; });
    s.ped.visible = !locked;
    const ok = Stage.snapshot(s.scene, s.cam, canvas, 200, 200, 1);
    s.scene.remove(f.root);
    f.root.traverse((o) => { if (o.isMesh && !Object.values(cache).includes(o.geometry)) o.geometry.dispose(); });
    return ok;
  }

  return { penguin, make, portrait, BASE };
})();
