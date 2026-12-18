'use strict';

/*
 * 氷山クルーン：セガ「100&メダル HYOZAAAN!!」の遊び方を参考にした、クルーン式のゲーム（非公式・セガとは無関係）。
 * ルールは hyozan-core.js。ここは、ボールの動き・表示・コインの出入りだけ。
 */
const Hyozan = (() => {
  const sec = $('#game-hyozan');
  if (!sec) return null;

  const KEY = 'coinpark.hyozan';
  const CW = 340, CH = 340, CX = 170, CY = 170, RO = 156, RI = 90, TAU = Math.PI * 2;
  const BETS = [1, 5, 10, 30];
  const cv = $('#hyCv');
  const ctx = setupCanvas(cv, CW, CH);
  const goBtn = $('#hyGo'), autoBtn = $('#hyAuto'), fastBtn = $('#hyFast');
  const betBtns = $$('[data-hybet]', sec);
  const msg = $('#hyMsg');
  const bigEl = $('#hyBig'), bigT = $('#hyBigT'), bigS = $('#hyBigS');
  const prog = (ev, n = 1) => { try { Progress.event(ev, n); } catch { /* 進行状況が使えなくても遊べる */ } };
  const xp = (n) => { try { Progress.addXp(n); } catch { /* 同上 */ } };

  const saved = store.get(KEY, {});
  let st = HyozanCore.newState();
  if (saved.st && typeof saved.st === 'object') {
    st.held = Math.min(3, Math.max(0, saved.st.held | 0));
    st.ty = Math.min(2, Math.max(0, saved.st.ty | 0));
    st.tg = Math.min(2, Math.max(0, saved.st.tg | 0));
    st.dia = Math.min(7, Math.max(0, saved.st.dia | 0));
    st.yellow = !!saved.st.yellow; st.green = !!saved.st.green;
  }
  let bet = BETS.includes(saved.bet) ? saved.bet : 1;
  let stats = { ins: +(saved.stats && saved.stats.ins) || 0, won: +(saved.stats && saved.stats.won) || 0, balls: +(saved.stats && saved.stats.balls) || 0, rushes: +(saved.stats && saved.stats.rushes) || 0, best: +(saved.stats && saved.stats.best) || 0 };
  let fast = !!saved.fast;
  let auto = false;

  // 表示用（アニメーションの進みに合わせて動く）
  let view = { held: st.held, ty: st.ty, tg: st.tg, dia: st.dia };
  let queue = [], anim = null, playing = false, curKey = 't1', wheelRot = 0, hi = -1, tickT = 0, last = 0, raf = 0, running = false;
  let rushTotal = 0, autoTimer = 0, bigTimer = 0;
  let center = ['氷山クルーン', ''];

  const save = () => store.set(KEY, { st, bet, stats, fast });

  /* ───── 描画 ───── */
  const COLORS = { UP: ['#f5c242', '#2a1d00'], DIA: ['#2fb7e8', '#02222e'], TORCH: ['#ff8a3d', '#2e1200'], RUSH: ['#ff4d6d', '#fff'], END: ['#8a1c3a', '#fff'], Q: ['#e24fb2', '#fff'], CQ: ['#e24fb2', '#fff'] };
  function cellStyle(c) {
    if (COLORS[c.t]) return COLORS[c.t];
    if (c.t === 'H') return ['#19b5a5', '#00201d'];
    if (c.m >= 4) return ['#4d86ff', '#fff'];
    if (c.m === 3) return ['#9b6bff', '#fff'];
    if (c.m === 2) return ['#3ddc97', '#032a1a'];
    return ['#6b7c98', '#fff'];
  }

  function drawWheel(now) {
    const cells = HyozanCore.TABLES[curKey], n = cells.length, seg = TAU / n;
    ctx.clearRect(0, 0, CW, CH);
    const bg = ctx.createRadialGradient(CX, CY, 20, CX, CY, 190);
    bg.addColorStop(0, '#1b4a7c'); bg.addColorStop(1, '#071427');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CW, CH);
    // 雪の粒
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 26; i++) {
      const x = (i * 97 + now * 0.01 * (1 + (i % 3))) % CW, y = (i * 53 + now * 0.03 * (1 + (i % 4))) % CH;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    // 外枠
    ctx.beginPath(); ctx.arc(CX, CY, RO + 7, 0, TAU);
    ctx.fillStyle = '#cfe9ff'; ctx.fill();
    ctx.beginPath(); ctx.arc(CX, CY, RO + 2, 0, TAU);
    ctx.fillStyle = '#0a1a33'; ctx.fill();

    for (let i = 0; i < n; i++) {
      const c = cells[i], a0 = wheelRot + i * seg - Math.PI / 2, a1 = a0 + seg;
      const [fill, ink] = cellStyle(c);
      ctx.beginPath();
      ctx.arc(CX, CY, RO, a0, a1);
      ctx.arc(CX, CY, RI, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.globalAlpha = i === hi ? 1 : 0.88;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#0a1a33'; ctx.lineWidth = 2; ctx.stroke();
      if (i === hi) {
        ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(now / 90)})`;
        ctx.fill();
      }
      const am = a0 + seg / 2, rm = (RO + RI) / 2;
      ctx.save();
      ctx.translate(CX + rm * Math.cos(am), CY + rm * Math.sin(am));
      ctx.fillStyle = ink;
      ctx.font = `800 ${n > 12 ? 12 : 17}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.label, 0, 0);
      if (c.t === 'H') { ctx.beginPath(); ctx.arc(0, 15, 3, 0, TAU); ctx.fill(); }   // ホールドの印
      ctx.restore();
    }
    // 中央
    ctx.beginPath(); ctx.arc(CX, CY, RI - 8, 0, TAU);
    ctx.fillStyle = '#0b2447'; ctx.fill();
    ctx.strokeStyle = '#7fd0ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8f6ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(center[0], CX, CY - 14, RI * 1.6);
    ctx.fillStyle = center[1] ? '#ffd45e' : '#9fb7d3';
    ctx.font = `900 ${center[1] ? 26 : 12}px system-ui, sans-serif`;
    ctx.fillText(center[1] || `BET ${bet}`, CX, CY + 16, RI * 1.6);

    if (anim) drawBall(cells, n);
  }

  function drawBall(cells, n) {
    const s = anim.step;
    const phiT = (s.i + 0.5) * TAU / n - Math.PI / 2;
    const e = Math.min(1, anim.t / anim.spinT);
    const phi = phiT + anim.dir * TAU * anim.K * Math.pow(1 - e, 2.4);
    const rp = (RO + RI) / 2;
    let r = RO - 12;
    if (e > 0.45) { const k = Math.min(1, (e - 0.45) / 0.4); r = RO - 12 + (rp - (RO - 12)) * (k * k * (3 - 2 * k)); }
    if (e > 0.8) r += 5 * Math.abs(Math.sin((e - 0.8) * Math.PI * 9)) * (1 - e) / 0.2;
    const a = wheelRot + phi;
    const x = CX + r * Math.cos(a), y = CY + r * Math.sin(a);
    const g = ctx.createRadialGradient(x - 2.5, y - 3, 1, x, y, 9);
    g.addColorStop(0, '#fff'); g.addColorStop(1, '#9cb4d6');
    ctx.beginPath(); ctx.arc(x, y, 8.5, 0, TAU);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  }

  /* ───── 表示の更新 ───── */
  const dots = (n, max, on = '●', off = '○') => on.repeat(Math.min(n, max)) + off.repeat(Math.max(0, max - n));
  function renderStatus() {
    $('#hyHeld').textContent = dots(view.held, 3);
    $('#hyTy').textContent = dots(view.ty, 3) + (st.yellow ? ' ✓' : '');
    $('#hyTg').textContent = dots(view.tg, 3) + (st.green ? ' ✓' : '');
    $('#hyDia').textContent = view.dia;
    $$('#hyTiers [data-t]').forEach((el) => el.classList.toggle('on', el.dataset.t === curKey));
    goBtn.textContent = `ボールを発射（${bet}）`;
    goBtn.disabled = playing;
    betBtns.forEach((b) => { const on = +b.dataset.hybet === bet; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); b.disabled = playing; });
    autoBtn.setAttribute('aria-pressed', String(auto));
    autoBtn.classList.toggle('active', auto);
    fastBtn.setAttribute('aria-pressed', String(fast));
    fastBtn.classList.toggle('active', fast);
    $('#hyIn').textContent = stats.ins.toLocaleString('ja-JP');
    $('#hyWon').textContent = stats.won.toLocaleString('ja-JP');
    const net = stats.won - stats.ins;
    const netEl = $('#hyNet');
    netEl.textContent = (net > 0 ? '+' : '') + net.toLocaleString('ja-JP');
    netEl.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    $('#hyRush').textContent = stats.rushes;
    $('#hyBest').textContent = stats.best;
  }

  function say(t) { msg.textContent = t; }

  function big(title, sub) {
    bigT.textContent = title; bigS.textContent = sub;
    bigEl.hidden = false;
    bigEl.classList.remove('show');
    void bigEl.offsetWidth;
    bigEl.classList.add('show');
    clearTimeout(bigTimer);
    bigTimer = setTimeout(() => { bigEl.hidden = true; }, 2200);
  }

  /* ───── 1つのステップ（1つの穴に入るまで）の進行 ───── */
  function startStep(step) {
    curKey = step.wheel;
    hi = -1;
    const isRush = step.wheel === 't4';
    anim = {
      step, t: 0, applied: false, dir: Math.random() < 0.5 ? 1 : -1, K: 2 + Math.random() * 1.5,
      spinT: fast ? 0.7 : isRush ? 1.7 : 2.4, holdT: fast ? 0.3 : isRush ? 0.6 : 1.1,
    };
    center = [step.wheel === 't4' ? '天井 ブリザードラッシュ' : `${{ t1: '1', t2: '2', t3: '3' }[step.wheel]}段目`, ''];
    renderStatus();
  }

  function applyStep(s) {
    hi = s.i;
    const label = HyozanCore.TABLES[s.wheel][s.i].label;
    let line = '';
    let head = label;
    if (s.pay > 0) {
      Wallet.add(s.pay);
      stats.won += s.pay;
      prog('won', s.pay); prog('payout', s.pay);
      xp(Math.min(10, 1 + Math.floor(s.pay / Math.max(1, bet))));
    }
    switch (s.kind) {
      case 'up':
        Sfx.coin();
        line = s.wheel === 't1' ? 'UP！ 2段目へ' : `UP！ 3段目へ（ボール${s.balls}球${s.noHold ? '・ホールドなし→トーチ全点灯' : ''}）`;
        if (s.wheel === 't2') view.held = 0;
        break;
      case 'torch':
        Sfx.power();
        view.ty = s.ty; view.tg = s.tg;
        line = `🔥 トーチチャンス！ ${s.color === 'y' ? 'イエロー' : 'グリーン'}トーチ獲得` + (s.got ? (s.color === 'y' ? '　→ イエロートーチボーナス！ 次の3段目は3倍以上' : '　→ グリーントーチボーナス！ 次のダイヤボーナスが2倍') : '');
        break;
      case 'out':
        Sfx.lose();
        line = `OUT… （ダイヤチャレンジは10枚以上のベットで）`;
        head = 'OUT';
        break;
      case 'dia':
        view.dia = s.dia;
        line = `◆ ダイヤチャレンジ！ +${s.k}個（${s.full ? '8個そろった！' : `${s.dia}/8`}）` + (s.full ? `　ボーナス +${s.bonus}` : '');
        if (s.full) { Sfx.jackpot(); big('DIAMOND!', `+${s.bonus} コイン`); } else Sfx.tick();
        break;
      case 'hold':
        if (s.held) view.held = s.heldN;
        Sfx[s.pay > 0 ? 'win' : 'tick']();
        line = `${label} ホールド！` + (s.held ? `　ボールが残ります（${s.heldN}/3）` : '　（ホールドはいっぱい）') + `　+${s.pay}`;
        break;
      case 'enter':
        Sfx.jackpot(); buzzSafe([60, 40, 100]);
        line = '❄ ブリザードラッシュ 突入！！';
        big('BLIZZARD RUSH!!', '天井へ');
        stats.rushes++; prog('blizzard'); xp(20);
        rushTotal = 0;
        break;
      case 'mult':
        Sfx[s.pay > 0 ? 'win' : 'tick']();
        line = `${s.balls ? `${s.ball}球目/${s.balls}球　` : ''}${label}${s.yellow ? '（イエロー効果で3倍以上）' : ''}　+${s.pay}`;
        break;
      case 'rush':
        rushTotal += s.pay;
        head = `${s.round}連荘`;
        Sfx[s.end ? 'jackpot' : 'win']();
        line = `${s.round}連荘！ ×${s.m}${s.dbl ? '（10連荘以降は2倍）' : ''}　+${s.pay}` + (s.end ? `　ラッシュ終了　合計 +${rushTotal}` : '　継続！');
        prog('rush', s.round);
        if (s.round > stats.best) stats.best = s.round;
        if (s.end) { big(`${s.round}連荘`, `合計 +${rushTotal} コイン`); xp(s.round * 2); }
        break;
      default:
    }
    if (s.redraw) line = `再抽選（2段目に戻る）：${line}`;
    center = [head, s.pay > 0 ? `+${s.pay}` : ''];
    say(line);
    renderStatus();
  }

  function buzzSafe(p) { try { Haptics.buzz(p); } catch { /* 振動が使えなくても遊べる */ } }

  function update(dt) {
    wheelRot += dt * 0.38;
    if (!anim) return;
    anim.t += dt;
    const spin = anim.t < anim.spinT;
    if (spin) {
      tickT -= dt;
      if (tickT <= 0) { Sfx.wheelTick(); tickT = 0.07 + 0.3 * Math.pow(anim.t / anim.spinT, 2); }
    } else if (!anim.applied) { anim.applied = true; applyStep(anim.step); }
    if (anim.t >= anim.spinT + anim.holdT) {
      anim = null;
      if (queue.length) startStep(queue.shift());
      else finishBall();
    }
  }

  function finishBall() {
    playing = false;
    view = { held: st.held, ty: st.ty, tg: st.tg, dia: st.dia };
    curKey = 't1'; hi = -1;
    center = ['氷山クルーン', ''];
    save();
    renderStatus();
    if (auto) scheduleAuto();
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => { if (auto && !playing) launch(); }, fast ? 250 : 700);
  }

  function launch() {
    if (playing) return;
    if (!Wallet.spend(bet)) { say('コインが足りません。（ほかのゲームで稼ごう）'); if (auto) { auto = false; renderStatus(); } return; }
    stats.ins += bet; stats.balls++;
    prog('hyoPlay'); xp(1);
    Sfx.drop();
    const r = HyozanCore.playBall(st, bet);
    queue = r.steps.slice();
    playing = true;
    save();
    startStep(queue.shift());
  }

  // ページを離れる／タブを切り替えるときは、残りの獲得分を先に受け取る
  function flush() {
    if (!playing) return;
    const rest = (anim && !anim.applied ? [anim.step] : []).concat(queue);
    for (const s of rest) {
      if (s.pay > 0) { Wallet.add(s.pay); stats.won += s.pay; }
      if (s.kind === 'enter') stats.rushes++;
      if (s.kind === 'rush' && s.round > stats.best) stats.best = s.round;
    }
    anim = null; queue = [];
    finishBall();
  }

  /* ───── ループ ───── */
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    drawWheel(now);
  }

  betBtns.forEach((b) => b.addEventListener('click', () => { if (!playing) { bet = +b.dataset.hybet; save(); renderStatus(); } }));
  goBtn.addEventListener('click', launch);
  autoBtn.addEventListener('click', () => { auto = !auto; renderStatus(); if (auto && !playing) launch(); });
  fastBtn.addEventListener('click', () => { fast = !fast; save(); renderStatus(); });
  window.addEventListener('pagehide', flush);

  registerGame('hyozan', {
    show() {
      running = true; last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
      renderStatus();
    },
    hide() {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(autoTimer);
      auto = false;
      flush();
      save();
    },
    // 検証用：画面なしの高速な計測
    sim: (n, b) => HyozanCore.sim(n, b),
  });

  renderStatus();
  return {};
})();
