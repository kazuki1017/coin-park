'use strict';

/*
 * ペンギンスロット。リール3本・中段1ライン。実機のパチスロと同じ順序で決める：
 *   1. レバーで内部抽選（役を決める）  2. 停止ボタンで、リールを止める  3. 止まった絵柄で、配当を払う
 * 役が「ハズレ」のときは、止め方しだいで偶然そろわないよう、止まる位置を数コマずらす（引き込み／蹴飛ばし）。
 * 貝・リプレイは、どこで止めても、そろう（最大4コマ引き込む）。
 * 魚・ペンギン・氷山・BAR・7 は、目押し：狙う絵柄が、中段の上2コマ以内にあるうちに止めないと、取りこぼす。
 *   この役が当たった回は、リールがゆっくり回り、目押しランプが点く。オートは、この目押しを、ミスせずに行う。
 * 役の確率と配当（ベットに対する倍率）：下の ROLES。還元率は、目押しが完璧なときで、約89%。
 */
(() => {
  const W = 360, H = 250;
  const N = 20;                                        // 1本のリールの絵柄数
  const ROW = 42, ROWS = 5, TOP = 20;                  // 窓：5コマ見える。真ん中が、中段
  const RW = 100, GAP = 8, LEFT = 22;
  const FAST = 10.5, SLOW = 5.2;                       // 回転の速さ（コマ/秒）
  const CENTER_Y = TOP + ROW * 2 + ROW / 2;

  // 1本目の並び。2・3本目は、同じ並びを、ずらして使う（どの絵柄も、1本に、同じ数だけある）
  const BASE = ['shell', 'fish', 're', 'shell', 'berg', 'peng', 'shell', 're', 'fish', 'shell',
    'bar', 'fish', 're', 'shell', 'seven', 'shell', 'berg', 're', 'peng', 'fish'];
  const STRIPS = [0, 7, 13].map((o) => BASE.map((_, i) => BASE[(i + o) % N]));
  const mod = (n) => ((n % N) + N) % N;
  const symAt = (reel, idx) => STRIPS[reel][mod(idx)];

  const ROLES = [
    { id: 'none', w: 69.8 },
    { id: 're', w: 14, sym: 're', easy: true, label: 'リプレイ' },
    { id: 'shell', w: 12, sym: 'shell', easy: true, label: '貝' },
    { id: 'fish', w: 2.8, sym: 'fish', label: '魚' },
    { id: 'peng', w: 0.9, sym: 'peng', label: 'ペンギン' },
    { id: 'berg', w: 0.4, sym: 'berg', label: '氷山' },
    { id: 'bar', w: 0.08, sym: 'bar', label: 'BAR' },
    { id: 'seven', w: 0.02, sym: 'seven', label: '7' },
  ];
  const MULT = { re: 1, shell: 2, fish: 5, peng: 12, berg: 30, bar: 100, seven: 300 };
  const LABEL = Object.fromEntries(ROLES.filter((r) => r.label).map((r) => [r.sym, r.label]));
  const BETS = [10, 50, 100];

  const cv = $('#slCv');
  const ctx = setupCanvas(cv, W, H);
  const el = {
    lever: $('#slLever'), stops: $$('.sl-stop'), auto: $('#slAuto'), msg: $('#slMsg'), lamp: $('#slLamp'), role: $('#slRole'),
    in: $('#slIn'), won: $('#slWon'), net: $('#slNet'), best: $('#slBest'), cost: $('#slCost'),
  };

  let bet = 10, auto = false;
  let phase = 'idle';                                  // idle / spin / pay
  let role = ROLES[0];
  let started = 0;                                     // レバーを引いた時刻（秒）
  let clock = 0;
  let raf = 0, last = 0;
  let glow = null;                                     // 当たりの強調 { until }
  let autoT = 0;
  const stats = { ins: 0, won: 0, best: 0 };
  const reels = [0, 1, 2].map((i) => ({ y: Math.floor(Math.random() * N), v: 0, mode: 'idle', y0: 0, f: 0, t: 0, dur: 0 }));

  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
  const rnd = (a, b) => a + Math.random() * (b - a);

  function say(text, cls = '') {
    el.msg.textContent = text;
    el.msg.className = 'msg ' + cls;
  }

  /* ───── 絵柄（図形と文字で描く） ───── */
  function drawSym(id, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    if (id === 'seven') {
      ctx.font = `900 ${s * 1.3}px "Arial Black", Impact, "Hiragino Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = s * 0.2; ctx.strokeStyle = '#fff'; ctx.strokeText('7', 0, 2);
      ctx.lineWidth = s * 0.08; ctx.strokeStyle = '#4a0a10'; ctx.strokeText('7', 0, 2);
      ctx.fillStyle = '#d3202a'; ctx.fillText('7', 0, 2);
    } else if (id === 'bar') {
      ctx.fillStyle = '#15120f';
      ctx.fillRect(-s * 0.56, -s * 0.28, s * 1.12, s * 0.56);
      ctx.lineWidth = 2; ctx.strokeStyle = '#f4ecda';
      ctx.strokeRect(-s * 0.56, -s * 0.28, s * 1.12, s * 0.56);
      ctx.fillStyle = '#f4ecda';
      ctx.font = `900 ${s * 0.42}px "Arial Black", Impact, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('BAR', 0, 1);
    } else if (id === 'berg') {
      ctx.fillStyle = '#2b6fa8';                                           // 水面の下
      ctx.beginPath(); ctx.moveTo(-s * 0.55, s * 0.18); ctx.lineTo(s * 0.55, s * 0.18); ctx.lineTo(s * 0.34, s * 0.5); ctx.lineTo(-s * 0.3, s * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d6f0fa';                                           // 水面の上
      ctx.beginPath();
      ctx.moveTo(-s * 0.5, s * 0.2); ctx.lineTo(-s * 0.28, -s * 0.08); ctx.lineTo(-s * 0.1, s * 0.06); ctx.lineTo(s * 0.08, -s * 0.5);
      ctx.lineTo(s * 0.3, -s * 0.02); ctx.lineTo(s * 0.5, s * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8fc6e0';
      ctx.beginPath(); ctx.moveTo(s * 0.08, -s * 0.5); ctx.lineTo(s * 0.3, -s * 0.02); ctx.lineTo(s * 0.5, s * 0.2); ctx.lineTo(s * 0.12, s * 0.2); ctx.closePath(); ctx.fill();
    } else if (id === 'peng') {
      drawPenguin(ctx, 0, 0, s * 1.05);
    } else if (id === 'fish') {
      ctx.fillStyle = '#f08a2c';
      ctx.beginPath(); ctx.ellipse(s * 0.06, 0, s * 0.4, s * 0.23, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s * 0.3, 0); ctx.lineTo(-s * 0.56, -s * 0.2); ctx.lineTo(-s * 0.56, s * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c4601a';
      ctx.fillRect(s * 0.0, -s * 0.2, s * 0.08, s * 0.4);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.05, s * 0.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(s * 0.31, -s * 0.05, s * 0.025, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'shell') {
      const r = s * 0.52;
      for (let k = 0; k < 7; k++) {
        const a0 = Math.PI + (k * Math.PI) / 7, a1 = Math.PI + ((k + 1) * Math.PI) / 7;
        ctx.fillStyle = k % 2 ? '#e07890' : '#f2a0b0';
        ctx.beginPath(); ctx.moveTo(0, s * 0.3); ctx.arc(0, s * 0.3, r, a0, a1); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#b44b66'; ctx.fillRect(-s * 0.14, s * 0.3, s * 0.28, s * 0.16);
    } else if (id === 're') {
      ctx.fillStyle = '#1d5fa8';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.44, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `900 ${s * 0.4}px "Arial Black", Impact, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('RE', 0, 1);
    }
    ctx.restore();
  }

  /* ───── 描画 ───── */
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#15120f';
    ctx.fillRect(0, 0, W, H);

    reels.forEach((r, i) => {
      const x0 = LEFT + i * (RW + GAP);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, TOP, RW, ROW * ROWS); ctx.clip();
      const paper = ctx.createLinearGradient(0, TOP, 0, TOP + ROW * ROWS);
      paper.addColorStop(0, '#9a8f78'); paper.addColorStop(0.3, '#f4ecda'); paper.addColorStop(0.7, '#f4ecda'); paper.addColorStop(1, '#9a8f78');
      ctx.fillStyle = paper;
      ctx.fillRect(x0, TOP, RW, ROW * ROWS);
      const c = Math.floor(r.y);
      for (let n = c - 4; n <= c + 5; n++) {
        const off = r.y - n;                                               // 中段からのコマ数（下が+）
        drawSym(symAt(i, n), x0 + RW / 2, CENTER_Y + off * ROW, ROW * 0.82);
      }
      ctx.fillStyle = 'rgba(21,18,15,.38)';                                // 上下のコマは、暗く
      ctx.fillRect(x0, TOP, RW, ROW * 2);
      ctx.fillRect(x0, TOP + ROW * 3, RW, ROW * 2);
      ctx.restore();
      ctx.strokeStyle = '#6a6254'; ctx.lineWidth = 2;
      ctx.strokeRect(x0, TOP, RW, ROW * ROWS);
    });

    // 中段のライン
    ctx.strokeStyle = '#e24a2c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(LEFT - 6, CENTER_Y); ctx.lineTo(W - LEFT + 6, CENTER_Y); ctx.stroke();
    ctx.fillStyle = '#e24a2c';
    [[LEFT - 14, 1], [W - LEFT + 14, -1]].forEach(([x, d]) => {
      ctx.beginPath(); ctx.moveTo(x, CENTER_Y - 7); ctx.lineTo(x + 9 * d, CENTER_Y); ctx.lineTo(x, CENTER_Y + 7); ctx.closePath(); ctx.fill();
    });

    // 当たり：中段の3つを、金の枠で囲む（ゆっくり脈打つ。点滅は、1秒に2回未満）
    if (glow && clock < glow.until) {
      const a = 0.55 + 0.35 * Math.sin(clock * 5.5);
      ctx.strokeStyle = `rgba(240,185,58,${a})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(LEFT - 2, CENTER_Y - ROW / 2, W - LEFT * 2 + 4, ROW);
    }
  }

  /* ───── 止め方（引き込み） ───── */
  const reach = (i) => (role.easy || role.id === 'none' ? 4 : 2);

  function wouldTriple(i, sym, fixed) {
    const others = fixed.filter((_, k) => k !== i);
    return others.every((s) => s !== null) && others.every((s) => s === sym);
  }

  function pickStop(i, f0) {
    const fixed = reels.map((r, k) => (r.mode === 'stop' || r.mode === 'done' ? symAt(k, r.f) : null));
    if (role.sym) {
      for (let s = 0; s <= reach(i); s++) if (symAt(i, f0 + s) === role.sym) return f0 + s;
    }
    for (let s = 0; s <= 4; s++) if (!wouldTriple(i, symAt(i, f0 + s), fixed)) return f0 + s;
    return f0;
  }

  const canPull = (i) => {
    if (!role.sym) return true;
    const f0 = Math.ceil(reels[i].y);
    for (let s = 0; s <= reach(i); s++) if (symAt(i, f0 + s) === role.sym) return true;
    return false;
  };

  function stopReel(i, instant = false) {
    const r = reels[i];
    if (phase !== 'spin' || r.mode !== 'spin') return;
    const f = pickStop(i, Math.ceil(r.y));
    r.mode = 'stop';
    r.y0 = r.y; r.f = f; r.t = 0;
    r.dur = instant ? 0 : Math.max(0.1, (f - r.y) / (r.v * 0.75) + 0.05);
    refreshButtons();
  }

  function onReelDone(i) {
    const r = reels[i];
    r.mode = 'done';
    r.y = r.f;
    Sfx.reelStop();
    const done = reels.filter((x) => x.mode === 'done').length;
    if (done === 2) {                                   // 2本そろって、レア絵柄：リーチ目
      const c = reels.filter((x) => x.mode === 'done').map((x) => symAt(reels.indexOf(x), x.f));
      if (c[0] === c[1] && ['peng', 'berg', 'bar', 'seven'].includes(c[0]) && reels.some((x) => x.mode === 'spin')) { Sfx.reach(); say('リーチ目'); }
    }
    if (done === 3) finish();
    refreshButtons();
  }

  /* ───── 進行 ───── */
  function drawRole() {
    let x = Math.random() * ROLES.reduce((a, r) => a + r.w, 0);
    for (const r of ROLES) { if ((x -= r.w) < 0) return r; }
    return ROLES[0];
  }

  function start() {
    if (phase !== 'idle' && phase !== 'pay') return;
    if (Wallet.get() < bet) { say('コインが足りません', 'lose'); setAuto(false); return; }
    if (!Wallet.spend(bet, 'slot')) return;
    SharedJP.bet(bet, 'slot');
    stats.ins += bet;
    renderStats();
    role = drawRole();
    phase = 'spin';
    glow = null;
    started = clock;
    const slow = !!role.sym && !role.easy;
    reels.forEach((r) => { r.mode = 'spin'; r.v = (slow ? SLOW : FAST) * rnd(0.97, 1.03); });
    el.lamp.classList.toggle('on', slow);
    el.role.textContent = '–';
    Sfx.lever();
    Sfx.reelSpin(true);
    if (slow) setTimeout(() => Sfx.lamp(), 160);
    say(slow ? '目押し　狙う絵柄を、中段の上2コマで止める' : '停止ボタンで、リールを止める');
    try { Progress.event('slotPlay'); Progress.addXp(1); } catch { /* 進行状況が使えなくても遊べる */ }
    refreshButtons();
  }

  function finish() {
    Sfx.reelSpin(false);
    const c = reels.map((r, i) => symAt(i, r.f));
    const aligned = c[0] === c[1] && c[1] === c[2];
    const mult = aligned ? MULT[c[0]] : 0;
    const pay = Math.floor(bet * mult);
    phase = 'pay';
    el.lamp.classList.remove('on');
    if (aligned) {
      el.role.textContent = `${LABEL[c[0]]}　×${mult}`;
      glow = { until: clock + 1.6 };
      stats.won += pay;
      Wallet.add(pay, 'slot');
      const net = pay - bet;
      if (c[0] === 're') { Sfx.coin(); say(`リプレイ　+${fmt(pay)}`); }
      else {
        if (c[0] === 'seven') Sfx.megaJackpot();
        else if (c[0] === 'bar' || c[0] === 'berg') Sfx.bigWin();
        else if (c[0] === 'shell') Sfx.line();
        else Sfx.win();
        Haptics.buzz(c[0] === 'seven' || c[0] === 'bar' ? [60, 40, 60, 40, 140] : 30);
        say(`${LABEL[c[0]]}　+${fmt(pay)}`, 'win');
      }
      stats.best = Math.max(stats.best, pay);
      try {
        Progress.event('slotWin');
        Progress.event('won', pay);
        Progress.addXp(3 + Math.min(20, Math.floor(mult / 2)));
      } catch { /* 同上 */ }
      if (net > 0) Ranking.hit('slot', net, bet);
    } else {
      el.role.textContent = role.sym && !role.easy ? '取りこぼし' : 'ハズレ';
      Sfx.lose();
      say(role.sym && !role.easy ? `${LABEL[role.sym]}を取りこぼし` : 'ハズレ', 'lose');
    }
    renderStats();
    refreshButtons();
    if (auto) { clearTimeout(autoT); autoT = setTimeout(() => { if (auto) start(); }, 900); }
  }

  function settleNow() {                                // タブを離れる・閉じるときは、すぐ止めて、払い出しを確定する
    if (phase !== 'spin') return;
    reels.forEach((r, i) => {
      if (r.mode === 'spin') {
        const f = pickStop(i, Math.ceil(r.y));
        r.mode = 'stop'; r.f = f; r.y0 = r.y; r.t = 1; r.dur = 0;
      }
    });
    reels.forEach((r, i) => { if (r.mode === 'stop') onReelDone(i); });
  }

  function update(dt) {
    clock += dt;
    reels.forEach((r, i) => {
      if (r.mode === 'spin') {
        r.y += r.v * dt;
        if (r.y >= N * 4) r.y -= N * 4;
      } else if (r.mode === 'stop') {
        r.t += dt;
        const p = r.dur > 0 ? Math.min(1, r.t / r.dur) : 1;
        const e = 1 - Math.pow(1 - p, 3);
        r.y = r.y0 + (r.f - r.y0) * e;
        if (p >= 1) onReelDone(i);
      }
    });
    if (auto && phase === 'spin') {                    // オート：目押しを、ミスせずに行う
      reels.forEach((r, i) => {
        if (r.mode === 'spin' && clock - started > 0.45 + i * 0.4 && canPull(i)) stopReel(i);
      });
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
  }

  /* ───── 表示・操作 ───── */
  function renderStats() {
    const net = stats.won - stats.ins;
    el.in.textContent = fmt(stats.ins);
    el.won.textContent = fmt(stats.won);
    el.net.textContent = (net > 0 ? '+' : '') + fmt(net);
    el.net.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    el.best.textContent = fmt(stats.best);
  }

  function refreshButtons() {
    const spinning = phase === 'spin';
    el.lever.disabled = spinning || Wallet.get() < bet;
    el.stops.forEach((b, i) => { b.disabled = !(spinning && reels[i].mode === 'spin') || auto; });
    el.cost.textContent = fmt(bet);
    $$('.chip[data-slbet]').forEach((b) => { b.classList.toggle('active', Number(b.dataset.slbet) === bet); b.disabled = spinning; });
  }

  function setAuto(on) {
    auto = on;
    el.auto.setAttribute('aria-pressed', String(on));
    clearTimeout(autoT);
    refreshButtons();
    if (on && (phase === 'idle' || phase === 'pay')) autoT = setTimeout(() => { if (auto) start(); }, 300);
  }

  el.lever.addEventListener('click', start);
  el.stops.forEach((b, i) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); stopReel(i); }));
  $$('.chip[data-slbet]').forEach((b) => b.addEventListener('click', () => { if (phase !== 'spin') { bet = Number(b.dataset.slbet); refreshButtons(); } }));
  el.auto.addEventListener('click', () => setAuto(!auto));
  window.addEventListener('keydown', (e) => {          // スペース：レバー → 左 → 中 → 右 の順に
    if (!cv.offsetParent || e.repeat || e.target !== document.body || e.key !== ' ') return;
    e.preventDefault();
    if (phase === 'spin') { const i = reels.findIndex((r) => r.mode === 'spin'); if (i >= 0 && !auto) stopReel(i); }
    else start();
  });
  Wallet.onChange(refreshButtons);
  window.addEventListener('pagehide', settleNow);

  if (!BETS.includes(bet)) bet = 10;
  renderStats();
  refreshButtons();
  draw();

  registerGame('slot', {
    show() { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); refreshButtons(); },
    hide() { settleNow(); setAuto(false); Sfx.reelSpin(false); cancelAnimationFrame(raf); },
  });
})();
