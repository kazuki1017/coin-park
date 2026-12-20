'use strict';

/*
 * 氷山クルーンのボールの物理計算（画面なし）。
 *
 * 皿（クルーン）が回っていて、その上でボールが転がる。皿といっしょに回る座標（皿の座標）で計算する。
 *   ・皿の底は、中心へ向かってゆるく傾いている（ボウル形）。皿が回るので、遠心力とコリオリ力がはたらく。
 *   ・皿の面との摩擦（空気の抵抗＋転がり摩擦）で、ボールはだんだん遅くなる。
 *   ・皿全体が、手前（プレイヤー側）へ下る「坂道」になっている（tilt）。ボールは、皿に運ばれて坂を登り、戻って、手前のみぞを左右に行き来する。
 *   ・外の壁に沿って回り、遅くなると、内側へ寄っていく。内側のふち（中央の穴のふち）でも跳ね返る。
 *   ・穴と穴のしきりがある。勢いがあれば乗り越える（少し減速して、コツンと跳ねる）。勢いが足りなければ跳ね返されて、
 *     その穴の中で止まる。止まった穴が、ボールの入った穴になる。
 * どの穴に入るかは、この計算で決まる（広い穴ほど、入りやすい）。
 */
const HyozanPhys = (() => {
  const TAU = Math.PI * 2;
  const BALL_R = 0.45;
  const OMEGA0 = 0.38;                       // 皿が回る基本の速さ（rad/s）。段ごとに倍率 spd をかける
  const TIER = {
    t1: { R: 15, k: 0.52, spd: 0.7 },
    t2: { R: 11.2, k: 0.5, spd: -0.9 },
    t3: { R: 7.8, k: 0.48, spd: 1.2 },
    t4: { R: 4.8, k: 0.42, spd: -1.7 },
  };
  // ボールが皿に入る場所（皿の外から見た角度）。スロープ・リフターの出口。3D の管も、この位置につなぐ
  const ENTRY = { launch: Math.PI / 2, ramp12: 0.8 * Math.PI + 0.34, ramp23: 0.25 * Math.PI + 0.32 };
  const PB = {
    bowl: 20,        // 中心へ向かう傾き（加速度）
    tilt: 14,         // 皿全体が、手前（プレイヤー側）へ傾いた「坂道」。ボールは、手前の一番低いところへ向かって転がり、左右に行き来する
    drag: 0.8,        // 速さに比例する抵抗
    mu: 3.5,          // 一定の転がり摩擦（減速）
    hopV: 1.8,        // しきりを乗り越えるのに必要な、円周方向の速さ
    hopLoss: 0.84,    // 乗り越えるときに残る速さの割合
    wallRest: 0.15,   // 壁の反発
    winHalf: 0.68,    // 正面のゲートの窓の、半分の幅（rad）。穴に落ちるのは、この窓の中だけ
    guideA: 0,         // 窓の外の壁ぎわで、ボールを窓へ案内する力
    guideV: 5,      // 案内で進む、速さの上限
    winBrake: 0,      // 窓の中の壁ぎわで、ボールが止まりやすくなる強さ
    stopV: 0.9,
    stillT: 0.85,     // 坂の途中で、地面に対して、これだけ止まって見えたら、その下の穴に入る（折り返しの一瞬は、含まない）
    lipP: 0.45,       // 止まりかけたとき、しきりのきわだと、この確率で、となりの穴へこぼれる（あと一歩！のドキドキ）
    lipMax: 2,        // こぼれる回数の上限（1球につき）
    lipV: 2.8,        // こぼれるときの、押し出す速さ
    stopW: 1.0,       // 地面に対する、止まって見える速さ
          // これより遅いと、穴に止まる
    maxT: 20,         // 長くなりすぎたら、その場の穴に止まる
    h: 1 / 240,       // 計算の刻み
  };
  const P = PB;                                             // 外から、調整できるように
  const PT = {                                              // 段ごとの違い：2段目（流氷型）は、坂がきつく、すべりやすい（大きく、長く、揺れる）
    t2: { tilt: 17, mu: 3.0 },
  };

  /**
   * ボールを1つ作る。
   *  key  : 't1'〜't4'（どの皿か）
   *  init : { mode: 'rim' | 'inner', phiWorld, dir, v0, rot0 }
   *         rim   = 外のふちから入る（発射口・スロープ）。phiWorld＝入る場所の角度（皿の外から見た角度）
   *         inner = 中央の穴のふちから入る（再抽選・リフターで上がってきたボール）
   *         dir   = 回る向き（+1 / -1）、v0 = 入るときの速さ（皿の外から見た速さ）、rot0 = その時の皿の回転角
   *  rnd  : 乱数（0〜1）
   */
  function create(key, init, rnd, core) {
    const T = TIER[key];
    const P = Object.assign({}, PB, PT[key] || {});            // 段ごとの、坂のきつさ・すべりやすさ
    const Rw = T.R - BALL_R * 1.1, Ri = T.k * T.R + BALL_R * 1.1;
    const band = Ri + 1.4;                   // 氷のブロックが立っている、内側の壁ぎわの幅
    const omega = OMEGA0 * T.spd * (init.spin || 1);          // 確定UPのとき、皿が速く回る（目当ての穴が、すぐ来る）
    const n = core.TABLES[key].length;
    const ball = {
      key, R: T.R, k: T.k, omega, Rw, Ri, n,
      rot0: init.rot0, x: 0, z: 0, vx: 0, vz: 0, t: 0, done: false, idx: -1, hops: 0, bounced: false, settleP: 0,
      events: [], cx: 0, cz: 0, hopAmp: 0, still: 0, lips: 0, tense: 0,
    };
    let r, phi, vt, vr;
    if (init.mode === 'inner') {
      r = Ri + 0.15; phi = init.phiWorld - init.rot0;
      vt = init.dir * init.v0 - omega * r; vr = 2.5 + rnd() * 2;
    } else {
      r = Rw; phi = init.phiWorld - init.rot0;
      vt = init.dir * init.v0 - omega * r; vr = -0.5;
    }
    ball.x = r * Math.cos(phi); ball.z = r * Math.sin(phi);
    ball.vx = vr * Math.cos(phi) - vt * Math.sin(phi);
    ball.vz = vr * Math.sin(phi) + vt * Math.cos(phi);
    ball.j = core.pocketAt(key, (((phi + Math.PI / 2) % TAU) + TAU) % TAU);

    const blocked = init.blocked || [];                      // ホールドで埋まった穴：そこには入れない（そのまま、次の穴まで）
    function capture() {
      if (blocked.includes(ball.j)) {
        let jj = ball.j;
        for (let k = 1; k < n; k++) { const a = (ball.j + k) % n, b = (ball.j - k + n) % n; if (!blocked.includes(a)) { jj = a; break; } if (!blocked.includes(b)) { jj = b; break; } }
        ball.j = jj;
      }
      ball.done = true;
      ball.idx = ball.j;
      const e = core.layout(key);
      const am = -Math.PI / 2 + (e[ball.j] + e[ball.j + 1]) / 2, rc = key === 't2' && core.TABLES.t2[ball.j].t === 'H' ? T.k * T.R + 0.55 : T.k * T.R - 0.35;      // 壁の穴の奥へ（ホールドの穴は、口に、残る）
      ball.cx = rc * Math.cos(am); ball.cz = rc * Math.sin(am);
      ball.x0 = ball.x; ball.z0 = ball.z;
    }

    function sub(h) {
      const px = ball.x, pz = ball.z;
      const rotW = ball.rot0 + omega * ball.t;                  // 皿の、いまの回転角
      let x = ball.x, z = ball.z, vx = ball.vx, vz = ball.vz;
      const r0 = Math.hypot(x, z) || 1e-6;
      // 加速度：中心へ傾いた底・遠心力・コリオリ力
      let ax = -P.bowl * x / r0 + omega * omega * x + 2 * omega * vz;
      let az = -P.bowl * z / r0 + omega * omega * z - 2 * omega * vx;
      if (P.tilt) { ax += P.tilt * Math.sin(rotW); az += P.tilt * Math.cos(rotW); }       // 手前へ下る坂（世界の+z方向の重力成分を、皿の座標に直す）
      vx += ax * h; vz += az * h;
      // 摩擦（皿の面との相対速度に対して）
      const sp = Math.hypot(vx, vz);
      if (sp > 1e-9) {
        const dec = (P.drag * sp + P.mu) * h;
        if (dec >= sp) { vx = 0; vz = 0; } else { vx -= (vx / sp) * dec; vz -= (vz / sp) * dec; }
      }
      x += vx * h; z += vz * h;
      // 外の壁・内側のふち
      let r = Math.hypot(x, z) || 1e-6;
      if (r > Rw) {
        const ex = x / r, ez = z / r;
        x = ex * Rw; z = ez * Rw;
        const vrad = vx * ex + vz * ez;
        if (vrad > 0) { vx -= (1 + P.wallRest) * vrad * ex; vz -= (1 + P.wallRest) * vrad * ez; }
      } else if (r < Ri) {
        const ex = x / r, ez = z / r;
        x = ex * Ri; z = ez * Ri;
        const vrad = vx * ex + vz * ez;
        if (vrad < 0) { vx -= (1 + P.wallRest) * vrad * ex; vz -= (1 + P.wallRest) * vrad * ez; }
      }
      // しきり：穴が変わるところ
      const phi2 = Math.atan2(z, x);
      const j = core.pocketAt(key, (((phi2 + Math.PI / 2) % TAU) + TAU) % TAU);
      r = Math.hypot(x, z) || 1e-6;
      // 正面のゲートの窓の中か（皿の外から見た角度で）
      const dW = ((((Math.atan2(z, x) + rotW) - Math.PI / 2 + Math.PI) % TAU) + TAU) % TAU - Math.PI;
      const inWin = Math.abs(dW) < P.winHalf;
      if (j !== ball.j && (r > band || !inWin)) {
        ball.j = j;                                           // 壁から離れたところ、窓の外では、しきりも穴もない（自由に回る）
      } else if (j !== ball.j) {
        const tx = -z / r, tz = x / r;
        const vt2 = vx * tx + vz * tz;
        if (Math.abs(vt2) >= P.hopV) {                        // 乗り越える
          vx *= P.hopLoss; vz *= P.hopLoss;
          ball.j = j; ball.hops++;
          const amp = Math.min(1, Math.abs(vt2) / 14);
          ball.events.push({ type: 'hop', amp });
          ball.hopAmp = amp;
        } else {                                              // 跳ね返される
          x = px; z = pz;
          vx -= (1 + 0.35) * vt2 * tx; vz -= (1 + 0.35) * vt2 * tz;
          ball.bounced = true;
        }
      }
      if (!inWin && r <= band + 0.8) {                      // 窓の外の壁ぎわ：ゆるく、窓の方へ案内する
        const sg = dW > 0 ? -1 : 1, tx = -z / r, tz = x / r;
        if ((vx * tx + vz * tz) * sg < P.guideV) { vx += sg * tx * P.guideA * h; vz += sg * tz * P.guideA * h; }
      }
      if (inWin && r <= band + 0.6) { const kb = Math.exp(-P.winBrake * h); vx *= kb; vz *= kb; }     // 窓の中の壁ぎわでは、穴に落ちやすく、ゆっくり止まる
      ball.x = x; ball.z = z; ball.vx = vx; ball.vz = vz;
      // 止まったら、その穴に入る（正面の窓の中だけ）
      const rr = Math.hypot(x, z) || 1e-6;
      const vtan = Math.abs(vx * (-z / rr) + vz * (x / rr));
      if (P.tilt) {                                         // 坂道：皿に運ばれて、地面に対して止まって見えたら、いま下にある穴に落ちる
        const wv = Math.hypot(vx - omega * z, vz + omega * x);
        ball.still = (wv < P.stopW && rr <= band + 0.4 && inWin) ? ball.still + h : 0;
        ball.tense = Math.min(1, ball.still / P.stillT);
        if (ball.still > P.stillT && blocked.includes(ball.j)) ball.still = P.stillT;        // 入れない穴の上では、落ちない（皿に運ばれて、入れる穴が来た、その瞬間に、落ちる）
        if (ball.still > P.stillT) {
          const e = core.layout(key), u = (((Math.atan2(z, x) + Math.PI / 2) % TAU) + TAU) % TAU;
          const fr = (u - e[ball.j]) / (e[ball.j + 1] - e[ball.j]);
          if (ball.lips < P.lipMax && (fr < 0.22 || fr > 0.78) && rnd() < P.lipP) {      // しきりのきわ：となりの穴へ、こぼれる
            const sg = fr > 0.5 ? 1 : -1, tx = -z / rr, tz = x / rr;
            ball.vx += sg * tx * P.lipV; ball.vz += sg * tz * P.lipV;
            ball.lips++; ball.still = 0; ball.tense = 0; ball.events.push({ type: 'lip', amp: 0.8 });
          } else capture();
        }
      } else if (vtan < P.stopV && Math.hypot(vx, vz) < P.stopV * 1.6 && rr <= band + 0.4 && inWin) capture();
    }

    ball.step = (dt) => {
      if (ball.done) { ball.settleP = Math.min(1, ball.settleP + dt / 0.4); return; }
      let left = dt;
      while (left > 1e-9 && !ball.done) {
        const h = Math.min(P.h, left);
        sub(h);
        left -= h; ball.t += h;
        if (ball.t > (blocked.length ? P.maxT * 2.5 : P.maxT) && !ball.done) capture();      // 入れない穴があるときは、入れる穴が来るまで、長く待つ
      }
      ball.hopAmp *= Math.pow(0.02, dt);                      // 跳ねの余韻
    };
    ball.takeEvents = () => { const e = ball.events; ball.events = []; return e; };
    // 描画用：皿の座標での位置（止まったあとは、穴の中心へ寄せる）
    ball.pos = () => {
      if (!ball.done) return [ball.x, ball.z];
      const s = ball.settleP, e = s * s * (3 - 2 * s);
      return [ball.x0 + (ball.cx - ball.x0) * e, ball.z0 + (ball.cz - ball.z0) * e];
    };
    return ball;
  }

  // 画面なしの計測：n 球を、外のふちから入れて、どの穴に入ったかを数える（検証用）
  function sample(key, n, core, rnd = Math.random) {
    const counts = new Array(core.TABLES[key].length).fill(0);
    let total = 0, hops = 0;
    for (let i = 0; i < n; i++) {
      const b = create(key, { mode: 'rim', phiWorld: rnd() * TAU, dir: rnd() < 0.5 ? 1 : -1, v0: 14 + rnd() * 9, rot0: rnd() * TAU }, rnd, core);
      while (!b.done) b.step(1 / 60);
      counts[b.idx]++; total += b.t; hops += b.hops;
    }
    return { counts, meanTime: total / n, meanHops: hops / n };
  }

  return { create, sample, TIER, BALL_R, OMEGA0, P, ENTRY, WIN: { c: Math.PI / 2, half: P.winHalf } };
})();
