'use strict';

/*
 * ペンギンGPの近道の絵。路面、わきの柵や壁、ジャンプ台、入口の看板。道すじと走りは race.js（GP.T.cut）、場所は gpcourse.js の cut。
 *   kind: dirt 砂利道（木の柵。雪の峠は雪の壁） / road 舗装（港はコンテナ、都市高速は工事中の高架） / deck 溶岩の上の板の橋
 */
const GPCut = (() => {
  const { lin, seeded, paint, box, cyl, ball, bin, clamp01 } = Stage, PI = Math.PI, R3 = Race3D, { mix, inst, trimMat, small, keep, rep, toCar } = R3, S = (o) => new THREE.MeshStandardMaterial(o);
  // 近道に沿った帯。f(u): 横の並び [x, 高さ, 絵の横の位置] を返す
  function ribbon(q, f, u0, u1, mt, du = 4, vl = 6) {
    const n = Math.max(1, Math.ceil((u1 - u0) / du)), P = [], U = [], I = [], o = {}; let w = 0;
    for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n, l = f(u); w = l.length; for (const [x, h, k] of l) { GP.pos(q.s0 + u * q.r, x, h, o, true); P.push(o.x, o.y, o.z); U.push(k, u / vl); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; I.push(a, a + 1, a + w, a + w, a + 1, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mt); m.receiveShadow = true; return m;
  }
  const at = (q, u, x, h, o) => { GP.pos(q.s0 + u * q.r, x, h, o, true); o.a = GP.at(q.s0 + u * q.r, at.q || (at.q = {}), true).a; return o; };
  /* ───── 路面 ───── */
  const LOOK = { kamome: ['#a38a62', '70,52,30', '232,214,170', '#7d6844'], sakura: ['#c0a883', '96,72,46', '246,232,206', '#99815c'], yuki: ['#e6ebf0', '140,158,182', '255,255,255', '#c2ccd8'] };
  const soil = (id) => keep('cut' + id, () => rep(paint(512, 512, (x, w, h) => {
    const r = seeded(31), [bg, lo, hi, rut] = LOOK[id]; x.fillStyle = bg; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? lo : hi},${r() * 0.34})`; const s = 1 + r() * r() * 7; x.beginPath(); x.ellipse(r() * w, r() * h, s, s * 0.7, 0, 0, 7); x.fill(); }
    for (const c of [0.31, 0.69]) { const g = x.createLinearGradient(w * (c - 0.1), 0, w * (c + 0.1), 0); g.addColorStop(0, rut + '00'); g.addColorStop(0.5, rut + 'd0'); g.addColorStop(1, rut + '00'); x.fillStyle = g; x.fillRect(w * (c - 0.1), 0, w * 0.2, h); }
    if (id === 'kamome') { x.strokeStyle = 'rgba(96,118,54,.7)'; x.lineWidth = 2; for (let i = 0; i < 420; i++) { const a = r() < 0.4 ? w * (0.5 + (r() - 0.5) * 0.12) : r() < 0.5 ? r() * w * 0.12 : w * (1 - r() * 0.12), b = r() * h; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 8, b - 6 - r() * 10); x.stroke(); } } if (id === 'sakura') for (let i = 0; i < 1500; i++) { x.fillStyle = r() < 0.5 ? '#f0b8c6' : '#fbe0e6'; x.beginPath(); x.ellipse(r() * w, r() * h, 3.2, 2, r() * 3, 0, 7); x.fill(); }
  }), 1, 1));
  const asphalt = () => keep('cutAsph', () => rep(paint(512, 512, (x, w, h) => { const r = seeded(32); x.fillStyle = '#4d4b4a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 16000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '20,18,18' : '200,194,186'},${r() * 0.16})`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 4); } for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '34,32,32' : '118,112,106'},.5)`; x.fillRect(r() * w, r() * h, 70 + r() * 150, 40 + r() * 120); } x.fillStyle = '#e8a81e'; for (const a of [0.05, 0.93]) x.fillRect(w * a, 0, 10, h); }), 1, 1));
  const planks = () => keep('cutPlank', () => rep(paint(512, 512, (x, w, h) => { const r = seeded(33); for (let i = 0; i < 12; i++) { const k = 78 + r() * 40, y = (i * h) / 12; x.fillStyle = `rgb(${k + 34},${k + 4},${k - 22})`; x.fillRect(0, y, w, h / 12); for (let j = 0; j < 26; j++) { x.fillStyle = `rgba(30,16,8,${r() * 0.3})`; x.fillRect(r() * w, y + r() * 40, 40 + r() * 160, 1.5); } x.fillStyle = 'rgba(16,8,6,.85)'; x.fillRect(0, y, w, 5); x.fillStyle = '#c8b89a'; for (const a of [0.07, 0.93]) x.fillRect(w * a - 3, y + 18, 6, 6); } }), 1, 1));
  const stripes = (a, b) => keep('cutStr' + a, () => rep(paint(256, 64, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 64, h); x.lineTo(i * 64 + 32, h); x.lineTo(i * 64 + 64, 0); x.lineTo(i * 64 + 32, 0); x.fill(); } }), 1, 1));
  /* ───── 看板 ───── */
  function board(q) {      // 矢印と「近道」
    return paint(1024, 512, (x, w, h) => {
      const r = seeded(q.a), lo = '#f0b428', ink = '#1c1512'; Craft.wash(x, 0, 0, w, h, [lo, lo, '#e6a81c'], r, 60); x.strokeStyle = ink; x.lineWidth = 16; x.strokeRect(20, 20, w - 40, h - 40);
      const e = q.e, X = (v) => (e > 0 ? v : w - v); Craft.kanban(x, '近道', X(330), 196, 210, ink, lo, r, 0.12); x.font = `900 78px ${Stage.FONT}`; x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; const k = Math.min(1, 560 / x.measureText(q.name).width); x.font = `900 ${Math.floor(78 * k)}px ${Stage.FONT}`; x.fillText(q.name, X(340), 392);
      x.beginPath(); for (const [a, b] of [[700, 400], [700, 214], [796, 214], [796, 118], [952, 256], [796, 396], [796, 304], [782, 304], [782, 400]]) x.lineTo(X(a), b); x.fill();
    });
  }
  const arrow = () => keep('cutArr', () => paint(128, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#ffd23a'; x.beginPath(); for (const [a, b] of [[0.5, 0.02], [0.98, 0.42], [0.66, 0.42], [0.66, 0.98], [0.34, 0.98], [0.34, 0.42], [0.02, 0.42]]) x.lineTo(a * w, b * h); x.fill(); }));

  function build(G, hAt) {
    const q = GP.T.cut; if (!q) return; const C = GP.C, id = C.id, K = C.look, city = !!C.city, snow = K.turf === 'snow', night = K.night > 0.4, r = seeded(q.a + 3), e = q.e, L = q.len, o = {}, u0 = q.m0, u1 = L - q.m1, W = 4.45, add = (m, sh = false) => { m.castShadow = sh; G.add(m); return m; };
    const D = (u) => q.D[Math.max(0, Math.min(q.n - 1, Math.round(u / q.ds)))], port = id === 'minato', deck = q.kind === 'deck', dirt = q.kind === 'dirt';
    // 口のところでは、本線の舗装の上にかぶせない。s: 横の位置（e の側が ＋）を、左から右の順に直す
    const flip = (l) => (e > 0 ? l : l.map(([x, h, k]) => [-x, h, k]).reverse()), top = (f) => (u) => { const a = u < u0 || u > u1 ? Math.min(W - 0.3, Math.max(-W, 7.5 - D(u))) : -W; return flip([a, a + (W - a) * 0.5, W].map((x) => [x, f ? f(u) : 0.03, 0.5 + x / (W * 2)])); };
    const sm = S({ map: deck ? planks() : dirt ? soil(id) : asphalt(), color: lin(deck ? 0xffffff : dirt ? 0xffffff : K.road), roughness: 0.93, envMapIntensity: 0.35 }), gap = deck && q.jump ? [q.jump + 0.6, q.jump + 10.5] : null;
    for (const [a, b] of gap ? [[0, gap[0]], [gap[1], L]] : [[0, L]]) add(ribbon(q, top(), a, b, sm, 3, deck ? 5 : 7));
    // e の側はずっと、内がわは口をのぞいて置く物：[側, はじめ, おわり]
    const SIDE = [[1, 0, L], [-1, u0, u1]].map(([k, a, b]) => [k * e, a, b]), line = (f, side, a, b, mt, vl) => add(ribbon(q, () => { const l = f.map(([x, h, k]) => [x * side, h, k]); return side > 0 ? l : l.reverse(); }, a, b, mt, 4, vl));
    if (!city && !deck) { const vm = S({ map: snow ? soil('yuki') : rep(R3.grassTex(), 1, 1), color: lin(K.ground[id === 'minato' ? 3 : 1]), roughness: 0.96, envMapIntensity: 0.3 }); for (const [s, a, b] of SIDE) line([[4.4, 0, 0], [6.3, -0.12, 0.4], [9, -1.3, 1], [13, -3.6, 1.8]], s, a, b, vm, 7); }
    if (dirt && !snow) {      // 木の柵
      const post = [], rail = S({ color: lin(id === 'sakura' ? 0x8a5a3c : 0x7a5c3e), roughness: 0.85, envMapIntensity: 0.3, side: THREE.DoubleSide }); for (const [s, a, b] of SIDE) { for (const h of [0.42, 0.82]) line([[5.42, h, 0], [5.42, h + 0.17, 1]], s, a, b, rail, 4); for (let u = a; u < b; u += 2.7) { at(q, u, 5.5 * s, 0.4, o); post.push([o.x, o.y, o.z, -o.a, 1]); } } inst(G, bin().add(box(0.17, 1.25, 0.17), id === 'sakura' ? 0x7a4c32 : 0x6b4e34).geo(), trimMat(), post, true);
    } else if (snow && !city) { const bank = S({ map: soil('yuki'), color: lin(0xfafcff), roughness: 0.92, envMapIntensity: 0.4 }); for (const [s, a, b] of SIDE) line([[4.75, 0, 0], [5.2, 0.8, 0.3], [5.9, 1.25, 0.5], [6.9, 0.9, 0.8], [8.2, -0.7, 1.2]], s, a, b, bank, 6); const pole = []; for (const [s, a, b] of SIDE) for (let u = a + 2; u < b; u += 11) { at(q, u, 5.8 * s, 1.6, o); pole.push([o.x, o.y, o.z, -o.a, 1]); } const p = bin(); for (let i = 0; i < 5; i++) p.add(cyl(0.07, 0.46, 7), i % 2 ? 0xf6f2e8 : 0xd8342a, 0, i * 0.46 - 0.6, 0); inst(G, p.geo(), trimMat(), pole, true); }
    if (port) {      // 両がわに積んだコンテナ
      const l = [], col = [0xb5382a, 0x2f6f8f, 0xe0a024, 0x3f7a4c, 0xd4cfc2, 0x5a4a7a, 0xc8642a]; for (const [s, a, b] of SIDE) for (let u = a + 7; u < b - 3; u += 13.2) { at(q, u, s * 8.1, 0, o); let ok = true; for (const k of [-6.3, 6.3]) { const x = o.x + Math.cos(o.a) * k, z = o.z + Math.sin(o.a) * k; for (let i = 0; i < GP.N; i += 3) if (Math.hypot(GP.T.X[i] - x, GP.T.Z[i] - z) < 13.4) ok = false; } if (!ok) continue; const n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i++) l.push([o.x, o.y + 1.3 + i * 2.72, o.z, -o.a + (r() - 0.5) * 0.02, 1, col[Math.floor(r() * 7)]]); }
      const g = bin().add(box(12.6, 2.68, 5), 0xffffff); for (let i = -6; i <= 6; i++) g.add(box(0.2, 2.5, 5.1), 0xd4d4d4, i * 0.95, 0, 0); if (l.length) inst(G, g.geo(), S({ vertexColors: true, roughness: 0.68, envMapIntensity: 0.45 }), l, true);
      for (const [s, a, b] of SIDE) line([[5.15, 0, 0], [5.15, 0.75, 1], [5.4, 0.75, 1.2]], s, a, b, S({ map: stripes('#f0b428', '#1c1512'), roughness: 0.7, side: THREE.DoubleSide }), 4);
    }
    if (city) {      // 工事中の細い高架
      const con = S({ color: lin(snow ? 0xdfe4e8 : 0xb4b0a6), roughness: 0.88, envMapIntensity: 0.35, side: THREE.DoubleSide }), bar = S({ map: stripes('#f4f0e6', '#e2622a'), roughness: 0.6, side: THREE.DoubleSide, ...(night ? { emissive: lin(0xffffff), emissiveMap: stripes('#f4f0e6', '#e2622a'), emissiveIntensity: 0.22 } : {}) }); for (const [s, a, b] of SIDE) { line([[4.4, 0.01, 0], [5.0, 0.01, 0.2], [5.02, 0.7, 0.4], [5.32, 0.7, 0.5], [5.4, -1.4, 1]], s, a, b, con, 8); line([[5.12, 0.78, 0], [5.12, 1.5, 1]], s, a, b, bar, 5); }
      add(ribbon(q, () => [[-5.4, -1.4, 0], [-3, -2, 0.3], [3, -2, 0.7], [5.4, -1.4, 1]], Math.max(6, u0 * 0.6), Math.min(L - 6, L - q.m1 * 0.6), con, 5, 8));
      const pier = []; for (let u = u0 + 6; u < u1; u += 28) { at(q, u, 0, 0, o); let ok = true; for (let i = 0; i < GP.N; i += 3) if (Math.hypot(GP.T.X[i] - o.x, GP.T.Z[i] - o.z) < 13) ok = false; const g = Math.min(hAt(o.x, o.z), 1.5) - 3, h = o.y - 2 - g; if (ok && h > 2) pier.push([o.x, g + h / 2, o.z, toCar(o.a), [1, h, 1]]); } if (pier.length) inst(G, box(3.2, 1, 2), con, pier, true, 300);
      const cone = []; for (const [s, a, b] of SIDE) for (let u = a + 4; u < b - 2; u += 8) { at(q, u, 4.62 * s, 0.02, o); cone.push([o.x, o.y, o.z, r() * 6, 1]); } inst(G, bin().add(new THREE.ConeGeometry(0.2, 0.72, 12), 0xe2562a, 0, 0.38, 0).add(cyl(0.135, 0.14, 12, 0.165), 0xf6f2e8, 0, 0.4, 0).add(box(0.46, 0.05, 0.46), 0x2a2624, 0, 0.02, 0).geo(), trimMat(), cone);
    }
    if (deck) {      // 板の橋：縄の手すり、くい、燃える足もと
      const post = [], pile = [], rope = S({ color: lin(0xd8c08a), roughness: 0.9, side: THREE.DoubleSide }); for (const [s, a, b] of SIDE) for (const [c, d] of [[a, gap[0]], [gap[1], b]]) { for (const h of [0.62, 1.05]) line([[5.05, h, 0], [5.05, h + 0.09, 1]], s, c, d, rope, 4); for (let u = c; u <= d; u += 3.4) { at(q, u, 5.05 * s, 0.3, o); post.push([o.x, o.y, o.z, -o.a, 1]); } } inst(G, bin().add(box(0.24, 1.8, 0.24), 0x4a2f20, 0, 0, 0).add(box(0.3, 0.1, 0.3), 0xc8402a, 0, 0.92, 0).geo(), trimMat(), post, true);
      for (let u = u0; u < u1; u += 9) { if (u > gap[0] - 1 && u < gap[1] + 1) continue; for (const x of [-3.6, 3.6]) { at(q, u, x, -4.2, o); pile.push([o.x, o.y, o.z, -o.a, 1]); } } inst(G, bin().add(cyl(0.34, 8.2, 9), 0x3c2820).geo(), trimMat(), pile, true); const under = S({ color: lin(0x5a3a28), roughness: 0.9, side: THREE.DoubleSide }); for (const [a, b] of [[4, gap[0]], [gap[1], L - 4]]) for (const x of [-4.4, 4.4]) add(ribbon(q, () => [[x, 0.02, 0], [x, -0.7, 1]], Math.max(a, x * e < 0 ? u0 : a), Math.min(b, x * e < 0 ? u1 : b), under, 4));
    }
    // ジャンプ台
    if (q.jump) { const a = q.jump - GP.RAMP, m = S({ map: stripes('#f0b428', '#1c1512'), roughness: 0.6, side: THREE.DoubleSide, ...(night || deck ? { emissive: lin(0xffffff), emissiveMap: stripes('#f0b428', '#1c1512'), emissiveIntensity: 0.25 } : {}) }), h = (u) => 0.04 + GP.RISE * clamp01((u - a) / GP.RAMP); add(ribbon(q, (u) => [[-4.1, h(u), 0], [4.1, h(u), 2.4]], a, q.jump, m, 1.5, 4), true); for (const x of [-4.1, 4.1]) add(ribbon(q, (u) => [[x, -0.1, 0], [x, h(u), 0.4]], a, q.jump, m, 1.5, 4)); at(q, q.jump, 0, GP.RISE / 2, o); const p = new THREE.Mesh(new THREE.PlaneGeometry(8.2, GP.RISE), m); p.position.set(o.x, o.y, o.z); p.rotation.y = toCar(o.a) + PI; add(p); }
    // 入口：手前の大きな看板、道の矢印、分かれ目のクッション、くぐる門
    const bm = Stage.mat.lit(board(q), night ? 0.75 : 0.2, { roughness: 0.6 }), G2 = bin(), sign = (s, x, y, w) => { R3.face(s, x, y, o); const ry = toCar(o.a), n = Math.sin(ry), c = Math.cos(ry); Stage.plane(w, w / 2, bm, G, o.x, o.y, o.z, 0, ry).receiveShadow = false; G2.add(box(w * 1.03, w * 0.53, 0.14), 0x2b2420, o.x - n * 0.1, o.y, o.z - c * 0.1, 0, ry); for (const k of [-0.36, 0.36]) G2.add(box(0.24, y + 3, 0.24), 0x5a5048, o.x + c * w * k - n * 0.2, o.y - y / 2 - 1.5, o.z - n * w * k - c * 0.2, 0, ry); };
    GP.on(0, () => { sign(q.s0 - 74, e * 13.4, city ? 5.6 : 4.8, 7.4); sign(q.s0 + q.m0 + 6, e * (D(q.m0 + 6) / 2 + 2.3), 2.3, 3.6);
      const am = S({ map: arrow(), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, ...(night ? { emissive: lin(0xffffff), emissiveMap: arrow(), emissiveIntensity: 0.4 } : {}) }); for (const [i, d] of [[0, 78], [1, 54], [2, 30]]) { const x = e * (4.4 + i * 0.7), k = e * 0.75 * i, m = new THREE.Mesh(R3.strip([[x - 1.05, 0.05, 0], [x + 1.05, 0.05, 1]], q.s0 - d, q.s0 - d + 9, 9, 9), am), p = m.geometry.attributes, a = {}; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([c, t], j) => { GP.pos(q.s0 - d + t * 9, x + (c ? 1.05 : -1.05) + t * k, 0.05, a); p.position.setXYZ(j, a.x, a.y, a.z); p.uv.setXY(j, c, t); }); p.position.needsUpdate = true; m.receiveShadow = true; m.renderOrder = 1; G.add(m); }
      const s = q.s0 + q.m0 + 1, x = e * (D(q.m0 + 1) / 2 + 2.4); for (const [a, b] of [[0, 0], [2.1, -0.62], [2.1, 0.62], [4.2, -1.2], [4.2, 0], [4.2, 1.2]]) { R3.face(s + a, x + b, 0.5, o); G2.add(cyl(0.5, 1.15, 16), 0xf0b428, o.x, o.y, o.z); G2.add(cyl(0.515, 0.22, 16), 0x1c1512, o.x, o.y + 0.2, o.z); } });
    at(q, q.m0 + 8, 0, 0, o); const ry = toCar(o.a), c = Math.cos(ry), n = Math.sin(ry), col = snow ? 0xc8342a : deck ? 0x3a2a26 : 0xb02a1e, put = (g, cl, x, y) => G2.add(g, cl, o.x + c * x, o.y + y, o.z - n * x, 0, ry); for (const s of [-1, 1]) { put(box(0.5, 6.6, 0.5), col, s * 5.7, 2.6); put(box(0.9, 0.5, 0.9), 0x2b2420, s * 5.7, 0.1); } put(box(12.6, 0.42, 0.6), col, 0, 5.9); put(box(11.4, 0.3, 0.4), col, 0, 4.5);
    const nm = paint(1024, 192, (x, w, h) => { const z = seeded(q.b); Craft.wash(x, 0, 0, w, h, ['#22304e', '#283859'], z, 50); x.strokeStyle = '#f0d080'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); Craft.kanban(x, q.name, w / 2, h / 2 + 6, Math.min(118, 900 / [...q.name].length), '#f6efdc', '#22304e', z); }); const p = Stage.plane(7, 1.31, Stage.mat.lit(nm, night ? 0.7 : 0.2, { roughness: 0.7 }), G, o.x + n * 0.34, o.y + 5.2, o.z + c * 0.34, 0, ry); p.receiveShadow = false;
    G2.mesh(trimMat(), G).castShadow = true;
    // 夜は、わきに小さな灯り
    if (night || deck) { const l = []; for (const [s, a, b] of SIDE) for (let u = a + 2; u < b; u += small ? 9 : 6) { if (gap && u > gap[0] && u < gap[1]) continue; at(q, u, s * (deck ? 5.05 : port ? 5.28 : 5.17), deck ? 1.42 : port ? 0.92 : 1.6, o); l.push([o.x, o.y, o.z, 0, 1]); } inst(G, ball(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: lin(deck ? 0xff7a2a : 0xffb02a).multiplyScalar(2.6), toneMapped: false }), l); }
  }
  return { build };
})();
