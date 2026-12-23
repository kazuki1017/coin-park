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

  const { INK, wood, letters } = Pusher3D.kit;
  let boardImg = null;
  function board() {                                   // 動かない部分は、1度だけ描く
    if (boardImg) return boardImg;
    const c = boardImg = document.createElement('canvas'), k = 2;
    c.width = W * k; c.height = H * k;
    const x = c.getContext('2d');
    x.scale(k, k);
    wood(x, W, H, 37, '#8a5a30');
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
    [[210, '#1f5c58'], [172, INK.gold], [134, INK.orange], [96, INK.red], [58, INK.cream]].forEach(([r, col]) => { x.globalAlpha = 0.86; x.fillStyle = col; x.beginPath(); x.arc(W / 2, BIN_Y + 4, r, Math.PI, 0); x.fill(); });
    x.restore(); x.globalAlpha = 1;
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(25,10,2,.5)'); g.addColorStop(0.25, 'rgba(25,10,2,0)'); g.addColorStop(1, 'rgba(25,10,2,.35)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    letters(x, 'JACKPOT CHANCE', W / 2, 30, 25, INK.cream, INK.brown, INK.red);
    for (let r = 0; r < ROWS; r++) {
      const n = r % 2 ? 5 : 6, x0 = W / 2 - ((n - 1) * SPACING) / 2;
      for (let i = 0; i < n; i++) {
        const px = x0 + i * SPACING, py = ROW_Y0 + r * ROW_DY + 14;
        x.fillStyle = 'rgba(25,10,2,.55)'; x.beginPath(); x.ellipse(px + 3, py + 5, 5, 4, 0.6, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#7c5318'; x.beginPath(); x.arc(px, py, 4.4, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#e0b257'; x.beginPath(); x.arc(px - 0.4, py - 0.5, 3.5, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#fff3cf'; x.beginPath(); x.arc(px - 1.4, py - 1.6, 1.2, 0, Math.PI * 2); x.fill();
      }
    }
    return c;
  }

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
    ctx.drawImage(board(), 0, 0, W, H);
    // 穴
    COLORS.forEach((c, i) => {
      const glow = lit[i];
      ctx.fillStyle = '#1b0f09'; ctx.fillRect(BIN_X[i] - 49, BIN_Y, 98, 50);
      ctx.fillStyle = ['#2f66ad', '#2c8a5c', '#c4391f'][i]; ctx.fillRect(BIN_X[i] - 45, BIN_Y + 8, 90, 42);
      if (glow > 0.02) { ctx.globalAlpha = glow; ctx.fillStyle = '#ffe9ae'; ctx.fillRect(BIN_X[i] - 45, BIN_Y + 8, 90, 42); ctx.globalAlpha = 1; }
      ctx.fillStyle = '#a8a294'; ctx.fillRect(BIN_X[i] - 50, BIN_Y - 4, 4, 54); ctx.fillRect(BIN_X[i] + 46, BIN_Y - 4, 4, 54);
      letters(ctx, c.label, BIN_X[i], BIN_Y + 30, 27, INK.cream, INK.brown, null);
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
      ctx.fillStyle = 'rgba(25,10,2,.45)'; ctx.beginPath(); ctx.ellipse(x + 5, y + 7, 8, 6, 0.6, 0, Math.PI * 2); ctx.fill();
      const s = ctx.createRadialGradient(x - 3, y - 4, 0.5, x, y, 9);
      s.addColorStop(0, '#fff'); s.addColorStop(0.3, '#d4d9dc'); s.addColorStop(0.75, '#7b8489'); s.addColorStop(1, '#3b4246');
      ctx.fillStyle = s; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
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
      msg.textContent = `${COLORS[best].label}ポット`;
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
      msg.textContent = '抽選中';
      modal.hidden = false;
      startT = performance.now();
      raf = requestAnimationFrame(frame);
      clearTimeout(safety);
      safety = setTimeout(() => finish(target), 9000);      // 表示が止まっても、必ず先へ進む
    },
  };
})();
