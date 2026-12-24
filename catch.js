'use strict';

(() => {
  const W = 360, H = 480;
  const cv = $('#catchCv');
  const ctx = setupCanvas(cv, W, H);
  const overlay = $('#catchOverlay');
  const titleEl = $('#catchTitle');
  const resultEl = $('#catchResult');
  const startBtn = $('#catchStart');
  const scoreEl = $('#catchScore');
  const timeEl = $('#catchTime');
  const bestEl = $('#catchBest');

  const DURATION = 30;
  const BASKET_W = 76, BASKET_H = 22, BASKET_Y = H - 52;
  const TYPES = [
    { k: 1, w: 58, r: 12 },
    { k: 3, w: 24, r: 13 },
    { k: 10, w: 7, r: 14 },
    { k: 'bomb', w: 14, r: 14 },
  ];
  const TOTAL_W = TYPES.reduce((a, t) => a + t.w, 0);

  let state = 'idle'; // idle | playing | over
  let items = [];
  let popups = [];
  let score = 0, left = DURATION, spawnT = 0, shake = 0;
  let basketX = W / 2;
  let combo = 0;
  const RUSH = 5;                                      // 残り5秒は、落ちてくる量がふえる
  const COMBO_STEP = 10, COMBO_BONUS = 3;              // 10枚つづけて受けるごとに、+3
  const rush = () => state === 'playing' && left <= RUSH;
  let best = Number(store.get('coinpark.catchBest', 0)) || 0;
  let raf = 0, last = 0;
  const keys = {};

  bestEl.textContent = best;

  function pickType() {
    let r = Math.random() * TOTAL_W;
    for (const t of TYPES) { if ((r -= t.w) < 0) return t; }
    return TYPES[0];
  }

  function spawn(prog) {
    const t = pickType();
    items.push({
      x: t.r + Math.random() * (W - t.r * 2),
      y: -t.r,
      vy: 140 + 130 * prog + Math.random() * 60,
      k: t.k, r: t.r,
    });
  }

  function start() {
    items = []; popups = [];
    score = 0; left = DURATION; spawnT = 0.3; shake = 0; combo = 0;
    basketX = W / 2;
    state = 'playing';
    overlay.hidden = true;
    scoreEl.textContent = '0';
    timeEl.textContent = DURATION;
  }

  function end() {
    if (state !== 'playing') return;
    state = 'over';
    const chal = !!Wallet.challenge;                      // 無料で遊べるので、チャレンジ中の獲得分は、通常の持ち金に入れる
    if (score > 0) Wallet.add(score, chal ? 'gift' : '');
    Progress.event('catchPlay');
    Progress.event('catchPts', score);
    Progress.event('catchBest', score);
    Progress.addXp(2 + Math.ceil(score / 5));
    const isBest = score > best;
    if (isBest) { best = score; store.set('coinpark.catchBest', best); bestEl.textContent = best; }
    titleEl.textContent = 'タイムアップ';
    resultEl.textContent = `スコア ${score}` + (isBest && score > 0 ? '　ベスト更新' : '') +
      `\n+${score} コイン` + (chal ? '（通常の持ち金へ）' : '');
    startBtn.textContent = 'もう一回';
    overlay.hidden = false;
    if (score > 0) Sfx.win();
  }

  function addPopup(x, y, text, color, life = 0.8) { popups.push({ x: Math.max(70, Math.min(W - 70, x)), y, text, color, t: 0, life }); }

  function update(dt) {
    shake = Math.max(0, shake - dt);
    popups.forEach((p) => { p.t += dt; });
    popups = popups.filter((p) => p.t < p.life);
    if (state !== 'playing') return;

    const before = left;
    left -= dt;
    if (before > RUSH && left <= RUSH) { Sfx.power(); addPopup(W / 2, 200, '残り5秒　大放出', '#f0b93a', 1.6); }
    if (left <= 0) { left = 0; timeEl.textContent = '0'; end(); return; }
    timeEl.textContent = Math.ceil(left);

    const prog = 1 - left / DURATION;
    spawnT -= dt;
    if (spawnT <= 0) { spawn(prog); spawnT = (0.55 - 0.28 * prog + Math.random() * 0.15) * (rush() ? 0.42 : 1); }

    const dir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
    if (dir) basketX += dir * 420 * dt;
    basketX = Math.max(BASKET_W / 2, Math.min(W - BASKET_W / 2, basketX));

    for (const it of items) {
      it.y += it.vy * dt;
      const inBand = it.y + it.r > BASKET_Y && it.y - it.r < BASKET_Y + BASKET_H;
      if (inBand && Math.abs(it.x - basketX) < BASKET_W / 2 + it.r * 0.4) {
        it.caught = true;
        if (it.k === 'bomb') {
          const loss = Math.min(5, score);
          score -= loss;
          combo = 0;
          Catch3D.boom(it.x);
          shake = 0.3;
          Sfx.bomb();
          Haptics.buzz([60, 30, 60]);
          addPopup(it.x, BASKET_Y - 10, '−5', '#ff5a6e');
        } else {
          score += it.k;
          combo++;
          Catch3D.caught(it.x, it.k);
          if (combo % COMBO_STEP === 0) { score += COMBO_BONUS; Sfx.combo(combo / COMBO_STEP * 2); addPopup(it.x, BASKET_Y - 46, `${combo}枚連続　+${COMBO_BONUS}`, '#f4ecda', 1.2); }
          Sfx.coin();
          addPopup(it.x, BASKET_Y - 10, `+${it.k}`, '#f5c242');
        }
        scoreEl.textContent = score;
      }
    }
    for (const it of items) if (!it.caught && it.k !== 'bomb' && it.y - it.r >= H) combo = 0;
    items = items.filter((it) => !it.caught && it.y - it.r < H);
  }

  function drawBasket() {
    const x = basketX - BASKET_W / 2;
    const g = ctx.createLinearGradient(0, BASKET_Y, 0, BASKET_Y + BASKET_H);
    g.addColorStop(0, '#c98a3a');
    g.addColorStop(1, '#7a4a14');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 8, BASKET_Y);
    ctx.lineTo(x + BASKET_W + 8, BASKET_Y);
    ctx.lineTo(x + BASKET_W - 8, BASKET_Y + BASKET_H);
    ctx.lineTo(x + 8, BASKET_Y + BASKET_H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f5c242';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 8, BASKET_Y);
    ctx.lineTo(x + BASKET_W + 8, BASKET_Y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (BASKET_W / 5) * i, BASKET_Y + 3);
      ctx.lineTo(x + (BASKET_W / 5) * i, BASKET_Y + BASKET_H);
      ctx.stroke();
    }
  }

  function draw() {
    ctx.save();
    if (Catch3D.ok) ctx.clearRect(0, 0, W, H);          // 3Dの舞台の上に、数字だけを重ねる
    else drawFlat();
    ctx.font = '900 20px "Arial Black", Impact, "Hiragino Sans", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#2b1a10';
    for (const p of popups) {
      ctx.globalAlpha = Math.min(1, (1 - p.t / p.life) * 2);
      const y = p.y - 50 * (1 - Math.pow(1 - p.t / p.life, 3));
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
    }
    ctx.restore();
  }

  function drawFlat() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b1640');
    bg.addColorStop(1, '#0e0b1a');
    ctx.fillStyle = bg;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    for (const it of items) {
      if (it.k === 'bomb') {
        drawBomb(ctx, it.x, it.y - 2, 13);
      } else {
        drawCoin(ctx, it.x, it.y, it.r, it.k);
      }
    }

    drawBasket();
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    update(dt);
    draw();
  }

  function pointerToX(e) {
    const rect = cv.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * W;
  }
  cv.addEventListener('pointermove', (e) => { if (state === 'playing') basketX = pointerToX(e); });
  cv.addEventListener('pointerdown', (e) => { if (state === 'playing') basketX = pointerToX(e); });

  window.addEventListener('keydown', (e) => {
    if (!cv.offsetParent) return;
    keys[e.key] = true;
    if (e.key.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.key] = false; });

  startBtn.addEventListener('click', start);

  Catch3D.init({ items: () => items, x: () => basketX, score: () => score, left: () => (state === 'idle' ? DURATION : left), rush });

  registerGame('catch', {
    show() {
      Catch3D.show();
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    },
    hide() {
      end();
      cancelAnimationFrame(raf);
      Catch3D.hide();
    },
  });
})();
