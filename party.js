'use strict';

/*
 * お楽しみ会（4階）。はじめの12種目のルールと相手の動き（あとの13種目は party2.js）。
 * 遊びの形は、Wii Party のミニゲームを参考にしている（非公式。絵・名前・音は、この店のもの）。
 * ここは絵を持たない。画面なしでも、最後まで進められる（Party.sim）。絵は ptset*.js、進行は partyui.js。
 *
 * 種目 g: { id, name, kind: 'skill' | 'luck', make(R), ai(R, i, dt) → 操作, tick(R, dt, I), rank(R) → 順位4つ, text(R, i) → 成績 }
 *   操作: { x, y: スティック（−1〜1） / a, b: ボタンを押した回数 / hold: a を押しているか / pick: 選んだ番号（−1 はまだ） / lag: 押してから、この計算までの秒 }
 *   R: { rnd, t: 秒, sk: [4羽の腕前 0〜1], ev: 絵に伝える出来事, over }。0番が自分
 */
const Party = (() => {
  const LIST = [], by = {}, WHO = ['きみ', 'ソラ', 'レモン', 'マメ'], CSS = ['#d8432a', '#2f74b5', '#e2a51f', '#3b8f52'], N = [0, 1, 2, 3], TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), none = () => ({ x: 0, y: 0, a: 0, b: 0, hold: false, pick: -1, lag: 0 });
  const gs = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(r() * TAU);
  const places = (v) => v.map((a) => 1 + v.filter((b) => b > a + 1e-9).length);          // 大きいほうが上。同じなら、同じ順位
  const add = (g) => { LIST.push(g); by[g.id] = g; };
  const SKILL = [[0.34, 0.2, 0.08], [0.62, 0.48, 0.34], [0.96, 0.84, 0.7]];              // 相手の腕前（のんびり・ふつう・てごわい）
  const shuffle = (l, r) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  function fresh(g, lv, rnd = Math.random, me = 0.5) { const R = { rnd, t: 0, sk: [me, ...shuffle([...SKILL[lv]], rnd)].map((k) => clamp(k + gs(rnd) * 0.13, 0.03, 1)), ev: [], over: false }; g.make(R); return R; }
  function step(g, R, dt, mine) { if (R.over) return; R.t += dt; g.tick(R, dt, N.map((i) => (i || !mine ? g.ai(R, i, dt) || none() : mine))); }

  /* ───── 1. 旗とり：合図で起きて走り、とびこんで旗をとる ───── */
  add({
    id: 'flag', name: '旗とり', kind: 'skill', L: 24,
    make(R) { R.go = 1.2 + R.rnd() * 1.9; R.first = 0; R.p = N.map(() => ({ x: 0, v: 0, st: 'lie', t: 0, at: 0, foul: 0, n: 0 })); },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i], o = none(); if (p.wait === undefined) { p.wait = R.go + Math.max(0.1, 0.4 - k * 0.2 + gs(R.rnd) * 0.05); p.dv = Math.max(1.2, 3.9 + gs(R.rnd) * (1.05 - k) * 1.5); p.q = 0; }
      if (R.t < p.wait) return o; p.q += dt * (4.4 + k * 4.4) * (0.75 + R.rnd() * 0.5); if (p.q >= 1) { p.q -= 1; o.a = 1; } if (p.st === 'run' && this.L - p.x < p.dv) o.b = 1; return o;
    },
    tick(R, dt, I) {
      if (R.t - dt < R.go && R.t >= R.go) R.ev.push(['go']);
      R.p.forEach((p, i) => {
        const o = I[i]; p.t += dt; if (p.st === 'done') return;
        if (R.t < R.go) { if ((o.a || o.b) && !p.foul) { p.foul = 0.75; R.ev.push(['foul', i]); } return; }
        if (p.st === 'lie') { if (R.t > R.go + p.foul) { p.st = 'up'; p.t = 0; } }
        else if (p.st === 'up') { if (p.t > 0.24) { p.st = 'run'; p.t = 0; } }
        else if (p.st === 'run') { for (let n = 0; n < o.a; n++) { p.v += 2.4 * Math.max(0, 1 - p.v / 11); p.n++; } p.v *= Math.exp(-1.5 * dt); if (o.b && p.v > 1) { p.st = 'dive'; p.t = 0; p.v += 4.4; R.ev.push(['dive', i]); } }
        else if (p.st === 'dive') { if (p.t > 0.42) p.v = Math.max(0, p.v - 46 * dt); if (p.v <= 0) { p.st = 'down'; p.t = 0; R.ev.push(['miss', i]); } }
        else if (p.st === 'down') { p.v = 0; if (p.t > 0.85) { p.st = 'run'; p.t = 0; } }
        p.x += p.v * dt; if (p.x >= this.L) { p.x = this.L; p.dive = p.st === 'dive'; p.st = 'done'; p.t = 0; p.at = R.t - R.go; if (!R.first) { R.first = R.t; R.win = i; R.ev.push(['got', i]); } }
      });
      if ((R.first && R.t > R.first + 1.3) || R.t > R.go + 25) R.over = true;
    },
    rank: (R) => places(R.p.map((p) => (p.at ? 1000 - p.at : p.x))), text: (R, i) => { const p = R.p[i]; return p.at ? `${p.at.toFixed(2)}秒` : `あと${(24 - p.x).toFixed(1)}m`; }, chip: (R, i) => (R.p[i].at ? `${R.p[i].at.toFixed(2)}秒` : `${Math.round(24 - R.p[i].x)}m`),
  });

  /* ───── 2. やさい切り：包丁が上がりきった拍子に押す。早すぎると、つっかえる ───── */
  const VEG = [{ n: 12, w: 0.17, name: 'にんじん' }, { n: 10, w: 0.24, name: 'だいこん' }, { n: 7, w: 0.4, name: 'かぼちゃ' }];
  add({
    id: 'yasai', name: 'やさい切り', kind: 'skill', VEG,
    make(R) { R.first = 0; R.p = N.map(() => ({ k: 0, n: 0, cool: 0, full: 1, swap: 0, sum: 0, at: 0, miss: 0 })); },
    ai(R, i) {
      const p = R.p[i], k = R.sk[i], o = none(); if (p.at || p.swap > 0) return o; if (p.lag === undefined || p.key !== p.sum) { p.key = p.sum; p.lag = R.rnd() < 0.11 * (1 - k) ? -0.08 : Math.max(0.004, 0.2 - k * 0.165 + gs(R.rnd) * 0.03); }
      if (p.cool < -p.lag + (p.lag < 0 ? 0 : 0) || (p.cool <= 0 && p.late > p.lag)) { o.a = 1; if (p.lag < 0) p.lag = 0.06; } return o;
    },
    tick(R, dt, I) {
      R.p.forEach((p, i) => {
        if (p.at) return; if (p.swap > 0) { p.swap -= dt; return; } p.cool -= dt; p.late = p.cool <= 0 ? (p.late || 0) + dt : 0;
        for (let q = 0; q < I[i].a; q++) {
          if (p.cool > 0.03) { p.cool = Math.min(p.cool + 0.2, p.full + 0.25); p.full = Math.max(p.full, p.cool); p.miss++; R.ev.push(['jam', i]); continue; }
          const v = VEG[p.k]; p.n++; p.sum++; p.late = 0; p.cool = p.full = v.w; R.ev.push(['cut', i, p.k, p.n]);
          if (p.n >= v.n) { p.n = 0; p.k++; p.swap = 0.5; if (p.k >= VEG.length) { p.at = R.t; if (!R.first) R.first = R.t; R.ev.push(['done', i]); } else R.ev.push(['next', i, p.k]); break; }
        }
      });
      if ((R.first && R.t > R.first + 1.2) || R.t > 40) R.over = true;
    },
    rank: (R) => places(R.p.map((p) => (p.at ? 1000 - p.at : p.sum))), text: (R, i) => (R.p[i].at ? `${R.p[i].at.toFixed(2)}秒` : `あと${29 - R.p[i].sum}切れ`), chip: (R, i) => (R.p[i].at ? 'できた' : `残${29 - R.p[i].sum}`),
  });

  /* ───── 3. 丸太とび：転がってくる丸太とタルを、とびこえて走る ───── */
  add({
    id: 'maruta', name: '丸太とび', kind: 'skill', L: 84, V: 7.4,
    make(R) { R.first = 0; R.o = []; for (let s = 9; s < this.L - 5;) { const high = R.rnd() < 0.34; R.o.push({ s, h: high ? 1.02 : 0.52, high }); if (!high && R.rnd() < 0.24) { s += 1.15; R.o.push({ s, h: 0.52, high }); } s += 5 + R.rnd() * 3.4; } R.p = N.map(() => ({ x: 0, v: 0, y: 0, vy: 0, i: 0, fall: 0, at: 0, hit: 0, held: false })); },
    ai(R, i) {
      const p = R.p[i], k = R.sk[i], o = none(), n = R.o[p.i]; if (p.at || !n) return o; if (p.key !== p.i) { p.key = p.i; const far = R.o[p.i + 1] && R.o[p.i + 1].s - n.s < 2; p.big = n.high || far; const e = gs(R.rnd) * (0.62 - k * 0.5); p.d = (p.big ? 2.35 : 1.75) + e; if (R.rnd() < 0.12 * (1 - k)) p.big = false; }
      o.hold = p.air ? p.big && p.vy > 0 : false; if (!p.y && p.fall <= 0 && n.s - p.x < p.d * (p.v / this.V)) { o.a = 1; o.hold = true; } p.air = p.y > 0 || o.a > 0; return o;
    },
    tick(R, dt, I) {
      R.p.forEach((p, i) => {
        const o = I[i]; if (p.at) { p.v *= Math.exp(-2.4 * dt); p.x += p.v * dt; p.vy -= 26 * dt; p.y = Math.max(0, p.y + p.vy * dt); return; }
        if (p.fall > 0) p.fall -= dt; else p.v = Math.min(this.V, p.v + 13 * dt);
        if (o.a && p.y <= 0 && p.fall <= 0) { p.vy = 6.3; p.y = 0.001; R.ev.push(['jump', i]); }
        if (p.y > 0) { p.vy -= (o.hold && p.vy > 0 ? 15 : 33) * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; R.ev.push(['land', i]); } }
        p.x += p.v * dt; const n = R.o[p.i];
        if (n) { if (Math.abs(p.x - n.s) < 0.34 && p.y < n.h - 0.1 && p.fall <= 0) { p.fall = 0.5; p.v = 0.9; p.hit++; p.i++; p.y = 0; p.vy = 0; p.x = Math.max(p.x, n.s + 0.36); while (R.o[p.i] && R.o[p.i].s < p.x + 0.9) p.i++; R.ev.push(['hit', i]); } else if (p.x > n.s + 0.34) { p.i++; R.ev.push(['over', i]); } }
        if (p.x >= this.L) { p.at = R.t; if (!R.first) R.first = R.t; R.ev.push(['goal', i]); }
      });
      if (R.p.every((p) => p.at) || (R.p[0].at && R.t > R.p[0].at + 1.6) || R.t > 60) R.over = true;
    },
    rank: (R) => places(R.p.map((p) => (p.at ? 1000 - p.at : p.x - 100))), text: (R, i) => (R.p[i].at ? `${R.p[i].at.toFixed(2)}秒` : `あと${Math.max(1, Math.round(84 - R.p[i].x))}m`), chip: (R, i) => (R.p[i].at ? `${R.p[i].at.toFixed(1)}秒` : `${Math.max(0, Math.round(84 - R.p[i].x))}m`),
  });

  /* ───── 4. ぴったり時計：数字は途中でかくれる ───── */
  add({
    id: 'tokei', name: 'ぴったり時計', kind: 'skill', SEE: 2.6,
    make(R) { R.goal = 5 + Math.floor(R.rnd() * 11) / 2; R.p = N.map(() => ({ at: 0 })); },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (!p.want) p.want = Math.max(1, R.goal + gs(R.rnd) * (0.78 - k * 0.62) + (R.rnd() - 0.5) * 0.1); if (!p.at && R.t >= p.want) { o.a = 1; o.lag = R.t - p.want; } return o; },
    tick(R, dt, I) { R.p.forEach((p, i) => { if (!p.at && I[i].a) { p.at = Math.round((R.t - I[i].lag) * 100) / 100; R.ev.push(['stop', i]); } }); if (R.p.every((p) => p.at) || R.t > R.goal + 5) R.over = true; if (R.t - dt < this.SEE && R.t >= this.SEE) R.ev.push(['hide']); },
    rank: (R) => places(R.p.map((p) => -(p.at ? Math.round(Math.abs(p.at - R.goal) * 100) : 99999))), text: (R, i) => { const p = R.p[i]; if (!p.at) return '止めず'; const d = Math.round((p.at - R.goal) * 100); return `${p.at.toFixed(2)}秒（${d > 0 ? '+' : d < 0 ? '−' : '±'}${(Math.abs(d) / 100).toFixed(2)}）`; }, chip: (R, i) => (R.p[i].at ? '止めた' : '…'),
  });

  /* ───── 5. おもりストップ：頭の上まで引きつけて止める。3回の合計 ───── */
  add({
    id: 'omori', name: 'おもりストップ', kind: 'skill', H: 6, OUT: 250,
    make(R) { R.n = 0; R.ph = 'wait'; R.pt = 0; R.wait = 1 + R.rnd() * 1.5; R.g = 8.5; R.p = N.map(() => ({ gap: this.H, st: 'up', cm: [], sum: 0 })); },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (R.ph !== 'fall' || p.st !== 'up') return o; if (p.key !== R.n) { p.key = R.n; const hit = Math.sqrt((2 * this.H) / R.g); p.want = hit - (0.045 + (1 - k) * 0.11) + gs(R.rnd) * (0.014 + (1 - k) * 0.05); } if (R.pt >= p.want) { o.a = 1; o.lag = R.pt - p.want; } return o; },
    tick(R, dt, I) {
      R.pt += dt;
      if (R.ph === 'wait') { if (R.pt >= R.wait) { R.ph = 'fall'; R.pt = 0; R.ev.push(['fall']); } }
      else if (R.ph === 'fall') {
        const at = (t) => this.H - 0.5 * R.g * t * t;
        R.p.forEach((p, i) => { if (p.st !== 'up') return; const y = at(I[i].a ? Math.max(0, R.pt - Math.min(0.1, I[i].lag)) : R.pt); if (y <= 0) { p.gap = 0; p.st = 'hit'; p.cm.push(this.OUT); p.sum += this.OUT; R.ev.push(['hit', i]); } else { p.gap = y; if (I[i].a) { p.st = 'stop'; const c = Math.max(1, Math.round(y * 100)); p.cm.push(c); p.sum += c; R.ev.push(['stop', i, c]); } } });
        if (R.p.every((p) => p.st !== 'up')) { R.ph = 'show'; R.pt = 0; R.ev.push(['show']); }
      } else if (R.pt > 1.9) { R.n++; if (R.n >= 3) { R.over = true; return; } R.ph = 'wait'; R.pt = 0; R.wait = 0.9 + R.rnd() * 1.7; R.g = [8.5, 13, 19][R.n]; for (const p of R.p) { p.gap = this.H; p.st = 'up'; } R.ev.push(['up', R.n]); }
    },
    rank: (R) => places(R.p.map((p) => -p.sum)), text: (R, i) => `合計${R.p[i].sum}cm`, chip: (R, i) => `${R.p[i].sum}cm`,
  });

  /* ───── 6. 集合写真：8羽がいちばん笑った瞬間に、1回だけ撮る ───── */
  add({
    id: 'shashin', name: '集合写真', kind: 'skill', SEC: 12,
    make(R) {
      const { rnd } = R; R.best = 3.6 + rnd() * 7; R.s = Array.from({ length: 8 }, () => { const l = []; let t = rnd() * 0.8, on = rnd() < 0.5; while (t < 13) { const d = on ? 0.55 + rnd() * 0.75 : 0.4 + rnd() * 0.8; if (on) l.push([t, t + d]); t += d; on = !on; } l.push([R.best - 0.05 - rnd() * 0.3, R.best + 0.42 + rnd() * 0.22]); return l; });
      R.p = N.map(() => ({ at: 0, n: 0 })); R.now = 0;
    },
    smile: (R, j, t = R.t) => R.s[j].some(([a, b]) => t >= a && t < b), count(R, t = R.t) { let n = 0; for (let j = 0; j < 8; j++) if (this.smile(R, j, t)) n++; return n; },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (p.at) return o; if (p.lag === undefined) p.lag = 0.34 - k * 0.2 + R.rnd() * 0.06; const want = (k > 0.6 ? 8 : k > 0.3 ? 7 : 6) - (R.t > 8 ? 1 : 0) - (R.t > 10.6 ? 1 : 0); if (!p.go && R.now >= want && R.t > 0.8 + (1 - k)) p.go = R.t + p.lag; if (p.go && R.t >= p.go) o.a = 1; return o; },
    tick(R, dt, I) { R.now = this.count(R); R.p.forEach((p, i) => { if (!p.at && (I[i].a || R.t >= this.SEC)) { p.at = R.t; p.n = R.now; R.ev.push(['snap', i, p.n]); } }); if (R.p.every((p) => p.at)) { R.end = R.end || R.t; if (R.t > R.end + 0.9) R.over = true; } },
    rank: (R) => places(R.p.map((p) => p.n * 100 - p.at)), text: (R, i) => `${R.p[i].n}羽（${R.p[i].at.toFixed(1)}秒）`, chip: (R, i) => (R.p[i].at ? '撮った' : '…'), sec: (R) => 12 - R.t,
  });

  /* ───── 動きまわる種目の、共通の部品 ───── */
  // 円どうしの、ぶつかり合い。e: はね返り
  function bump(l, r, e, fn) { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (a.out || b.out) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.001; if (d >= r * 2) continue; const nx = dx / d, nz = dz / d, o = (r * 2 - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (v > 0) { const k = (v * (1 + e)) / 2; a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k; if (fn) fn(a, b, v); } } }
  const go = (p, o, dt, acc, drag) => { const m = Math.max(1, Math.hypot(o.x, o.y)); p.vx += (o.x / m) * acc * dt; p.vz += (o.y / m) * acc * dt; const k = Math.exp(-drag * dt); p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.z += p.vz * dt; if (Math.hypot(p.vx, p.vz) > 0.3) p.a = Math.atan2(p.vx, p.vz); };
  const DIR = [[0, 0], ...Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)])];
  // 相手の考え方：13の向きから、点のいちばん高いものを、少し迷いながら選ぶ
  function think(R, p, k, dt, score) { p.th = (p.th || 0) - dt; if (p.th > 0) return { ...none(), ...p.o }; p.th = 0.34 - k * 0.24 + R.rnd() * 0.08; let b = -1e9, d = DIR[0]; for (const q of DIR) { const s = score(q[0], q[1]) + gs(R.rnd) * (1 - k) * 0.55; if (s > b) { b = s; d = q; } } p.o = { x: d[0], y: d[1] }; return { ...none(), ...p.o }; }

  /* ───── 7. 玉ずもう：玉に入ってぶつかり、落ちずに残る。床がだんだん抜ける ───── */
  const HEX = (() => { const l = []; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) if (Math.abs(q + r) <= 3) l.push([1.732 * 1.08 * (q + r / 2), 1.5 * 1.08 * r, Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))]); return l; })();
  add({
    id: 'tama', name: '玉ずもう', kind: 'skill', HEX, S: 1.08, r: 0.82,
    make(R) { R.tiles = HEX.map(([x, z, k]) => ({ x, z, k, st: 0, t: 0 })); R.next = 4.5; R.p = N.map((i) => { const a = [2.36, 0.79, -0.79, -2.36][i]; return { x: Math.cos(a) * 3.4, z: Math.sin(a) * 3.4, vx: 0, vz: 0, a: 0, out: 0, dash: 0, i }; }); },
    on(R, x, z) { let b = null, d = 9; for (const t of R.tiles) { const q = Math.hypot(t.x - x, t.z - z); if (q < d) { d = q; b = t; } } return d < this.S * 1.02 && b.st < 2 ? b : null; },
    // その場所の安全さ：まわりの、残っている床の広さ
    safe(R, x, z) { let s = 0; const c = this.on(R, x, z); if (!c) return -4; if (c.st) s -= 1.7; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const q = this.on(R, x + Math.cos(a) * 1.25, z + Math.sin(a) * 1.25); s += q ? (q.st ? -0.1 : 0.32) : -0.42; } return s; },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i]; if (p.out) return none(); const foe = R.p.filter((q) => q !== p && !q.out); let f = null, fd = 99; for (const q of foe) { const d = Math.hypot(q.x - p.x, q.z - p.z) - (this.safe(R, q.x, q.z) < 0.6 ? 1.2 : 0); if (d < fd) { fd = d; f = q; } }
      const o = think(R, p, k, dt, (dx, dz) => { const x = p.x + p.vx * 0.55 + dx * 1.5, z = p.z + p.vz * 0.55 + dz * 1.5; let s = this.safe(R, x, z) * 1.5 + this.safe(R, p.x + p.vx * 0.3 + dx * 0.6, p.z + p.vz * 0.3 + dz * 0.6); if (f) { const q = Math.hypot(f.x - p.x, f.z - p.z) || 1; s += ((dx * (f.x - p.x) + dz * (f.z - p.z)) / q) * (0.35 + k * 0.7); } return s; });
      if (f && p.dash <= 0 && R.rnd() < dt * (0.5 + k * 2.6)) { const q = Math.hypot(f.x - p.x, f.z - p.z) || 1; if (q < 3 && o.x * (f.x - p.x) + o.y * (f.z - p.z) > q * 0.75 && this.safe(R, p.x + o.x * 2, p.z + o.y * 2) > 0) o.b = 1; } return o;
    },
    tick(R, dt, I) {
      const liv = R.p.filter((p) => !p.out);
      for (const p of liv) { const o = I[p.i]; p.dash -= dt; if (o.b && p.dash <= 0) { const m = Math.hypot(o.x, o.y), a = m > 0.2 ? Math.atan2(o.x, o.y) : p.a; p.vx += Math.sin(a) * 5.4; p.vz += Math.cos(a) * 5.4; p.dash = 1.7; R.ev.push(['dash', p.i]); } go(p, o, dt, 11, 1.25); }
      bump(liv, this.r, 1.15, (a, b, v) => { if (v > 1) R.ev.push(['bump', a.i, b.i, v]); });
      if (R.t > R.next) { R.next = R.t + Math.max(0.75, 1.75 - R.t * 0.018); const l = R.tiles.filter((t) => !t.st), top = Math.max(...l.map((t) => t.k)), c = l.filter((t) => t.k === top || (R.rnd() < 0.3 && t.k > 0)); if (l.length > 2 && c.length) { const t = c[Math.floor(R.rnd() * c.length)]; t.st = 1; t.t = 0; R.ev.push(['warn']); } else if (l.length && R.t > 50) { l[0].st = 1; l[0].t = 0; } }
      for (const t of R.tiles) if (t.st === 1 && (t.t += dt) > 1.5) { t.st = 2; t.t = 0; R.ev.push(['drop']); } else if (t.st === 2) t.t += dt;
      for (const p of liv) if (!this.on(R, p.x, p.z)) { p.out = R.t; R.ev.push(['out', p.i]); }
      const left = R.p.filter((p) => !p.out).length; if (left < 2) { R.end = R.end || R.t; if (R.t > R.end + 0.9) R.over = true; }
    },
    rank: (R) => places(R.p.map((p) => p.out || 999)), text: (R, i) => (R.p[i].out ? `${R.p[i].out.toFixed(1)}秒で落ちた` : '残った'), chip: (R, i) => (R.p[i].out ? '落ちた' : 'いる'),
  });

  /* ───── 8. おにごっこ：つかまると、鬼がふえる ───── */
  const BOX = [[-3.4, -2.2, 0.9, 0.9], [3.4, -2.2, 0.9, 0.9], [-3.4, 2.4, 0.9, 0.9], [3.4, 2.4, 0.9, 0.9], [0, 0.1, 1.2, 0.5]], AX = 7.4, AZ = 5;
  const wall = (p, r) => { p.x = clamp(p.x, -AX + r, AX - r); p.z = clamp(p.z, -AZ + r, AZ - r); for (const [x, z, w, d] of BOX) { const cx = clamp(p.x, x - w, x + w), cz = clamp(p.z, z - d, z + d), dx = p.x - cx, dz = p.z - cz, q = Math.hypot(dx, dz); if (q >= r) continue; if (q > 0.001) { p.x = cx + (dx / q) * r; p.z = cz + (dz / q) * r; } else if (w - Math.abs(p.x - x) < d - Math.abs(p.z - z)) p.x = x + Math.sign(p.x - x || 1) * (w + r); else p.z = z + Math.sign(p.z - z || 1) * (d + r); } };
  const block = (ax, az, bx, bz) => { for (let i = 1; i < 6; i++) { const x = ax + ((bx - ax) * i) / 6, z = az + ((bz - az) * i) / 6; if (BOX.some(([u, v, w, d]) => Math.abs(x - u) < w + 0.25 && Math.abs(z - v) < d + 0.25)) return true; } return false; };
  const shut = (ax, az, bx, bz) => { const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3)); for (let i = 1; i <= n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; if (BOX.some(([u, v, w, d]) => Math.abs(x - u) < w + 0.36 && Math.abs(z - v) < d + 0.36)) return true; } return false; }, CORNER = BOX.flatMap(([x, z, w, d]) => [-1, 1].flatMap((i) => [-1, 1].map((j) => [x + i * (w + 0.58), z + j * (d + 0.58)])));
  add({
    id: 'oni', name: 'おにごっこ', kind: 'skill', BOX, AX, AZ, SEC: 50,
    make(R) { R.p = N.map((i) => ({ x: [-6, 6, -6, 6][i], z: [3.8, 3.8, -4, -4][i], vx: 0, vz: 0, a: 0, oni: 0, stun: 0, i })); R.o = [0, 1].map((i) => ({ x: i ? 0.9 : -0.9, z: -1.4, vx: 0, vz: 0, a: 0, oni: -1, i: 4 + i })); },
    chase(R, p, k, dt) {
      const run = R.p.filter((q) => !q.oni), all = [...R.o, ...R.p.filter((q) => q.oni)]; let f = null, b = 1e9; for (const q of run) { const d = Math.hypot(q.x - p.x, q.z - p.z) + all.filter((e) => e !== p && e.f === q).length * 2.6; if (d < b) { b = d; f = q; } } p.f = f; if (!f) return none();
      p.th = (p.th || 0) - dt; if (p.th > 0) return { ...none(), ...p.o }; p.th = 0.24 - k * 0.14 + R.rnd() * 0.08; const T = Math.min(0.6, b * 0.12), tx = f.x + f.vx * T, tz = f.z + f.vz * T; let gx = tx, gz = tz;
      // まっすぐ行けないときは、箱の角をまわる。いちばん近道になる角へ
      if (shut(p.x, p.z, tx, tz)) { let best = 1e9; for (const [x, z] of CORNER) { if (Math.hypot(x - p.x, z - p.z) < 0.3 || shut(p.x, p.z, x, z)) continue; const q = Math.hypot(x - p.x, z - p.z) + Math.hypot(tx - x, tz - z) + (shut(x, z, tx, tz) ? 2.5 : 0); if (q < best) { best = q; gx = x; gz = z; } } }
      const a = Math.atan2(gz - p.z, gx - p.x) + gs(R.rnd) * (1 - k) * 0.35; p.o = { x: Math.cos(a), y: Math.sin(a) }; return { ...none(), ...p.o };
    },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i]; if (p.oni) return this.chase(R, p, 0.4 + k * 0.4, dt); const E = [...R.o, ...R.p.filter((q) => q.oni)];
      return think(R, p, k, dt, (dx, dz) => { const x = clamp(p.x + dx * 1.7, -AX + 0.5, AX - 0.5), z = clamp(p.z + dz * 1.7, -AZ + 0.5, AZ - 0.5); let s = 0; for (const e of E) { const d = Math.hypot(e.x + e.vx * 0.3 - x, e.z + e.vz * 0.3 - z); s -= 7 / (d * d + 0.35); if (block(e.x, e.z, x, z)) s += 0.5; } if (block(p.x, p.z, x, z)) s -= 2; s -= (Math.max(0, Math.abs(x) - AX + 1.8) + Math.max(0, Math.abs(z) - AZ + 1.8)) * 0.55; return s; });
    },
    tick(R, dt, I) {
      const V = 3.0 + Math.min(2, R.t * 0.055), E = [...R.o, ...R.p.filter((q) => q.oni)];
      for (const p of R.p) { p.stun -= dt; if (p.stun > 0) { p.vx = p.vz = 0; continue; } const v = p.oni ? V : 4.35; go(p, I[p.i], dt, v * 9, 9); wall(p, 0.42); }
      if (R.o.length < 4 && R.t > R.o.length * 15 - 16) { R.o.push({ x: 0, z: -4.4, vx: 0, vz: 0, a: 0, oni: -1, i: 4 + R.o.length }); R.ev.push(['more']); }      // 14秒と29秒に、鬼が1羽ずつふえる
      if (R.t > 1) for (const p of R.o) { go(p, this.chase(R, p, 0.62, dt), dt, V * 9, 9); wall(p, 0.42); }
      bump(E, 0.4, 0); for (const p of R.p) if (!p.oni && R.t > 1) for (const e of E) if (!(e.stun > 0) && Math.hypot(e.x - p.x, e.z - p.z) < 0.86) { p.oni = R.t; p.stun = 1.1; R.ev.push(['catch', p.i]); break; }
      if (R.p.filter((p) => !p.oni).length < 2 || R.t > this.SEC) { R.end = R.end || R.t; if (R.t > R.end + 0.9) R.over = true; }
    },
    rank: (R) => places(R.p.map((p) => p.oni || 999)), text: (R, i) => (R.p[i].oni ? `${R.p[i].oni.toFixed(1)}秒でつかまった` : 'にげきった'), chip: (R, i) => (R.p[i].oni ? '鬼' : 'にげる'),
  });

  /* ───── 9. スポットライト：曲が止まったら、光の中へ。光は、いつも1つ足りない ───── */
  add({
    id: 'spot', name: 'スポットライト', kind: 'skill', AX: 6.6, AZ: 4.6, LR: 1.3,
    make(R) { R.p = N.map((i) => ({ x: [-1.5, 1.5, -1.5, 1.5][i], z: [1.6, 1.6, -1.6, -1.6][i], vx: 0, vz: 0, a: 0, out: 0, i })); R.n = 0; this.round(R); },
    round(R) { const n = R.p.filter((p) => !p.out).length - 1; R.n++; R.ph = 'play'; R.pt = 0; R.len = 3.6 + R.rnd() * 4; R.l = Array.from({ length: n }, (_, i) => ({ x: (R.rnd() - 0.5) * 9, z: (R.rnd() - 0.5) * 6, tx: 0, tz: 0, t: 0, v: 3.6 + R.rnd() * 1.6, who: -1, i })); R.ev.push(['music']); },
    own(R, L) { let b = null, d = this.LR; for (const p of R.p) if (!p.out) { const q = Math.hypot(p.x - L.x, p.z - L.z); if (q < d) { d = q; b = p; } } return b; },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i]; if (p.out) return none(); if (R.ph === 'stop' && !p.saw) { p.saw = R.t; p.th = 0.42 - k * 0.27 + R.rnd() * 0.1; p.o = { x: 0, y: 0 }; } if (R.ph === 'play') p.saw = 0;
      return think(R, p, k, dt, (dx, dz) => { const x = p.x + dx * 0.7, z = p.z + dz * 0.7; let b = -99; for (const L of R.l) { const d = Math.hypot(L.x - x, L.z - z), me = Math.hypot(L.x - p.x, L.z - p.z); let c = 0; for (const q of R.p) if (q !== p && !q.out && Math.hypot(q.x - L.x, q.z - L.z) < me - 0.1) c++; b = Math.max(b, -d - c * (R.ph === 'stop' ? 2.6 : 1.3)); } return b; });
    },
    tick(R, dt, I) {
      R.pt += dt; const liv = R.p.filter((p) => !p.out); for (const p of liv) { go(p, I[p.i], dt, 40, 9); p.x = clamp(p.x, -this.AX, this.AX); p.z = clamp(p.z, -this.AZ, this.AZ); } bump(liv, 0.52, 0.5, (a, b, v) => { if (v > 1.6) R.ev.push(['bump', a.i, b.i, v]); });
      if (R.ph === 'play') { for (const L of R.l) { L.t -= dt; if (L.t <= 0 || Math.hypot(L.tx - L.x, L.tz - L.z) < 0.3) { L.tx = (R.rnd() - 0.5) * 10; L.tz = (R.rnd() - 0.5) * 6.6; L.t = 0.7 + R.rnd() * 1.2; } const d = Math.hypot(L.tx - L.x, L.tz - L.z) || 1; L.x += ((L.tx - L.x) / d) * L.v * dt; L.z += ((L.tz - L.z) / d) * L.v * dt; } for (let i = 0; i < R.l.length; i++) for (let j = i + 1; j < R.l.length; j++) { const a = R.l[i], b = R.l[j], d = Math.hypot(a.x - b.x, a.z - b.z) || 0.01; if (d < 3) { const o = (3 - d) * 0.5 * Math.min(1, dt * 6), nx = (a.x - b.x) / d, nz = (a.z - b.z) / d; a.x += nx * o; a.z += nz * o; b.x -= nx * o; b.z -= nz * o; } } for (const L of R.l) { L.x = clamp(L.x, -5.6, 5.6); L.z = clamp(L.z, -3.7, 3.7); } if (R.pt > R.len) { R.ph = 'stop'; R.pt = 0; R.ev.push(['stop']); } }
      else if (R.ph === 'stop') { if (R.pt > 1.75) { const ok = new Set(); for (const L of R.l) { const p = this.own(R, L); L.who = p ? p.i : -1; if (p) ok.add(p.i); } if (!ok.size) { R.ev.push(['again']); R.ph = 'show'; R.pt = 0; return; } for (const p of liv) if (!ok.has(p.i)) { p.out = R.n; R.ev.push(['out', p.i]); } R.ph = 'show'; R.pt = 0; R.ev.push(['judge']); } }
      else if (R.pt > 1.7) { if (R.p.filter((p) => !p.out).length < 2) R.over = true; else this.round(R); }
    },
    rank: (R) => places(R.p.map((p) => p.out || 99)), text: (R, i) => (R.p[i].out ? `${R.p[i].out}回目で暗がり` : 'さいごまで光の中'), chip: (R, i) => (R.p[i].out ? '暗がり' : 'いる'),
  });

  /* ───── 10. 1・3・5かいだん：ほかの子とちがう数を選べば、その分のぼれる ───── */
  const NUM = [1, 3, 5];
  add({
    id: 'kaidan', name: '1・3・5かいだん', tile: 'かいだん', kind: 'luck', pay: [2.5, 1.1, 0, 0], GOAL: 12, SEC: 7, NUM,
    make(R) { R.p = N.map(() => ({ n: 0, was: 0, pick: -1, ok: false })); R.ph = 'pick'; R.pt = 0; R.r = 1; },
    ai(R, i) {
      const p = R.p[i], o = none(); if (R.ph !== 'pick' || p.pick >= 0) return o; const w = [0.3, 0.35, 0.35], win = (q, v) => q.n + v >= this.GOAL; NUM.forEach((v, k) => { if (win(p, v)) w[k] += 0.3; for (const q of R.p) if (q !== p && win(q, v) && (k === 0 || !win(q, NUM[k - 1]))) w[k] += 0.12; }); let r = R.rnd() * (w[0] + w[1] + w[2]); o.pick = r < w[0] ? 0 : r < w[0] + w[1] ? 1 : 2; return o;
    },
    tick(R, dt, I) {
      R.pt += dt;
      if (R.ph === 'pick') { R.p.forEach((p, i) => { if (p.pick < 0 && I[i].pick >= 0) { p.pick = I[i].pick; if (!i) R.ev.push(['mine']); } }); if (R.pt > this.SEC && R.p[0].pick < 0) { R.p[0].pick = Math.floor(R.rnd() * 3); R.ev.push(['mine']); } if (R.p.every((p) => p.pick >= 0) && R.pt > 0.7) { R.ph = 'drum'; R.pt = 0; R.ev.push(['drum']); } }
      else if (R.ph === 'drum') { if (R.pt > 1.15) { R.ph = 'open'; R.pt = 0; for (const p of R.p) { p.ok = R.p.filter((q) => q.pick === p.pick).length === 1; p.was = p.n; if (p.ok) p.n += NUM[p.pick]; } R.ev.push(['open', R.p.some((p) => p.ok)]); } }
      else if (R.pt > 2.3) { if (R.p.some((p) => p.n >= this.GOAL) || R.r >= 14) R.over = true; else { R.r++; R.ph = 'pick'; R.pt = 0; for (const p of R.p) p.pick = -1; R.ev.push(['next']); } }
    },
    rank: (R) => places(R.p.map((p) => p.n)), text: (R, i) => (R.p[i].n >= 12 ? 'のぼりきった' : `${R.p[i].n}段目`), chip: (R, i) => `${Math.min(12, R.ph === 'open' ? R.p[i].n : R.p[i].n)}段`, sec: (R) => (R.ph === 'pick' && R.p[0].pick < 0 ? 7 - R.pt : 0),
  });

  /* ───── 11. トロッコ：3つのトンネルから選ぶ。はずれは行き止まり ───── */
  add({
    id: 'toro', name: 'トロッコ', kind: 'luck', pay: [2.2, 0.6, 0, 0], SEC: 6,
    make(R) { R.p = N.map((i) => ({ out: 0, pick: -1, i })); R.r = 1; R.ph = 'pick'; R.pt = 0; this.deal(R); },
    deal(R) { const n = R.p.filter((p) => !p.out).length, bad = R.r < 3 && n > 2 ? 1 : 2; const l = shuffle([0, 1, 2], R.rnd); R.bad = l.slice(0, bad); R.bat = R.bad[0]; R.flew = false; },      // 行き止まりの1つから、コウモリが飛び出す（見ていれば、よけられる）
    ai(R, i) { const p = R.p[i], o = none(); if (R.ph !== 'pick' || p.out || p.pick >= 0) return o; if (p.want === undefined || p.key !== R.r) { p.key = R.r; p.want = 0.8 + R.rnd() * 2.6; } if (R.pt > p.want || (R.p[0].pick >= 0 && R.pt > 0.8)) { if (p.sr !== R.r) { p.sr = R.r; p.saw = R.rnd() < 0.42 + R.sk[i] * 0.52; } const c = p.saw ? [0, 1, 2].filter((q) => q !== R.bat) : [0, 1, 2]; o.pick = c[Math.floor(R.rnd() * c.length)]; } return o; },
    tick(R, dt, I) {
      R.pt += dt; const liv = R.p.filter((p) => !p.out); if (R.ph === 'pick' && !R.flew && R.pt > 0.45) { R.flew = true; R.ev.push(['bat', R.bat]); }
      if (R.ph === 'pick') { for (const p of liv) if (p.pick < 0 && (I[p.i].pick >= 0 || R.pt > this.SEC)) { p.pick = I[p.i].pick >= 0 ? I[p.i].pick : Math.floor(R.rnd() * 3); R.ev.push(['pick', p.i]); } if (liv.every((p) => p.pick >= 0) && R.pt > 0.9) { if (liv.every((p) => R.bad.includes(p.pick))) { const w = liv.find((p) => p.pick !== R.bat); if (w) R.bad = [R.bat, [0, 1, 2].find((c) => c !== R.bat && c !== w.pick)]; } R.ph = 'run'; R.pt = 0; R.ev.push(['run']); } }
      else if (R.ph === 'run') { if (R.pt > 2.5) { R.ph = 'show'; R.pt = 0; let n = 0; for (const p of liv) if (R.bad.includes(p.pick)) { p.out = R.r; n++; R.ev.push(['out', p.i]); } R.ev.push(['show', n]); } }
      else if (R.pt > 1.9) { if (R.p.filter((p) => !p.out).length < 2) R.over = true; else { R.r++; for (const p of R.p) p.pick = -1; this.deal(R); R.ph = 'pick'; R.pt = 0; R.ev.push(['next']); } }
    },
    rank: (R) => places(R.p.map((p) => p.out || 99)), text: (R, i) => (R.p[i].out ? `${R.p[i].out}つ目で行き止まり` : 'ぶじに到着'), chip: (R, i) => (R.p[i].out ? 'おわり' : '走行中'), sec: (R) => (R.ph === 'pick' && !R.p[0].out && R.p[0].pick < 0 ? 6 - R.pt : 0),
  });

  /* ───── 12. かくれんぼ：1対3。6か所のうち5か所を探すあいだに、全員見つかるか ───── */
  add({
    id: 'kakure', name: 'かくれんぼ', kind: 'luck', duel: true, SEC: 9, TRY: 5,
    make(R) { R.seek = R.rnd() < 0.5 ? 0 : 1 + Math.floor(R.rnd() * 3); R.at = [-1, -1, -1, -1]; R.seen = []; R.found = [false, false, false, false]; R.ph = 'role'; R.pt = 0; R.pick = -1; },
    ai(R, i) { const o = none(); if (R.ph === 'hide' && !i && R.seek) o.pick = Math.floor(R.rnd() * 6); if (R.ph === 'seek' && i === R.seek && R.pt > (i ? 1.1 : 0.4)) { const l = [0, 1, 2, 3, 4, 5].filter((q) => !R.seen.includes(q)); o.pick = l[Math.floor(R.rnd() * l.length)]; } return o; },
    tick(R, dt, I) {
      R.pt += dt; const hid = N.filter((i) => i !== R.seek);
      if (R.ph === 'role') { if (R.pt > 2.2) { R.ph = 'hide'; R.pt = 0; R.ev.push(['hide']); } }
      else if (R.ph === 'hide') { if (R.seek && R.at[0] < 0 && (I[0].pick >= 0 || R.pt > this.SEC)) { R.at[0] = I[0].pick >= 0 ? I[0].pick : Math.floor(R.rnd() * 6); R.ev.push(['in']); } if (!R.seek || R.at[0] >= 0) { if (R.pt < 0.9) return; const l = shuffle([0, 1, 2, 3, 4, 5].filter((q) => q !== R.at[0]), R.rnd); for (const i of hid) if (R.at[i] < 0) R.at[i] = l.pop(); R.ph = 'close'; R.pt = 0; R.ev.push(['close']); } }
      else if (R.ph === 'close') { if (R.pt > 1.7) { R.ph = 'seek'; R.pt = 0; R.ev.push(['seek']); } }
      else if (R.ph === 'seek') { let q = I[R.seek].pick; if (R.seen.includes(q)) q = -1; if (q < 0 && R.pt > this.SEC) { const l = [0, 1, 2, 3, 4, 5].filter((v) => !R.seen.includes(v)); q = l[Math.floor(R.rnd() * l.length)]; } if (q >= 0) { R.pick = q; R.ph = 'drum'; R.pt = 0; R.ev.push(['drum', q]); } }
      else if (R.ph === 'drum') { if (R.pt > 1.5) { const w = hid.find((i) => R.at[i] === R.pick); R.seen.push(R.pick); if (w !== undefined) R.found[w] = true; R.ph = 'open'; R.pt = 0; R.ev.push(['open', R.pick, w === undefined ? -1 : w]); } }
      else if (R.pt > 1.5) { const left = hid.filter((i) => !R.found[i]).length, n = this.TRY - R.seen.length; if (!left || left > n) { R.win = left ? 'hide' : 'seek'; R.over = true; } else { R.ph = 'seek'; R.pt = 0; R.ev.push(['seek']); } }
    },
    rank: (R) => N.map((i) => ((i === R.seek) === (R.win === 'seek') ? 1 : 2)), text: (R, i) => (i === R.seek ? (R.win === 'seek' ? '全員見つけた' : '見つけきれず') : R.found[i] ? '見つかった' : 'かくれきった'), chip: (R, i) => (i === R.seek ? '鬼' : R.found[i] ? '見つかった' : 'かくれ中'),
    sec: (R) => ((R.ph === 'hide' && R.seek && R.at[0] < 0) || (R.ph === 'seek' && !R.seek) ? 9 - R.pt : 0),
  });

  /* ───── 配当 ───── */
  const LV = ['のんびり', 'ふつう', 'てごわい'], PAY = [[1.5, 0.7, 0, 0], [2.4, 1.1, 0, 0], [4, 1.6, 0.5, 0]], DUEL = [1.85, 0, 0, 0], FIVE = [[1.4, 0.7, 0, 0], [3, 1.2, 0, 0], [5, 2, 0.6, 0]], PTS = [5, 3, 2, 1];
  const pay = (g, lv) => { const p = g.pay ? (Array.isArray(g.pay[0]) ? g.pay[lv] : g.pay) : g.duel ? DUEL : PAY[lv]; return [0, 1, 2, 3].map((i) => p[i] || 0); };
  // 5種目：運の種目は2つまで。1対3は出さない
  function draw(rnd = Math.random) { const l = shuffle(LIST.filter((g) => !g.duel && !g.pair), rnd), o = []; let luck = 0; for (const g of l) { if (o.length >= 5) break; if (g.kind === 'luck' && ++luck > 1) continue; o.push(g.id); } return o; }

  // 画面なしで n 回。me: 自分の腕前 → { 順位の割合, 戻る割合, 平均の秒 }
  function sim(id, lv, me, n = 400, rnd = Math.random) {
    const c = [0, 0, 0, 0]; let back = 0, sec = 0, max = 0;
    for (let k = 0; k < n; k++) { if (id === 'five') { const s = [0, 0, 0, 0]; for (const q of draw(rnd)) { const g = by[q], R = fresh(g, lv, rnd, me); while (!R.over && R.t < 200) { step(g, R, 1 / 40); R.ev.length = 0; } sec += R.t; g.rank(R).forEach((p, i) => { s[i] += PTS[p - 1]; }); } const p = places(s)[0]; c[p - 1]++; back += FIVE[lv][p - 1]; continue; } const g = by[id], R = fresh(g, lv, rnd, me); while (!R.over && R.t < 200) { step(g, R, 1 / 40); R.ev.length = 0; } sec += R.t; max = Math.max(max, R.t); const p = g.rank(R)[0]; c[p - 1]++; back += pay(g, lv)[p - 1]; }
    return { p: c.map((v) => Math.round((v / n) * 100)), back: Math.round((back / n) * 100), sec: Math.round((sec / n) * 10) / 10, max: Math.round(max) };
  }
  return { add, gs, shuffle, N, LIST, by, WHO, CSS, LV, PAY, DUEL, FIVE, PTS, SKILL, pay, draw, places, none, fresh, step, sim, clamp };
})();
