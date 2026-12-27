'use strict';

/*
 * ペンギンGP（車のレース）の、コースと走り。絵は race3d.js、画面と勝負の進行は racegame.js。
 * コースは、閉じた1本の曲線。車の位置は「コースに沿った距離 s」と「まん中からの横のずれ x（右が＋）」で持つ。
 * 車は自動で加速する。遊ぶ人は、ハンドル・ドリフト（ブレーキ）・ブーストだけ。
 * ドリフト: 曲がりながらドリフトを押すと始まり、押しているか同じ向きに曲がっているあいだ続く。曲がる力がほぼ倍になり、やめると、ためた分だけ加速する。
 *   内側の壁に寄りすぎると、曲がる力が自然に弱まる（押しっぱなしでも、内側にぶつかりにくい）。
 * 近道: コースごとに1本。車が近道にいるあいだは c.br が真になり、p は「本線のどこまで進んだか」に直した値、x は近道のまん中からのずれになる。
 *   at・pos は、on(br, f) の中では近道の上の点を返す。
 * コースの道すじと景色の色は gpcourse.js。GP.use(id) で切りかえる。
 * 長いコース（C.legs があるもの）: 1周だけ走る。区間ごとに景色を別に作り、トンネルの中で入れかえる。近道は、区間ごとに1本。
 *   景色を作るあいだは、GP.use('コース.区間の番号') で、その区間だけを見る（span・clear・cut が、区間の中だけを答える）。
 */
