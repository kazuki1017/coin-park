'use strict';

/*
 * ペンギンGP（車のレース）の、コースと走り。絵は race3d.js、画面と勝負の進行は racegame.js。
 * コースは、閉じた1本の曲線。車の位置は「コースに沿った距離 s」と「まん中からの横のずれ x（右が＋）」で持つ。
 * 車は自動で加速する。遊ぶ人は、ハンドル・ブレーキ・ブーストだけ。
 */
const GP = (() => {
  // [x, z, 高さ]。進む順。はじめの3つが、スタートの直線
  const PTS = [[0, 0, 5], [130, 0, 5], [260, 4, 5], [358, 40, 6], [402, 130, 8], [382, 228, 11], [300, 286, 13], [190, 296, 13], [92, 276, 11], [16, 306, 9], [-74, 344, 9], [-176, 334, 11], [-246, 268, 15], [-226, 190, 19], [-138, 166, 21], [-96, 116, 21], [-150, 72, 20], [-248, 94, 17], [-330, 66, 14], [-358, -2, 11], [-308, -58, 8], [-200, -48, 6], [-100, -10, 5]];
  const N = 1100, HALF = 7.2, EDGE = 9.5, LAPS = 2, GRIP = 34, TOP = 72, CARS = 8;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let T = null;
  function track() {
    if (T) return T;
    const c = new THREE.CatmullRomCurve3(PTS.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal'); c.arcLengthDivisions = 3000;
    const q = c.getSpacedPoints(N), len = c.getLength(), ds = len / N, f = () => new Float32Array(N), at = (i) => ((i % N) + N) % N;
    const X = f(), Y = f(), Z = f(), A = f(), K = f(), G = f(), B = f(), V = f(), LX = f();
    for (let i = 0; i < N; i++) { X[i] = q[i].x; Y[i] = q[i].y; Z[i] = q[i].z; }
    const soft = (a, w, n = 1) => { for (let r = 0; r < n; r++) { const o = a.slice(); for (let i = 0; i < N; i++) { let s = 0; for (let j = -w; j <= w; j++) s += o[at(i + j)]; a[i] = s / (w * 2 + 1); } } };
    soft(X, 3); soft(Z, 3); soft(Y, 8, 2);
    for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1); A[i] = Math.atan2(Z[b] - Z[a], X[b] - X[a]); G[i] = (Y[b] - Y[a]) / (2 * ds); }
    for (let i = 0; i < N; i++) { let d = A[at(i + 1)] - A[at(i - 1)]; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; K[i] = d / (2 * ds); }
    soft(K, 4, 2);
    for (let i = 0; i < N; i++) { B[i] = clamp(K[i] * 6, -0.11, 0.11); V[i] = Math.min(TOP, Math.sqrt((GRIP * 1.06) / Math.max(1e-4, Math.abs(K[i])))); LX[i] = clamp(K[i] * 430, -4.3, 4.3); }
    soft(B, 6, 2); soft(LX, 12, 2);
    for (let r = 0; r < 2; r++) for (let i = N - 1; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[at(i + 1)] ** 2 + 2 * 24 * ds));
    T = { len, ds, X, Y, Z, A, K, G, B, V, LX }; return T;
  }
  const mod = (s) => { const L = T.len; return ((s % L) + L) % L; };
  // s の所の、コースのようす。o に入れて返す
  function at(s, o = {}) {
    const u = mod(s) / T.ds, i = Math.floor(u) % N, j = (i + 1) % N, f = u - Math.floor(u), m = (a) => a[i] + (a[j] - a[i]) * f; let d = T.A[j] - T.A[i]; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; const a = T.A[i] + d * f;
    o.x = m(T.X); o.y = m(T.Y); o.z = m(T.Z); o.a = a; o.tx = Math.cos(a); o.tz = Math.sin(a); o.k = m(T.K); o.g = m(T.G); o.b = m(T.B); o.v = m(T.V); o.lx = m(T.LX); return o;
  }
  // コースの上の点（横 x、高さ h）を、世界の座標に直す
  function pos(s, x, h = 0, o = {}) { const q = at(s, pos.q || (pos.q = {})); o.x = q.x - q.tz * x; o.z = q.z + q.tx * x; o.y = q.y - q.b * x + h; return o; }
  // いちばん近い s（部品を置くときに使う）
  function near(x, z) { let b = 0, bd = 1e9; for (let i = 0; i < N; i++) { const d = (T.X[i] - x) ** 2 + (T.Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b * T.ds; }

  /* ───── 車種。bars: 最高速・加速・曲がり・ブースト・じょうぶさ（見せる目もり） ───── */
  const KINDS = [
    { id: 'kamome', name: 'かもめ', gift: 'ロケットスタート', about: 'スタートの3秒、ぐんと伸びる', bars: [3, 3, 3, 3, 3], top: 1, acc: 1, grip: 1, tough: 1 },
    { id: 'inazuma', name: 'いなずま', gift: '追い風', about: '前の車のうしろで、倍の速さをもらう', bars: [5, 2, 2, 3, 2], top: 1.045, acc: 0.95, grip: 0.98, tough: 0.8 },
    { id: 'mameta', name: 'まめ太', gift: '小まわり', about: '曲がっても、速さがほとんど落ちない', bars: [2, 4, 5, 3, 2], top: 0.955, acc: 1.04, grip: 1.05, tough: 0.8 },
    { id: 'suna', name: '砂ぼうず', gift: '砂へいき', about: '道の外の砂でも、遅くならない', bars: [2, 4, 3, 3, 4], top: 0.978, acc: 1.03, grip: 0.99, tough: 1.4 },
    { id: 'riki', name: '力丸', gift: '石あたま', about: 'ぶつかっても止まらず、相手をはじく', bars: [3, 2, 2, 3, 5], top: 1.0, acc: 0.94, grip: 0.99, tough: 4 },
    { id: 'hino', name: '火の玉', gift: '長もえ', about: 'ブーストが、1.5倍長く続く', bars: [3, 3, 2, 5, 3], top: 1, acc: 1, grip: 0.98, tough: 1 },
    { id: 'suberi', name: 'すべり屋', gift: '横すべり', about: '曲がり角ですべると、ゲージが倍たまる', bars: [3, 3, 4, 4, 2], top: 0.99, acc: 1, grip: 1.0, tough: 0.8 },
    { id: 'fuku', name: '福だるま', gift: '福つき', about: '配当が、いつも1.2倍になる', bars: [2, 2, 3, 3, 3], top: 0.99, acc: 0.97, grip: 0.99, tough: 1 },
    { id: 'tsurara', name: 'つらら', gift: '風おさえ', about: '速く走るほど、よく曲がる', bars: [4, 2, 5, 2, 1], top: 1.01, acc: 0.94, grip: 0.97, tough: 0.5 },
    { id: 'yuki', name: 'ゆきぐも', gift: '追いこみ', about: 'さいごの1周で、速さがもう一段上がる', bars: [2, 5, 3, 3, 3], top: 0.972, acc: 1.08, grip: 0.98, tough: 1 },
  ];
  const kind = (id) => KINDS.find((k) => k.id === id) || KINDS[0];

  /* ───── 走り ───── */
  // 名前、腕前、車種、直線の速さ、曲がり角の速さ
  const RIVAL = [['ハヤテ', 1.03, 'inazuma', 1.02, 0.975], ['ツバメ', 1.01, 'tsurara', 1.005, 1.01], ['ゲンさん', 0.99, 'riki', 1.005, 0.985], ['ミナト', 0.968, 'suberi', 1, 1.01], ['コハク', 0.945, 'yuki', 0.99, 1.005], ['ノリ', 0.92, 'suna', 0.985, 1.01], ['まめ', 0.89, 'mameta', 0.98, 1.03]];
  function fresh(rnd = Math.random, my = 'kamome') {
    track(); const cars = [];
    for (let i = 0; i < CARS; i++) { const me = i === CARS - 1; cars.push({ id: i, me, name: me ? 'あなた' : RIVAL[i][0], skill: me ? 1 : RIVAL[i][1] * (0.992 + rnd() * 0.016), p: -(9 + i * 8.5), x: i % 2 ? 3 : -3, v: 0, phi: 0, st: 0, slip: 0, drift: 0, lane: (rnd() - 0.5) * 3, brake: 0, spin: 0, end: 0, side: 0, off: 0, d: kind(me ? my : RIVAL[i][2]), fast: me ? 1 : RIVAL[i][3], turn: me ? 1 : RIVAL[i][4] }); }
    return { t: 0, cars, me: cars[CARS - 1], gauge: 0.34, boost: 0, draft: 0, place: CARS, done: 0, ev: [], q: {}, in: { l: false, r: false, b: false, go: false } };
  }
  function drive(R, c, dt) {
    const I = R.in, D = c.d, g = D.id, q = at(c.p, R.q), av = Math.max(8, c.v), want = (I.r ? 1 : 0) - (I.l ? 1 : 0) + (I.ax || 0); c.st += (clamp(want, -1, 1) - c.st) * Math.min(1, dt * (want ? (g === 'mameta' ? 9 : 6.5) : 10));
    const hard = Math.abs(c.st) > 0.7 && c.v > 30 && Math.sign(c.st) === Math.sign(q.k) && Math.abs(q.k) > 0.006; c.drift = clamp(c.drift + (hard && (I.b || c.drift > 0 || Math.abs(q.k) * c.v * c.v > GRIP * 0.72) ? dt * 3 : -dt * 3.4), 0, 1);
    const cap = (GRIP * D.grip * (1 + c.drift * (g === 'suberi' ? 0.24 : 0.16) + (g === 'tsurara' ? 0.17 * Math.min(1, (c.v / 70) ** 2) : 0)) * (I.b ? 1.08 : 1)) / av, w = clamp(q.k * c.v * 0.5 + c.st * Math.min(1.25, 29 / av), -cap, cap);
    c.phi += (w - (q.k * c.v * Math.cos(c.phi)) / (1 - q.k * c.x)) * dt; c.phi -= c.phi * Math.min(1, dt * 2.6 * (1 - Math.abs(c.st) * 0.72)); c.phi = clamp(c.phi, -0.55, 0.55);
    if (I.go && R.boost <= 0 && R.gauge >= 0.33) { R.gauge -= 0.33; R.boost = g === 'hino' ? 2.85 : 1.9; R.ev.push(['boost']); } I.go = false; R.boost = Math.max(0, R.boost - dt);
    const last = g === 'yuki' && c.p > T.len * (LAPS - 1), top = TOP * D.top + (R.boost > 0 ? 17 : 0) + R.draft * (g === 'inazuma' ? 11 : 5) + (last ? 5.5 : 0), acc = D.acc * (g === 'kamome' && R.t < 3 ? 1.75 : last ? 1.12 : 1); c.brake = I.b ? 1 : 0;
    if (I.b) c.v = Math.max(9, c.v - 34 * dt); else c.v += c.v < top ? (R.boost > 0 ? 34 : 19) * acc * (1 - Math.pow(c.v / (top + 3), 1.7)) * dt : -(c.v - top) * 0.9 * dt;
    c.v -= Math.abs(w) * c.v * (g === 'mameta' ? 0.022 : 0.045 + c.drift * 0.05) * dt + q.g * 7 * dt; c.off = Math.abs(c.x) > HALF ? 1 : 0; if (c.off && c.v > 26 && g !== 'suna') c.v -= ((c.v - 26) * 1.7 * dt) / Math.min(1.6, D.tough);
    c.p += (c.v * Math.cos(c.phi) * dt) / (1 - q.k * c.x); c.x += c.v * Math.sin(c.phi) * dt; c.slip += ((c.drift * c.st * 0.34) - c.slip) * Math.min(1, dt * 7);
    if (Math.abs(c.x) > EDGE) { const s = Math.sign(c.x), hit = c.v * Math.abs(Math.sin(c.phi)); c.x = s * EDGE; if (Math.sign(c.phi) === s) { if (hit > 1.2) { R.ev.push(['wall', s, hit]); c.v *= 1 - Math.min(0.46, (hit * 0.034) / D.tough); } c.phi = -c.phi * 0.35 - s * 0.012; } else c.v -= (c.v * 0.25 * dt) / D.tough; }
    R.gauge = Math.min(1, R.gauge + dt * (0.022 + c.drift * (g === 'suberi' ? 0.42 : 0.2) + R.draft * 0.2));
  }
  function rival(R, c, dt) {
    const q = at(c.p, R.q), lead = R.me.p - c.p, band = R.done ? 0 : clamp(lead / 260, -0.05, 0.045), v0 = q.v * (c.skill * api.pace * (q.v > TOP * 0.96 ? c.fast : c.turn) + band) * (R.done && c.end ? 0.6 : 1); let xt = clamp(q.lx + c.lane, -5.6, 5.6), vt = v0;
    for (const o of R.cars) { if (o === c) continue; const d = o.p - c.p; if (d > 0 && d < 9 + Math.max(0, c.v - o.v) * 1.5 && Math.abs(o.x - c.x) < 2.5) { if (!c.side || Math.abs(c.x) > 5.4) c.side = o.x > 0 ? -1 : 1; xt = clamp(o.x + c.side * 3, -6, 6); if (d < 6.5) vt = Math.min(vt, o.v); } }
    if (Math.abs(xt - c.x) < 0.3) c.side = 0; c.brake = c.v > vt + 2 ? 1 : 0; c.v += clamp(vt - c.v, -30 * dt, 20 * (1.04 - Math.pow(c.v / (TOP + 9), 1.7)) * dt * (0.8 + c.skill * 0.2)); const vx = clamp((xt - c.x) * 1.6, -5, 5) * Math.min(1, c.v / 18); c.x += vx * dt; c.p += (c.v * dt) / (1 - q.k * c.x); c.phi += (vx / Math.max(12, c.v) - c.phi) * Math.min(1, dt * 6); c.st += (clamp(q.k * 60 + c.phi * 3, -1, 1) - c.st) * Math.min(1, dt * 6); c.slip += (clamp(q.k * c.v * 0.09, -0.12, 0.12) - c.slip) * Math.min(1, dt * 4);
  }
  // 車どうし：重なったら押し合う
  const heavy = (c) => c.me && c.d.id === 'riki';
  function bump(R) {
    const C = R.cars; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const a = C[i], b = C[j], d = b.p - a.p, e = b.x - a.x; if (Math.abs(d) > 4.3 || Math.abs(e) > 1.86) continue; const me = a.me || b.me, od = 4.3 - Math.abs(d), oe = 1.86 - Math.abs(e);
      if (oe < od * 0.8) { const s = (e < 0 ? -1 : 1) * oe, k = heavy(a) ? 0 : heavy(b) ? 1 : 0.5; a.x -= s * k * (k === 1 ? 1.5 : 1); b.x += s * (1 - k) * (k === 0 ? 1.5 : 1); if (me && !R.rub) { R.ev.push(['rub', a.me ? Math.sign(e) : -Math.sign(e)]); R.rub = 0.35; } }
      else { const f = d > 0 ? b : a, r = d > 0 ? a : b, dv = r.v - f.v; f.p += od * 0.5; r.p -= od * 0.5; if (dv > 0) { const k = heavy(r); r.v -= dv * (k ? 0.12 : 0.75); f.v += dv * (k ? 1.1 : 0.55); if (k) f.x += (f.x > r.x ? 1 : -1) * 0.8; if (me && dv > 1.5) R.ev.push(['bump', dv]); } }
    }
  }
  function step(R, dt) {
    R.t += dt; R.rub = Math.max(0, (R.rub || 0) - dt); const L = T.len, end = L * LAPS, me = R.me; let near2 = 0;
    for (const c of R.cars) if (!c.me) { const d = c.p - me.p; if (d > 3.5 && d < (me.d.id === 'inazuma' ? 42 : 26) && Math.abs(c.x - me.x) < (me.d.id === 'inazuma' ? 2.2 : 1.7) && me.v > 40) near2 = 1; } R.draft += ((near2 ? 1 : 0) - R.draft) * Math.min(1, dt * 2.4);
    for (const c of R.cars) { const was = c.p; if (c.me && !R.done) drive(R, c, dt); else rival(R, c, dt); c.spin += (c.v * dt) / 0.34; if (!c.end && c.p >= end) c.end = R.t - (c.p - end) / Math.max(1, c.v); if (c.me && was < L * (LAPS - 1) && c.p >= L * (LAPS - 1)) R.ev.push(['last']); }
    bump(R); const pl = 1 + R.cars.filter((c) => c !== me && (me.end ? c.end && c.end < me.end : c.end || c.p > me.p)).length; if (pl !== R.place) { R.ev.push(['place', pl, R.place]); R.place = pl; } if (me.end && !R.done) { R.done = me.end; R.ev.push(['goal']); }
  }
  // 確認用：腕前 k（0 へた 〜 1 上手）の人が走ったときの、順位と時間
  function sim(k = 0.5, my = 'kamome', rnd = Math.random) {
    const R = fresh(rnd, my), dt = 1 / 60, q = {}, delay = 0.36 - k * 0.26; let wait = 0, err = 0;
    while (!R.done && R.t < 240) {
      const c = R.me; if ((wait -= dt) <= 0) { wait = delay * (0.7 + rnd() * 0.6); err += ((rnd() - 0.5) * (1 - k) * 13 - err) * 0.5; at(c.p + c.v * (0.35 + k * 0.15), q); let xt = q.lx * k + err; for (const o of R.cars) { const d = o.p - c.p; if (!o.me && d > 0 && d < 16 && Math.abs(o.x - c.x) < 2.3 && k > 0.3) xt = o.x + (o.x > 0 ? -3.2 : 3.2); } const e = xt - c.x - c.phi * c.v * 0.42 + q.k * 260; R.in.l = e < -1.1; R.in.r = e > 1.1; at(c.p + c.v * 0.5, q); R.in.b = c.v > q.v * (1.3 - k * 0.16); R.in.go = rnd() < k * 0.6 && Math.abs(q.k) < 0.004; }
      step(R, dt); R.ev.length = 0;
    }
    return { place: R.place, t: R.done };
  }
  const api = { pace: 1.105, PTS, N, HALF, EDGE, LAPS, TOP, CARS, RIVAL, KINDS, kind, clamp, track, at, pos, near, mod, fresh, step, sim, get T() { return track(); } };
  return api;
})();
