'use strict';

/*
 * ヒョーザーンのルール（画面なし）。セガの「100&メダル HYOZAAAN!!」の遊び方（公式サイト・日本語版 Wikipedia）を元にした、クルーン式のゲーム。
 *
 *  1段目：UP 6・OUT（ダイヤ）4・OUT（トーチ）8　→　UP で2段目へ
 *  2段目：UP 1・3倍ホールド 2・2倍ホールド 1・2倍 1・1倍 2・?倍 2・OUT（ダイヤ）1　→　UP で3段目へ
 *         ホールドに入ったボールは残り（最大3球）、3段目の抽選で、あわせて放出される
 *         3段目の抽選を終えたボールは、2段目に戻ってくる（再抽選。また UP なら、もう一度3段目へ）
 *  3段目：ブリザードラッシュ突入 1・3倍 3・2倍 2・?倍 2　（最大4球で抽選）
 *  天井 ：6倍（ラッシュ終了）1・4倍 1・2倍 2・?倍（2〜10倍）2　→　終了以外は継続（継続率 5/6）
 *         10連荘以降は、獲得が2倍。100連荘で打ち止め
 *  ダイヤ：10枚以上ベットしたときの OUT（ダイヤ）で挑戦。8個たまるとボーナス（ベットの4倍。グリーントーチで2倍）
 *  トーチ：1段目の OUT（トーチ）で、イエロー／グリーンを獲得。3つで、
 *         イエロー＝3段目の配当が3倍以上、グリーン＝次のダイヤボーナスが2倍
 *  3段目に、ホールドが1球もなく突入したときは、トーチが全点灯（イエロー・グリーンとも有効）
 *
 *  flow(state, bet) が、1球ぶんの流れ。「どの穴に入るか」が必要なところで `{ ask: 段 }` を返す。
 *    - 画面（物理）：ボールを実際に転がして、入った穴の番号を、次の next(番号) で返す。
 *    - 計測（playBall / sim）：穴の重みで、乱数で決める。
 *  穴の広さ（皿の上の角度）は、重みに比例させてある（layout）。物理で転がすと、広い穴ほど入りやすい。
 */
