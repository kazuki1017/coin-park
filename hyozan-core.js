'use strict';

/*
 * ヒョーザーンのルール（画面なし）。セガの「100&メダル HYOZAAAN!!」の遊び方（日本語版 Wikipedia ほか）を元にした、クルーン式のゲーム。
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
 *  playBall(state, bet) が、1球ぶんの結果を、段ごとの「ステップ」の並びで返す（画面はそれを順に見せるだけ）。
 */
const HyozanCore = (() => {
  const cells = (spec) => spec.map(([t, m, label, w = 1]) => ({ t, m, label, w }));

  const T1 = cells('U T U T D T U T U D T U T D U T D T'.split(' ').map((c) => (
    c === 'U' ? ['UP', 0, 'UP', 0.49] : c === 'T' ? ['TORCH', 0, '🔥'] : ['DIA', 0, '◆'])));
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

  // ?倍の配当（重み）
  const Q = [[1, 30], [2, 25], [3, 18], [4, 10], [5, 7], [6, 4], [8, 3], [10, 3]];
  const QC = [[2, 35], [3, 25], [4, 15], [5, 10], [6, 6], [8, 5], [10, 4]];     // 天井の ?倍（2〜10倍）
  const DIA = [[0, 75], [1, 12], [2, 6], [3, 3.5], [4, 2], [8, 1.5]];            // ダイヤ挑戦で当たる個数

  const rng = { f: Math.random };
  const wpick = (pairs) => {
    let r = rng.f() * pairs.reduce((a, p) => a + p[1], 0);
    for (const [v, w] of pairs) { if ((r -= w) < 0) return v; }
    return pairs[0][0];
  };
  const pick = (cs) => {
    let r = rng.f() * cs.reduce((a, c) => a + c.w, 0);
    for (let i = 0; i < cs.length; i++) { if ((r -= cs[i].w) < 0) return i; }
    return 0;
  };

  const newState = () => ({ held: 0, ty: 0, tg: 0, dia: 0, yellow: false, green: false });

  function playBall(st, bet) {
    const steps = [];
    let pay = 0;
    const push = (wheel, i, p, o = {}) => { pay += p; steps.push({ wheel, i, pay: p, ...o }); };

    function diamond(wheel, i, o = {}) {
      if (bet < 10) { push(wheel, i, 0, { kind: 'out', ...o }); return; }
      const k = wpick(DIA);
      st.dia += k;
      let bonus = 0;
      const full = st.dia >= 8;
      if (full) { bonus = 4 * bet * (st.green ? 2 : 1); st.green = false; st.dia = 0; }
      push(wheel, i, bonus, { kind: 'dia', k, dia: st.dia, full, bonus, ...o });
    }

    function rush() {
      let round = 0;
      for (;;) {
        const i = pick(T4), c = T4[i];
        round++;
        const m = c.t === 'CQ' ? wpick(QC) : c.m;
        const dbl = round >= 10;
        const end = c.t === 'END' || round >= 100;
        push('t4', i, bet * m * (dbl ? 2 : 1), { kind: 'rush', m, round, dbl, end });
        if (end) return;
      }
    }

    function tier3(n, noHold, depth) {
      if (noHold) { st.yellow = true; st.green = true; }
      const yellow = st.yellow;
      st.yellow = false;
      let entered = false;
      for (let b = 0; b < n; b++) {
        const i = pick(T3), c = T3[i];
        if (c.t === 'RUSH') {
          if (!entered) { entered = true; push('t3', i, 0, { kind: 'enter', ball: b + 1, balls: n }); }
          else push('t3', i, bet * 3, { kind: 'mult', m: 3, ball: b + 1, balls: n });
        } else {
          let m = c.t === 'Q' ? wpick(Q) : c.m;
          if (yellow) m = Math.max(3, m);
          push('t3', i, bet * m, { kind: 'mult', m, yellow, ball: b + 1, balls: n });
        }
      }
      if (entered) rush();
      for (let b = 0; b < n; b++) tier2(true, depth);        // 3段目を終えたボールが、2段目に戻る（再抽選）
    }

    function tier2(redraw = false, depth = 0) {
      const i = pick(T2), c = T2[i];
      const o = redraw ? { redraw: true } : {};
      if (c.t === 'UP' && depth < 2) {
        const n = 1 + st.held, noHold = st.held === 0;
        st.held = 0;
        push('t2', i, 0, { kind: 'up', balls: n, noHold, ...o });
        tier3(n, noHold, depth + 1);
      } else if (c.t === 'UP') {
        push('t2', i, 0, { kind: 'mult', m: 0, ...o });          // 再抽選が続きすぎないよう、深さに上限
      } else if (c.t === 'H') {
        const held = st.held < 3;
        if (held) st.held++;
        push('t2', i, bet * c.m, { kind: 'hold', m: c.m, held, heldN: st.held, ...o });
      } else if (c.t === 'DIA') {
        diamond('t2', i, o);
      } else {
        const m = c.t === 'Q' ? wpick(Q) : c.m;
        push('t2', i, bet * m, { kind: 'mult', m, ...o });
      }
    }

    const i = pick(T1), c = T1[i];
    if (c.t === 'UP') { push('t1', i, 0, { kind: 'up' }); tier2(false, 0); }
    else if (c.t === 'DIA') diamond('t1', i);
    else {
      const color = rng.f() < 0.5 ? 'y' : 'g';
      let got = false;
      if (color === 'y') { st.ty++; if (st.ty >= 3) { st.ty = 0; st.yellow = true; got = true; } }
      else { st.tg++; if (st.tg >= 3) { st.tg = 0; st.green = true; got = true; } }
      push('t1', i, 0, { kind: 'torch', color, got, ty: st.ty, tg: st.tg });
    }
    return { steps, pay };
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

  return { TABLES, newState, playBall, sim, rng };
})();
