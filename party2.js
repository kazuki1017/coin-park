'use strict';

/*
 * お楽しみ会の、あとから足した13種目のルールと相手の動き、それに「勝ち抜き」。決まりは party.js の頭と同じ。
 * 遊びの形（form）は4つ。
 *   なし : 4羽で順位を争う
 *   'duo'  : 1対1。相手は R.riv。duel（勝ち負けだけ）
 *   'solo' : 1対3。1羽の側は R.one。duel
 *   'pair' : ふたりで力を合わせる。相棒は R.riv。rank は 1〜4 の出来（花まる・二重まる・まる・もうすこし）で、goal がその境目
 * who(R): 名前を出す選手 / can(R): いま選べるか / sel(R): 選んだ番号
 */
(() => {
  const { add, gs, shuffle, N, clamp, places, none } = Party, TAU = Math.PI * 2, rival = (R) => 1 + Math.floor(R.rnd() * 3);
  const duoRank = (R, me, you) => (me >= you ? [1, 2, 2, 2] : [2, 1, 1, 1]);

  /* ───── 13. そりレース：走らせると元気が減る。のぼりで走らせ、くだりで休む ───── */
  add({
    id: 'sori', name: 'そりレース', kind: 'skill', L: 165, V: { flat: [5.8, 9.4], up: [3.6, 7.6], down: [8.8, 10.4] },
    make(R) { R.first = 0; R.seg = []; let s = 12, k = 0; R.seg.push([0, 'flat']); while (s < this.L - 14) { const t = ['up', 'down', 'flat'][k++ % 3]; R.seg.push([s, t]); s += (t === 'flat' ? 13 : 11) + R.rnd() * 9; } R.seg.push([this.L - 10, 'flat']); R.p = N.map(() => ({ x: 0, v: 0, st: 1, dead: 0, at: 0, on: false })); },
    kind2(R, x) { let t = 'flat'; for (const q of R.seg) if (q[0] <= x) t = q[1]; return t; },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i], o = none(); p.th = (p.th || 0) - dt; if (p.th <= 0) { p.th = 0.18 + (1 - k) * 0.5; const t = this.kind2(R, p.x), left = (this.L - p.x) / 9, goal = p.st > left * 0.3; p.want = R.rnd() < (1 - k) * 0.42 ? R.rnd() < 0.5 : goal ? true : t === 'up' ? p.st > 0.08 + (1 - k) * 0.02 : t === 'flat' ? p.st > 0.62 - k * 0.1 : p.st > 0.96; if (p.st < 0.1 * k) p.want = false; } o.hold = !!p.want; return o;
    },
    tick(R, dt, I) {
      R.p.forEach((p, i) => {
        if (p.at) { p.x += p.v * dt; p.v *= Math.exp(-1.2 * dt); return; } const t = this.kind2(R, p.x), v = this.V[t]; p.t = t;
        if (p.dead) { p.st += dt * 0.26; if (p.st > 0.42) { p.dead = 0; R.ev.push(['ok', i]); } } else if (I[i].hold) { p.st -= dt * 0.3; if (p.st <= 0) { p.st = 0; p.dead = 1; R.ev.push(['dead', i]); } } else p.st = Math.min(1, p.st + dt * (t === 'down' ? 0.3 : 0.15));
        p.on = !p.dead && I[i].hold; const w = p.dead ? v[0] * 0.55 : p.on ? v[1] : v[0]; p.v += (w - p.v) * Math.min(1, dt * 3.2); p.x += p.v * dt; if (p.x >= this.L) { p.at = R.t; if (!R.first) R.first = R.t; R.ev.push(['goal', i]); }
      });
      if ((R.first && R.t > R.first + 2.2) || R.t > 60) R.over = true;
    },
    rank: (R) => places(R.p.map((p) => (p.at ? 1000 - p.at : p.x))), text: (R, i) => (R.p[i].at ? `${R.p[i].at.toFixed(2)}秒` : `あと${Math.max(1, Math.ceil(165 - R.p[i].x))}m`), chip: (R, i) => (R.p[i].at ? 'ゴール' : `${Math.max(0, Math.ceil(165 - R.p[i].x))}m`),
  });

  /* ───── 14. ブランコとび：うしろに振れきったところで、こぐ。前に上がるところで、とぶ ───── */
  add({
    id: 'buranko', name: 'ブランコとび', kind: 'skill', W: 3.5, LEN: 2.6, SEC: 12, TRY: 2,
    make(R) { R.r = 0; R.p = N.map(() => ({ best: 0, d: [] })); this.seat(R); },
    seat(R) { R.ph = 'swing'; R.pt = 0; for (const p of R.p) Object.assign(p, { f: -Math.PI / 2, A: 0.34, st: 'on', t: 0, x: 0, y: 0, vx: 0, vy: 0, got: 0, near: 9, push: -9, plan: null }); },
    ang: (p) => p.A * Math.sin(p.f),
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i], o = none(); if (R.ph !== 'swing' || p.st !== 'on') return o; const turn = Math.floor((p.f + Math.PI * 1.5) / TAU); if (p.plan === null || p.turn !== turn) { p.turn = turn; p.plan = gs(R.rnd) * (0.2 - k * 0.165); p.did = false; p.jump = 0.66 + gs(R.rnd) * (0.34 - k * 0.27); }
      const c = turn * TAU - Math.PI / 2, dtm = (p.f - c) / this.W, left = this.SEC - R.pt; if (!p.did && Math.abs(dtm - p.plan) < 0.03 + dt) { o.a = 1; p.did = true; }
      const th = this.ang(p), up = Math.cos(p.f) > 0; if ((p.A > 1.0 + k * 0.1 || left < 2.1) && up && th > Math.min(p.jump, p.A * 0.72)) o.b = 1; return o;
    },
    tick(R, dt, I) {
      R.pt += dt; const g = 9.8;
      R.p.forEach((p, i) => {
        p.t += dt;
        if (p.st === 'on') {
          p.f += this.W * dt; p.A = Math.max(0.3, p.A - dt * 0.012); const n = Math.round((p.f + Math.PI / 2) / TAU), e = (p.f - (n * TAU - Math.PI / 2)) / this.W;
          if (I[i].a && R.ph === 'swing') { const q = Math.abs(e), add2 = p.last === n ? 0 : q < 0.09 ? 0.2 : q < 0.2 ? 0.12 : q < 0.32 ? 0.03 : -0.07; if (p.last !== n || add2 < 0) R.ev.push(['push', i, add2]); p.last = n; p.A = clamp(p.A + add2, 0.3, 1.2); }
          if (I[i].b && R.ph === 'swing') { const th = this.ang(p), v = p.A * this.W * Math.cos(p.f) * this.LEN; p.st = 'fly'; p.t = 0; p.x = Math.sin(th) * this.LEN; p.y = this.LEN * (1 - Math.cos(th)) + 0.5; p.vx = v * Math.cos(th); p.vy = v * Math.sin(th); R.ev.push(['jump', i]); }
        } else if (p.st === 'fly') { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= g * dt; if (p.y <= 0) { p.y = 0; p.st = 'land'; p.t = 0; p.got = Math.max(0, p.x); p.d.push(p.got); p.best = Math.max(p.best, p.got); R.ev.push(['land', i, p.got]); } }
      });
      if (R.ph === 'swing' && (R.pt > this.SEC || R.p.every((p) => p.st !== 'on'))) { R.ph = 'end'; R.pt = 0; for (const p of R.p) if (p.st === 'on') { p.st = 'no'; p.d.push(0); } R.ev.push(['end']); }
      else if (R.ph === 'end' && R.pt > 2.4 && R.p.every((p) => p.st !== 'fly')) { R.r++; if (R.r >= this.TRY) R.over = true; else { this.seat(R); for (const p of R.p) p.last = undefined; R.ev.push(['next']); } }
    },
    rank: (R) => places(R.p.map((p) => Math.round(p.best * 100))), text: (R, i) => (R.p[i].best ? `${R.p[i].best.toFixed(2)}m` : 'とべず'), chip: (R, i) => (R.p[i].best ? `${R.p[i].best.toFixed(1)}m` : '…'), sec: (R) => (R.ph === 'swing' && R.p[0].st === 'on' ? 12 - R.pt : 0),
  });

  /* ───── 15. コップまわし：自分の色の玉が入ったコップを、目で追う ───── */
  add({
    id: 'koppu', name: 'コップまわし', kind: 'skill', SEC: 6, ROUND: 3,
    make(R) { R.r = 0; R.p = N.map(() => ({ n: 0, sec: 0, pick: -1, ok: false })); this.deal(R); },
    deal(R) { R.ph = 'see'; R.pt = 0; R.at = shuffle([0, 1, 2, 3], R.rnd); R.left = 6 + R.r * 3; R.dur = [0.5, 0.37, 0.27][R.r]; R.sw = null; for (const p of R.p) { p.pick = -1; p.ok = false; p.plan = null; } },       // at[選手] = コップの場所
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (R.ph !== 'ask' || p.pick >= 0) return o; if (!p.plan) p.plan = { t: 0.7 + (1 - k) * 1.5 + R.rnd() * 0.8, v: R.rnd() < clamp(0.42 + k * 0.62 - R.r * 0.13, 0.25, 0.98) ? R.at[i] : Math.floor(R.rnd() * 4) }; if (R.pt > p.plan.t) o.pick = p.plan.v; return o; },
    tick(R, dt, I) {
      R.pt += dt;
      if (R.ph === 'see') { if (R.pt > 1.9) { R.ph = 'mix'; R.pt = 0; R.ev.push(['mix']); } }
      else if (R.ph === 'mix') { if (R.pt < 0.5 && !R.sw && R.left === 6 + R.r * 3) return; if (!R.sw) { if (!R.left) { R.ph = 'ask'; R.pt = 0; R.ev.push(['ask']); return; } R.left--; let a, b; do { a = Math.floor(R.rnd() * 4); b = Math.floor(R.rnd() * 4); } while (a === b || (R.was && R.was.has(a) && R.was.has(b))); R.was = new Set([a, b]); R.sw = { a, b, k: 0 }; R.ev.push(['swap']); } R.sw.k += dt / R.dur; if (R.sw.k >= 1) { const { a, b } = R.sw; R.at = R.at.map((v) => (v === a ? b : v === b ? a : v)); R.sw = null; } }
      else if (R.ph === 'ask') { R.p.forEach((p, i) => { if (p.pick < 0 && I[i].pick >= 0 && I[i].pick < 4) { p.pick = I[i].pick; p.sec += R.pt; R.ev.push(['pick', i]); } }); if (R.p.every((p) => p.pick >= 0) || R.pt > this.SEC) { for (const p of R.p) if (p.pick < 0) p.sec += this.SEC; R.ph = 'drum'; R.pt = 0; R.ev.push(['drum']); } }
      else if (R.ph === 'drum') { if (R.pt > 1.2) { R.p.forEach((p, i) => { p.ok = p.pick === R.at[i]; if (p.ok) p.n++; }); R.ph = 'open'; R.pt = 0; R.ev.push(['open', R.p[0].ok]); } }
      else if (R.pt > 2) { R.r++; if (R.r >= this.ROUND) R.over = true; else { this.deal(R); R.ev.push(['next']); } }
    },
    can: (R) => R.ph === 'ask' && R.p[0].pick < 0, sel: (R) => (R.ph === 'ask' || R.ph === 'drum' ? R.p[0].pick : -1),
    rank: (R) => places(R.p.map((p) => p.n * 100 - p.sec)), text: (R, i) => `${R.p[i].n}回当たり（${R.p[i].sec.toFixed(1)}秒）`, chip: (R, i) => `${R.p[i].n}回`, sec: (R) => (R.ph === 'ask' && R.p[0].pick < 0 ? 6 - R.pt : 0),
  });

  /* ───── 16. おぼんはこび：荷物が増えていくお盆を、傾けないように支える ───── */
  add({
    id: 'obon', name: 'おぼんはこび', kind: 'skill', MAX: 0.62, EACH: 3.6,
    make(R) { R.n = 1; R.wind = 0; R.wt = 5; R.p = N.map(() => ({ a: (R.rnd() - 0.5) * 0.06, w: 0, u: 0, out: 0, q: [], e: 0 })); },
    ai(R, i, dt) { const p = R.p[i], k = R.sk[i], o = none(); p.q.push([p.a, p.w]); const lag = Math.round((0.3 - k * 0.17) / Math.max(0.01, dt)); while (p.q.length > lag + 1) p.q.shift(); p.th = (p.th || 0) - dt; if (p.th <= 0) { p.th = 0.35; p.e = gs(R.rnd) * (0.62 - k * 0.42); } const [a, w] = p.q[0]; o.x = clamp(-(a * 3.6 + w * 1.55) + p.e, -1, 1); return o; },
    tick(R, dt, I) {
      if (R.t > R.n * this.EACH && R.n < 9) { R.n++; R.ev.push(['add', R.n]); for (const p of R.p) if (!p.out) p.w += (R.rnd() - 0.5) * 0.35; }
      R.wt -= dt; if (R.wt < 0) { if (R.wind) { R.wind = 0; R.wt = 2.4 + R.rnd() * 2.6; } else { R.wind = (R.rnd() < 0.5 ? -1 : 1) * (0.55 + R.n * 0.13); R.wt = 0.9 + R.rnd() * 0.8; R.ev.push(['wind', R.wind]); } }
      const g = 1.5 + R.n * 0.42; R.p.forEach((p, i) => { if (p.out) return; p.u += (clamp(I[i].x, -1, 1) - p.u) * Math.min(1, dt * 14); p.w += (g * p.a + p.u * 3.7 + R.wind + gs(R.rnd) * 0.16) * dt; p.w *= Math.exp(-0.55 * dt); p.a += p.w * dt; if (Math.abs(p.a) > this.MAX) { p.out = R.t; R.ev.push(['out', i]); } });
      if (R.p.filter((p) => !p.out).length < 2 || R.t > 55) { R.end = (R.end || 0) + dt; if (R.end > 1.3) R.over = true; }
    },
    rank: (R) => places(R.p.map((p) => p.out || 999)), text: (R, i) => (R.p[i].out ? `${R.p[i].out.toFixed(1)}秒` : 'さいごまで'), chip: (R, i) => (R.p[i].out ? '落とした' : `${R.n}こ`),
  });

  /* ───── 17. ぴったり歩き：お題の距離で止まる。目印は10mまで ───── */
  add({
    id: 'aruki', name: 'ぴったり歩き', kind: 'skill', V: 3.1, SEC: 17,
    make(R) { R.goal = 16 + Math.floor(R.rnd() * 22); R.p = N.map(() => ({ x: 0, v: 0, set: false, idle: 0 })); R.ph = 'walk'; R.pt = 0; },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (p.aim === undefined) { p.aim = Math.max(3, R.goal + gs(R.rnd) * (0.35 + (1 - k) * 3.6) * (R.goal / 26)); p.go = 0.1 + R.rnd() * 0.5; } o.hold = R.t > p.go && p.x + p.v * 0.13 < p.aim; if (!o.hold && R.t > p.go && p.v < 0.05) o.b = 1; return o; },
    tick(R, dt, I) {
      R.pt += dt;
      if (R.ph === 'walk') { R.p.forEach((p, i) => { if (p.set) return; p.v += ((I[i].hold ? this.V : 0) - p.v) * Math.min(1, dt * 9); if (p.v < 0.02) p.v = 0; p.x += p.v * dt; if (I[i].b && p.x > 0.5) { p.set = true; p.v = 0; R.ev.push(['set', i]); } }); if (R.p.every((p) => p.set) || R.pt > this.SEC) { for (const p of R.p) { p.set = true; p.v = 0; } R.ph = 'line'; R.pt = 0; R.ev.push(['line']); } }
      else if (R.pt > 3.2) R.over = true;
    },
    rank: (R) => places(R.p.map((p) => -Math.round(Math.abs(p.x - R.goal) * 100))), text: (R, i) => { const d = R.p[i].x - R.goal; return `${R.p[i].x.toFixed(2)}m（${Math.abs(d) < 0.005 ? '±0' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2)}）`; }, chip: (R, i) => (R.p[i].set ? '決めた' : '…'), sec: (R) => (R.ph === 'walk' && !R.p[0].set ? 17 - R.pt : 0),
  });

  /* ───── 25. かみふうせん：落ちてくる紙ふうせんを撃って、浮かせ続ける。低いほど点が高い ───── */
  add({
    id: 'fusen', name: 'かみふうせん', kind: 'skill', SEC: 30, TOP: 4.2,
    make(R) { R.p = N.map(() => ({ n: 0, cool: 0, b: [1, 0, 2].map((o) => ({ o, y: 3.4, v: 0, on: false, t: o * 7 + 0.2, pop: 9 })) })); },
    pts: (y) => (y < 1.0 ? 3 : y < 2.1 ? 2 : 1),
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (p.cool > 0) return o; let best = -1, low = 99; p.b.forEach((b, q) => { if (!b.on || b.v > 0) return; if (b.aim === undefined) b.aim = 0.45 + (1 - k) * 1.0 + Math.abs(gs(R.rnd)) * 0.5 - (R.rnd() < 0.2 * (1 - k) ? 1.6 : 0); if (b.y < b.aim && b.y < low) { low = b.y; best = q; } }); if (best >= 0) o.pick = best; return o; },
    tick(R, dt, I) {
      R.p.forEach((p, i) => {
        p.cool -= dt; p.b.forEach((b, q) => { b.pop += dt; if (!b.on) { b.t -= dt; if (b.t <= 0) { b.on = true; b.y = this.TOP; b.v = 0; b.aim = undefined; R.ev.push(['new', i, q]); } return; } b.v = Math.max(-1.75 - R.t * 0.022, b.v - 4.4 * dt); b.y += b.v * dt; if (b.y > this.TOP) { b.y = this.TOP; b.v = Math.min(0, b.v); } if (b.y <= 0) { b.on = false; b.t = 1.5; b.y = 0; p.n = Math.max(0, p.n - 3); R.ev.push(['drop', i, q]); } });
        const q = I[i].pick; if (q >= 0 && q < 3 && p.cool <= 0) { p.cool = 0.2; const b = p.b[q]; if (b.on) { const s = this.pts(b.y); p.n += s; b.v = 4.3; b.pop = 0; b.aim = undefined; R.ev.push(['hit', i, q, s]); } else R.ev.push(['miss', i, q]); }
      });
      if (R.t > this.SEC) R.over = true;
    },
    can: () => true, sel: () => -1, rank: (R) => places(R.p.map((p) => p.n)), text: (R, i) => `${R.p[i].n}点`, chip: (R, i) => `${R.p[i].n}点`, sec: (R) => Math.max(0.01, 30 - R.t),
  });

  /* ───── 18. 出前レース（1対1）：箱と水たまりをよけて、先に届ける ───── */
  add({
    id: 'demae', name: '出前レース', kind: 'skill', form: 'duo', duel: true, pay: [[1.3], [1.75], [3]], L: 230, X: 2.5, COL: [-2.0, 0, 2.0],
    make(R) { R.riv = rival(R); R.first = 0; R.o = []; for (let s = 22; s < this.L - 10; s += 10.5 + R.rnd() * 5) { const c = shuffle([0, 1, 2], R.rnd), two = R.rnd() < 0.46; R.o.push({ s, c: c[0], k: R.rnd() < 0.4 ? 'mizu' : 'hako' }); if (two) R.o.push({ s, c: c[1], k: R.rnd() < 0.5 ? 'mizu' : 'hako' }); if (R.rnd() < 0.36) R.o.push({ s: s + 0.4, c: c[2], k: 'fast' }); } R.p = N.map((i) => ({ x: i ? 0.9 : -0.9, z: 0, v: 0, i: 0, slip: 0, bo: 0, at: 0, hit: 0 })); },
    ai(R, i) {
      const p = R.p[i], k = R.sk[i], o = none(); if (i && i !== R.riv) return o; const see = 7 + k * 9, next = R.o.filter((q) => q.s > p.z - 0.4 && q.s < p.z + see); if (!next.length) { return o; } const s0 = next[0].s; if (p.key !== s0) { p.key = s0; const row = next.filter((q) => q.s < s0 + 1), bad = row.filter((q) => q.k !== 'fast').map((q) => q.c), fast = row.find((q) => q.k === 'fast'), ok = [0, 1, 2].filter((c) => !bad.includes(c)); p.to = R.rnd() < 0.3 * (1 - k) ? Math.floor(R.rnd() * 3) : fast && R.rnd() < 0.4 + k * 0.6 ? fast.c : ok.sort((a, b) => Math.abs(this.COL[a] - p.x) - Math.abs(this.COL[b] - p.x))[0]; }
      const d = this.COL[p.to] - p.x; o.x = clamp(d * 2.2, -1, 1); return o;
    },
    tick(R, dt, I) {
      for (const i of [0, R.riv]) {
        const p = R.p[i]; p.hit = Math.max(0, p.hit - dt); p.slip = Math.max(0, p.slip - dt); p.bo = Math.max(0, p.bo - dt); const v = p.at ? 0 : p.hit > 0.45 ? 1.5 : p.bo ? 15.2 : p.slip ? 7 : 11.2; p.v += (v - p.v) * Math.min(1, dt * (p.hit > 0.45 ? 14 : p.at ? 2 : 2.7)); p.ux = (p.ux || 0) + (clamp(I[i].x, -1, 1) * (p.slip ? 0.35 : 1) - (p.ux || 0)) * Math.min(1, dt * 11); p.x = clamp(p.x + p.ux * 6.2 * dt, -this.X, this.X); const was = p.z; p.z += p.v * dt;
        if (p.at) continue; for (; p.i < R.o.length && R.o[p.i].s <= p.z; p.i++) { const q = R.o[p.i]; if (q.s < was - 0.01) continue; if (Math.abs(this.COL[q.c] - p.x) < (q.k === 'hako' ? 0.98 : 1.05)) { if (q.k === 'hako') { p.hit = 0.9; p.bo = 0; R.ev.push(['bump', i, p.i]); } else if (q.k === 'mizu') { p.slip = 0.95; p.bo = 0; R.ev.push(['slip', i]); } else { p.bo = 1.15; R.ev.push(['fast', i]); } } }
        if (p.z >= this.L) { p.at = R.t; if (!R.first) { R.first = R.t; } R.ev.push(['goal', i]); }
      }
      { const p = R.p[0], q = R.p[R.riv], d = p.x - q.x; if (Math.abs(p.z - q.z) < 0.9 && Math.abs(d) < 1) { const k = (1 - Math.abs(d)) * Math.min(1, dt * 9) * (d < 0 ? -0.5 : 0.5); p.x = clamp(p.x + k, -this.X, this.X); q.x = clamp(q.x - k, -this.X, this.X); } }      // 並んだら、肩がぶつかる
      if ((R.first && R.t > R.first + 1.5) || R.t > 60) R.over = true;
    },
    who: (R) => [0, R.riv], rank(R) { const f = (p) => (p.at ? 1000 - p.at : p.z); return duoRank(R, f(R.p[0]), f(R.p[R.riv])); }, text: (R, i) => (R.p[i].at ? `${R.p[i].at.toFixed(2)}秒` : `あと${Math.max(1, Math.ceil(230 - R.p[i].z))}m`), chip: (R, i) => (R.p[i].at ? '到着' : `あと${Math.max(0, Math.ceil(230 - R.p[i].z))}m`),
  });

  /* ───── 19. まど射的（1対1）：鬼の面が出たまどを、先に撃つ。おかめは撃たない ───── */
  add({
    id: 'mado', name: 'まど射的', kind: 'skill', form: 'duo', duel: true, pay: [[1.3], [1.75], [3]], WIN: 5, MAX: 11,
    make(R) { R.riv = rival(R); R.r = 0; R.p = N.map(() => ({ n: 0, miss: 0, lock: false })); this.deal(R); },
    deal(R) { R.ph = 'wait'; R.pt = 0; R.dl = 0.8 + R.rnd() * 1.9; const c = shuffle([0, 1, 2, 3, 4, 5], R.rnd); R.oni = c[0]; R.ok = c.slice(1, 1 + (R.r < 2 ? 0 : R.r < 5 ? 1 : 2)); R.fake = R.r > 2 && R.rnd() < 0.24; R.hit = -1; for (const p of R.p) { p.lock = false; p.plan = null; p.shot = -1; } },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if ((i && i !== R.riv) || R.ph !== 'show' || p.lock) return o; if (!p.plan) { const bad = R.ok.length && R.rnd() < 0.16 * (1 - k); p.plan = { t: Math.max(0.34, 1.24 - k * 0.66 + gs(R.rnd) * 0.1 + R.ok.length * 0.05), v: bad ? R.ok[0] : R.fake ? -1 : R.oni }; if (R.fake && R.rnd() > 0.22 * (1 - k)) p.plan.v = -1; else if (R.fake) p.plan.v = R.ok[0] ?? R.oni; } if (p.plan.v >= 0 && R.pt > p.plan.t) o.pick = p.plan.v; return o; },
    tick(R, dt, I) {
      R.pt += dt;
      if (R.ph === 'wait') { for (const i of [0, R.riv]) if (I[i].pick >= 0 && !R.p[i].lock) { R.p[i].lock = true; R.p[i].shot = I[i].pick; R.ev.push(['early', i, I[i].pick]); } if (R.pt > R.dl) { R.ph = 'show'; R.pt = 0; R.ev.push(['show']); } }
      else if (R.ph === 'show') {
        for (const i of shuffle([0, R.riv], R.rnd)) { const p = R.p[i], q = I[i].pick; if (q < 0 || p.lock || R.hit >= 0) continue; p.shot = q; if (q === R.oni && !R.fake) { R.hit = i; p.n++; R.ev.push(['hit', i, q, R.pt]); } else { p.lock = true; const bad = R.ok.includes(q); if (bad) { p.n = Math.max(0, p.n - 1); p.miss++; } R.ev.push([bad ? 'okame' : 'miss', i, q]); } }
        if (R.hit >= 0 || R.pt > (R.fake ? 1.5 : 2.6) || (R.p[0].lock && R.p[R.riv].lock)) { R.ph = 'end'; R.pt = 0; R.ev.push(['end']); }
      } else if (R.pt > 1.25) { R.r++; const a = R.p[0].n, b = R.p[R.riv].n; if (a >= this.WIN || b >= this.WIN || (R.r >= this.MAX && a !== b) || R.r > this.MAX + 6) R.over = true; else { this.deal(R); R.ev.push(['next']); } }
    },
    can: (R) => (R.ph === 'show' || R.ph === 'wait') && !R.p[0].lock, sel: (R) => (R.ph === 'wait' ? -1 : R.p[0].shot),
    who: (R) => [0, R.riv], rank: (R) => duoRank(R, R.p[0].n, R.p[R.riv].n), text: (R, i) => `${R.p[i].n}点`, chip: (R, i) => `${R.p[i].n}点`,
  });

  /* ───── 20. くだものおぼえ（1対1）：箱のなかみを覚えて、聞かれたものを先に選ぶ ───── */
  const FRUIT = ['りんご', 'みかん', 'ぶどう', 'バナナ', 'もも', 'すいか', 'いちご', 'レモン'];
  add({
    id: 'kudamono', name: 'くだものおぼえ', kind: 'skill', form: 'duo', duel: true, pay: [[1.3], [1.75], [3]], FRUIT, ROUND: 5, SEC: 6,
    make(R) { R.riv = rival(R); R.r = 0; R.p = N.map(() => ({ n: 0, lock: false, pick: -1 })); this.deal(R); },
    deal(R) { R.ph = 'see'; R.pt = 0; R.box = shuffle(FRUIT.map((_, i) => i), R.rnd).slice(0, 6); R.see = [3.1, 2.7, 2.3, 1.9, 1.7][Math.min(4, R.r)]; R.sw = null; R.left = R.r < 2 ? 0 : R.r < 4 ? 1 : 2; R.q = Math.floor(R.rnd() * 6); R.got = -1; for (const p of R.p) { p.lock = false; p.pick = -1; p.plan = null; } },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if ((i && i !== R.riv) || R.ph !== 'ask' || p.lock) return o; if (!p.plan) p.plan = { t: Math.max(0.45, 2.15 - k * 1.25 + gs(R.rnd) * 0.22), v: R.rnd() < clamp(0.5 + k * 0.5 - R.r * 0.05, 0.3, 0.97) ? R.q : Math.floor(R.rnd() * 6) }; if (R.pt > p.plan.t) o.pick = p.plan.v; return o; },
    tick(R, dt, I) {
      R.pt += dt;
      if (R.ph === 'see') { if (R.pt > R.see) { R.ph = 'shut'; R.pt = 0; R.ev.push(['shut']); } }
      else if (R.ph === 'shut') { if (R.pt < 0.55) return; if (R.sw) { R.sw.k += dt / 0.62; if (R.sw.k >= 1) { const { a, b } = R.sw; [R.box[a], R.box[b]] = [R.box[b], R.box[a]]; R.q = R.q === a ? b : R.q === b ? a : R.q; R.sw = null; } } else if (R.left) { R.left--; const a = Math.floor(R.rnd() * 6); R.sw = { a, b: a % 3 === 2 ? a - 1 : a + 1, k: 0 }; R.ev.push(['swap']); } else { R.ph = 'ask'; R.pt = 0; R.ev.push(['ask', R.box[R.q]]); } }
      else if (R.ph === 'ask') { for (const i of shuffle([0, R.riv], R.rnd)) { const p = R.p[i], q = I[i].pick; if (q < 0 || p.lock || R.got >= 0) continue; p.pick = q; if (q === R.q) { R.got = i; p.n++; R.ev.push(['hit', i, q]); } else { p.lock = true; R.ev.push(['miss', i, q]); } } if (R.got >= 0 || R.pt > this.SEC || (R.p[0].lock && R.p[R.riv].lock)) { R.ph = 'open'; R.pt = 0; R.ev.push(['open']); } }
      else if (R.pt > 1.9) { R.r++; const a = R.p[0].n, b = R.p[R.riv].n; if ((R.r >= this.ROUND && a !== b) || Math.abs(a - b) > this.ROUND - R.r || R.r > 9) R.over = true; else { this.deal(R); R.ev.push(['next']); } }
    },
    can: (R) => R.ph === 'ask' && !R.p[0].lock && R.got < 0, sel: (R) => (R.ph === 'ask' || R.ph === 'open' ? R.p[0].pick : -1),
    who: (R) => [0, R.riv], rank: (R) => duoRank(R, R.p[0].n, R.p[R.riv].n), text: (R, i) => `${R.p[i].n}問正解`, chip: (R, i) => `${R.p[i].n}問`, sec: (R) => (R.ph === 'ask' && !R.p[0].lock ? 6 - R.pt : 0),
  });

  /* ───── 21. まねっこ体操（1対3）：先生のポーズを、すぐまねる。先生は、寸前で変えてもいい ───── */
  add({
    id: 'maneko', name: 'まねっこ体操', kind: 'skill', form: 'solo', duel: true, pay: [[1.4], [1.8], [2.5]], ROUND: 7, POSE: ['ばんざい', 'しゃがむ', 'ひだり', 'みぎ'],
    make(R) { R.one = R.rnd() < 0.5 ? 0 : rival(R); R.r = 0; R.p = N.map(() => ({ out: 0, pick: -1, n: 0 })); this.deal(R); },
    deal(R) { R.ph = 'count'; R.pt = 0; R.beat = -1; R.T = R.r < 2 ? 0.66 : R.r < 4 ? 0.54 : 0.44; R.lim = R.r < 2 ? 0.8 : R.r < 4 ? 0.68 : 0.58; R.last = -1; for (const p of R.p) { p.pick = -1; p.n = 0; p.plan = null; p.saw = -2; } },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i], o = none(), at = R.ph === 'count' ? R.pt : R.T * 3 + R.pt; if (p.out || (R.ph !== 'count' && R.ph !== 'act')) return o;
      if (i === R.one) { if (R.ph !== 'count') return o; if (!p.plan) { const a = Math.floor(R.rnd() * 4), fe = R.rnd() < 0.35 + k * 0.4, end = R.T * 3 - 0.03 - R.rnd() * (0.5 - k * 0.38); p.plan = fe ? [[R.T * (0.6 + R.rnd() * 0.9), a], [end, (a + 1 + Math.floor(R.rnd() * 3)) % 4]] : [[Math.min(end, R.T * (1.8 + R.rnd() * 1.1)), a]]; } if (p.plan.length && at >= p.plan[0][0]) o.pick = p.plan.shift()[1]; return o; }
      const l = R.p[R.one].pick; if (l !== p.saw) { p.saw = l; if (l >= 0) p.plan = { t: at + Math.max(0.2, 0.86 - k * 0.44 + gs(R.rnd) * 0.085 + (p.n ? 0.05 : 0)), v: R.rnd() < 0.05 * (1 - k) ? (l + 1) % 4 : l }; } if (p.plan && at >= p.plan.t) { o.pick = p.plan.v; p.plan = null; } return o;
    },
    tick(R, dt, I) {
      R.pt += dt; const L = R.p[R.one];
      if (R.ph === 'count' || R.ph === 'act') R.p.forEach((p, i) => { const q = I[i].pick; if (q < 0 || q > 3 || p.out || p.n > 1 || q === p.pick || (i === R.one && R.ph !== 'count')) return; p.pick = q; p.n++; R.ev.push(['pose', i, q]); });
      if (R.ph === 'count') { const b = Math.floor(R.pt / R.T); if (b !== R.beat && b < 3) { R.beat = b; R.ev.push(['beat', b]); } if (R.pt >= R.T * 3) { if (L.pick < 0) { L.pick = Math.floor(R.rnd() * 4); R.ev.push(['pose', R.one, L.pick]); } R.ph = 'act'; R.pt = 0; R.ev.push(['act']); } }
      else if (R.ph === 'act') { if (R.pt >= R.lim) { let n = 0; R.p.forEach((p, i) => { if (i !== R.one && !p.out && p.pick !== L.pick) { p.out = R.r + 1; n++; R.ev.push(['out', i]); } }); R.ph = 'show'; R.pt = 0; R.ev.push(['show', n]); } }
      else if (R.pt > 1.15) { R.r++; const left = R.p.filter((p, i) => i !== R.one && !p.out).length; if (!left || R.r >= this.ROUND) { R.win = left ? 'three' : 'one'; R.over = true; } else { this.deal(R); R.ev.push(['next', R.r]); } }
    },
    can: (R) => (R.ph === 'count' || (R.ph === 'act' && R.one !== 0)) && !R.p[0].out && R.p[0].n < 2, sel: (R) => R.p[0].pick,
    rank: (R) => N.map((i) => ((i === R.one) === (R.win === 'one') ? 1 : 2)), text: (R, i) => (i === R.one ? (R.win === 'one' ? '3羽とも、ひっかけた' : 'ひっかけきれず') : R.p[i].out ? `${R.p[i].out}回目で失敗` : 'さいごまで、まねた'), chip: (R, i) => (i === R.one ? '先生' : R.p[i].out ? '失敗' : 'まねる'),
  });

  /* ───── 22. まきわり（1対3）：飛んでくる丸太を、30秒わり続ける。投げる側は、速さを変えてくずす ───── */
  add({
    id: 'maki', name: 'まきわり', kind: 'skill', form: 'solo', duel: true, pay: [[1.4], [1.8], [2.5]], SEC: 30, HP: 3, FLY: [1.25, 0.72], CUT: 0.19, REST: 0.3,
    make(R) { R.one = R.rnd() < 0.5 ? 0 : rival(R); R.hp = this.HP; R.log = []; R.sw = -9; R.free = 0; R.n = 0; R.id = 0; R.p = N.map((i) => ({ cool: 0.5 + R.rnd() * 1.4, thr: -9, hit: 0 })); },
    ai(R, i, dt) {
      const p = R.p[i], k = R.sk[i], o = none();
      if (i === R.one) { if (R.t < R.free) return o; const next = R.log.filter((l) => !l.done).sort((a, b) => a.at - b.at)[0]; if (!next) return o; if (next.e === undefined) next.e = gs(R.rnd) * (0.155 - k * 0.1) * (next.f ? 1.25 : 1) + 0.07; if (R.t >= next.at - next.e) o.a = 1; return o; }
      if (p.cool > 0) return o; p.th = (p.th || 0) - dt; if (p.th > 0) return o; p.th = 0.25 + R.rnd() * (0.95 - k * 0.6); if (R.rnd() < 0.55) o[R.rnd() < 0.45 ? 'b' : 'a'] = 1; return o;
    },
    tick(R, dt, I) {
      if (R.end) { if (R.t > R.end) R.over = true; return; }
      N.forEach((i) => { const p = R.p[i]; p.cool -= dt; if (i === R.one) { if (I[i].a && R.t >= R.free) { R.sw = R.t; R.free = R.t + this.CUT + this.REST; R.ev.push(['swing', i]); } return; } if (p.cool <= 0 && (I[i].a || I[i].b) && R.t < this.SEC - 0.6) { const f = I[i].b ? 1 : 0; p.cool = f ? 2.3 : 1.7; p.thr = R.t; R.log.push({ id: R.id++, by: i, f, t0: R.t, at: R.t + this.FLY[f], done: 0 }); R.ev.push(['throw', i, f]); } });
      for (const l of R.log) { if (l.done) continue; const on = R.t - R.sw <= this.CUT; if (R.t >= l.at - 0.1 && on) { l.done = 1; l.end = R.t; R.n++; R.free = Math.min(R.free, R.t + 0.12); R.ev.push(['split', l.by]); } else if (R.t >= l.at + 0.05) { l.done = 2; l.end = R.t; R.hp--; R.p[l.by].hit++; R.ev.push(['hit', l.by, R.hp]); if (R.hp <= 0) { R.win = 'three'; R.end = R.t + 1.4; R.ev.push(['down']); } } }
      R.log = R.log.filter((l) => !l.done || R.t < l.end + 1); if (!R.end && R.t >= this.SEC && R.log.every((l) => l.done)) { R.win = 'one'; R.end = R.t + 1.2; R.ev.push(['safe']); }
    },
    rank: (R) => N.map((i) => ((i === R.one) === (R.win === 'one') ? 1 : 2)), text: (R, i) => (i === R.one ? `${R.n}本わった` : `${R.p[i].hit}本あてた`), chip: (R, i) => (i === R.one ? `のこり${R.hp}` : `${R.p[i].hit}本`), sec: (R) => (R.end ? 0 : Math.max(0.01, 30 - R.t)),
  });

  /* ───── 23. おおなわとび（ふたり）：だんだん速くなる縄を、相棒と40秒とび続ける ───── */
  const grade = (v, g) => { const i = g.findIndex((a) => v >= a); return i < 0 ? 4 : i + 1; };
  add({
    id: 'nawa', name: 'おおなわとび', kind: 'skill', form: 'pair', pair: true, SEC: 40, goal: [50, 45, 36], unit: '回', pay: [2, 1.2, 0.6, 0], AIR: 0.46,
    make(R) { R.riv = rival(R); R.f = -0.55; R.per = 1.3; R.n = 0; R.run = 0; R.stop = 0; R.sk[R.riv] = clamp(0.72 + R.rnd() * 0.26, 0, 1); R.p = N.map(() => ({ air: -1, y: 0, trip: 0 })); },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if ((i && i !== R.riv) || R.stop > 0) return o; const left = (1 - (((R.f % 1) + 1) % 1)) * R.per, n = Math.floor(R.f); if (p.key !== n) { p.key = n; p.lead = 0.23 + gs(R.rnd) * (0.11 - k * 0.085); } if (p.air < 0 && left < p.lead && p.done !== n) { p.done = n; o.a = 1; } return o; },
    tick(R, dt, I) {
      for (const i of [0, R.riv]) { const p = R.p[i]; if (p.air >= 0) { p.air += dt; if (p.air > this.AIR) { p.air = -1; } } if (I[i].a && p.air < 0 && R.stop <= 0) { p.air = 0; R.ev.push(['jump', i]); } p.y = p.air < 0 ? 0 : Math.sin((p.air / this.AIR) * Math.PI); }
      if (R.stop > 0) { R.stop -= dt; if (R.stop <= 0) { R.f = -0.55; R.ev.push(['again']); } } else { const was = Math.floor(R.f); R.per = Math.max(0.6, 1.3 - R.run * 0.026); R.f += dt / R.per; if (Math.floor(R.f) > was && R.f >= 0) { const bad = [0, R.riv].filter((i) => R.p[i].y < 0.34); if (bad.length) { R.run = Math.floor(R.run * 0.35); R.stop = 1.35; for (const i of bad) R.ev.push(['trip', i]); } else { R.n++; R.run++; R.ev.push(['ok', R.n, R.run]); } } }
      if (R.t > this.SEC) R.over = true;
    },
    who: (R) => [0, R.riv], val: (R) => R.n, rank(R) { const g = grade(R.n, this.goal); return [g, g, g, g]; }, text: (R) => `${R.n}回`, chip: (R) => `${R.n}回`, sec: (R) => Math.max(0.01, 40 - R.t),
  });

  /* ───── 24. ボートこぎ（ふたり）：相棒のかけ声に合わせて、同時にこぐ ───── */
  add({
    id: 'boat', name: 'ボートこぎ', kind: 'skill', form: 'pair', pair: true, SEC: 32, goal: [185, 160, 130], unit: 'm', pay: [2, 1.2, 0.6, 0],
    make(R) { R.riv = rival(R); R.x = 0; R.v = 0; R.tilt = 0; R.beat = []; let t = 1.6, T = 0.92; while (t < this.SEC + 2) { R.beat.push(t); if (R.beat.length % 6 === 0) T = clamp([0.92, 0.78, 0.66, 0.56][Math.min(3, Math.floor(R.beat.length / 9))] * (0.94 + R.rnd() * 0.14), 0.5, 1); t += T; } R.i = 0; R.near = 0; R.used = {}; R.good = 0; R.p = N.map(() => ({ st: -9 })); },
    ai(R, i) { const p = R.p[i], k = R.sk[i], o = none(); if (i) return o; const j = R.beat.findIndex((b, q) => b > R.t - 0.2 && !R.used[q]); if (j >= 0) { if (p.key !== j) { p.key = j; p.e = gs(R.rnd) * (0.16 - k * 0.12); } if (R.t >= R.beat[j] + p.e) o.a = 1; } return o; },
    tick(R, dt, I) {
      while (R.beat[R.i] <= R.t) { R.p[R.riv].st = R.t; R.ev.push(['row', R.riv, R.i]); R.i++; }
      if (I[0].a) { let j = 0; R.beat.forEach((b, q) => { if (Math.abs(b - R.t) < Math.abs(R.beat[j] - R.t)) j = q; }); const e = R.t - R.beat[j], a = Math.abs(e); R.p[0].st = R.t; if (!R.used[j] && a < 0.21) { R.used[j] = 1; const g = a < 0.075 ? 2 : a < 0.14 ? 1 : 0; R.v += [0.75, 1.55, 2.3][g]; if (g === 2) R.good++; R.ev.push(['sync', g, e]); } else { R.v *= 0.72; R.tilt = (e > 0 ? 1 : -1) * 0.3; R.ev.push(['off']); } }
      for (let q = R.near; q < R.beat.length && R.beat[q] < R.t - 0.21; q++) { R.near = q + 1; if (!R.used[q]) { R.v *= 0.86; R.ev.push(['skip']); } }
      R.v *= Math.exp(-0.42 * dt); R.tilt *= Math.exp(-3 * dt); R.x += R.v * dt; if (R.t > this.SEC) R.over = true;
    },
    who: (R) => [0, R.riv], val: (R) => Math.floor(R.x), rank(R) { const g = grade(R.x, this.goal); return [g, g, g, g]; }, text: (R) => `${Math.floor(R.x)}m`, chip: (R) => `${Math.floor(R.x)}m`, sec: (R) => Math.max(0.01, 32 - R.t),
  });

  /* ───── 勝ち抜き：ハート3つで、8つの関門。2つの札から、挑む種目を選ぶ ───── */
  const ROAD = { N: 8, HP: 3, LV: [0, 0, 0, 1, 1, 1, 2, 2], PAY: [0, 0, 0.2, 0.4, 0.6, 0.9, 1.3, 2, 4] };
  const pass = (g, rank) => (g.duel ? rank[0] === 1 : g.pair ? rank[0] <= 2 : rank[0] <= 2), rule = (g) => (g.duel ? '勝てば通過' : g.pair ? '二重まるで通過' : '2位以内で通過');
  function fork(used, rnd = Math.random) { const l = Party.LIST.filter((g) => g.kind !== 'luck'), f = l.filter((g) => !used.includes(g.id)); return shuffle((f.length >= 2 ? f : l).map((g) => g.id), rnd).slice(0, 2); }
  function road(me, n = 200, rnd = Math.random) { const c = Array(ROAD.N + 1).fill(0); let back = 0; for (let q = 0; q < n; q++) { let hp = ROAD.HP, k = 0; const used = []; while (hp && k < ROAD.N) { const id = fork(used.slice(-14), rnd)[0], g = Party.by[id]; used.push(id); const R = Party.fresh(g, ROAD.LV[k], rnd, me); while (!R.over && R.t < 200) { Party.step(g, R, 1 / 40); R.ev.length = 0; } if (pass(g, g.rank(R))) k++; else hp--; } c[k]++; back += ROAD.PAY[k]; } return { c: c.map((v) => Math.round((v / n) * 100)), back: Math.round((back / n) * 100) }; }
  Object.assign(Party, { ROAD, pass, rule, fork, road, MARK: ['花まる', '二重まる', 'まる', 'もうすこし'], FORM: { four: '4羽で勝負', duo: '1対1', solo: '1対3', pair: 'ふたりで' } });
})();