const HyozanCore = (() => {
  // w＝皿の上の広さ（物理で入りやすさが決まる）／pw＝計測で乱数で選ぶときの重み（既定は w と同じ）
  const cells = (spec) => spec.map(([t, m, label, w = 1, pw = w]) => ({ t, m, label, w, pw }));

  const T1 = cells('U T U T D T U T U D T U T D U T D T'.split(' ').map((c) => (
    c === 'U' ? ['UP', 0, 'UP', 0.62, 0.49] : c === 'T' ? ['TORCH', 0, '🔥'] : ['DIA', 0, '◆'])));
  const T2 = cells([
    ['UP', 0, 'UP'], ['M', 1, '×1'], ['H', 3, '×3'], ['Q', 0, '?'], ['M', 2, '×2'],
    ['H', 3, '×3'], ['M', 1, '×1'], ['Q', 0, '?'], ['H', 2, '×2'], ['DIA', 0, '◆'],
  ]);
  const T3 = cells([
    ['RUSH', 0, '❄'], ['M', 3, '×3'], ['M', 2, '×2'], ['Q', 0, '?'],
    ['M', 3, '×3'], ['M', 2, '×2'], ['Q', 0, '?'], ['M', 3, '×3'],
  ]);
  const T4 = cells([
    ['END', 6, '×6'], ['C', 2, '×2'], ['CQ', 0, '?'], ['C', 4, '×4'], ['CQ', 0, '?'], ['C', 2, '×2'],
  ]);
  const TABLES = { t1: T1, t2: T2, t3: T3, t4: T4 };

  // 穴の広さ：皿を一周する角度（0〜2π）を、重みに比例して分ける。edges[i]〜edges[i+1] が、i 番目の穴
  const layouts = {};
  function layout(key) {
    if (layouts[key]) return layouts[key];
    const cs = TABLES[key], total = cs.reduce((a, c) => a + c.w, 0);
    const edges = [0];
    for (const c of cs) edges.push(edges[edges.length - 1] + (c.w / total) * Math.PI * 2);
    edges[edges.length - 1] = Math.PI * 2;
    return (layouts[key] = edges);
  }
  // 皿の上の角度 u（0〜2π、穴の並びの始まりから）が、何番目の穴か
  function pocketAt(key, u) {
    const e = layout(key);
    let lo = 0, hi = e.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (e[mid] <= u) lo = mid; else hi = mid - 1; }
    return lo;
  }

  // ?倍の配当（重み）
  const Q = [[1, 30], [2, 25], [3, 18], [4, 10], [5, 7], [6, 4], [8, 3], [10, 3]];
  const QC = [[2, 35], [3, 25], [4, 15], [5, 10], [6, 6], [8, 5], [10, 4]];     // 天井の ?倍（2〜10倍）
  const DIA = [[0, 58], [1, 18], [2, 10], [3, 6.5], [4, 4], [8, 3.5]];            // ダイヤ挑戦で当たる個数

  const rng = { f: Math.random };
  const wpick = (pairs) => {
    let r = rng.f() * pairs.reduce((a, p) => a + p[1], 0);
    for (const [v, w] of pairs) { if ((r -= w) < 0) return v; }
    return pairs[0][0];
  };
  const pick = (cs, blocked = []) => {                       // blocked＝ホールドのボールで埋まった穴（そこには、入れない）
    let r = rng.f() * cs.reduce((a, c, i) => a + (blocked.includes(i) ? 0 : c.pw), 0);
    for (let i = 0; i < cs.length; i++) { if (blocked.includes(i)) continue; if ((r -= cs[i].pw) < 0) return i; }
    return cs.findIndex((c, i) => !blocked.includes(i));
  };

  const TORCH_HIT = 2 / 3;      // トーチチャンスのランプ抽選：ペンギンが点灯（アタリ）になる割合

  const HOLD_POCKETS = [2, 5, 8];                            // 2段目の「HOLD」の穴（水色）。1つの穴に、ボールは1つ、埋まる（最大3つ）
  const newState = () => ({ held: 0, slots: [], ty: 0, tg: 0, dia: 0, yellow: false, green: false });

  function* flow(st, bet) {
    const steps = [];
    let pay = 0;
    function* push(wheel, i, p, o = {}) {
      pay += p;
      const s = { wheel, i, pay: p, ...o };
      steps.push(s);
      yield { step: s };
    }

    function* diamond(wheel, i, o = {}) {
      if (bet < 10) { yield* push(wheel, i, 0, { kind: 'out', ...o }); return; }
      const k = wpick(DIA);
      st.dia += k;
      let bonus = 0;
      const full = st.dia >= 8;
      if (full) { bonus = 4 * bet * (st.green ? 2 : 1); st.green = false; st.dia = 0; }
      yield* push(wheel, i, bonus, { kind: 'dia', k, dia: st.dia, full, bonus, ...o });
    }

    function* rush() {
      let round = 0;
      for (;;) {
        const i = yield { ask: 't4', round: round + 1 };
        const c = T4[i];
        round++;
        const m = c.t === 'CQ' ? wpick(QC) : c.m;
        const dbl = round >= 10;
        const end = c.t === 'END' || round >= 100;
        yield* push('t4', i, bet * m * (dbl ? 2 : 1), { kind: 'rush', m, round, dbl, end });
        if (end) return;
      }
    }

    function* tier3(n, noHold, depth) {
      if (noHold) { st.yellow = true; st.green = true; }
      const yellow = st.yellow;
      st.yellow = false;
      let entered = false;
      for (let b = 0; b < n; b++) {
        const i = yield { ask: 't3', ball: b + 1, balls: n };
        const c = T3[i];
        if (c.t === 'RUSH') {
          if (!entered) { entered = true; yield* push('t3', i, 0, { kind: 'enter', ball: b + 1, balls: n }); }
          else yield* push('t3', i, bet * 3, { kind: 'mult', m: 3, ball: b + 1, balls: n });
        } else {
          let m = c.t === 'Q' ? wpick(Q) : c.m;
          if (yellow) m = Math.max(3, m);
          yield* push('t3', i, bet * m, { kind: 'mult', m, yellow, ball: b + 1, balls: n });
        }
      }
      if (entered) yield* rush();
      for (let b = 0; b < n; b++) yield* tier2(true, depth);        // 3段目を終えたボールが、2段目に戻る（再抽選）
    }

    function* tier2(redraw = false, depth = 0) {
      const i = yield { ask: 't2', redraw, blocked: st.slots.slice() };
      const c = T2[i];
      const o = redraw ? { redraw: true } : {};
      if (c.t === 'UP' && depth < 2) {
        const n = 1 + st.slots.length, noHold = st.slots.length === 0;
        st.held = 0; st.slots = [];
        yield* push('t2', i, 0, { kind: 'up', balls: n, noHold, ...o });
        yield* tier3(n, noHold, depth + 1);
      } else if (c.t === 'UP') {
        yield* push('t2', i, 0, { kind: 'mult', m: 0, ...o });          // 再抽選が続きすぎないよう、深さに上限
      } else if (c.t === 'H') {
        const held = !st.slots.includes(i);                  // 埋まっている穴には、入らない（物理でも、そうなる）
        if (held) { st.slots.push(i); st.held = st.slots.length; }
        yield* push('t2', i, bet * c.m, { kind: 'hold', m: c.m, held, heldN: st.slots.length, slots: st.slots.slice(), ...o });
      } else if (c.t === 'DIA') {
        yield* diamond('t2', i, o);
      } else {
        const m = c.t === 'Q' ? wpick(Q) : c.m;
        yield* push('t2', i, bet * m, { kind: 'mult', m, ...o });
      }
    }

    const i = yield { ask: 't1' };
    const c = T1[i];
    if (c.t === 'UP') { yield* push('t1', i, 0, { kind: 'up' }); yield* tier2(false, 0); }
    else if (c.t === 'DIA') yield* diamond('t1', i);
    else {
      const color = rng.f() < 0.5 ? 'y' : 'g';
      const hit = rng.f() < TORCH_HIT;
      let got = false;
      if (hit) {
        if (color === 'y') { st.ty++; if (st.ty >= 3) { st.ty = 0; st.yellow = true; got = true; } }
        else { st.tg++; if (st.tg >= 3) { st.tg = 0; st.green = true; got = true; } }
      }
      yield* push('t1', i, 0, { kind: 'torch', color, hit, got, ty: st.ty, tg: st.tg });
    }
    return { steps, pay };
  }

  // 穴を乱数（重み）で決めて、1球ぶんをまとめて返す（計測用）
  function playBall(st, bet) {
    const g = flow(st, bet);
    let r = g.next();
    while (!r.done) r = g.next(r.value.ask ? pick(TABLES[r.value.ask], r.value.blocked) : undefined);
    return r.value;
  }

  // 画面なしの計測：n球ぶん遊んだときの払い出し率など
  function sim(n, bet = 1) {
    const st = newState();
    let paid = 0, rushes = 0, rounds = 0, maxRound = 0, dia = 0;
    for (let k = 0; k < n; k++) {
      const r = playBall(st, bet);
      paid += r.pay;
      for (const s of r.steps) {
        if (s.kind === 'enter') rushes++;
        if (s.kind === 'rush') { rounds++; if (s.round > maxRound) maxRound = s.round; }
        if (s.kind === 'dia' && s.full) dia++;
      }
    }
    return { n, bet, rtp: +(paid / (n * bet)).toFixed(3), rushes, rushPer1000: +(rushes * 1000 / n).toFixed(1), avgRushRounds: rushes ? +(rounds / rushes).toFixed(2) : 0, maxRound, diaBonus: dia };
  }

  return { TABLES, layout, pocketAt, newState, flow, playBall, sim, rng, pickIndex: (key, blocked) => pick(TABLES[key], blocked), HOLD_POCKETS };
})();
