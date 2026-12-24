'use strict';

/*
 * チンチロ。丼に、サイコロ3つ。親（機械）が先に振り、そのあと、子（自分）が、最大3回まで振る。
 * 役の強さ：ピンゾロ（1・1・1）> アラシ（ゾロ目。大きい数ほど強い）> シゴロ（4・5・6）> 目（2つ同じ数の、残りの1つ）> 目なし > ヒフミ（1・2・3）
 * 役が出たら、振るのをやめる。目なし（役が出ない）なら、最大3回まで振り直す。ヒフミは、出た時点で負け。
 * 払い：子が勝つと、子の役の倍率（目×1・シゴロ×2・アラシ×3・ピンゾロ×5）。負けると、親の役の倍率ぶん払う（ベット×倍率。コインが足りなければ、ある分だけ）。
 *   親がヒフミなら、子の勝ちは最低×2。子がヒフミなら、負けは、ベットの2倍。引き分けは、親の勝ち。
 * 還元率は、約89%（シミュレーションで確認）。
 */
(() => {
  const W = 360, H = 250;
  const CX = 180, CY = 138;                            // 丼の中心
  const RX = 150, RY = 76;                             // 丼の外側
  const IRX = 124, IRY = 56;                           // 丼の内側
  const SZ = 34;                                       // サイコロの大きさ
  const BETS = [10, 50, 100, 500];
  const SLOT_X = [-46, 0, 46];

  const cv = $('#dcCv');
  const ctx = setupCanvas(cv, W, H);
  const el = {
    go: $('#dcGo'), msg: $('#dcMsg'), dealer: $('#dcDealer'), player: $('#dcPlayer'),
    in: $('#dcIn'), won: $('#dcWon'), net: $('#dcNet'), rec: $('#dcRec'), tries: $('#dcTries'),
  };

  let bet = 10;
  let phase = 'idle';                                  // idle / dealer / await / rolling / done
  let dealerRes = null, playerRes = null, tries = 0;
  let shown = [3, 4, 6];                               // いま丼の中にある目
  let anim = null, raf = 0, last = 0;
  let timer = 0;
  const stats = { ins: 0, won: 0, win: 0, lose: 0 };

  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const die = () => 1 + Math.floor(Math.random() * 6);

  function say(text, cls = '') {
    el.msg.textContent = text;
    el.msg.className = 'msg ' + cls;
  }

  /* ───── 役の判定 ───── */
  function evaluate(v) {
    const d = [...v].sort((a, b) => a - b);
    const [a, b, c] = d;
    if (a === b && b === c) return a === 1 ? { key: 'pinzoro', str: 100, mult: 5, name: 'ピンゾロ', final: true } : { key: 'arashi', str: 90 + a, mult: 3, name: `アラシ ${a}`, final: true };
    if (a === 4 && b === 5 && c === 6) return { key: 'shigoro', str: 80, mult: 2, name: 'シゴロ', final: true };
    if (a === 1 && b === 2 && c === 3) return { key: 'hifumi', str: -1, mult: 2, name: 'ヒフミ', final: true };
    if (a === b) return { key: 'me', str: 10 + c, mult: 1, name: `${c}の目`, final: true };
    if (b === c) return { key: 'me', str: 10 + a, mult: 1, name: `${a}の目`, final: true };
    return { key: 'menashi', str: 0, mult: 1, name: '目なし', final: false };
  }

  /* ───── 描画 ───── */
  function drawDie(x, y, s, v, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(-s / 2 + 2, -s / 2 + 3, s, s);
    ctx.fillStyle = '#f4f0e4';
    ctx.strokeStyle = '#a89f8c';
    ctx.lineWidth = 1.5;
    const r = s * 0.16;
    ctx.beginPath();
    ctx.moveTo(-s / 2 + r, -s / 2); ctx.lineTo(s / 2 - r, -s / 2); ctx.quadraticCurveTo(s / 2, -s / 2, s / 2, -s / 2 + r);
    ctx.lineTo(s / 2, s / 2 - r); ctx.quadraticCurveTo(s / 2, s / 2, s / 2 - r, s / 2);
    ctx.lineTo(-s / 2 + r, s / 2); ctx.quadraticCurveTo(-s / 2, s / 2, -s / 2, s / 2 - r);
    ctx.lineTo(-s / 2, -s / 2 + r); ctx.quadraticCurveTo(-s / 2, -s / 2, -s / 2 + r, -s / 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    const p = s * 0.24;
    const G = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
    ctx.fillStyle = v === 1 ? '#c8202a' : '#15120f';
    (G[v] || []).forEach(([gx, gy]) => {
      ctx.beginPath(); ctx.arc(gx * p, gy * p, v === 1 ? s * 0.17 : s * 0.075, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function drawBowl() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#241912';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.035)';                          // 卓の木目
    ctx.lineWidth = 1;
    for (let y = 8; y < H; y += 11) { ctx.beginPath(); ctx.moveTo(0, y + (y * 7) % 5); ctx.lineTo(W, y + ((y * 3) % 7)); ctx.stroke(); }

    ctx.fillStyle = 'rgba(0,0,0,.4)';                                      // 丼の影
    ctx.beginPath(); ctx.ellipse(CX + 4, CY + 10, RX, RY, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8dcc0';                                             // 縁
    ctx.beginPath(); ctx.ellipse(CX, CY, RX, RY, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 40; k++) {                                         // 縁の青い模様
      const a = (k / 40) * Math.PI * 2;
      const x = CX + Math.cos(a) * (RX + IRX) / 2, y = CY + Math.sin(a) * (RY + IRY) / 2;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = k % 2 ? '#2a4f8a' : '#3b6bb3';
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    }
    const g = ctx.createRadialGradient(CX, CY - 10, 10, CX, CY, IRX);
    g.addColorStop(0, '#5a2018'); g.addColorStop(1, '#2a0d09');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(CX, CY, IRX, IRY, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(CX, CY, IRX, IRY, 0, 0, Math.PI * 2); ctx.stroke();
  }

  function draw() {
    if (Dice3D.ok) return;
    drawBowl();
    if (anim) {
      anim.dice.forEach((d) => drawDie(d.x, d.y, SZ, d.face, d.rot));
    } else {
      shown.forEach((v, i) => drawDie(CX + SLOT_X[i], CY + 6 + (i === 1 ? -3 : 2), SZ, v, (i - 1) * 0.12));
    }
  }

  /* ───── 振る（アニメーション） ───── */
  function rollAnim(values, dur, done) {
    if (Dice3D.ok) {                                     // 3Dの座敷：物理計算で転がす
      const a = anim = { values, done };
      const sec = Dice3D.roll(values, phase === 'dealer' ? 'dealer' : 'player', () => { if (anim === a) finishAnim(); });
      a.guard = setTimeout(() => { if (anim === a) { Dice3D.cancel(); finishAnim(); } }, sec * 1000 + 900);
      return;
    }
    anim = {
      t: 0, dur, values, done, settled: false, faceT: 0,
      dice: values.map((v, i) => ({ x: CX + rnd(-50, 50), y: CY + rnd(-20, 20), vx: rnd(-330, 330), vy: rnd(-150, 150), rot: rnd(0, 6.28), vr: rnd(-16, 16), face: die(), fx: CX + SLOT_X[i], fy: CY + 6 + (i === 1 ? -3 : 2) })),
    };
    Sfx.dice(dur * 1000 - 150);
    const a = anim;
    a.guard = setTimeout(() => { if (anim === a) { a.t = a.dur; finishAnim(); } }, dur * 1000 + 700);   // 描画が止まっていても、結果は進める
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function step(dt) {
    const a = anim;
    a.t += dt;
    const k = a.t / a.dur;
    a.faceT -= dt;
    a.dice.forEach((d, i) => {
      if (k < 0.82) {
        d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
        const nx = (d.x - CX) / (IRX - SZ * 0.6), ny = (d.y - CY) / (IRY - SZ * 0.35);
        if (nx * nx + ny * ny > 1) {                                       // 丼の壁に当たって、跳ね返る
          const L = Math.hypot(nx, ny) || 1;
          d.x = CX + (nx / L) * (IRX - SZ * 0.6) * 0.98;
          d.y = CY + (ny / L) * (IRY - SZ * 0.35) * 0.98;
          const dot = (d.vx * nx + d.vy * ny * 2) / (L * L);
          d.vx = (d.vx - 1.6 * dot * nx) * 0.86 + rnd(-30, 30);
          d.vy = (d.vy - 1.6 * dot * ny / 2) * 0.86 + rnd(-20, 20);
          d.vr = -d.vr * rnd(0.7, 1.1);
        }
        const damp = Math.exp(-(k > 0.4 ? 3.2 : 0.9) * dt);
        d.vx *= damp; d.vy *= damp;
        if (a.faceT <= 0) d.face = die();
      } else {                                                             // 止まる：決まった位置と目へ
        const e = Math.min(1, (k - 0.82) / 0.18);
        d.x += (d.fx - d.x) * (0.2 + 0.6 * e);
        d.y += (d.fy - d.y) * (0.2 + 0.6 * e);
        d.rot += (((i - 1) * 0.12) - (d.rot % (Math.PI * 2))) * 0.2;
        d.face = a.values[i];
      }
    });
    if (a.faceT <= 0) a.faceT = 0.07;
    if (k >= 0.8 && !a.settled) { a.settled = true; Sfx.diceSettle(); }
    if (a.t >= a.dur) finishAnim();
  }

  function finishAnim() {
    const a = anim;
    if (!a) return;
    clearTimeout(a.guard);
    shown = a.values.slice();
    anim = null;
    a.done();
  }

  function frame(now) {
    if (!anim) { draw(); return; }
    raf = requestAnimationFrame(frame);
    let dt = Math.min(0.3, Math.max(0.001, (now - last) / 1000));              // 描画が遅い端末でも、実時間どおりに進める（細かく刻んで計算）
    last = now;
    while (dt > 0 && anim) { const h = Math.min(dt, 0.025); step(h); dt -= h; }
    draw();
  }

  /* ───── 進行 ───── */
  function renderRows() {
    el.dealer.textContent = dealerRes ? `${dealerRes.vals.join('　')}　${dealerRes.name}` : '–';
    el.player.textContent = playerRes ? `${playerRes.vals.join('　')}　${playerRes.name}` : '–';
    el.tries.textContent = phase === 'await' || phase === 'rolling' ? `${tries} / 3` : '–';
  }

  function renderStats() {
    const net = stats.won - stats.ins;
    el.in.textContent = fmt(stats.ins);
    el.won.textContent = fmt(stats.won);
    el.net.textContent = (net > 0 ? '+' : '') + fmt(net);
    el.net.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    el.rec.textContent = `${stats.win}勝${stats.lose}敗`;
  }

  function refresh() {
    const open = phase === 'idle' || phase === 'done';
    el.go.disabled = open ? Wallet.get() < bet : phase !== 'await';
    el.go.textContent = open ? `勝負（${fmt(bet)}）` : phase === 'dealer' ? '親が振っています' : phase === 'await' ? `振る（あと${3 - tries}回）` : '振りました';
    $$('.chip[data-dcbet]').forEach((b) => { b.classList.toggle('active', Number(b.dataset.dcbet) === bet); b.disabled = !(phase === 'idle' || phase === 'done'); });
    renderRows();
  }

  function start() {
    if (!(phase === 'idle' || phase === 'done') || Wallet.get() < bet) return;
    if (!Wallet.spend(bet, 'dice')) return;
    SharedJP.bet(bet, 'dice');
    stats.ins += bet;
    renderStats();
    dealerRes = null; playerRes = null; tries = 0;
    phase = 'dealer';
    Dice3D.stake(bet);
    say('親の番');
    try { Progress.event('dicePlay'); Progress.addXp(2); } catch { /* 進行状況が使えなくても遊べる */ }
    refresh();
    dealerRoll(1);
  }

  function dealerRoll(n) {
    const vals = [die(), die(), die()];
    rollAnim(vals, 1.1, () => {
      const r = evaluate(vals);
      dealerRes = { ...r, vals };
      renderRows();
      if (!r.final && n < 3) { say(`親　目なし　${n}回目`); timer = setTimeout(() => dealerRoll(n + 1), 650); return; }
      phase = 'await';
      Dice3D.look('idle');
      say(`親　${dealerRes.name}　子の番`);
      refresh();
    });
  }

  function playerRoll() {
    if (phase !== 'await') return;
    tries++;
    phase = 'rolling'; Thrill.on(tries === 3 ? 2 : 1);
    refresh();
    const vals = [die(), die(), die()];
    rollAnim(vals, 1.1, () => afterPlayerRoll(vals));
  }

  function afterPlayerRoll(vals) {
    Thrill.off();
    const r = evaluate(vals);
    playerRes = { ...r, vals };
    if (r.final || tries >= 3) { resolve(); return; }
    phase = 'await';
    say(`子　目なし　あと${3 - tries}回`);
    refresh();
  }

  function resolve() {
    phase = 'done';
    const p = playerRes, d = dealerRes;
    let net = 0, text = '', cls = '';
    if (p.str > d.str) {
      const m = d.key === 'hifumi' ? Math.max(p.mult, 2) : p.mult;
      net = bet * m;
      Wallet.add(bet + net, 'dice');
      stats.won += bet + net;
      stats.win++;
      text = `子　${p.name}　+${fmt(net)}`;
      cls = 'win';
      if (p.key === 'pinzoro' || p.key === 'arashi') { Sfx.bigWin(); Haptics.buzz([60, 40, 60, 40, 140]); }
      else if (p.key === 'shigoro') { Sfx.win(); Haptics.buzz(30); }
      else { Sfx.line(); }
      try { Progress.event('diceWin'); Progress.event('won', net); Progress.addXp(4 + p.mult * 2); } catch { /* 同上 */ }
      Ranking.hit('dice', net, bet);
      Dice3D.win(m);
    } else {
      const lossMult = p.key === 'hifumi' ? Math.max(2, d.mult) : d.mult;
      const extra = Math.min((lossMult - 1) * bet, Wallet.get());
      if (extra > 0) Wallet.spend(extra, 'dice');
      stats.ins += extra;
      stats.lose++;
      net = -(bet + extra);
      const tie = p.str === d.str;
      text = `${tie ? '引き分けは親の勝ち' : `親　${d.name}`}　−${fmt(-net)}`;
      cls = 'lose';
      Sfx.lose();
      Dice3D.lose();
    }
    say(text, cls);
    renderStats();
    refresh();
    Drama.settle('dice', net > 0 ? bet : -net, net > 0 ? bet + net : 0);
  }

  // タブを離れる・閉じるときは、振っていない分を、すぐ振って、結果を確定する
  function settleNow() {
    if (phase === 'idle' || phase === 'done') return;
    clearTimeout(timer);
    anim = null;
    if (!dealerRes || (!dealerRes.final && phase === 'dealer')) {
      for (let n = 0; n < 3; n++) { const v = [die(), die(), die()]; dealerRes = { ...evaluate(v), vals: v }; if (dealerRes.final) break; }
    }
    if (!playerRes || phase !== 'rolling') {
      while (tries < 3) {
        tries++;
        const v = [die(), die(), die()];
        playerRes = { ...evaluate(v), vals: v };
        if (playerRes.final) break;
      }
    }
    shown = playerRes.vals.slice();
    resolve();
  }

  $$('.chip[data-dcbet]').forEach((b) => b.addEventListener('click', () => { if (phase === 'idle' || phase === 'done') { bet = Number(b.dataset.dcbet); refresh(); } }));
  el.go.addEventListener('click', () => { if (phase === 'await') playerRoll(); else start(); });
  window.addEventListener('keydown', (e) => {
    if (!cv.offsetParent || e.repeat || e.target !== document.body || e.key !== ' ') return;
    e.preventDefault();
    if (phase === 'await') playerRoll(); else start();
  });
  Wallet.onChange(refresh);
  window.addEventListener('pagehide', settleNow);

  if (!BETS.includes(bet)) bet = 10;
  Dice3D.init();
  renderStats();
  refresh();
  draw();

  registerGame('dice', {
    show() { Dice3D.show(); draw(); refresh(); },
    hide() { settleNow(); cancelAnimationFrame(raf); Dice3D.hide(); },
  });
})();
