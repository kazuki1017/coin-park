'use strict';

/*
 * ペンギンGPの長いコース「四季めぐり」の、区間ごとの景色。道すじと色は gpcourse.js の shiki、道・木・町は race3d.js。
 *   0 春: 城山と菜の花、こいのぼり / 1 夏: 灯台と砂浜、ひまわり / 2 秋: 五重塔、鳥居の並ぶ道、すすき / 3 冬: 雪の夜道、かまくら、オーロラ
 */
(() => {
  const { TAU, lin, seeded, paint, box, cyl, ball, bin, clamp01, small } = Stage, PI = Math.PI, R3 = Race3D, { mix, smooth, noise2, inst, face, toCar, trimMat, glowMat, keep } = R3, { castle, grove, matte, lit, lamps, beacons, taken, far, spot } = GPScene.kit, hyp = Math.hypot;
  // 場所は、のばす前の大きさで書く（gpcourse.js の zoom）。K 倍して使う
  const K = GPCourse.get('shiki').zoom, big = ([x, z]) => [x * K, z * K];
  // [x, 値] の並びを、まっすぐつないだ線
  const line = (l) => (x) => { let i = 0; while (i < l.length - 2 && x > l[i + 1][0]) i++; const [a, p] = l[i], [b, q] = l[i + 1]; return mix(p, q, clamp01((x - a) / (b - a))); };
  const at = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; return m; };
  // コースの unit で書いた場所を、いまの長さに直す
  const S = (v) => (v / GP.C.unit) * GP.T.len;
  // 道ばたに物を並べる。a〜b を step ごと、横の位置 x（右が＋）。f(o, s): 置く形を返す
  function along(a, b, step, x, f, pad = 7) { const l = [], o = {}; for (let s = S(a); s < S(b); s += step) { if (R3.inTunnel(s, 8)) continue; const d = typeof x === 'function' ? x(s) : x; face(s, d, 0, o); if (GP.onCut(o.x, o.z, pad) || !GP.clear(o.x, o.z, Math.min(Math.abs(d) - 1.2, 40), 3)) continue; const q = f(o, s, d); if (q) l.push(q); } return l; }
  // 布や旗のように、風でゆれる材料
  const wavy = (o, k) => { const u = { value: 0 }, m = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = (s) => { s.uniforms.wv = u; s.vertexShader = 'uniform float wv;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${k}`); }; m.customProgramCacheKey = () => 'wavy' + k; return [m, u]; };

  // 道の a〜b から、名所 [x, z] を見通す帯の中か
  const sight = (a, b, to, w) => { let l = null; return (x, z) => { if (!l) { l = []; const o = {}, [X, Z] = big(to); for (let s = S(a); s <= S(b); s += 18) { GP.at(s, o); const dx = X - o.x, dz = Z - o.z; l.push([o.x, o.z, dx, dz, dx * dx + dz * dz]); } } return l.some(([ax, az, dx, dz, q]) => { const t = clamp01(((x - ax) * dx + (z - az) * dz) / q); return hyp(x - ax - dx * t, z - az - dz * t) < w; }); }; };

  /* ───── 春 ───── */
  const HILL = [806, 404];
  function spring(x, z, n) {
    const d = hyp(x - HILL[0], z - HILL[1]), roll = noise2(x / 240 + 4, z / 240) * 26; let h = 7 + n * 9 + roll * smooth(-100, 500, z) + smooth(50, 270, far(x, z, [-960, 1920, -60, 1040])) * (22 + n * 80);
    h = mix(h, 26, smooth(66, 30, d)); return mix(h, -6, smooth(66, 74, d) * smooth(112, 98, d));
  }
  function springs(G, hAt) {
    const r = seeded(21), run = []; const [cx, cz] = big(HILL); castle(G, cx, hAt(cx, cz) + 0.8, cz, { n: 5, w: 25, sc: 1.25, ry: 0.35 }); grove(G, cx, cz, 66, small ? 26 : 46, 26);
    // 菜の花の畑
    const L = [], o = {}, col = ['#ffd52a', '#ffe254', '#f6c81c'], field = (a, b, e, x0, x1, d) => { const n = (b - a) * (x1 - x0) * d * (small ? 0.5 : 1); for (let i = 0; i < n; i++) { const s = S(a + r() * (b - a)), x = e * (x0 + r() * (x1 - x0)); face(s, x, 0, o); if (noise2(s / 9, x / 6) < 0.22 || GP.onCut(o.x, o.z, 7) || !GP.clear(o.x, o.z, 12.5, 4) || taken(o.x, o.z)) continue; const y = hAt(o.x, o.z); if (y < 1.5) continue; L.push([o.x, y - 0.05, o.z, r() * 6, 1.1 + r() * 0.8, col[Math.floor(r() * 3)]]); } };
    field(620, 830, 1, 14, 60, 0.32); field(1700, 2040, -1, 14, 52, 0.32); field(2470, 2760, 1, 14, 60, 0.32); field(3180, 3390, 1, 14, 46, 0.32); field(-620, -300, 1, 26, 70, 0.26); inst(G, GPArt.tuftGeo(1), GPArt.tuftMat(), L);
    // こいのぼり：スタートのまっすぐな道に
    const pole = [], carp = [[], [], []], C = [[0x2b2f3a, 1.25], [0xc8321e, 1.05], [0x2f6fae, 0.85]]; for (const e of [-1, 1]) for (const [x, y, z] of along(196, 540, 34, e * 15.5, (o) => [o.x, Math.min(o.y, hAt(o.x, o.z)), o.z])) { pole.push([x, y, z, r() * 6, 1]); C.forEach(([, k], i) => carp[i].push([x, y + 12.3 - i * 2.1, z, 0.35 + r() * 0.2, k])); }
    if (pole.length) {
      inst(G, bin().add(cyl(0.11, 14.6, 8, 0.16), 0xe8e0d0, 0, 7, 0).add(ball(0.32, 12, 10), 0xe0b03a, 0, 14.5, 0).add(cyl(0.7, 0.1, 10), 0xd8482a, 0, 14, 0, PI / 2).geo(), trimMat(), pole, true);
      const [m, u] = wavy({ map: carpT() }, 'float cw = position.x * 1.5 - wv * 6.0 + instanceMatrix[3].z * 0.4; transformed.z += sin( cw ) * 0.09 * position.x; transformed.y += sin( cw * 0.6 ) * 0.08 * position.x - position.x * position.x * 0.012;'), g = new THREE.CylinderGeometry(0.62, 0.34, 5, 14, 14, true).rotateZ(PI / 2).translate(2.7, 0, 0); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 4.6) p.setY(i, p.getY(i) * (1 + (p.getX(i) - 4.6) * 2.4)); } carp.forEach((l, i) => inst(G, g, i ? tint(m, C[i][0]) : tint(m, C[0][0]), l)); run.push((t) => { u.value = t; });
    }
    return run;
  }
  // 色ちがいの材料。同じ計算式を使う
  const tint = (m, c) => { const q = m.clone(); q.onBeforeCompile = m.onBeforeCompile; q.customProgramCacheKey = m.customProgramCacheKey; q.color = lin(c); return q; };
  const carpT = () => keep('carpT', () => paint(256, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.2)'; for (let j = 2; j < 9; j++) for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(i * 32 + (j % 2) * 16, h - j * 22 - 40, 15, 0, PI); x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,.75)'; x.stroke(); } x.fillStyle = '#f6efdc'; x.fillRect(0, h - 44, w, 44); x.fillStyle = '#17120f'; for (const a of [64, 192]) { x.beginPath(); x.arc(a, h - 46, 13, 0, TAU); x.fill(); } }));

  /* ───── 夏 ───── */
  const EAST = line([[900, 2500], [1080, 2440], [1160, 2410], [1260, 2445], [1362, 2486], [1470, 2486], [1550, 2440], [1640, 2370], [1740, 2330], [1850, 2400], [1914, 2440], [2004, 2492], [2112, 2508], [2220, 2500], [2290, 2470], [2400, 2300], [2900, 2200]]), SOUTH = line([[600, 2520], [795, 2440], [897, 2462], [980, 2525], [1079, 2560], [1188, 2548], [1297, 2535], [1373, 2475], [1436, 2385], [1533, 2325], [1641, 2332], [1853, 2392], [1959, 2422], [2067, 2437], [2172, 2406], [2276, 2371], [2380, 2334], [2470, 2290], [2900, 2200]]), HEAD = [2572, 2022], TORII = [2534, 1566], ISLE = [[2720, 1500, 34, 19], [2660, 1770, 20, 10], [1990, 2620, 42, 22], [1400, 2640, 30, 14]];
  function summer(x, z, n) {
    const inland = smooth(60, 300, far(x, z, [1840, 3000, 1000, 3000])) * smooth(60, 300, 2190 - z) * (16 + n * 70); let h = mix(-9, 7 + n * 9 + inland + smooth(1120, 960, z) * (10 + n * 60), smooth(-8, 24, Math.min(EAST(z) - x, SOUTH(x) - z) - 9));
    h = mix(h, -9, smooth(1.12, 0.78, hyp((x - 1765) / 200, (z - 2330) / 190))); h = Math.max(h, mix(-9, 15, smooth(56, 24, hyp(x - HEAD[0], z - HEAD[1]))), mix(-9, 9, smooth(26, 8, Math.abs(z - HEAD[1])) * smooth(2460, 2490, x) * smooth(2620, 2590, x)));
    for (const [a, b, R, t] of ISLE) h = Math.max(h, mix(-9, t, smooth(R * 1.5, R * 0.2, hyp(x - a, z - b)))); return h;
  }
  function summers(G, hAt) {
    const r = seeded(33), run = [], o = {}, [hx, hz] = big(HEAD), hy = hAt(hx, hz);
    // 灯台
    { const b = bin(); b.add(cyl(3.0, 26, 28, 4.4), 0xf6f2e8, 0, 13, 0); for (const y of [5.5, 14.5]) b.add(cyl(3.85 - y * 0.042, 4.2, 28, 4.05 - y * 0.042), 0xc8321e, 0, y, 0); b.add(cyl(4.3, 0.7, 28), 0xe8e4da, 0, 26.2, 0); b.add(cyl(2.1, 3.4, 20), 0xdfeef2, 0, 28.2, 0); for (let i = 0; i < 10; i++) b.add(box(0.14, 3.4, 0.14), 0x4a5358, Math.cos(i * TAU / 10) * 2.12, 28.2, Math.sin(i * TAU / 10) * 2.12); b.add(new THREE.ConeGeometry(2.7, 2.2, 20), 0xc8321e, 0, 31, 0); b.add(cyl(0.08, 2, 6), 0x4a5358, 0, 32.8, 0); b.add(box(9, 4.4, 6.5), 0xf4efe2, -8, 2.2, 3); b.add(box(9.8, 0.6, 7.3), 0xb5502e, -8, 4.7, 3); at(b.mesh(matte({ roughness: 0.6 }), G), hx, hy - 0.4, hz, 0.4); const g = new THREE.Sprite(glowMat(0xfff2c0, 0.8)); g.position.set(hx, hy + 28, hz); g.scale.setScalar(10); G.add(g); run.push((t) => { g.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.4)) ** 6; }); }
    // 海の中の鳥居
    { const b = bin(), R = 0xc8371f; for (const e of [-1, 1]) { b.add(cyl(0.75, 15, 14, 0.95), R, e * 5.2, 5, 0); for (const k of [-1, 1]) b.add(cyl(0.45, 9, 10), R, e * 5.2, 2, k * 3); b.add(box(0.5, 0.6, 7), R, e * 5.2, 5, 0); } b.add(box(17.5, 1.1, 1.4), 0x2b2320, 0, 13.2, 0); b.add(box(16.4, 0.9, 1.2), R, 0, 12.2, 0); b.add(box(13, 0.8, 0.9), R, 0, 9.4, 0); b.add(box(1.4, 2.0, 0.5), 0xe0b03a, 0, 10.8, 0); at(b.mesh(matte({ roughness: 0.55 }), G), TORII[0] * K, 0, TORII[1] * K, 0.5).scale.setScalar(1.25); }
    // 砂浜のパラソル
    { const l = [], c = []; for (let i = 0; i < 900; i++) { const x = (1200 + r() * 1400) * K, z = (1080 + r() * 1480) * K, y = hAt(x, z); if (y < 0.9 || y > 3.1 || !GP.clear(x, z, 17, 4) || hyp(x - hx, z - hz) < 110 || ISLE.some(([a, b, R]) => hyp(a * K - x, b * K - z) < R * 2.2)) continue; l.push([x, y, z, r() * 6, 0.95 + r() * 0.3, [0xe8482a, 0x2f8fc0, 0xf4c62c, 0xf2f0e6, 0x3f9f6c][Math.floor(r() * 5)]]); if (l.length > (small ? 60 : 120)) break; } void c; const g = bin().add(new THREE.ConeGeometry(2.0, 0.9, 10, 1, true), 0xffffff, 0, 2.7, 0, 0.16).add(cyl(0.05, 3, 6), 0xf0ece0, 0, 1.4, 0).add(box(0.8, 0.12, 2.0), 0xf4f0e4, 1.3, 0.3, 0, 0.1).geo(); if (l.length) inst(G, g, matte({ side: THREE.DoubleSide }), l, true, 300); }
    // ひまわり
    { const l = [], put = (a, b, e, x0, x1, n) => { for (let i = 0; i < n * (small ? 0.5 : 1); i++) { face(S(a + r() * (b - a)), e * (x0 + r() * (x1 - x0)), 0, o); if (GP.onCut(o.x, o.z, 7) || !GP.clear(o.x, o.z, 12.8, 4)) continue; const y = hAt(o.x, o.z); if (y < 3) continue; l.push([o.x, y - 0.1, o.z, toCar(o.a) + (r() - 0.5) * 0.7, 0.85 + r() * 0.4]); } }; put(4290, 4500, 1, 13.2, 34, 620); put(6120, 6260, 1, 13.2, 30, 380); put(7720, 7860, 1, 13.2, 32, 320); const b = bin(); b.add(cyl(0.05, 1.9, 5), 0x4f7a2c, 0, 0.95, 0); for (const e of [-1, 1]) b.add(ball(0.3, 8, 5), 0x5a8a34, e * 0.28, 0.9 + e * 0.15, 0, 0, 0, e * 0.4, [1, 0.12, 0.6]); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.add(ball(0.17, 6, 4), 0xffc81e, Math.cos(a) * 0.4, 2.0 + Math.sin(a) * 0.4, 0.1, 0, 0, a, [1.25, 0.55, 0.2]); } b.add(cyl(0.3, 0.1, 14), 0x5a3418, 0, 2.0, 0.12, PI / 2); if (l.length) inst(G, b.geo(), matte(), l); }
    // 沖のヨット
    { const b = bin(); b.add(ball(1, 16, 10), 0xf6f2e8, 0, 0.3, 0, 0, 0, 0, [1.5, 0.9, 4.6]); b.add(cyl(0.1, 12, 6), 0xd8d0c0, 0, 6.4, 0.4); const sail = (p, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); b.add(g, c, 0, 0, 0); }; sail([0, 1.6, 0.2, 0.7, 1.6, -4.2, 0, 11.8, 0.3], 0xfffaf0); sail([0, 1.4, 0.7, 0.5, 1.4, 4.2, 0, 10, 0.6], 0xe8583a); const g = b.geo(), m = matte({ side: THREE.DoubleSide, roughness: 0.6 }), l = [[2720, 1180, 0.4], [2690, 1650, 2.6], [2745, 2010, 1.2], [2660, 2300, 0.2], [2300, 2680, 1.7], [2120, 2620, 0.9], [1820, 2560, 1.4], [1560, 2720, 2.1]].map(([x0, z0, a]) => { const [x, z] = big([x0, z0]), q = new THREE.Mesh(g, m); q.position.set(x, 0, z); q.rotation.y = a; q.scale.setScalar(1.3); G.add(q); return [q, x, z, a]; }); run.push((t) => l.forEach(([q, x, z, a], i) => { const u = Math.sin(t * 0.05 + i) * 22; q.position.set(x + Math.sin(a) * u, Math.sin(t * 1.1 + i) * 0.18, z + Math.cos(a) * u); q.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.06; })); }
    return run;
  }

  /* ───── 秋 ───── */
  const PAGODA = [745, 1780];
  function autumn(x, z, n) { const base = 20 + clamp01((740 - x) / 1300) * 42, d = hyp(x - PAGODA[0], z - PAGODA[1]); return mix(base - 6 + n * 24 + smooth(40, 270, far(x, z, [-820, 1000, 1500, 2420])) * (26 + n * 110), 50, smooth(70, 30, d)); }
  function autumns(G, hAt) {
    const r = seeded(45), run = [], o = {};
    // 五重塔
    { const b = bin(); let y = 1.4; b.add(box(19, 2.4, 19), 0x9a8f7e, 0, 0.6, 0); for (let i = 0; i < 5; i++) { const w = 10.4 - i * 1.15, e = w + 7.4 - i * 0.5; b.add(box(w, 4.2, w), 0xb5402a, 0, y + 2.1, 0); for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) { b.add(box(w * 0.2, 2.4, 0.16), 0xf4ead2, k * w * 0.3, y + 2.1, s * w * 0.505); b.add(box(0.16, 2.4, w * 0.2), 0xf4ead2, s * w * 0.505, y + 2.1, k * w * 0.3); } b.add(box(w + 1.8, 0.24, w + 1.8), 0x8a2f1e, 0, y + 0.4, 0); y += 4.2; b.add(cyl(w * 0.42, 2.0, 4, e * 0.707), 0x3a3f42, 0, y + 0.8, 0, 0, PI / 4); b.add(cyl(e * 0.71, 0.3, 4), 0x6a3a26, 0, y - 0.25, 0, 0, PI / 4); y += 1.6; } b.add(cyl(0.16, 9, 8), 0xc8973a, 0, y + 4, 0); for (let i = 0; i < 7; i++) b.add(new THREE.TorusGeometry(0.85 - i * 0.07, 0.1, 6, 16), 0xc8973a, 0, y + 1.6 + i * 0.75, 0, PI / 2); at(b.mesh(matte(), G), ...((q) => [q[0], hAt(...q) - 0.8, q[1]])(big(PAGODA)), 0.3).scale.setScalar(1.3); }
    // 道の上に並ぶ鳥居：くぐるたびに、風を切る
    { const g = bin(), R = 0xd23c20; for (const e of [-1, 1]) { g.add(cyl(0.42, 9.2, 12, 0.5), R, e * 10.9, 4.0, 0); g.add(cyl(0.62, 1.2, 12), 0x1f1a18, e * 10.9, 0.2, 0); } g.add(box(25.6, 0.62, 0.95), 0x1f1a18, 0, 9.0, 0); g.add(box(24.6, 0.55, 0.8), R, 0, 8.45, 0); g.add(box(22.4, 0.5, 0.6), R, 0, 6.9, 0); const l = []; for (const [a, b] of [[11288, 11566], [12905, 13075]]) for (let s = S(a); s < S(b); s += 9.5) { if (GP.open(s, 1, 14) || GP.open(s, -1, 14)) continue; face(s, 0, 0, o); l.push([o.x, o.y, o.z, toCar(o.a), 1]); } inst(G, g.geo(), matte({ roughness: 0.5 }), l, true, 160); }
    // 石どうろう：夕ぐれなので、灯がともっている
    { const l = []; for (const e of [-1, 1]) for (const [a, b] of [[10560, 10760], [13210, 13470], [8640, 8720]]) l.push(...along(a, b, 15, e * 11.6, (o) => [o.x, o.y - 0.5, o.z, toCar(o.a), 1])); const b = bin(); b.add(box(1.1, 0.4, 1.1), 0x8d8a80, 0, 0.2, 0); b.add(cyl(0.24, 1.5, 10), 0x9a968a, 0, 1.1, 0); b.add(box(0.9, 0.22, 0.9), 0x8d8a80, 0, 1.95, 0); b.add(box(1.05, 0.12, 1.05), 0x8d8a80, 0, 2.7, 0); b.add(cyl(0.16, 0.5, 4, 0.95), 0x7f7c72, 0, 2.98, 0, 0, PI / 4); if (l.length) { inst(G, b.geo(), matte({ roughness: 0.95 }), l, true); inst(G, box(0.56, 0.58, 0.56).translate(0, 2.35, 0), new THREE.MeshBasicMaterial({ color: lin(0xffb450).multiplyScalar(2.2), toneMapped: false }), l); } }
    // すすき
    { const l = [], n = small ? 1500 : 3600, g = keep('susuki', () => { const P = [], C = [], I = [], a = lin(0xb89a5c), b = lin(0xfff0d0), q = seeded(2); for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU, x = Math.cos(t), z = Math.sin(t), h = 1.5 + q() * 0.8, k = 0.25 + q() * 0.5, w = 0.03; for (const [u, wd, c] of [[0, w, a], [0.62, w, a], [0.78, 0.13, b], [1, 0.02, b]]) { const X = x * k * u * u, Z = z * k * u * u; P.push(X - z * wd, h * u, Z + x * wd, X + z * wd, h * u, Z - x * wd); C.push(c.r, c.g, c.b, c.r, c.g, c.b); } const o2 = i * 8; for (let j = 0; j < 3; j++) { const v = o2 + j * 2; I.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); } } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); m.setIndex(I); m.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((v, i) => (i % 3 === 1 ? 1 : 0)), 3)); return m; });
      for (const [a, b] of [[9640, 9860], [10040, 10400], [11640, 12060], [12620, 12860]]) for (let i = 0; i < n / 4; i++) { const e = r() < 0.5 ? -1 : 1; face(S(a + r() * (b - a)), e * (11.8 + r() * r() * 26), 0, o); if (noise2(o.x / 11, o.z / 11) < 0.36 || GP.onCut(o.x, o.z, 6.6) || !GP.clear(o.x, o.z, 11.6, 3)) continue; l.push([o.x, hAt(o.x, o.z) - 0.1, o.z, r() * 6, 0.9 + r() * 0.6]); } if (l.length) inst(G, g, matte({ side: THREE.DoubleSide, roughness: 0.9, emissive: lin(0x7a5a30), emissiveIntensity: 0.25 }), l); }
    return run;
  }

  /* ───── 冬 ───── */
  const RIDGE = line([[-120, 15], [200, 25], [500, 45], [820, 63], [1100, 75], [1620, 65]]);
  function winter(x, z, n) { return RIDGE(z) - 5 + n * 22 + smooth(40, 270, far(x, z, [-1650, -900, -60, 1600])) * (34 + n * 130); }
  function winters(G, hAt) {
    const r = seeded(57), run = []; lamps(G, 27, 11.3, 0xffc27a, 1);
    // かまくら：中に灯り
    { const l = [], put = (a, b, st, x) => l.push(...along(a, b, st, () => (r() < 0.5 ? -1 : 1) * (x + r() * 5), (o, s, d) => [o.x, Math.min(o.y, hAt(o.x, o.z)) - 0.2, o.z, (d < 0 ? -o.a : -o.a + PI) + (r() - 0.5) * 0.5, 0.95 + r() * 0.4], 10)); put(14070, 14260, 26, 19); put(15080, 15260, 24, 19); put(15850, 16050, 26, 19); put(16620, 16790, 26, 19); put(17120, 17300, 26, 19); const b = bin(); b.add(new THREE.SphereGeometry(2.6, 22, 12, 0, TAU, 0, PI / 2), 0xe6eefa, 0, 0, 0, 0, 0, 0, [1, 0.95, 1]); b.add(new THREE.TorusGeometry(1.02, 0.28, 8, 18, PI), 0xf4f8ff, 0, 0.5, 2.35, -0.12); if (l.length) { inst(G, b.geo(), matte({ roughness: 0.95 }), l, true); inst(G, new THREE.CircleGeometry(1.0, 20, 0, PI).translate(0, 0.5, 2.62), new THREE.MeshBasicMaterial({ color: lin(0xffa844).multiplyScalar(1.7), toneMapped: false }), l); inst(G, new THREE.PlaneGeometry(6, 5).rotateX(-PI / 2).translate(0, 0.35, 5), new THREE.MeshBasicMaterial({ map: glowMat(0xffffff, 1).map, color: lin(0xff9a3c), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), l); } }
    // 雪だるま
    { const l = along(13990, 17880, 88, () => (r() < 0.5 ? -1 : 1) * (13 + r() * 2), (o) => [o.x, Math.max(o.y - 0.5, hAt(o.x, o.z)), o.z, toCar(o.a) + (r() - 0.5) * 0.6, 0.9 + r() * 0.6]), b = bin(); b.add(ball(1.0, 18, 14), 0xeaf2fc, 0, 0.85, 0); b.add(ball(0.68, 18, 14), 0xf2f8ff, 0, 2.2, 0); b.add(new THREE.ConeGeometry(0.1, 0.55, 8), 0xe8742a, 0, 2.2, 0.86, PI / 2); for (const e of [-1, 1]) { b.add(ball(0.085, 8, 6), 0x1c1816, e * 0.23, 2.4, 0.6); b.add(cyl(0.035, 1.1, 5), 0x5a4030, e * 1.05, 1.5, 0, 0, 0, -e); } b.add(cyl(0.44, 0.5, 14, 0.5), 0xb5382a, 0, 2.95, 0); b.add(cyl(0.7, 0.07, 14), 0xb5382a, 0, 2.72, 0); b.add(new THREE.TorusGeometry(0.58, 0.13, 8, 20), 0x2f6f8f, 0, 1.72, 0, PI / 2); if (l.length) inst(G, b.geo(), matte(), l, true); }
    // 雪のあかり：小さな雪の山に、ろうそく
    { const l = []; for (const e of [-1, 1]) for (const [a, b] of [[14790, 15000], [16130, 16290], [17330, 17500], [17640, 17900]]) l.push(...along(a, b, 7, e * 10.9, (o) => [o.x, o.y - 0.1, o.z, 0, 1], 6.4)); if (l.length) { inst(G, bin().add(cyl(0.3, 0.6, 10, 0.5), 0xe6eefa, 0, 0.3, 0).geo(), matte(), l); inst(G, ball(0.2, 8, 6).translate(0, 0.72, 0), new THREE.MeshBasicMaterial({ color: lin(0xffa844).multiplyScalar(2.6), toneMapped: false }), l); } }
    // オーロラ：空にかかる光の幕。カメラについてくる
    const u = { t: { value: 0 }, k: { value: 1 } }, W = 26, P = [], U = [], I = []; for (const [i0, R, y0, h] of [[0, 760, 150, 260], [1, 690, 230, 230]]) { const b = P.length / 3; for (let i = 0; i <= W; i++) { const v = i / W, a = -2.5 + v * 2.6 + i0 * 0.5 + Math.sin(v * 7 + i0 * 2) * 0.12; for (const e of [0, 1]) { P.push(Math.sin(a) * R, y0 + e * h + Math.sin(v * 5 + i0) * 30, Math.cos(a) * R); U.push(v * 3 + i0 * 5, e); } } for (let i = 0; i < W; i++) { const a = b + i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec2 v; uniform float t, k;${GPArt.NOISE}
      void main(){ float s = v.x * 7.0, w = n1( vec2( s * 0.55 + t * 0.07, t * 0.05 ) ), r = n1( vec2( s * 5.0 + w * 4.0 + t * 0.2, 3.0 ) ) * 0.6 + n1( vec2( s * 15.0 + w * 9.0, 7.0 + t * 0.1 ) ) * 0.4, b = smoothstep( 0.0, 0.1 + w * 0.12, v.y ) * pow( 1.0 - v.y, 1.6 ), a = b * ( 0.2 + 1.1 * r * r ) * smoothstep( 0.3, 0.68, w ) * smoothstep( 0.0, 0.25, fract( v.x / 3.0 * 0.999 ) ) * smoothstep( 1.0, 0.75, fract( v.x / 3.0 * 0.999 ) );
        vec3 c = mix( vec3( 0.12, 0.95, 0.5 ), vec3( 0.5, 0.24, 0.9 ), smoothstep( 0.2, 0.85, v.y + ( w - 0.5 ) * 0.5 ) ); gl_FragColor = vec4( c * a * 0.85 * k, 1.0 );
        #include <encodings_fragment>
      }` });
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = -4; G.add(q); run.push((t, dt, cam, tun) => { u.t.value = t; q.position.copy(cam.position); u.k.value = 1 - tun; q.visible = tun < 0.98; });
    return run;
  }

  for (const [i, l, e] of [[0, spring, springs], [1, summer, summers], [2, autumn, autumns], [3, winter, winters]]) GPScene.add('shiki.' + i, (x, z, n) => l(x / K, z / K, n), e);
  void lit; void beacons; void spot;
  GPScene.open('shiki.0', sight(640, 850, HILL, 11)); GPScene.open('shiki.1', (x, z) => { const q = Math.min(EAST(z / K) - x / K, SOUTH(x / K) - z / K); return q < 58 && Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5) % 1 > 0.07; }); GPScene.open('shiki.2', sight(9150, 9330, PAGODA, 9));
  GPScene.reserve('shiki.0', [[...big(HILL), 80]]); GPScene.reserve('shiki.1', [[...big(HEAD), 22]]); GPScene.reserve('shiki.2', [[...big(PAGODA), 28]]);
})();
