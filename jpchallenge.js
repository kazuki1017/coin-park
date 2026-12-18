'use strict';

/*
 * ジャックポットチャレンジのボール抽選。
 * アーケードの機種にある流れを再現：ボールが3個、ペグ（釘）の盤を落ちて、青・緑・赤のどれかに入る。
 * 3個のうち多い色（同数なら最後のボール）が、JPチャンスの種類になる。
 */
const JPChallenge = (() => {
  const modal = $('#jpcModal');
  const cv = $('#jpcCv');
  const msg = $('#jpcMsg');
  const W = 300, H = 340;
  const ctx = cv ? setupCanvas(cv, W, H) : null;

  const COLORS = [
    { id: 'blue', label: '青', css: '#3d8bff' },
    { id: 'green', label: '緑', css: '#3ddc97' },
    { id: 'red', label: '赤', css: '#ff5a6e' },
  ];
  const BIN_X = [50, 150, 250];
  const ROWS = 6, ROW_Y0 = 64, ROW_DY = 38, SPACING = 52, BIN_Y = 290;

  let balls = [], lit = [0, 0, 0], running = false, raf = 0, startT = 0, finishTimer = 0, safety = 0, onDone = null, result = null;

  // 目的の穴から、上へ向かってジグザグの道を作る（必ず狙った穴に入る）
  function makePath(bin) {
    const xs = [BIN_X[bin]];
    for (let r = ROWS - 1; r >= 0; r--) {
      let x = xs[0] + (Math.random() < 0.5 ? -1 : 1) * SPACING / 2;
      if (x < 30 || x > W - 30) x = xs[0] - Math.sign(x - W / 2) * SPACING / 2;
      xs.unshift(x);
    }
    const pts = [[xs[0] + (Math.random() - 0.5) * 16, 14]];
    xs.slice(0, ROWS).forEach((x, r) => pts.push([x, ROW_Y0 + r * ROW_DY]));
    pts.push([BIN_X[bin], BIN_Y + 12]);
    return pts;
  }

  function pickBins(target) {                          // 3個のボールの行き先（多数決で、目的の色になる）
    const t = COLORS.findIndex((c) => c.id === target);
    const other = () => { let o = Math.floor(Math.random() * 3); while (o === t) o = Math.floor(Math.random() * 3); return o; };
    const arr = Math.random() < 0.6 ? [t, t, other()] : [t, t, t];
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    if (arr[2] !== t && arr[0] === arr[1]) { /* 多数決は変わらない */ }
    return arr;
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#16123a'); bg.addColorStop(1, '#0b0820');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // ペグ
    ctx.fillStyle = '#cfd6e8';
    for (let r = 0; r < ROWS; r++) {
      const n = r % 2 ? 5 : 6;
      const x0 = W / 2 - ((n - 1) * SPACING) / 2;
      for (let i = 0; i < n; i++) {
        ctx.beginPath(); ctx.arc(x0 + i * SPACING, ROW_Y0 + r * ROW_DY + 14, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 穴
    COLORS.forEach((c, i) => {
      const glow = lit[i];
      ctx.fillStyle = c.css;
      ctx.globalAlpha = 0.28 + 0.5 * glow;
      ctx.fillRect(BIN_X[i] - 48, BIN_Y, 96, 40);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c.css; ctx.lineWidth = 2;
      ctx.strokeRect(BIN_X[i] - 48, BIN_Y, 96, 40);
      ctx.fillStyle = '#fff'; ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.label, BIN_X[i], BIN_Y + 21);
    });
    // ボール
    for (const b of balls) {
      const e = t - b.t0;
      if (e < 0) continue;
      const segs = b.pts.length - 1, SEG = 0.22;
      const k = Math.min(segs, e / SEG), i = Math.min(segs - 1, Math.floor(k)), f = k - i;
      const [x0, y0] = b.pts[i], [x1, y1] = b.pts[i + 1];
      const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f - Math.sin(Math.PI * f) * 9;
      if (k >= segs && !b.landed) { b.landed = true; lit[b.bin] = 1; Sfx.tick(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    lit = lit.map((v) => v * 0.97);
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const t = (now - startT) / 1000;
    draw(t);
    if (!result && balls.every((b) => b.landed)) {
      result = true;
      const counts = [0, 0, 0];
      balls.forEach((b) => { counts[b.bin]++; });
      let best = balls[2].bin;                             // 同数なら、最後のボール
      for (let i = 0; i < 3; i++) if (counts[i] > counts[best]) best = i;
      msg.textContent = `${COLORS[best].label}！  ${COLORS[best].label}のJPチャンス！`;
      Sfx.win();
      finishTimer = setTimeout(() => finish(COLORS[best].id), 1500);
    }
  }

  function finish(color) {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    clearTimeout(finishTimer);
    clearTimeout(safety);
    modal.hidden = true;
    const cb = onDone;
    onDone = null;
    if (cb) cb(color);
  }

  return {
    get busy() { return running; },
    // target（'blue' | 'green' | 'red'）に決まるボール抽選を見せる。終わったら done(color) を呼ぶ。
    lottery(target, done) {
      if (running || !modal) { done(target); return; }
      running = true; result = null; onDone = done; lit = [0, 0, 0];
      const bins = pickBins(target);
      balls = bins.map((bin, i) => ({ bin, pts: makePath(bin), t0: 0.5 + i * 1.1, landed: false }));
      msg.textContent = 'ボールが落ちて、JPチャンスの色が決まる…';
      modal.hidden = false;
      startT = performance.now();
      raf = requestAnimationFrame(frame);
      clearTimeout(safety);
      safety = setTimeout(() => finish(target), 9000);      // 表示が止まっても、必ず先へ進む
    },
  };
})();