const GP = (() => {
  const HALF = 7.2, EDGE = 9.5, GRIP = 34, TOP = 72, CARS = 8, HALF2 = 3.9, EDGE2 = 4.9;      // HALF2・EDGE2: 近道の幅
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, SLIDE = 1.15, CHARGE = [0.8, 1.7];      // SLIDE: ドリフト中に増える曲がる力 / CHARGE: 加速がたまる秒数（1段目・2段目）
  let T = null, C = GPCourse.LIST[0]; const made = {}, size = () => C.n || 1100, laps = () => C.laps || 3, own = () => C.base || C.id;
  function use(id) { C = GPCourse.get(id); T = made[own()] || null; return track(); }
  function track() {
    if (T) return T;
    const N = size(), f = () => new Float32Array(N), at = (i) => ((i % N) + N) % N, A = f(), K = f(), G = f(), B = f(), V = f(), W = f(), LX = f(); let X = f(), Y = f(), Z = f(), len;
    if (C.turn) ({ X, Y, Z, len } = GPCourse.spread(GPCourse.round(C.turn), N));
    else { const c = new THREE.CatmullRomCurve3(C.pts.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal'); c.arcLengthDivisions = 3000; const q = c.getSpacedPoints(N); len = c.getLength(); for (let i = 0; i < N; i++) { X[i] = q[i].x; Y[i] = q[i].y; Z[i] = q[i].z; } }
    let ds = len / N;
    const soft = (a, w, n = 1) => { for (let r = 0; r < n; r++) { const o = a.slice(); for (let i = 0; i < N; i++) { let s = 0; for (let j = -w; j <= w; j++) s += o[at(i + j)]; a[i] = s / (w * 2 + 1); } } };
    if (C.turn) { soft(X, 4, 2); soft(Z, 4, 2); soft(Y, 18, 3); len = 0; for (let i = 0; i < N; i++) len += Math.hypot(X[at(i + 1)] - X[i], Z[at(i + 1)] - Z[i]); ds = len / N; } else { soft(X, 3); soft(Z, 3); soft(Y, C.city ? 18 : 8, C.city ? 3 : 2); }
    for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1); A[i] = Math.atan2(Z[b] - Z[a], X[b] - X[a]); G[i] = (Y[b] - Y[a]) / (2 * ds); }
    for (let i = 0; i < N; i++) { let d = A[at(i + 1)] - A[at(i - 1)]; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; K[i] = d / (2 * ds); }
    soft(K, 4, 2);
    for (let i = 0; i < N; i++) { B[i] = clamp(K[i] * 6, -0.11, 0.11); const k = Math.max(1e-4, Math.abs(K[i])); V[i] = Math.min(TOP, Math.sqrt((GRIP * (1.06 + 0.74 * ease(0.011, 0.028, k))) / k)); W[i] = Math.min(TOP, Math.sqrt((GRIP * 1.06) / k)); LX[i] = clamp(K[i] * 430, -4.3, 4.3); }
    soft(B, 6, 2); soft(LX, 12, 2);
    for (const v of [V, W]) for (let r = 0; r < 2; r++) for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[at(i + 1)] ** 2 + 2 * 24 * ds));      // V: ドリフトを使うときの速さの目安 / W: 使わないとき
    T = made[own()] = { n: N, len, ds, X, Y, Z, A, K, G, B, V, W, LX }; if (C.legs) { const k = len / C.unit; T.tun = C.tunnelAt.map(([a, b]) => [a * k, b * k]); T.sw = T.tun.map(([a, b]) => (a + b) / 2); T.cuts = C.cuts.map((c) => (c ? branch({ ...c, a: Math.round((c.a * k) / ds), b: Math.round((c.b * k) / ds) }) : null)); } else if (C.cut) T.cut = branch(C.cut); return T;
  }
  /* ───── 長いコースの区間。区間 i は、トンネル i-1 の入口から、トンネル i の出口まで。景色は、トンネルのまん中で入れかわる ───── */
  const legAt = (p) => { const l = T.sw; if (!l) return 0; const s = mod(p); let i = 0; while (i < l.length && s >= l[i]) i++; return i % l.length; };
  // いま見ている範囲（コースに沿った距離）。はじめの区間は、スタートの手前から始まるので、マイナスから
  function span() { const i = C.leg, n = T.tun && T.tun.length; if (i === undefined) return [0, T.len]; return [i ? T.tun[i - 1][0] : T.tun[n - 1][0] - T.len, T.tun[i][1]]; }
  // その範囲の道から、d より離れているか
  function clear(x, z, d, step = 4) { const N = T.n, [a, b] = C.leg === undefined ? [0, N] : span().map((s) => Math.round(s / T.ds)), q = d * d; for (let i = a; i < b; i += step) { const k = i < 0 ? i + N : i >= N ? i - N : i; if ((T.X[k] - x) ** 2 + (T.Z[k] - z) ** 2 < q) return false; } return true; }
  // 範囲の点の番号：[はじめ, おわり]。マイナスもある
  const range = () => (C.leg === undefined ? [0, T.n] : span().map((s) => Math.round(s / T.ds)));
  const cutAt = (p) => (T.cuts ? T.cuts[legAt(p)] : T.cut), cut = () => (T.cuts ? T.cuts[C.leg || 0] : T.cut);
  /* ───── 近道。本線の a 番の点から、e の側（右が 1、左が −1）へ分かれて、b 番の点へ戻る ───── */
  const angle = (d) => d - Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  function branch({ a, b, e, k, R = 85, turn = 0.42, ...o }) {
    const P = [], end = (i, d) => {      // 分かれ目と合流：本線の少し外から、ゆるい弧で離れる。d: 進む向き
      const h = T.A[i] + (d < 0 ? Math.PI : 0), s = e * d, w = d < 0 ? 4 : 6, x = T.X[i] - Math.sin(T.A[i]) * e * w, z = T.Z[i] + Math.cos(T.A[i]) * e * w, l = []; for (let j = 0; j <= 16; j++) { const t = (turn * j) / 16; l.push([x + R * (Math.sin(t) * Math.cos(h) - s * (1 - Math.cos(t)) * Math.sin(h)), z + R * (Math.sin(t) * Math.sin(h) + s * (1 - Math.cos(t)) * Math.cos(h))]); } return [l, h + s * turn];
    };
    const [l0, h0] = end(a, 1), [l1, h1] = end(b, -1), p0 = l0[16], p1 = l1[16], D = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); P.push(...l0);
    for (let j = 1; j < 60; j++) { const t = j / 60, t2 = t * t, t3 = t2 * t, f = (m, c0, c1) => (2 * t3 - 3 * t2 + 1) * p0[m] + (t3 - 2 * t2 + t) * c0 * D * k[0] + (3 * t2 - 2 * t3) * p1[m] - (t3 - t2) * c1 * D * k[1]; P.push([f(0, Math.cos(h0), Math.cos(h1)), f(1, Math.sin(h0), Math.sin(h1))]); } P.push(...l1.reverse());
    const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = S[S.length - 1], n = Math.round(len / 1.6) + 1, ds = len / (n - 1), q = { a, b, e, ...o, n, len, ds, s0: a * T.ds, s1: b * T.ds }; q.r = (q.s1 - q.s0) / len;
    for (const m of ['X', 'Y', 'Z', 'A', 'K', 'G', 'B', 'V', 'W', 'LX', 'D']) q[m] = new Float32Array(n); let c = 0; for (let i = 0; i < n; i++) { const s = Math.min(i * ds, len - 1e-4); while (S[c + 1] < s) c++; const f = (s - S[c]) / Math.max(1e-6, S[c + 1] - S[c]); q.X[i] = P[c][0] + (P[c + 1][0] - P[c][0]) * f; q.Z[i] = P[c][1] + (P[c + 1][1] - P[c][1]) * f; }
    const at2 = (i) => clamp(i, 0, n - 1), soft = (m, w, r) => { for (let g = 0; g < r; g++) { const v = m.slice(); for (let i = 0; i < n; i++) { let s = 0; const u = Math.min(w, i, n - 1 - i); for (let j = -u; j <= u; j++) s += v[i + j]; m[i] = s / (u * 2 + 1); } } }; soft(q.X, 3, 2); soft(q.Z, 3, 2);
    // 高さとかたむき：本線のそばでは本線の面にそろえ、離れたら、はしとはしをなだらかにつなぐ
    const y0 = T.Y[a], y1 = T.Y[b], g = {}; for (let i = 0; i < n; i++) { const u = i / (n - 1), m = foot(q.X[i], q.Z[i], u < 0.5 ? a : b, 45), w = 1 - ease(9, 24, Math.abs(m.x)); at(m.s, g, false); q.D[i] = m.x * e; q.Y[i] = (y0 + (y1 - y0) * ease(0.06, 0.94, u)) * (1 - w) + (g.y - g.b * m.x) * w; q.B[i] = g.b * w; } soft(q.Y, 7, 3); soft(q.B, 5, 2);
    for (let i = 0; i < n; i++) { const l = at2(i - 1), r = at2(i + 1); q.A[i] = Math.atan2(q.Z[r] - q.Z[l], q.X[r] - q.X[l]); q.G[i] = (q.Y[r] - q.Y[l]) / ((r - l) * ds); } for (let i = 0; i < n; i++) { const l = at2(i - 1), r = at2(i + 1); q.K[i] = angle(q.A[r] - q.A[l]) / ((r - l) * ds); } soft(q.K, 3, 2);
    for (let i = 0; i < n; i++) { const m = Math.max(1e-4, Math.abs(q.K[i])); q.V[i] = Math.min(TOP, Math.sqrt((GRIP * (1.0 + 0.7 * ease(0.011, 0.028, m))) / m)); q.W[i] = Math.min(TOP, Math.sqrt(GRIP / m)); q.LX[i] = clamp(q.K[i] * 90, -1.6, 1.6); } soft(q.LX, 8, 2); for (const v of [q.V, q.W]) { v[n - 1] = Math.min(v[n - 1], T.V[b]); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 48 * ds)); }
    // m0・m1: 分かれ目と合流の長さ。ここでは、本線との間に壁がない
    let i = 0; while (i < n - 1 && q.D[i] < EDGE + EDGE2 + 0.5) i++; q.m0 = i * ds; i = n - 1; while (i > 0 && q.D[i] < EDGE + EDGE2 + 0.5) i--; q.m1 = (n - 1 - i) * ds; if (q.jump) q.jump = q.jump * len; return q;
  }
  // 点 (x, z) に近い、本線の上の場所。i のまわり、前後 w 番まで。{ s, x: 横のずれ }
  function foot(x, z, i, w) { const N = T.n; let b = i, m = 1e9; for (let j = i - w; j <= i + w; j++) { const k = ((j % N) + N) % N, d = (T.X[k] - x) ** 2 + (T.Z[k] - z) ** 2; if (d < m) { m = d; b = j; } } const k = ((b % N) + N) % N, c = Math.cos(T.A[k]), n = Math.sin(T.A[k]), dx = x - T.X[k], dz = z - T.Z[k]; return { s: b * T.ds + (dx * c + dz * n) / Math.max(0.4, 1 - T.K[k] * (dz * c - dx * n)), x: dz * c - dx * n }; }
  // 点 (x, z) に近い、近道の上の場所。{ u: 近道に入ってからの距離, x }
  function foot2(q, x, z, u0, u1) { let b = 0, m = 1e9; for (let i = Math.max(0, Math.floor(u0 / q.ds)); i <= Math.min(q.n - 1, Math.ceil(u1 / q.ds)); i++) { const d = (q.X[i] - x) ** 2 + (q.Z[i] - z) ** 2; if (d < m) { m = d; b = i; } } const c = Math.cos(q.A[b]), n = Math.sin(q.A[b]), dx = x - q.X[b], dz = z - q.Z[b]; return { u: b * q.ds + dx * c + dz * n, x: dz * c - dx * n }; }
  // 近道のそばか（木や建物を置かない）
  const onCut = (x, z, d) => { const q = cut(); if (!q) return false; const b = q.box || (q.box = [Math.min(...q.X), Math.max(...q.X), Math.min(...q.Z), Math.max(...q.Z)]); if (x < b[0] - d || x > b[1] + d || z < b[2] - d || z > b[3] + d) return false; for (let i = 0; i < q.n; i += 2) if ((q.X[i] - x) ** 2 + (q.Z[i] - z) ** 2 < d * d) return true; return false; };
  // 本線の e の側が、近道の口にあたって開いているか
  const open = (s, e, pad = 0) => { const q = cutAt(s); return !!q && q.e === e && ((s > q.s0 - 1 - pad && s < q.s0 + q.m0 + pad) || (s > q.s1 - q.m1 - pad && s < q.s1 + 1 + pad)); };
  // 本線の a〜b のうち、e の側で近道の口が開いていない所
  const gaps = (a, b, e) => { const q = cutAt((a + b) / 2); let l = [[a, b]]; if (!q || q.e !== e) return l; for (const [c, d] of [[q.s0 - 1, q.s0 + q.m0], [q.s1 - q.m1, q.s1 + 1]]) l = l.flatMap(([x, y]) => (d <= x || c >= y ? [[x, y]] : [[x, c], [d, y]].filter((v) => v[1] - v[0] > 0.5))); return l; };
  // 近道の口のそば。うしろのカメラを、道の幅で止めない
  const near2 = (p) => { const q = cutAt(p), s = mod(p); return !!q && ((s > q.s0 - 5 && s < q.s0 + q.m0 + 20) || (s > q.s1 - q.m1 && s < q.s1 + 45)); };
  const mouth = (p) => { const q = cutAt(p), u = (mod(p) - q.s0) / q.r; return u < q.m0 || u > q.len - q.m1; };
  // 選んでいないコースの形も見られるように
  function shape(id) { const c = C, t = T, r = use(id); C = c; T = t; return r; }
  const mod = (s) => { const L = T.len; return ((s % L) + L) % L; };
  let via = false; const on = (br, f) => { const w = via; via = !!br; try { return f(); } finally { via = w; } };
  // s の所の、コースのようす。o に入れて返す
  function at(s, o = {}, br = via) {
    const ct = br ? cutAt(s) : null; if (ct) {
      const c = ct, u0 = (mod(s) - c.s0) / c.r, u = clamp(u0, 0, c.len - 1e-3), i = Math.floor(u / c.ds), j = Math.min(c.n - 1, i + 1), f = u / c.ds - i, m = (a) => a[i] + (a[j] - a[i]) * f, a = c.A[i] + angle(c.A[j] - c.A[i]) * f, v = u0 - u; o.a = a; o.tx = Math.cos(a); o.tz = Math.sin(a); o.g = m(c.G); o.x = m(c.X) + o.tx * v; o.y = m(c.Y) + o.g * v; o.z = m(c.Z) + o.tz * v; o.k = v ? 0 : m(c.K); o.b = m(c.B); o.v = m(c.V); o.w = m(c.W); o.lx = m(c.LX); return o;      // はしの先は、まっすぐのばす
    }
    const N = T.n, u = mod(s) / T.ds, i = Math.floor(u) % N, j = (i + 1) % N, f = u - Math.floor(u), m = (a) => a[i] + (a[j] - a[i]) * f; let d = T.A[j] - T.A[i]; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; const a = T.A[i] + d * f;
    o.x = m(T.X); o.y = m(T.Y); o.z = m(T.Z); o.a = a; o.tx = Math.cos(a); o.tz = Math.sin(a); o.k = m(T.K); o.g = m(T.G); o.b = m(T.B); o.v = m(T.V); o.w = m(T.W); o.lx = m(T.LX); return o;
  }
  // コースの上の点（横 x、高さ h）を、世界の座標に直す
  function pos(s, x, h = 0, o = {}, br = via) { const q = at(s, pos.q || (pos.q = {}), br); o.x = q.x - q.tz * x; o.z = q.z + q.tx * x; o.y = q.y - q.b * x + h; return o; }
  // いちばん近い s（部品を置くときに使う）
  function near(x, z) { const N = T.n; let b = 0, bd = 1e9; for (let i = 0; i < N; i++) { const d = (T.X[i] - x) ** 2 + (T.Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b * T.ds; }

  /* ───── 車種。bars: 最高速・加速・曲がり・ブースト・じょうぶさ（見せる目もり） ───── */
  const KINDS = [
    { id: 'kamome', name: 'かもめ', gift: 'ロケットスタート', about: 'スタートの3秒、ぐんと伸びる', bars: [3, 3, 3, 3, 3], top: 1, acc: 1, grip: 1, tough: 1 },
    { id: 'inazuma', name: 'いなずま', gift: '追い風', about: '前の車のうしろで、倍の速さをもらう', bars: [5, 2, 2, 3, 2], top: 1.045, acc: 0.95, grip: 0.98, tough: 0.8 },
    { id: 'mameta', name: 'まめ太', gift: '小まわり', about: '曲がっても、速さがほとんど落ちない', bars: [2, 4, 5, 3, 2], top: 0.955, acc: 1.04, grip: 1.05, tough: 0.8 },
    { id: 'suna', name: '砂ぼうず', gift: '砂へいき', about: '道の外の砂でも、遅くならない', bars: [2, 4, 3, 3, 4], top: 0.978, acc: 1.03, grip: 0.99, tough: 1.4 },
    { id: 'riki', name: '力丸', gift: '石あたま', about: 'ぶつかっても止まらず、相手をはじく', bars: [3, 2, 2, 3, 5], top: 1.0, acc: 0.94, grip: 0.99, tough: 4 },
    { id: 'hino', name: '火の玉', gift: '長もえ', about: 'ブーストが、1.5倍長く続く', bars: [3, 3, 2, 5, 3], top: 1, acc: 1, grip: 0.98, tough: 1 },
    { id: 'suberi', name: 'すべり屋', gift: '横すべり', about: 'ドリフトの加速が早くたまり、ゲージも倍たまる', bars: [3, 3, 4, 4, 2], top: 0.99, acc: 1, grip: 1.0, tough: 0.8 },
    { id: 'fuku', name: '福だるま', gift: '福つき', about: '配当が、いつも1.2倍になる', bars: [2, 2, 3, 3, 3], top: 0.99, acc: 0.97, grip: 0.99, tough: 1 },
    { id: 'tsurara', name: 'つらら', gift: '風おさえ', about: '速く走るほど、よく曲がる', bars: [4, 2, 5, 2, 1], top: 1.01, acc: 0.94, grip: 0.97, tough: 0.5 },
    { id: 'yuki', name: 'ゆきぐも', gift: '追いこみ', about: 'さいごの1周で、速さがもう一段上がる', bars: [2, 5, 3, 3, 3], top: 0.972, acc: 1.08, grip: 0.98, tough: 1 },
  ];
  const kind = (id) => KINDS.find((k) => k.id === id) || KINDS[0];

  /* ───── 走り ───── */
  // 名前、腕前、車種、直線の速さ、曲がり角の速さ、近道を通る割合
  const RIVAL = [['ハヤテ', 1.03, 'inazuma', 1.02, 0.975, 0.3], ['ツバメ', 1.01, 'tsurara', 1.005, 1.01, 0.6], ['ゲンさん', 0.99, 'riki', 1.005, 0.985, 0.2], ['ミナト', 0.968, 'suberi', 1, 1.01, 0.5], ['コハク', 0.945, 'yuki', 0.99, 1.005, 0.2], ['ノリ', 0.92, 'suna', 0.985, 1.01, 0.8], ['まめ', 0.89, 'mameta', 0.98, 1.03, 0.4]];
  // solo: ひとりで走る（タイムアタック）。ゲージは満タンから
  function fresh(rnd = Math.random, my = 'kamome', solo = false) {
    track(); via = false; const cars = [];
    for (let i = solo ? CARS - 1 : 0; i < CARS; i++) { const me = i === CARS - 1; cars.push({ id: i, me, name: me ? 'あなた' : RIVAL[i][0], skill: me ? 1 : RIVAL[i][1] * (0.992 + rnd() * 0.016), p: solo ? -9 : -(9 + i * 8.5), x: i % 2 ? 3 : -3, v: 0, phi: 0, st: 0, slip: 0, drift: 0, lane: (rnd() - 0.5) * 3, brake: 0, spin: 0, end: 0, side: 0, off: 0, dir: 0, dt: 0, dk: 0, lv: 0, br: 0, cut: 0, h: 0, vh: 0, d: kind(me ? my : RIVAL[i][2]), sly: me ? 0 : RIVAL[i][5], fast: me ? 1 : RIVAL[i][3], turn: me ? 1 : RIVAL[i][4] }); }
    return { t: 0, solo, cars, me: cars[cars.length - 1], gauge: solo ? 1 : 0.34, boost: 0, mini: 0, draft: 0, place: solo ? 1 : CARS, done: 0, ev: [], q: {}, rnd, in: { l: false, r: false, b: false, go: false } };
  }
  // ドリフトを終える。ok: 自分でやめた（ためた分だけ加速する）
  function slide(R, c, ok) { if (ok && c.lv) { R.mini = Math.max(R.mini, c.lv > 1 ? 1.0 : 0.5); R.ev.push(['turbo', c.lv]); } c.dir = 0; c.dt = 0; c.lv = 0; }
  function drive(R, c, dt) {
    const cut = cutAt(c.p), LAPS = laps(), I = R.in, D = c.d, g = D.id, q = at(c.p, R.q), av = Math.max(8, c.v), want = (I.r ? 1 : 0) - (I.l ? 1 : 0) + (I.ax || 0); c.st += (clamp(want, -1, 1) - c.st) * Math.min(1, dt * (want ? (g === 'mameta' ? 9 : 6.5) : 10));
    // ドリフト：曲がりながら押すと始まる。押しているか、同じ向きに曲がっているあいだ続く
    const push = Math.abs(want) > 0.3 ? Math.sign(want) : 0; if (!c.dir && I.b && push && c.v > 20 && !c.off) { c.dir = push; c.dt = 0; c.lv = 0; R.ev.push(['drift']); }
    if (c.dir && ((!I.b && push !== c.dir) || c.v < 13)) slide(R, c, true);
    c.dk = clamp(c.dk + (c.dir ? dt * 6 : -dt * 4), 0, 1); if (c.dir && Math.sign(q.k) === c.dir && Math.abs(q.k) > 0.0085) { c.dt += dt * (g === 'suberi' ? 1.5 : 1); const n = c.dt >= CHARGE[1] ? 2 : c.dt >= CHARGE[0] ? 1 : 0; if (n > c.lv) { c.lv = n; R.ev.push(['charge', n]); } }
    const hard = Math.abs(c.st) > 0.7 && c.v > 30 && Math.sign(c.st) === Math.sign(q.k) && Math.abs(q.k) > 0.006; c.drift = c.dir ? Math.min(1, c.drift + dt * 5) : clamp(c.drift + (hard && Math.abs(q.k) * c.v * c.v > GRIP * 0.72 && c.drift <= 0.5 ? dt * 3 : -dt * 3.4), 0, 1);
    const cap = (c.h > 0 && c.vh ? 0.25 : 1) * (GRIP * D.grip * (1 + c.dk * (g === 'suberi' ? SLIDE + 0.1 : SLIDE) + (1 - c.dk) * Math.min(0.5, c.drift) * 0.32 + (g === 'tsurara' ? 0.17 * Math.min(1, (c.v / 70) ** 2) : 0))) / av, ask = c.dir ? q.k * c.v * 0.55 + c.dir * Math.min(1.5, 46 / av) * (0.42 + 0.58 * c.st * c.dir) * (1 - 0.92 * ease(2.6, 6.6, c.x * c.dir + c.phi * c.dir * c.v * 0.3)) : q.k * c.v * 0.5 + c.st * Math.min(1.25, 29 / av), w = clamp(ask, -cap, cap);
    c.phi += (w - (q.k * c.v * Math.cos(c.phi)) / (1 - q.k * c.x)) * dt; c.phi -= c.phi * Math.min(1, dt * (c.dir ? 1.5 : 2.6) * (1 - Math.abs(c.st) * 0.72)); c.phi = clamp(c.phi, -0.55, 0.55);
    if (I.go && R.boost <= 0 && R.gauge >= 0.33) { R.gauge -= 0.33; R.boost = g === 'hino' ? 2.85 : 1.9; R.ev.push(['boost']); } I.go = false; R.boost = Math.max(0, R.boost - dt); R.mini = Math.max(0, R.mini - dt); const fire = R.boost > 0 || R.mini > 0;
    const last = g === 'yuki' && c.p > T.len * (LAPS > 1 ? LAPS - 1 : 0.67), top = TOP * D.top * (c.dir ? 0.94 : 1) + (R.boost > 0 ? 17 : R.mini > 0 ? 7 : 0) + R.draft * (g === 'inazuma' ? 11 : 5) + (last ? 5.5 : 0) - (c.br && !fire && g !== 'suna' ? cut.slow || 0 : 0), acc = D.acc * (g === 'kamome' && R.t < 3 ? 1.75 : last ? 1.12 : 1); c.brake = I.b && !c.dir ? 1 : 0;
    if (c.brake) c.v = Math.max(9, c.v - 34 * dt); else c.v += c.v < top ? (fire ? 34 : c.dir ? 13 : 19) * acc * (1 - Math.pow(c.v / (top + 3), 1.7)) * dt : -(c.v - top) * 0.9 * dt;
    c.v -= Math.abs(w) * c.v * (g === 'mameta' ? 0.022 : 0.045 + c.drift * 0.03) * dt + q.g * 7 * dt; if (c.dir) c.v -= Math.max(0, Math.abs(ask) - cap) * c.v * 0.42 * dt;      // ドリフトで曲がりきれないときは、すべって少しずつ遅くなる
    const [half, edge] = c.br ? [HALF2, EDGE2] : [HALF, EDGE]; c.off = Math.abs(c.x) > half && !(c.h > 0 && c.vh) && !(c.br && c.x * cut.e < 0 && mouth(c.p)) && !(!c.br && open(mod(c.p), Math.sign(c.x))) ? 1 : 0; if (c.off && c.v > 26 && g !== 'suna') c.v -= ((c.v - 26) * 1.7 * dt) / Math.min(1.6, D.tough);
    c.p += ((c.v * Math.cos(c.phi) * dt) / (1 - q.k * c.x)) * (c.br ? cut.r : 1); if (c.br) c.phi -= c.phi * Math.min(1, dt * 1.6); c.x += c.v * Math.sin(c.phi) * dt; c.slip += ((c.dir ? c.dir * (0.4 + 0.16 * c.st * c.dir) : c.drift * c.st * 0.3) - c.slip) * Math.min(1, dt * (c.dir ? 7 : 5));
    if (Math.abs(c.x) > edge) { const s = Math.sign(c.x), hit = c.v * Math.abs(Math.sin(c.phi)); c.x = s * edge; if (Math.sign(c.phi) === s) { if (hit > 1.2) { R.ev.push(['wall', s, hit]); c.v *= 1 - Math.min(0.46, (hit * 0.034) / D.tough); } c.phi = -c.phi * 0.35 - s * 0.012; if (c.dir) slide(R, c, false); } else c.v -= (c.v * 0.25 * dt) / D.tough; }
    R.gauge = Math.min(1, R.gauge + dt * (0.022 + c.drift * (g === 'suberi' ? 0.4 : 0.2) + R.draft * 0.2));
  }
  function rival(R, c, dt) {
    const q = at(c.p, R.q), tight = ease(0.011, 0.024, Math.abs(q.k)) * ease(20, 34, c.v), lead = R.me.p - c.p, band = R.done ? 0 : clamp(lead / 260, -0.08, 0.045), v0 = q.v * (c.skill * C.pace * (q.v > TOP * 0.96 ? c.fast : c.turn) + band) * (R.done && c.end ? 0.6 : 1); const cut = cutAt(c.p), ds = cut && !c.br ? mod(c.p) - cut.s0 : 1; let xt = c.br ? clamp(q.lx + c.lane * 0.25, -2, 2) : clamp(q.lx + c.lane, -5.6, 5.6), vt = v0; if (cut && !c.br) { if (ds < -150) c.cut = -1; else if (c.cut < 0 && ds < 0) c.cut = R.rnd() < c.sly && !R.solo ? 1 : 0; if (c.cut > 0 && ds > -140 && ds < 30) xt = cut.e * 6.9; }
    for (const o of R.cars) { if (o === c || o.br !== c.br) continue; const d = o.p - c.p; if (d > 0 && d < 9 + Math.max(0, c.v - o.v) * 1.5 && Math.abs(o.x - c.x) < 2.5) { if (!c.side || Math.abs(c.x) > 5.4) c.side = o.x > 0 ? -1 : 1; xt = c.br ? o.x : clamp(o.x + c.side * 3, -6, 6); if (d < 6.5) vt = Math.min(vt, o.v); } }
    if (Math.abs(xt - c.x) < 0.3) c.side = 0; c.brake = c.v > vt + 2 ? 1 : 0; c.v += clamp(vt - c.v, -30 * dt, 20 * (1.04 - Math.pow(c.v / (TOP + 9), 1.7)) * dt * (0.8 + c.skill * 0.2)); const vx = clamp((xt - c.x) * 1.6, -5, 5) * Math.min(1, c.v / 18); c.x += vx * dt; c.p += ((c.v * dt) / (1 - q.k * c.x)) * (c.br ? cut.r : 1); c.phi += (vx / Math.max(12, c.v) - c.phi) * Math.min(1, dt * 6); c.st += (clamp(q.k * 60 + c.phi * 3, -1, 1) - c.st) * Math.min(1, dt * 6); c.drift += (tight - c.drift) * Math.min(1, dt * 4); c.slip += (clamp(q.k * c.v * 0.09, -0.12, 0.12) + Math.sign(q.k) * tight * 0.3 - c.slip) * Math.min(1, dt * 4);
  }
  // 車どうし：重なったら押し合う
  const heavy = (c) => c.me && c.d.id === 'riki';
  function bump(R) {
    const C = R.cars; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const a = C[i], b = C[j], d = b.p - a.p, e = b.x - a.x; if (a.br !== b.br || Math.abs(a.h - b.h) > 1 || Math.abs(d) > 4.3 || Math.abs(e) > 1.86) continue; const me = a.me || b.me, od = 4.3 - Math.abs(d), oe = 1.86 - Math.abs(e);
      if (oe < od * 0.8) { const s = (e < 0 ? -1 : 1) * oe, k = heavy(a) ? 0 : heavy(b) ? 1 : 0.5; a.x -= s * k * (k === 1 ? 1.5 : 1); b.x += s * (1 - k) * (k === 0 ? 1.5 : 1); if (me && !R.rub) { R.ev.push(['rub', a.me ? Math.sign(e) : -Math.sign(e)]); R.rub = 0.35; } }
      else { const f = d > 0 ? b : a, r = d > 0 ? a : b, dv = r.v - f.v; f.p += od * 0.5; r.p -= od * 0.5; if (dv > 0) { const k = heavy(r); r.v -= dv * (k ? 0.12 : 0.75); f.v += dv * (k ? 1.1 : 0.55); if (k) f.x += (f.x > r.x ? 1 : -1) * 0.8; if (me && dv > 1.5) R.ev.push(['bump', dv]); } }
    }
  }
  // 近道に入る・本線に戻る。場所と向きは変えずに、数え方だけを切りかえる
  const wp = {}, wq = {};
  function hop(R, c) {
    const q = cutAt(c.p); if (!q) return; const s = mod(c.p), L0 = c.p - s, me = c.me && !R.done;
    if (!c.br) {
      const k = s - q.s0; if (k < 0 || k > q.m0 + 6 || c.x * q.e < (me && c.st * q.e < 0.3 ? 7 : 4.2) || (!c.me && c.cut < 1)) return;
      pos(s, c.x, 0, wp, false); const f = foot2(q, wp.x, wp.z, 0, q.m0 + 14); if (Math.abs(f.x) > EDGE2 - 0.5) return;
      const a = at(s, wq, false).a + c.phi, p = q.s0 + Math.max(0, f.u) * q.r; c.phi = clamp(angle(a - at(p, wq, true).a), -0.55, 0.55); c.br = 1; c.p = L0 + p; c.x = clamp(f.x, -EDGE2, EDGE2); if (me) R.ev.push(['cut']);
    } else {
      const u = (s - q.s0) / q.r, end = u > q.len - q.m1; if (!end && u > q.m0) return; const m = pos(s, c.x, 0, wp, true), f = foot(m.x, m.z, Math.round(end ? q.b - (q.len - u) / T.ds : q.a + u / T.ds), 9); if (c.x * q.e > 0.1 - EDGE2 && (end ? u < q.len - 1.5 && f.x * q.e > 7.4 : f.x * q.e > 3)) return;
      const a = at(s, wq, true).a + c.phi; c.phi = clamp(angle(a - at(f.s, wq, false).a), -0.55, 0.55); c.br = 0; c.cut = 0; c.p = L0 + f.s; c.x = clamp(f.x, -EDGE, EDGE); if (me) R.ev.push(['back', end ? 1 : 0]);
    }
  }
  // ジャンプ台。h: 道からの高さ、vh: 上向きの速さ（宙にいるあいだだけ 0 でない）
  const RAMP = 11, RISE = 1.35;
  function fly(R, c, was, dt) {
    const q = cutAt(c.p); if (c.vh) { c.h += c.vh * dt; c.vh -= 17 * dt; if (!c.vh) c.vh = -1e-3; if (c.h <= 0) { c.h = 0; c.vh = 0; if (c.me) { R.ev.push(['land']); R.gauge = Math.min(1, R.gauge + 0.12); } } return; }
    if (!c.br || !q || !q.jump) { c.h = 0; return; } const u = (mod(c.p) - q.s0) / q.r, u0 = (mod(was) - q.s0) / q.r; if (u0 < q.jump && u >= q.jump) { c.h = RISE; c.vh = clamp(c.v * 0.115, 2, 7); if (c.me) R.ev.push(['jump']); } else c.h = u > q.jump - RAMP && u < q.jump ? (RISE * (u - q.jump + RAMP)) / RAMP : 0;
  }
  function step(R, dt) {
    R.t += dt; R.rub = Math.max(0, (R.rub || 0) - dt); const L = T.len, LAPS = laps(), end = L * LAPS, me = R.me; let near2 = 0;
    for (const c of R.cars) if (!c.me && c.br === me.br) { const d = c.p - me.p; if (d > 3.5 && d < (me.d.id === 'inazuma' ? 42 : 26) && Math.abs(c.x - me.x) < (me.d.id === 'inazuma' ? 2.2 : 1.7) && me.v > 40) near2 = 1; } R.draft += ((near2 ? 1 : 0) - R.draft) * Math.min(1, dt * 2.4);
    for (const c of R.cars) { const was = c.p; via = !!c.br; if (c.me && !R.done) drive(R, c, dt); else rival(R, c, dt); if (T.cut || T.cuts) { fly(R, c, was, dt); hop(R, c); } via = false; c.spin += (c.v * dt) / 0.34; if (!c.end && c.p >= end) c.end = R.t - (c.p - end) / Math.max(1, c.v); if (c.me && T.sw && !R.done && was > 0) { const i = legAt(c.p), q = T.sw[i - 1] === undefined ? T.sw[T.sw.length - 1] : T.sw[i - 1]; if (was < q && c.p >= q && c.p < L) R.ev.push(['leg', i, R.t - (c.p - q) / Math.max(1, c.v), q]); } if (c.me && LAPS > 1 && was < L * (LAPS - 1) && c.p >= L * (LAPS - 1)) R.ev.push(['last']); if (c.me && was > 0 && c.p > was) { const n = Math.floor(c.p / L); if (n > Math.floor(was / L)) R.ev.push(['lap', n, R.t - (c.p - n * L) / Math.max(1, c.v)]); } }
    bump(R); const pl = 1 + R.cars.filter((c) => c !== me && (me.end ? c.end && c.end < me.end : c.end || c.p > me.p)).length; if (pl !== R.place) { R.ev.push(['place', pl, R.place]); R.place = pl; } if (me.end && !R.done) { R.done = me.end; R.ev.push(['goal']); } via = !!me.br;      // このあとの at・pos は、遊ぶ人の車のいる道で答える
  }
  // 腕前 k（0 へた 〜 1 上手）の人が走ったときの、順位と時間。slides: ドリフトを使うか
  // o: { cut: 近道を通る割合, solo: ひとりで走る, log(R): 1コマごとに呼ぶ }。常連の影（タイムアタック）も、これで走らせる
  function sim(k = 0.5, my = 'kamome', slides = true, rnd = Math.random, o = {}) {
    let want = false, asked = 0; const R = fresh(rnd, my, o.solo), dt = 1 / 60, q = {}, delay = 0.36 - k * 0.26; let wait = 0, err = 0, n = 0, walls = 0, low = 99;
    while (!R.done && R.t < 900) {
      const c = R.me, cut = cutAt(c.p); via = !!c.br; if (cut && !c.br) { const d = mod(c.p) - cut.s0; if (d < -150) asked = 0; else if (d < 0 && !asked) { asked = 1; want = rnd() < (o.cut === undefined ? 0 : o.cut); } }
      if ((wait -= dt) <= 0) {
        wait = delay * (0.7 + rnd() * 0.6); err += ((rnd() - 0.5) * (1 - k) * 13 - err) * 0.5; if (cut && !c.br && want) { const d = mod(c.p) - cut.s0; via = d > -34 && d < cut.m0 && c.x * cut.e > 3; } at(c.p + c.v * (0.35 + k * 0.15), q); let xt = q.lx * k + err; const dc = cut && !c.br && want ? mod(c.p) - cut.s0 : 999; if (c.br) xt = q.lx * k + err * 0.35; for (const o of R.cars) { const d = o.p - c.p; if (!o.me && o.br === c.br && d > 0 && d < 16 && Math.abs(o.x - c.x) < 2.3 && k > 0.3) xt = o.x + (o.x > 0 ? -3.2 : 3.2); }
        if (dc > -130 && dc < 34) xt = cut.e * (dc > -12 ? 8.6 : 6.4);
        const e = xt - c.x - c.phi * c.v * 0.42 + q.k * 260; at(c.p + c.v * 0.28, q); const need = Math.abs(q.k) * c.v * c.v > GRIP * (1.02 + (1 - k) * 0.25) && Math.abs(q.k) > 0.011; at(c.p + c.v * 0.5, q, via || (cut && !c.br && want && mod(c.p + c.v * 0.5) > cut.s0 && mod(c.p) - cut.s0 < cut.m0));
        if (slides && (c.dir ? Math.abs(at(c.p + c.v * 0.12, R.z || (R.z = {})).k) > 0.008 : need)) { const d = c.dir || Math.sign(q.k), f = e * d; R.in.b = true; R.in.l = c.dir ? (d < 0 ? f > 1.5 : f < -3) : d < 0; R.in.r = c.dir ? (d > 0 ? f > 1.5 : f < -3) : d > 0; if (c.v > q.v * 1.45 && !c.dir) { R.in.l = R.in.r = false; } }
        else { R.in.l = !c.dir && e < -1.1; R.in.r = !c.dir && e > 1.1; R.in.b = !c.dir && c.v > (slides ? q.v * 1.1 : q.w) * (1.3 - k * 0.16); if (R.in.b) R.in.l = R.in.r = false; }
        R.in.go = rnd() < k * 0.6 && Math.abs(q.k) < 0.004;
      }
      via = false; step(R, dt); if (o.log) o.log(R); for (const e of R.ev) { if (e[0] === 'turbo') n++; if (e[0] === 'wall') walls++; } R.ev.length = 0; if (R.t > 5) low = Math.min(low, c.v);
    }
    return { place: R.place, t: R.done, n, walls, low };
  }
  const api = { branch, legAt, span, clear, range, cutAt, cut, foot, foot2, onCut, open, gaps, near2, via: (v) => { via = !!v; }, on, RAMP, RISE, HALF2, EDGE2, get N() { return size(); }, HALF, EDGE, get LAPS() { return laps(); }, TOP, CARS, RIVAL, KINDS, CHARGE, kind, clamp, use, shape, track, at, pos, near, mod, fresh, step, sim, get T() { return track(); }, get C() { return C; } };
  return api;
})();
