'use strict';

/*
 * ペンギンGP（車のレース）の、コースと走り。絵は race3d.js、画面と勝負の進行は racegame.js。
 * コースは、閉じた1本の曲線。車の位置は「コースに沿った距離 s」と「まん中からの横のずれ x（右が＋）」で持つ。
 * 車は自動で加速する。遊ぶ人は、ハンドル・ドリフト（ブレーキ）・ブーストだけ。
 * ドリフト: 曲がりながらドリフトを押すと始まり、押しているか同じ向きに曲がっているあいだ続く。曲がる力がほぼ倍になり、やめると、ためた分だけ加速する。
 *   内側の壁に寄りすぎると、曲がる力が自然に弱まる（押しっぱなしでも、内側にぶつかりにくい）。
 * コースの道すじと景色の色は gpcourse.js。GP.use(id) で切りかえる。
 */
const GP = (() => {
  const N = 1100, HALF = 7.2, EDGE = 9.5, LAPS = 3, GRIP = 34, TOP = 72, CARS = 8;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, SLIDE = 1.15, CHARGE = [0.8, 1.7];      // SLIDE: ドリフト中に増える曲がる力 / CHARGE: 加速がたまる秒数（1段目・2段目）
  let T = null, C = GPCourse.LIST[0]; const made = {};
  function use(id) { C = GPCourse.get(id); T = made[C.id] || null; return track(); }
  function track() {
    if (T) return T;
    const f = () => new Float32Array(N), at = (i) => ((i % N) + N) % N, A = f(), K = f(), G = f(), B = f(), V = f(), W = f(), LX = f(); let X = f(), Y = f(), Z = f(), len;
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
    T = made[C.id] = { len, ds, X, Y, Z, A, K, G, B, V, W, LX }; return T;
  }
  // 選んでいないコースの形も見られるように
  function shape(id) { const c = C, t = T, r = use(id); C = c; T = t; return r; }
  const mod = (s) => { const L = T.len; return ((s % L) + L) % L; };
  // s の所の、コースのようす。o に入れて返す
  function at(s, o = {}) {
    const u = mod(s) / T.ds, i = Math.floor(u) % N, j = (i + 1) % N, f = u - Math.floor(u), m = (a) => a[i] + (a[j] - a[i]) * f; let d = T.A[j] - T.A[i]; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; const a = T.A[i] + d * f;
    o.x = m(T.X); o.y = m(T.Y); o.z = m(T.Z); o.a = a; o.tx = Math.cos(a); o.tz = Math.sin(a); o.k = m(T.K); o.g = m(T.G); o.b = m(T.B); o.v = m(T.V); o.w = m(T.W); o.lx = m(T.LX); return o;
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
    { id: 'suberi', name: 'すべり屋', gift: '横すべり', about: 'ドリフトの加速が早くたまり、ゲージも倍たまる', bars: [3, 3, 4, 4, 2], top: 0.99, acc: 1, grip: 1.0, tough: 0.8 },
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
    for (let i = 0; i < CARS; i++) { const me = i === CARS - 1; cars.push({ id: i, me, name: me ? 'あなた' : RIVAL[i][0], skill: me ? 1 : RIVAL[i][1] * (0.992 + rnd() * 0.016), p: -(9 + i * 8.5), x: i % 2 ? 3 : -3, v: 0, phi: 0, st: 0, slip: 0, drift: 0, lane: (rnd() - 0.5) * 3, brake: 0, spin: 0, end: 0, side: 0, off: 0, dir: 0, dt: 0, dk: 0, lv: 0, d: kind(me ? my : RIVAL[i][2]), fast: me ? 1 : RIVAL[i][3], turn: me ? 1 : RIVAL[i][4] }); }
    return { t: 0, cars, me: cars[CARS - 1], gauge: 0.34, boost: 0, mini: 0, draft: 0, place: CARS, done: 0, ev: [], q: {}, in: { l: false, r: false, b: false, go: false } };
  }
  // ドリフトを終える。ok: 自分でやめた（ためた分だけ加速する）
  function slide(R, c, ok) { if (ok && c.lv) { R.mini = Math.max(R.mini, c.lv > 1 ? 1.0 : 0.5); R.ev.push(['turbo', c.lv]); } c.dir = 0; c.dt = 0; c.lv = 0; }
  function drive(R, c, dt) {
    const I = R.in, D = c.d, g = D.id, q = at(c.p, R.q), av = Math.max(8, c.v), want = (I.r ? 1 : 0) - (I.l ? 1 : 0) + (I.ax || 0); c.st += (clamp(want, -1, 1) - c.st) * Math.min(1, dt * (want ? (g === 'mameta' ? 9 : 6.5) : 10));
    // ドリフト：曲がりながら押すと始まる。押しているか、同じ向きに曲がっているあいだ続く
    const push = Math.abs(want) > 0.3 ? Math.sign(want) : 0; if (!c.dir && I.b && push && c.v > 20 && !c.off) { c.dir = push; c.dt = 0; c.lv = 0; R.ev.push(['drift']); }
    if (c.dir && ((!I.b && push !== c.dir) || c.v < 13)) slide(R, c, true);
    c.dk = clamp(c.dk + (c.dir ? dt * 6 : -dt * 4), 0, 1); if (c.dir && Math.sign(q.k) === c.dir && Math.abs(q.k) > 0.0085) { c.dt += dt * (g === 'suberi' ? 1.5 : 1); const n = c.dt >= CHARGE[1] ? 2 : c.dt >= CHARGE[0] ? 1 : 0; if (n > c.lv) { c.lv = n; R.ev.push(['charge', n]); } }
    const hard = Math.abs(c.st) > 0.7 && c.v > 30 && Math.sign(c.st) === Math.sign(q.k) && Math.abs(q.k) > 0.006; c.drift = c.dir ? Math.min(1, c.drift + dt * 5) : clamp(c.drift + (hard && Math.abs(q.k) * c.v * c.v > GRIP * 0.72 && c.drift <= 0.5 ? dt * 3 : -dt * 3.4), 0, 1);
    const cap = (GRIP * D.grip * (1 + c.dk * (g === 'suberi' ? SLIDE + 0.1 : SLIDE) + (1 - c.dk) * Math.min(0.5, c.drift) * 0.32 + (g === 'tsurara' ? 0.17 * Math.min(1, (c.v / 70) ** 2) : 0))) / av, ask = c.dir ? q.k * c.v * 0.55 + c.dir * Math.min(1.5, 46 / av) * (0.42 + 0.58 * c.st * c.dir) * (1 - 0.92 * ease(2.6, 6.6, c.x * c.dir + c.phi * c.dir * c.v * 0.3)) : q.k * c.v * 0.5 + c.st * Math.min(1.25, 29 / av), w = clamp(ask, -cap, cap);
    c.phi += (w - (q.k * c.v * Math.cos(c.phi)) / (1 - q.k * c.x)) * dt; c.phi -= c.phi * Math.min(1, dt * (c.dir ? 1.5 : 2.6) * (1 - Math.abs(c.st) * 0.72)); c.phi = clamp(c.phi, -0.55, 0.55);
    if (I.go && R.boost <= 0 && R.gauge >= 0.33) { R.gauge -= 0.33; R.boost = g === 'hino' ? 2.85 : 1.9; R.ev.push(['boost']); } I.go = false; R.boost = Math.max(0, R.boost - dt); R.mini = Math.max(0, R.mini - dt); const fire = R.boost > 0 || R.mini > 0;
    const last = g === 'yuki' && c.p > T.len * (LAPS - 1), top = TOP * D.top * (c.dir ? 0.94 : 1) + (R.boost > 0 ? 17 : R.mini > 0 ? 7 : 0) + R.draft * (g === 'inazuma' ? 11 : 5) + (last ? 5.5 : 0), acc = D.acc * (g === 'kamome' && R.t < 3 ? 1.75 : last ? 1.12 : 1); c.brake = I.b && !c.dir ? 1 : 0;
    if (c.brake) c.v = Math.max(9, c.v - 34 * dt); else c.v += c.v < top ? (fire ? 34 : c.dir ? 13 : 19) * acc * (1 - Math.pow(c.v / (top + 3), 1.7)) * dt : -(c.v - top) * 0.9 * dt;
    c.v -= Math.abs(w) * c.v * (g === 'mameta' ? 0.022 : 0.045 + c.drift * 0.03) * dt + q.g * 7 * dt; if (c.dir) c.v -= Math.max(0, Math.abs(ask) - cap) * c.v * 0.42 * dt;      // ドリフトで曲がりきれないときは、すべって少しずつ遅くなる
    c.off = Math.abs(c.x) > HALF ? 1 : 0; if (c.off && c.v > 26 && g !== 'suna') c.v -= ((c.v - 26) * 1.7 * dt) / Math.min(1.6, D.tough);
    c.p += (c.v * Math.cos(c.phi) * dt) / (1 - q.k * c.x); c.x += c.v * Math.sin(c.phi) * dt; c.slip += ((c.dir ? c.dir * (0.4 + 0.16 * c.st * c.dir) : c.drift * c.st * 0.3) - c.slip) * Math.min(1, dt * (c.dir ? 7 : 5));
    if (Math.abs(c.x) > EDGE) { const s = Math.sign(c.x), hit = c.v * Math.abs(Math.sin(c.phi)); c.x = s * EDGE; if (Math.sign(c.phi) === s) { if (hit > 1.2) { R.ev.push(['wall', s, hit]); c.v *= 1 - Math.min(0.46, (hit * 0.034) / D.tough); } c.phi = -c.phi * 0.35 - s * 0.012; if (c.dir) slide(R, c, false); } else c.v -= (c.v * 0.25 * dt) / D.tough; }
    R.gauge = Math.min(1, R.gauge + dt * (0.022 + c.drift * (g === 'suberi' ? 0.4 : 0.2) + R.draft * 0.2));
  }
  function rival(R, c, dt) {
    const q = at(c.p, R.q), tight = ease(0.011, 0.024, Math.abs(q.k)) * ease(20, 34, c.v), lead = R.me.p - c.p, band = R.done ? 0 : clamp(lead / 260, -0.08, 0.045), v0 = q.v * (c.skill * C.pace * (q.v > TOP * 0.96 ? c.fast : c.turn) + band) * (R.done && c.end ? 0.6 : 1); let xt = clamp(q.lx + c.lane, -5.6, 5.6), vt = v0;
    for (const o of R.cars) { if (o === c) continue; const d = o.p - c.p; if (d > 0 && d < 9 + Math.max(0, c.v - o.v) * 1.5 && Math.abs(o.x - c.x) < 2.5) { if (!c.side || Math.abs(c.x) > 5.4) c.side = o.x > 0 ? -1 : 1; xt = clamp(o.x + c.side * 3, -6, 6); if (d < 6.5) vt = Math.min(vt, o.v); } }
    if (Math.abs(xt - c.x) < 0.3) c.side = 0; c.brake = c.v > vt + 2 ? 1 : 0; c.v += clamp(vt - c.v, -30 * dt, 20 * (1.04 - Math.pow(c.v / (TOP + 9), 1.7)) * dt * (0.8 + c.skill * 0.2)); const vx = clamp((xt - c.x) * 1.6, -5, 5) * Math.min(1, c.v / 18); c.x += vx * dt; c.p += (c.v * dt) / (1 - q.k * c.x); c.phi += (vx / Math.max(12, c.v) - c.phi) * Math.min(1, dt * 6); c.st += (clamp(q.k * 60 + c.phi * 3, -1, 1) - c.st) * Math.min(1, dt * 6); c.drift += (tight - c.drift) * Math.min(1, dt * 4); c.slip += (clamp(q.k * c.v * 0.09, -0.12, 0.12) + Math.sign(q.k) * tight * 0.3 - c.slip) * Math.min(1, dt * 4);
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
  // 確認用：腕前 k（0 へた 〜 1 上手）の人が走ったときの、順位と時間。slides: ドリフトを使うか
  function sim(k = 0.5, my = 'kamome', slides = true, rnd = Math.random) {
    const R = fresh(rnd, my), dt = 1 / 60, q = {}, delay = 0.36 - k * 0.26; let wait = 0, err = 0, n = 0, walls = 0, low = 99;
    while (!R.done && R.t < 300) {
      const c = R.me; if ((wait -= dt) <= 0) {
        wait = delay * (0.7 + rnd() * 0.6); err += ((rnd() - 0.5) * (1 - k) * 13 - err) * 0.5; at(c.p + c.v * (0.35 + k * 0.15), q); let xt = q.lx * k + err; for (const o of R.cars) { const d = o.p - c.p; if (!o.me && d > 0 && d < 16 && Math.abs(o.x - c.x) < 2.3 && k > 0.3) xt = o.x + (o.x > 0 ? -3.2 : 3.2); }
        const e = xt - c.x - c.phi * c.v * 0.42 + q.k * 260; at(c.p + c.v * 0.28, q); const need = Math.abs(q.k) * c.v * c.v > GRIP * (1.02 + (1 - k) * 0.25) && Math.abs(q.k) > 0.011; at(c.p + c.v * 0.5, q);
        if (slides && (c.dir ? Math.abs(at(c.p + c.v * 0.12, R.z || (R.z = {})).k) > 0.008 : need)) { const d = c.dir || Math.sign(q.k), f = e * d; R.in.b = true; R.in.l = c.dir ? (d < 0 ? f > 1.5 : f < -3) : d < 0; R.in.r = c.dir ? (d > 0 ? f > 1.5 : f < -3) : d > 0; if (c.v > q.v * 1.45 && !c.dir) { R.in.l = R.in.r = false; } }
        else { R.in.l = !c.dir && e < -1.1; R.in.r = !c.dir && e > 1.1; R.in.b = !c.dir && c.v > (slides ? q.v * 1.1 : q.w) * (1.3 - k * 0.16); if (R.in.b) R.in.l = R.in.r = false; }
        R.in.go = rnd() < k * 0.6 && Math.abs(q.k) < 0.004;
      }
      step(R, dt); for (const e of R.ev) { if (e[0] === 'turbo') n++; if (e[0] === 'wall') walls++; } R.ev.length = 0; if (R.t > 5) low = Math.min(low, c.v);
    }
    return { place: R.place, t: R.done, n, walls, low };
  }
  const api = { N, HALF, EDGE, LAPS, TOP, CARS, RIVAL, KINDS, CHARGE, kind, clamp, use, shape, track, at, pos, near, mod, fresh, step, sim, get T() { return track(); }, get C() { return C; } };
  return api;
})();
