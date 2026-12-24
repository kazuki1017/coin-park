'use strict';

/*
 * コインプッシャーの3D表示（Three.js）。昔のメダルコーナーの筐体：木目の側板、遊園地の絵の印刷ガラス、電球の看板、傷のついたステンレスの台。
 * コインの動きの計算は pusher.js が受け持ち、ここは「見た目」だけを担当する。
 * 世界の座標系: pusher.js の (x, y) → 3D の (X = x - W/2, Z = y)。高さが Y。
 */
const Pusher3D = (() => {
  const TAU = Math.PI * 2;
  const FONT = '"Arial Black", Impact, "Hiragino Sans", "Yu Gothic UI", Meiryo, sans-serif';
  const INK = { cream: '#efe0bd', red: '#cf3f22', deep: '#8f2415', gold: '#e8a92b', orange: '#e2742a', teal: '#1f5c58', night: '#16343c', brown: '#2b1a10' };
  // 色は、画面の色（sRGB）で書いて、計算用の明るさに直して使う
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

  /* ───── 絵柄（すべて canvas で描く。画像ファイルは使わない） ───── */
  function paint(w, h, fn, srgb = true) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  }

  // ステンレス：縦のヘアラインと、コインがすべった傷
  function steel(x, w, h, base, seed) {
    const rnd = seeded(seed);
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const y = rnd() * h, l = h * (0.05 + rnd() * 0.4);
      x.fillStyle = rnd() < 0.5 ? `rgba(255,250,240,${rnd() * 0.07})` : `rgba(20,14,8,${rnd() * 0.08})`;
      x.fillRect(rnd() * w, y - l / 2, 0.6 + rnd() * 1.4, l);
    }
    x.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const px = rnd() * w, py = rnd() * h, l = 20 + rnd() * rnd() * 200, a = Math.PI / 2 + (rnd() - 0.5) * (rnd() < 0.2 ? 1.6 : 0.3);
      x.strokeStyle = rnd() < 0.6 ? `rgba(255,252,244,${0.1 + rnd() * 0.25})` : `rgba(25,18,10,${0.1 + rnd() * 0.2})`;
      x.lineWidth = 0.5 + rnd() * 1.1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
  }
  // 印刷が、はげたところ（下の金属が見える）
  function rub(x, x0, y0, w, h, n, col, seed) {
    const rnd = seeded(seed);
    for (let i = 0; i < n; i++) {
      x.strokeStyle = col; x.globalAlpha = 0.25 + rnd() * 0.6; x.lineWidth = 0.6 + rnd() * rnd() * 5;
      const px = x0 + rnd() * w, py = y0 + rnd() * h, l = 10 + rnd() * 80;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 16, py + l); x.stroke();
    }
    x.globalAlpha = 1;
  }

  // 下の台：中央に、ポケットへ向かう矢印の印刷
  const floorTex = (W, H) => paint(W * 2, H * 2, (x, w, h) => {
    steel(x, w, h, '#857f75', 3);
    x.save(); x.translate(w / 2, 0);
    for (let i = 0; i < 6; i++) {
      const y = h * (0.42 + i * 0.075), s = 96;
      x.fillStyle = i % 2 ? INK.gold : INK.red;
      x.beginPath(); x.moveTo(-s, y); x.lineTo(0, y + 58); x.lineTo(s, y); x.lineTo(s, y + 34); x.lineTo(0, y + 92); x.lineTo(-s, y + 34); x.closePath(); x.fill();
    }
    x.restore();
    x.fillStyle = INK.red; x.fillRect(16, 0, 7, h); x.fillRect(w - 23, 0, 7, h);
    rub(x, w / 2 - 110, h * 0.4, 220, h * 0.5, 240, '#8d877c', 8); rub(x, 10, 0, 20, h, 70, '#8d877c', 9); rub(x, w - 30, 0, 20, h, 70, '#8d877c', 10);
    const g = x.createLinearGradient(0, 0, w, 0);                  // 壁ぎわの、汚れと陰
    g.addColorStop(0, 'rgba(20,10,4,.5)'); g.addColorStop(0.05, 'rgba(20,10,4,0)'); g.addColorStop(0.95, 'rgba(20,10,4,0)'); g.addColorStop(1, 'rgba(20,10,4,.5)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  // 上の台（動く板）の上面
  const deckTex = (W, L) => paint(W * 2, L * 2, (x, w, h) => {
    steel(x, w, h, '#96918a', 21);
    x.fillStyle = INK.red; x.fillRect(0, h - 22, w, 9);
    rub(x, 0, h - 40, w, 30, 170, '#a19c94', 5);
    const g = x.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(20,10,4,0)'); g.addColorStop(0.75, 'rgba(20,10,4,.06)'); g.addColorStop(1, 'rgba(20,10,4,.4)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  const letters = (x, s, px, y, size, fill, edge, shadow) => {
    const lw = size * 0.16;
    x.font = `italic 900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (shadow) { x.fillStyle = x.strokeStyle = shadow; x.lineWidth = lw; const d = size * 0.07; x.strokeText(s, px + d, y + d); x.fillText(s, px + d, y + d); }
    if (edge) { x.strokeStyle = edge; x.lineWidth = lw; x.strokeText(s, px, y); }
    x.fillStyle = fill; x.fillText(s, px, y);
  };

  // 動く板の前の面：裏から光る、アクリルの印刷
  const deckFaceTex = () => paint(2048, 128, (x, w, h) => {
    x.fillStyle = INK.red; x.fillRect(0, 0, w, h);
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {          // 両わきの、斜めのしま。外へ向かって太くなる
      const px = w / 2 + s * (420 + i * 96), t = 26 + i * 6;
      x.fillStyle = i % 2 ? INK.gold : INK.cream;
      x.beginPath(); x.moveTo(px, h); x.lineTo(px + s * 60, 0); x.lineTo(px + s * (60 + t), 0); x.lineTo(px + s * t, h); x.fill();
    }
    letters(x, 'COIN PARK', w / 2, h * 0.53, 88, INK.cream, INK.brown, INK.gold);
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(30,8,0,.45)'); g.addColorStop(0.35, 'rgba(30,8,0,0)'); g.addColorStop(1, 'rgba(30,8,0,.35)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  // 木目
  function wood(x, w, h, seed, base) {
    const rnd = seeded(seed);
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    const waves = Array.from({ length: 4 }, () => [rnd() * h, 60 + rnd() * 120, 0.002 + rnd() * 0.004, rnd() * 6]);
    for (let y0 = -40; y0 < h + 40; y0 += 2 + rnd() * 6) {
      x.strokeStyle = rnd() < 0.62 ? `rgba(20,9,3,${0.12 + rnd() * 0.4})` : `rgba(176,112,62,${0.06 + rnd() * 0.2})`;
      x.lineWidth = 0.6 + rnd() * 2.2;
      x.beginPath();
      for (let px = 0; px <= w; px += 32) {
        let y = y0;
        for (const [c, s, f, p] of waves) y += Math.exp(-(((y0 - c) / s) ** 2)) * Math.sin(px * f + p) * 26;
        if (px) x.lineTo(px, y); else x.moveTo(px, y);
      }
      x.stroke();
    }
  }
  // 3本のしまが、奥の上から手前へ、流れ落ちる
  function sweep(x, p, t) {
    [INK.cream, INK.red, INK.gold].forEach((c, i) => {
      const o = i * t * 1.22;
      x.strokeStyle = c; x.lineWidth = t; x.lineCap = 'butt';
      x.beginPath(); x.moveTo(p[0] + o, p[1]); x.bezierCurveTo(p[2] + o, p[3] - o, p[4] + o, p[5] - o, p[6], p[7] - o); x.stroke();
    });
  }
  const sideTex = () => paint(2048, 820, (x, w, h) => {              // 内側の側板
    wood(x, w, h, 17, '#4a2a17');
    sweep(x, [180, -10, 330, 560, 560, 690, 2060, 690], 46);
    const g = x.createLinearGradient(0, 0, w * 0.35, 0);
    g.addColorStop(0, 'rgba(10,4,0,.62)'); g.addColorStop(1, 'rgba(10,4,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const outerTex = () => paint(2048, 620, (x, w, h) => {             // 外側の側板（横から見たとき）
    wood(x, w, h, 29, '#573319');
    sweep(x, [-20, 470, 500, 470, 900, 470, 2060, 200], 40);
    letters(x, 'COIN PARK', 660, 190, 150, INK.cream, INK.brown, INK.red);
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(10,4,0,0)'); g.addColorStop(1, 'rgba(10,4,0,.7)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  // 奥の印刷ガラス：夕暮れの遊園地
  const glassTex = () => paint(2048, 568, (x, w, h) => {
    const rnd = seeded(77), hy = h * 0.86;
    const disc = (px, py, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); };
    x.fillStyle = INK.night; x.fillRect(0, 0, w, h);
    const sx = w * 0.4;                                             // 沈む日と、光の輪
    for (const [r, c] of [[900, INK.teal], [690, '#3d7a62'], [520, INK.gold], [395, INK.orange], [285, INK.red], [180, INK.cream]]) disc(sx, hy, r, c);
    for (let r = 0, y = hy; y > hy - 230; y -= 11, r++) for (let px = (r % 2) * 6; px < w; px += 12) disc(px, y, 4.6 * (1 - (hy - y) / 230), 'rgba(43,26,16,.2)');   // 網点
    for (let i = 0; i < 46; i++) { const s = 1 + rnd() * 2.4, px = rnd() < 0.3 ? rnd() * 180 : w * 0.7 + rnd() * w * 0.3; disc(px, rnd() * h * 0.5, s, INK.cream); }
    // ジェットコースター
    const top = (px) => hy - 62 - 190 * Math.exp(-(((px - 240) / 150) ** 2)) - 120 * Math.exp(-(((px - 610) / 110) ** 2)) - 62 * Math.exp(-(((px - 900) / 90) ** 2));
    x.strokeStyle = INK.brown;
    for (let px = 10; px < 1070; px += 34) {
      x.lineWidth = 4; x.beginPath(); x.moveTo(px, top(px)); x.lineTo(px, hy); x.stroke();
      x.lineWidth = 2;
      for (let y = hy; y > top(px) + 20; y -= 46) { x.beginPath(); x.moveTo(px, y); x.lineTo(px + 34, Math.max(top(px + 34), y - 46)); x.moveTo(px, Math.max(top(px), y - 46)); x.lineTo(px + 34, y); x.stroke(); }
    }
    for (const [o, c, l] of [[0, INK.brown, 14], [-3, INK.cream, 5]]) {
      x.strokeStyle = c; x.lineWidth = l; x.beginPath();
      for (let px = 0; px <= 1080; px += 8) { if (px) x.lineTo(px, top(px) + o); else x.moveTo(px, top(px) + o); }
      x.stroke();
    }
    for (let i = 0; i < 4; i++) {                                   // 車両と、手をあげた人
      const px = 330 + i * 46;
      x.save(); x.translate(px, top(px) - 6); x.rotate(Math.atan2(top(px + 5) - top(px - 5), 10));
      x.strokeStyle = INK.brown;
      for (const q of [-9, 9]) { disc(q, -34, 6.5, INK.brown); x.fillRect(q - 5, -30, 10, 14); x.lineWidth = 4; x.beginPath(); x.moveTo(q - 4, -26); x.lineTo(q - 11, -48); x.moveTo(q + 4, -26); x.lineTo(q + 11, -46); x.stroke(); }
      x.fillStyle = i ? INK.red : INK.gold; x.lineWidth = 3; x.beginPath(); x.moveTo(-21, -20); x.lineTo(21, -20); x.lineTo(18, 0); x.lineTo(-18, 0); x.closePath(); x.fill(); x.stroke();
      x.restore();
    }
    // 観覧車
    const cx = w * 0.76, cy = h * 0.46, R = h * 0.4;
    x.strokeStyle = INK.brown; x.lineWidth = 15; x.beginPath(); x.moveTo(cx - 120, hy); x.lineTo(cx, cy); x.lineTo(cx + 120, hy); x.stroke();
    x.strokeStyle = INK.cream;
    for (const [r, l] of [[R, 7], [R * 0.86, 3], [R * 0.4, 3]]) { x.lineWidth = l; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + 0.12, ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R;
      x.strokeStyle = INK.cream; x.lineWidth = 3; x.beginPath(); x.moveTo(cx, cy); x.lineTo(ex, ey); x.stroke();
      if (i % 2) continue;
      x.fillStyle = [INK.red, INK.gold, INK.cream, INK.orange][(i / 2) % 4]; x.strokeStyle = INK.brown; x.lineWidth = 4;
      x.beginPath(); x.moveTo(ex - 20, ey + 12); x.arc(ex, ey + 12, 20, Math.PI, 0); x.lineTo(ex + 16, ey + 38); x.lineTo(ex - 16, ey + 38); x.closePath(); x.fill(); x.stroke();
    }
    disc(cx, cy, 22, INK.gold); x.stroke();
    // テント
    for (const [tx, tw, th, c] of [[1130, 150, 120, INK.red], [1290, 110, 84, INK.teal], [1845, 170, 132, INK.red], [1985, 110, 80, INK.orange]]) {
      for (let i = 0; i < 8; i++) { const a = tx - tw / 2 + (i * tw) / 8, b = a + tw / 8; x.fillStyle = i % 2 ? c : INK.cream; x.beginPath(); x.moveTo(tx, hy - th); x.lineTo(b, hy - th * 0.45); x.lineTo(b, hy); x.lineTo(a, hy); x.lineTo(a, hy - th * 0.45); x.fill(); }
      x.strokeStyle = INK.brown; x.lineWidth = 4; x.beginPath(); x.moveTo(tx - tw / 2 - 8, hy - th * 0.45); x.lineTo(tx, hy - th); x.lineTo(tx + tw / 2 + 8, hy - th * 0.45); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(tx, hy - th); x.lineTo(tx, hy - th - 26); x.stroke();
      x.fillStyle = INK.gold; x.beginPath(); x.moveTo(tx, hy - th - 28); x.lineTo(tx + 26, hy - th - 20); x.lineTo(tx, hy - th - 12); x.fill();
    }
    // 地面、木、風船
    x.fillStyle = INK.brown; x.fillRect(0, hy - 2, w, h - hy + 2);
    for (let px = -10; px < w; px += 16 + rnd() * 26) disc(px, hy + 2, 7 + rnd() * 15, INK.brown);
    for (let px = 20; px < w; px += 58) disc(px, hy + 34 + Math.sin(px * 0.01) * 6, 5, INK.gold);
    for (const [px, py, c] of [[1035, 150, INK.red], [1078, 118, INK.gold], [1098, 176, INK.cream]]) {
      x.strokeStyle = INK.brown; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py + 30); x.quadraticCurveTo(px + 12, py + 90, 1066, hy - 60); x.stroke();
      x.fillStyle = c; x.beginPath(); x.ellipse(px, py, 23, 29, 0, 0, TAU); x.fill();
    }
  });

  // 看板：裏の蛍光灯の明るさに、むらがある
  const signTex = () => paint(2048, 196, (x, w, h) => {
    x.fillStyle = INK.red; x.fillRect(0, 0, w, h);
    x.fillStyle = INK.deep;
    for (let i = -8; i <= 8; i++) { x.beginPath(); x.moveTo(w / 2, h * 1.9); x.lineTo(w / 2 + i * 190 - 46, -10); x.lineTo(w / 2 + i * 190 + 46, -10); x.fill(); }
    letters(x, 'COIN PARK', w / 2, h * 0.53, 158, INK.cream, INK.brown, INK.gold);
    letters(x, 'メダル', 250, h * 0.3, 60, INK.cream, INK.brown, null); letters(x, 'コーナー', 250, h * 0.7, 60, INK.gold, INK.brown, null);
    letters(x, 'MEDAL', w - 250, h * 0.3, 60, INK.cream, INK.brown, null); letters(x, 'PUSHER', w - 250, h * 0.7, 60, INK.gold, INK.brown, null);
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(30,6,0,.5)'); g.addColorStop(0.4, 'rgba(255,220,150,.12)'); g.addColorStop(1, 'rgba(30,6,0,.45)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  // 台のわきの、樹脂の棚。左右で、貼ってあるシールがちがう
  const shelfTex = (side) => paint(256, 2400, (x, w, h) => {
    const rnd = seeded(side > 0 ? 61 : 62);
    x.fillStyle = '#cbb88f'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(70,40,15,${rnd() * 0.06})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 60, 20 + rnd() * 120, 0, 0, TAU); x.fill(); }
    for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(60,35,15,${0.08 + rnd() * 0.2})`; x.lineWidth = 0.6 + rnd(); const px = rnd() * w, py = rnd() * h; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 70, py + (rnd() - 0.5) * 120); x.stroke(); }
    const label = (y, hh, bg, rot, fn) => { x.save(); x.translate(w / 2, y); x.rotate(rot); x.fillStyle = 'rgba(40,20,5,.3)'; x.fillRect(-98, -hh / 2 + 4, 200, hh); x.fillStyle = bg; x.fillRect(-100, -hh / 2, 200, hh); fn(); x.restore(); };
    const line = (s, y, px, c) => { x.font = `900 ${px}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(s, 0, y, 184); };
    if (side < 0) {
      label(1180, 236, INK.gold, -0.015, () => { x.fillStyle = INK.brown; x.fillRect(-100, -118, 200, 62); line('おねがい', -86, 40, INK.gold); line('台を', -22, 48, INK.brown); line('ゆらさ', 32, 48, INK.brown); line('ないで', 86, 48, INK.brown); });
    } else {
      label(860, 200, '#f1ead8', 0.02, () => { x.strokeStyle = INK.red; x.lineWidth = 8; x.strokeRect(-90, -90, 180, 180); line('メダル', -36, 52, INK.red); line('専用', 34, 64, INK.red); });
    }
    const g = x.createLinearGradient(0, 0, 0, h * 0.4);
    g.addColorStop(0, 'rgba(20,8,0,.65)'); g.addColorStop(1, 'rgba(20,8,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  // 手前の操作台
  const consoleTex = () => paint(1024, 512, (x, w, h) => {
    x.fillStyle = '#cbb88f'; x.fillRect(0, 0, w, h);
    x.fillStyle = INK.red; x.fillRect(0, 26, w, 18); x.fillStyle = INK.gold; x.fillRect(0, 50, w, 10);
    letters(x, 'とれたメダルは、ここから出ます', w / 2, 112, 40, INK.brown, null, null);
  });

  // ポケット：受け口の底と、台の上のふちの印刷
  const chuteTex = (lucky) => paint(512, 176, (x, w, h) => {
    x.fillStyle = lucky ? '#1d7a55' : INK.gold; x.fillRect(0, 0, w, h);
    x.fillStyle = lucky ? '#2a9a6c' : '#f3c65a';
    for (let i = 0; i < 9; i += 2) { x.beginPath(); x.moveTo(w / 2, -60); x.lineTo(i * 62 - 20, h); x.lineTo(i * 62 + 42, h); x.fill(); }
    letters(x, lucky ? 'LUCKY JP' : 'JACKPOT', w / 2, h * 0.52, 84, lucky ? '#f4ffe9' : INK.red, lucky ? '#0b3323' : INK.cream, INK.brown);
  });
  const lipTex = () => paint(256, 64, (x, w, h) => {
    x.fillStyle = INK.gold; x.fillRect(0, 0, w, h);
    x.fillStyle = INK.red;
    for (let i = -2; i < 9; i++) { x.beginPath(); x.moveTo(i * 36, 0); x.lineTo(i * 36 + 18, 0); x.lineTo(i * 36 + 50, h); x.lineTo(i * 36 + 32, h); x.fill(); }
    rub(x, 0, -20, w, h, 90, '#8d877c', 31);
  });

  // 受け口の、左右の案内：メダル1枚が、何枚分になるか
  const payTex = (rows) => paint(320, 176, (x, w, h) => {
    x.fillStyle = INK.brown; x.fillRect(0, 0, w, h);
    x.fillStyle = INK.red; x.fillRect(0, 0, w, 12); x.fillRect(0, h - 12, w, 12);
    rows.forEach(([v, s], i) => {
      const cx = w * (rows.length > 1 ? 0.25 + i * 0.5 : 0.5), m = MEDAL[v];
      x.fillStyle = v === 10 ? MEDAL[1].base : m.dark; x.beginPath(); x.arc(cx, 66, 42, 0, TAU); x.fill();
      x.fillStyle = m.base; x.beginPath(); x.arc(cx, 66, 35, 0, TAU); x.fill();
      x.font = `900 40px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = v === 10 ? m.hi : m.dark; x.fillText(String(v), cx, 69);
      x.font = `900 36px ${FONT}`; x.fillStyle = INK.cream; x.fillText(s, cx, 136);
    });
  });

  // 投入口の銘板
  const plateTex = () => paint(256, 72, (x, w, h) => {
    x.fillStyle = INK.brown; x.fillRect(0, 0, w, h);
    x.strokeStyle = INK.gold; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12);
    letters(x, 'メダル入口', w / 2, h / 2 + 2, 40, INK.cream, null, null);
  });

  /* ───── メダル：表の絵・側面のぎざぎざ・浮き彫りの高さを、1枚の絵にまとめる ───── */
  const MEDAL = {
    1: { base: '#d2a24c', dark: '#7c5318', hi: '#eac276', label: '' },        // 真ちゅう
    3: { base: '#ccd2d8', dark: '#5f6871', hi: '#eef1f4', label: '3' },       // 銀貨
    10: { base: '#c22f1b', dark: '#5d0f07', hi: '#f0cf86', label: '10' },     // 赤いメダル（ふちは、真ちゅう）
  };
  const FACE = 512, SHEET = 640;                              // 上の 512 が面、下の帯が側面
  function wheel(x, r) {                                      // 観覧車の紋章
    x.lineWidth = 12; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke();
    x.lineWidth = 9;
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI + 0.2, c = Math.cos(a) * r, s = Math.sin(a) * r; x.beginPath(); x.moveTo(-c, -s); x.lineTo(c, s); x.stroke(); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 17, 0, TAU); x.fill(); }
    x.beginPath(); x.arc(0, 0, 24, 0, TAU); x.fill();
    x.lineWidth = 14; x.beginPath(); x.moveTo(-62, r + 46); x.lineTo(0, 0); x.lineTo(62, r + 46); x.moveTo(-84, r + 46); x.lineTo(84, r + 46); x.stroke();
  }
  function relief(x, v) {                                     // 面の浮き彫り。色は、呼ぶ側が決める
    x.save(); x.translate(256, 256);
    x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 204, 0, TAU); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (MEDAL[v].label) {
      x.font = `900 ${v === 10 ? 210 : 260}px ${FONT}`; x.fillText(MEDAL[v].label, 0, 14);
      x.beginPath(); x.arc(0, 0, 168, 0, TAU); x.stroke();
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; x.beginPath(); x.arc(Math.cos(a) * 186, Math.sin(a) * 186, 7, 0, TAU); x.fill(); }
    } else {
      x.save(); x.translate(0, -12); wheel(x, 112); x.restore();
      x.font = `900 38px ${FONT}`;
      [...'COINPARK'].forEach((c, i) => { x.save(); x.rotate((i - 3.5 + (i > 3 ? 0.5 : -0.5)) * 0.27); x.fillText(c, 0, -174); x.restore(); });
    }
    x.restore();
  }
  function medalTex(v) {
    const m = MEDAL[v], brass = MEDAL[1].base;
    const col = paint(FACE, SHEET, (x) => {
      const rnd = seeded(40 + v);
      x.fillStyle = v === 10 ? brass : m.base; x.fillRect(0, 0, FACE, SHEET);
      x.fillStyle = m.base; x.beginPath(); x.arc(256, 256, 226, 0, TAU); x.fill();
      // 浮き彫りのまわりに、たまった汚れ
      x.fillStyle = x.strokeStyle = x.shadowColor = m.dark; x.shadowBlur = 12; x.globalAlpha = 0.55;
      relief(x, v); x.beginPath(); x.arc(256, 256, 226, 0, TAU); x.lineWidth = 8; x.stroke();
      x.shadowBlur = 0; x.globalAlpha = 1; x.fillStyle = x.strokeStyle = m.hi; relief(x, v);
      for (let i = 0; i < 70; i++) {
        x.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(30,15,0,.16)'; x.lineWidth = 0.8 + rnd() * 1.5;
        const a = rnd() * TAU, px = 256 + (rnd() - 0.5) * 420, py = 256 + (rnd() - 0.5) * 420, l = 20 + rnd() * 90;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
      }
      x.fillStyle = m.base; x.fillRect(0, 520, FACE, 120);
      if (v === 10) { x.fillStyle = brass; for (let i = 0; i < 8; i++) x.fillRect(i * 64, 520, 24, 120); }
      x.fillStyle = m.dark; x.globalAlpha = 0.5; for (let i = 0; i < 64; i++) x.fillRect(i * 8, 536, 3, 80); x.globalAlpha = 1;
    });
    const hgt = paint(FACE, SHEET, (x) => {
      x.fillStyle = '#fff'; x.fillRect(0, 0, FACE, SHEET);
      x.fillStyle = '#3a3a3a'; x.beginPath(); x.arc(256, 256, 226, 0, TAU); x.fill();
      x.fillStyle = x.strokeStyle = '#d8d8d8'; relief(x, v);
    }, false);
    return [col, hgt];
  }
  // 角を落とした、円い板。面と側面で、上の絵の別の場所を使う
  function medalGeo(R, th, n) {
    const P = [], N = [], U = [], h = th / 2, c = 0.75, k = Math.SQRT1_2;
    const ring = (r, y, ny, nr, uv) => (a) => [[Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * nr, ny, Math.sin(a) * nr], uv(a, r)];
    const face = (a, r) => [(256 + (Math.cos(a) * r * 252) / R) / FACE, 1 - (256 + (Math.sin(a) * r * 252) / R) / SHEET];
    const edge = (y) => (a) => [a / TAU, 1 - (576 - y * 16) / SHEET];
    const strips = [
      [ring(0, h, 1, 0, face), ring(R - c, h, 1, 0, face)],
      [ring(R - c, h, k, k, face), ring(R, h - c, k, k, face)],
      [ring(R, h - c, 0, 1, edge(1.7)), ring(R, c - h, 0, 1, edge(-1.7))],
      [ring(R, c - h, -k, k, face), ring(R - c, -h, -k, k, face)],
      [ring(R - c, -h, -1, 0, face), ring(0, -h, -1, 0, face)],
    ];
    const put = (q) => { P.push(...q[0]); N.push(...q[1]); U.push(...q[2]); };
    strips.forEach(([A, B], s) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, b = ((i + 1) / n) * TAU;
        if (s !== 4) { put(A(a)); put(B(b)); put(B(a)); }
        if (s !== 0) { put(A(a)); put(A(b)); put(B(b)); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return g;
  }

  function create(o) {
    const THREE = window.THREE;
    if (!THREE) return null;
    const { canvas, W, H, R, ZD, GUTTER_Y, SW, SH } = o;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    if (!renderer.getContext()) return null;

    let lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (o.onLost) o.onLost(); });

    const small = window.matchMedia && matchMedia('(max-width: 600px)').matches;   // スマホは少し軽くする
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.setSize(SW, SH, false);
    // 全画面では、画面いっぱいに描く（Stage.frame が、もとの枠の位置を決める）
    let F = null, sized = '';
    const fitRes = () => {
      const on = Stage.docked(), k = `${on}|${canvas.clientWidth}x${canvas.clientHeight}`;
      if (k === sized && !dirty) return;
      sized = k; dirty = false;
      const box = canvas.parentElement; F = on ? Stage.frame(box, SW / SH) : null;
      const px = on ? F.W * F.H : SW * SH;
      renderer.setPixelRatio(Math.min(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2) * (on ? 1 : Math.max(1, Math.min(1.6, canvas.clientWidth / SW))), Math.sqrt(fin.px / px)));      // 枠が SW より大きく出るときは、その分だけ細かく描く
      renderer.setSize(on ? F.W : SW, on ? F.H : SH, false);
      Stage.aim(camera, F, SW / SH);
    };
    let dirty = false;
    window.addEventListener('resize', () => { dirty = true; });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const fin = Finish3D.make(renderer, () => { dirty = true; }); fin.fresh('pusher');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1410);

    // カメラの位置は、ここだけ変えれば調整できる
    // 視点のプリセット。pos=カメラの位置 / look=見る先 / sway=ゆらぎの強さ
    const VIEWS = {
      angle: { label: '斜め', fov: 44, pos: [0, 410, 900], look: [0, 40, 232], sway: 1 },
      top: { label: '真上', fov: 44, pos: [0, 830, 290], look: [0, 0, 250], sway: 0.15 },
      front: { label: '手前', fov: 52, pos: [0, 170, 760], look: [0, 22, 210], sway: 1 },
      side: { label: '横', fov: 44, pos: [-660, 310, 300], look: [0, 10, 250], sway: 0.5 },
    };
    let viewName = 'angle';
    const cur = { fov: VIEWS.angle.fov, pos: [...VIEWS.angle.pos], look: [...VIEWS.angle.look], sway: 1 };
    const camera = new THREE.PerspectiveCamera(cur.fov, SW / SH, 20, 4000);
    camera.position.set(...cur.pos);
    camera.lookAt(...cur.look);
    camera.updateMatrixWorld();
    const shot = { scene, camera };
    let lastT = 0;

    /* ───── 映り込み：木の筐体の中に、白い蛍光灯 ───── */
    {
      const es = new THREE.Scene();
      es.add(new THREE.Mesh(new THREE.BoxGeometry(40, 30, 40), new THREE.MeshBasicMaterial({ color: lin(0x4a3524), side: THREE.BackSide })));
      const lamp = (w, h, x, y, z, k, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: lin(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
      lamp(26, 2.2, 0, 13, -9, 11, 0xfff2da); lamp(22, 2.2, 0, 14, 7, 7, 0xffffff);
      lamp(3, 14, -18, 5, 6, 3, 0xffe2b0); lamp(3, 14, 18, 5, -4, 3, 0xffe2b0); lamp(24, 7, 0, 3, -19, 1.6, 0xd8512c);
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(es, 0.02).texture;
      pm.dispose();
    }

    /* ───── 照明 ───── */
    const ambient = new THREE.AmbientLight(lin(0xffe4c0), 0.25);
    const hemi = new THREE.HemisphereLight(lin(0xfff0da), lin(0x4a2412), 0.45);
    const sun = new THREE.DirectionalLight(lin(0xfff4e2), 1.7);
    sun.position.set(-120, 460, 250);
    sun.target.position.set(0, 0, 230);
    sun.castShadow = true;
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -290, right: 290, top: 320, bottom: -330, near: 50, far: 900 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.4;
    const rimFront = new THREE.PointLight(lin(0xffdca0), 0.7, 420, 1.6);
    rimFront.position.set(0, 60, H + 50);
    const rimBack = new THREE.PointLight(lin(0xffc98a), 0.9, 420, 1.4);       // 看板の下の、蛍光灯
    rimBack.position.set(0, 226, 40);
    scene.add(ambient, hemi, sun, sun.target, rimFront, rimBack);

    /* ───── 形の部品 ───── */
    const dummy = new THREE.Object3D();
    // 色つきの頂点で、1つの形にまとめる（描画の回数を減らす）
    function bin() {
      const P = [], N = [], C = [];
      return {
        add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
          const g = geo.index ? geo.toNonIndexed() : geo.clone();
          dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.setScalar(1); dummy.updateMatrix(); g.applyMatrix4(dummy.matrix);
          const p = g.attributes.position, n = g.attributes.normal;
          for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(color.r, color.g, color.b); }
        },
        mesh(mat, parent) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
          g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
          g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
          const m = new THREE.Mesh(g, mat);
          m.castShadow = m.receiveShadow = true; parent.add(m);
          return m;
        },
      };
    }
    // 角の丸い板（中心が原点、厚みは z）
    function slab(w, h, d, r = 3, bev = 1) {
      const s = new THREE.Shape(), a = w / 2 - bev, b = h / 2 - bev, q = Math.max(0.01, Math.min(r, a, b)), Q = Math.PI / 2;
      s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.absarc(a - q, -b + q, q, -Q, 0); s.lineTo(a, b - q); s.absarc(a - q, b - q, q, 0, Q);
      s.lineTo(-a + q, b); s.absarc(-a + q, b - q, q, Q, Q * 2); s.lineTo(-a, -b + q); s.absarc(-a + q, -b + q, q, Q * 2, Q * 3);
      const g = new THREE.ExtrudeGeometry(s, { depth: d - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 5 });
      g.translate(0, 0, -(d - bev * 2) / 2);
      return g;
    }
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cyl = (r, l, n = 16, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n);
    const lathe = (pts, n) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n);
    const COL = { steel: lin(0xb9b6b0), dark: lin(0x3a3733), red: lin(0xb83318), cream: lin(0xc7b489), black: lin(0x14100d), gold: lin(0xc79a45), wood: lin(0x3c2112) };
    const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.88, roughness: 0.3, envMapIntensity: 0.9 });
    const plasticMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.38, envMapIntensity: 0.55 });
    const metal = bin(), plastic = bin();
    const upperM = bin(), upperP = bin();                                    // 看板まわり（台に、大きな影を落とさない）
    // ねじ：頭のみぞの向きは、1本ずつちがう
    const srnd = seeded(12);
    function screw(b, x, y, z, up) {
      const a = srnd() * 3, r = 2.1;
      if (up) { b.add(cyl(r, 1.2, 12, r * 1.15), COL.steel, x, y + 0.4, z); b.add(box(r * 1.7, 0.3, 0.6), COL.black, x, y + 1.02, z, 0, a, 0); }
      else { b.add(cyl(r, 1.2, 12, r * 1.15), COL.steel, x, y, z + 0.4, Math.PI / 2); b.add(box(r * 1.7, 0.6, 0.3), COL.black, x, y, z + 1.02, 0, 0, a); }
    }
    const flat = (map, roughness = 0.5, tint = 0xffffff) => new THREE.MeshStandardMaterial({ map, color: lin(tint), metalness: 0, roughness, envMapIntensity: 0.4 });
    const panel = (w, h, mat, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; scene.add(m); return m; };
    // 裏から光る印刷（絵が、そのまま光る）
    const litMat = (map, k, tint = 0xffffff) => new THREE.MeshStandardMaterial({ map, color: lin(tint), emissiveMap: map, emissive: 0xffffff, emissiveIntensity: k, metalness: 0, roughness: 0.25, envMapIntensity: 0.35 });

    /* ───── 筐体 ───── */
    const X1 = W / 2 + 70, Z0 = -50, Z1 = 800, ZL = Z1 - Z0, ZM = (Z0 + Z1) / 2;      // 側板の位置／奥／手前
    const inner = flat(sideTex(), 0.34);
    panel(ZL, 340, inner, X1, 170, ZM, 0, -Math.PI / 2);
    const left = panel(ZL, 340, inner, -X1, 170, ZM, 0, Math.PI / 2);
    { const u = left.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); }      // 左右対称に
    panel(ZL, 257, flat(outerTex(), 0.4), -X1 - 2, -112, ZM, 0, -Math.PI / 2);
    plastic.add(slab(4, 12, ZL, 1, 0.8), COL.red, -X1, 15, ZM);              // 左の側板の、上のふち（横から見たとき）
    upperP.add(box(X1 * 2, 370, 6), COL.wood, 0, 160, Z0 - 3);              // 奥の板
    upperP.add(box(W + 40, 96, 2), COL.black, 0, 82, Z0 + 3);               // 投入口の通る、暗いすき間

    // 奥の印刷ガラスと、その枠
    const glass = litMat(glassTex(), 0.42);
    panel(404, 112, glass, 0, 190, Z0 + 10);
    for (const s of [-1, 1]) {
      upperM.add(slab(420, 7, 8, 2), COL.steel, 0, 190 + s * 59, Z0 + 11);
      upperM.add(slab(7, 126, 8, 2), COL.steel, s * 205, 190, Z0 + 11);
      for (const y of [-40, 40]) screw(upperM, s * 205, 190 + y, Z0 + 15);
    }
    // 看板
    const HY = 278;
    upperP.add(slab(456, 58, 40, 7, 2), COL.wood, 0, HY, Z0 + 22);
    upperM.add(slab(424, 44, 3, 4), COL.gold, 0, HY, Z0 + 43);
    const sign = litMat(signTex(), 0.5);
    panel(398, 38, sign, 0, HY, Z0 + 45);
    const tube = new THREE.Mesh(cyl(3.2, 360, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.4, 2.05) }));
    tube.rotation.z = Math.PI / 2; tube.position.set(0, HY - 34, Z0 + 28); scene.add(tube);
    for (const s of [-1, 1]) upperP.add(box(12, 11, 10), COL.cream, s * 184, HY - 33, Z0 + 28);
    // 看板のまわりの電球
    const spots = [];
    for (let i = 0; i < 25; i++) spots.push([-216 + i * 18, HY + 25]);
    spots.push([221, HY + 9], [221, HY - 9]);
    for (let i = 24; i >= 0; i--) spots.push([-216 + i * 18, HY - 25]);
    spots.push([-221, HY - 9], [-221, HY + 9]);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(3.1, 10, 8), new THREE.MeshBasicMaterial(), spots.length);
    const BULB = { on: lin(0xffe9b0).multiplyScalar(1.7), fever: lin(0xffb35c).multiplyScalar(2.2), off: lin(0x6e5230) };
    spots.forEach(([x, y], i) => {
      dummy.position.set(x, y, Z0 + 43); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix); bulbs.setColorAt(i, BULB.off);
      upperM.add(cyl(3.9, 2, 12), COL.gold, x, y, Z0 + 42.4, Math.PI / 2);
    });
    scene.add(bulbs);

    // 下の台
    panel(W, H, new THREE.MeshStandardMaterial({ map: floorTex(W, H), color: lin(0xdcdcdc), metalness: 0.62, roughness: 0.46, envMapIntensity: 0.55 }), 0, 0, H / 2, -Math.PI / 2);
    // 台のわき：ステンレスの囲い、赤い樹脂のふち、棚
    const SW2 = X1 - W / 2 - 5;                                              // 棚の幅
    for (const s of [-1, 1]) {
      const zl = H + 4 - Z0, zc = (H + 4 + Z0) / 2;
      metal.add(box(5, 40, zl), COL.steel, s * (W / 2 + 2.6), 6, zc);
      plastic.add(slab(9, 6, zl, 3, 1.6), COL.red, s * (W / 2 + 3.4), 28, zc);
      for (const z of [58, 212, 371, 488]) screw(metal, s * (W / 2 + 13), 17, z, true);
      panel(SW2, 602, flat(shelfTex(s), 0.5, 0xc4c4c4), s * (W / 2 + 5 + SW2 / 2), 17, 250, -Math.PI / 2);
      metal.add(cyl(15, 6, 28, 17), COL.dark, s * 219, 20, 34);              // 回転灯の台座
    }
    // 回転灯（フィーバーのときだけ、光って回る）
    const domeMat = new THREE.MeshStandardMaterial({ color: lin(0xc02412), emissive: lin(0xff3a1c), emissiveIntensity: 0.05, metalness: 0, roughness: 0.12, transparent: true, opacity: 0.72, envMapIntensity: 1.1 });
    const mirrorMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mirrors = [-1, 1].map((s) => {
      const d = new THREE.Mesh(lathe([[12.6, 0], [12, 16], [9.5, 22.5], [5, 26], [0, 27]], 28), domeMat);
      d.position.set(s * 219, 23, 34);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 13, 12, 1, true, 0, Math.PI * 0.8), mirrorMat);
      m.position.set(s * 219, 33, 34);
      scene.add(m, d);
      return m;
    });
    // 回転灯から伸びる、光の筋（フィーバーのときだけ）
    const rayMat = new THREE.MeshBasicMaterial({ color: lin(0xff6a3a), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, map: paint(8, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#666'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) });
    const rays = mirrors.map((m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(4, 62, 330, 24, 1, true), rayMat), g = new THREE.Group(); c.rotation.x = -Math.PI / 2 + 0.1; c.position.set(0, -14, 168); g.position.copy(m.position); g.add(c); g.visible = false; scene.add(g); return g; });

    // きらめき：メダルの上で、ときどき光る。払い出し：前へ落ちたメダルから、金の火花
    const starTex = paint(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.translate(32, 32); const g = x.createRadialGradient(0, 0, 0, 0, 0, 13); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); x.fillStyle = '#fff'; for (let i = 0; i < 2; i++) { x.beginPath(); x.moveTo(0, -31); x.quadraticCurveTo(1.5, -1.5, 31, 0); x.quadraticCurveTo(1.5, 1.5, 0, 31); x.quadraticCurveTo(-1.5, 1.5, -31, 0); x.quadraticCurveTo(-1.5, -1.5, 0, -31); x.fill(); x.scale(0.45, 0.45); x.rotate(Math.PI / 4); } });
    const glints = Array.from({ length: 9 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); m.visible = false; m.userData = { t: 9 }; scene.add(m); return m; });
    let nextGlint = 0, payGlow = 0;
    const SN = 180, sparkP = new Float32Array(SN * 3).fill(-9999), sparks = new Array(SN).fill(null), sparkGeo = new THREE.BufferGeometry(); let sparkAt = 0;
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkP, 3));
    const sparkPts = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: starTex, color: lin(0xffcf6a).multiplyScalar(1.5), size: 17, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    sparkPts.frustumCulled = false; scene.add(sparkPts);
    function effects(s, dt) {
      if (!Stage.calm && s.coins.length && (nextGlint -= dt) < 0) {
        nextGlint = 0.16 + Math.random() * 0.3;
        const g = glints.find((q) => q.userData.t > 1), c = s.coins[Math.floor(Math.random() * s.coins.length)];
        if (g && !c.fall) { const a = Math.random() * 6.28; g.userData = { t: 0, k: (c.v === 10 ? 34 : 24) + Math.random() * 10 }; g.position.set(c.x - W / 2 + Math.cos(a) * R * 0.7, (c.deck ? ZD : (c.z || 0)) + (c.hz || 0) + 5, c.y + Math.sin(a) * R * 0.7); }
      }
      for (const g of glints) { const u = g.userData; u.t += dt / 0.5; g.visible = u.t < 1; if (g.visible) { g.scale.setScalar(u.k * Math.sin(u.t * Math.PI)); g.material.rotation = u.t * 0.7; } }
      payGlow *= Math.exp(-dt * 3.5);
      for (const c of s.coins) {
        if (!c.fall || c.lit3d) continue;
        c.lit3d = true;
        if (c.kind === 'out') continue;
        payGlow = Math.min(3, payGlow + (c.v === 10 ? 1.6 : c.v === 3 ? 0.7 : 0.35));
        for (let i = (Stage.calm ? 2 : c.v === 10 ? 26 : c.v === 3 ? 10 : 5); i > 0; i--) { const a = Math.random() * 6.28, v = 20 + Math.random() * 70; sparks[sparkAt] = [c.x - W / 2, 2, c.y, Math.cos(a) * v, 90 + Math.random() * 130, Math.sin(a) * v * 0.6 + 20, 0.5 + Math.random() * 0.4]; sparkAt = (sparkAt + 1) % SN; }
      }
      for (let i = 0; i < SN; i++) { const q = sparks[i]; if (!q) continue; q[6] -= dt; q[4] -= 420 * dt; q[0] += q[3] * dt; q[1] += q[4] * dt; q[2] += q[5] * dt; if (q[6] <= 0) { sparks[i] = null; q[1] = -9999; } sparkP[i * 3] = q[0]; sparkP[i * 3 + 1] = q[1]; sparkP[i * 3 + 2] = q[2]; }
      sparkGeo.attributes.position.needsUpdate = true;
    }

    // 前のふち：巻いたステンレス。その下は、メダルの受け口
    metal.add(cyl(5, W + 10, 14), COL.steel, 0, -4.6, H + 0.5, 0, 0, Math.PI / 2);
    const chuteA = 0.62;                                                     // 手前へ下る、受け口の底の角度
    plastic.add(box(W + 10, 3, 62), COL.black, 0, -34, H + 32, chuteA);
    plastic.add(box(W + 10, 46, 2), COL.dark, 0, -30, H + 1);
    for (const s of [-1, 1]) {
      metal.add(box(4, 52, 60), COL.steel, s * (W / 2 + 5), -20, H + 30);
      plastic.add(box(SW2 - 1, 50, 62), COL.cream, s * (W / 2 + 5.5 + SW2 / 2), -9, H + 30);
    }
    plastic.add(slab(X1 * 2, 34, 9, 4, 2), COL.red, 0, -22, H + 62);
    panel(X1 * 2, 240, flat(consoleTex()), 0, -6, H + 184, -Math.PI / 2);

    // ジャックポットポケット（前のふちの中央）。幅は、ラッキータイムで広がる
    const jp = new THREE.Group();
    scene.add(jp);
    const jpTex = [chuteTex(false), chuteTex(true)];
    const jpMat = litMat(jpTex[0], 0.4, 0xa0a0a0);
    const jpPlate = new THREE.Mesh(new THREE.PlaneGeometry(1, 31), jpMat);
    jpPlate.rotation.x = -Math.PI / 2 + chuteA; jpPlate.position.set(0, -20.2, H + 17.5);
    const lipMat = new THREE.MeshStandardMaterial({ map: lipTex(), metalness: 0.3, roughness: 0.42, envMapIntensity: 0.5, emissive: lin(0x23b57a), emissiveIntensity: 0 });
    const jpLip = new THREE.Mesh(new THREE.PlaneGeometry(1, 24), lipMat);
    jpLip.rotation.x = -Math.PI / 2; jpLip.position.set(0, 0.4, H - 13); jpLip.receiveShadow = true;
    jp.add(jpPlate, jpLip);
    const jpSides = [-1, 1].map((s) => {                                      // 仕切り
      const b = bin(); b.add(slab(34, 24, 3, 3, 0.8), COL.gold, 0, 0, 0, 0, Math.PI / 2, 0);
      const m = b.mesh(metalMat, jp); m.position.set(0, -18, H + 21); m.userData.s = s;
      return m;
    });

    // 受け口の底に貼った、案内
    for (const [s, rows] of [[-1, [[1, '1枚分'], [3, '3枚分']]], [1, [[10, '10枚分']]]]) {
      const m = panel(rows.length > 1 ? 74 : 44, 31, flat(payTex(rows), 0.4, 0xd0d0d0), s * (W / 2 - 46), -20.6, H + 17.5, -Math.PI / 2 + chuteA);
      if (rows.length < 2) { const u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 0.2 + u.getX(i) * 0.6); }
    }

    // 棚に置いてある、メダルのカップ
    const CUP = { x: 217, z: 452 };
    {
      const c = new THREE.Mesh(lathe([[0, 0.5], [18, 0.5], [19, 2], [24, 40], [25.6, 40.5], [25.6, 43], [23.4, 43], [22.6, 40], [18, 4]], 32),
        new THREE.MeshStandardMaterial({ color: lin(0x1f6d64), roughness: 0.3, metalness: 0, envMapIntensity: 0.6, side: THREE.DoubleSide }));
      c.position.set(CUP.x, 17, CUP.z); c.castShadow = c.receiveShadow = true; scene.add(c);
    }

    /* ───── 動く板 ───── */
    const DL = 300;                                                       // 板の長さ（奥は、仕切りの下に入って見えない）
    const deck = new THREE.Group();
    scene.add(deck);
    const deckTop = new THREE.Mesh(new THREE.PlaneGeometry(W, DL), new THREE.MeshStandardMaterial({ map: deckTex(W, DL), color: lin(0xd8d8d8), metalness: 0.62, roughness: 0.46, envMapIntensity: 0.6 }));
    deckTop.rotation.x = -Math.PI / 2; deckTop.position.set(0, ZD, -DL / 2); deckTop.receiveShadow = true;
    const faceMat = litMat(deckFaceTex(), 0.3);
    const deckFace = new THREE.Mesh(new THREE.PlaneGeometry(W - 6, ZD - 7), faceMat);
    deckFace.position.set(0, (ZD - 4) / 2 + 0.6, 0.2); deckFace.receiveShadow = true;
    deck.add(deckTop, deckFace);
    {
      const b = bin();
      b.add(box(W, ZD - 0.4, DL - 2), COL.dark, 0, ZD / 2 - 0.2, -DL / 2 - 1);
      b.add(slab(W, 4.4, 5, 1.6, 0.8), COL.steel, 0, ZD - 2.3, -0.6);                // 前の角の、当て金
      b.add(box(W, 2.2, 2.4), COL.steel, 0, 1.3, -0.4);
      b.mesh(metalMat, deck);
    }
    const lenses = new THREE.InstancedMesh(new THREE.SphereGeometry(2.3, 12, 8), new THREE.MeshBasicMaterial(), 10);        // 前の面の、ランプ
    for (let i = 0; i < 10; i++) {
      dummy.position.set((i < 5 ? -1 : 1) * (72 + (i % 5) * 23), 11.4, 0.4); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 0.6); dummy.updateMatrix();
      lenses.setMatrixAt(i, dummy.matrix); lenses.setColorAt(i, BULB.off);
    }
    lenses.frustumCulled = false; deck.add(lenses);
    // 仕切り：板の上をこする、ステンレスの板。メダルは、ここより奥へ行かない
    metal.add(slab(W, 13, 2.4, 1, 0.6), COL.steel, 0, ZD + 7.2, -2.2);
    metal.add(box(W, 1.6, 44), COL.steel, 0, ZD + 13, -24);
    for (const x of [-158, -96, 101, 160]) screw(metal, x, ZD + 8, -0.9);

    // 投入口：横のレールを走る台車に、投入ユニットがついている。メダルは、縁を下にしてスリットから入り、斜めのシュートを転がって、手前の台へ倒れ込む
    const PA = { z: -34, h: 96 }, PB = { z: 6, h: 44 };      // シュートに沿った、コインの中心の通り道（始まりは、投入ユニットの中）
    const FACE_Z = -20;                                        // 投入ユニットの前の面
    const tf = (FACE_Z + 0.6 - PA.z) / (PB.z - PA.z);          // 道のうち、前の面から出てくる位置
    const hs = PA.h + (PB.h - PA.h) * tf;                      // スリットの高さ
    const slot = new THREE.Group();
    scene.add(slot);
    const cdz = PB.z - PA.z, cdh = PA.h - PB.h, alpha = Math.atan2(cdh, cdz), clen = Math.hypot(cdz, cdh);
    const cnz = Math.sin(alpha), cny = Math.cos(alpha);
    const ct1 = 1.08, ctm = (tf + ct1) / 2, cl = (ct1 - tf) * clen;
    const cmz = PA.z + cdz * ctm, cmh = PA.h - cdh * ctm;
    {
      const p = bin(), m = bin();
      p.add(slab(62, 62, 18, 9, 2.4), COL.red, 0, hs + 7, FACE_Z - 9.4);                    // 赤い鋳物の箱
      m.add(slab(19, 42, 3, 6, 1), COL.steel, 0, hs, FACE_Z - 0.6);                          // スリットの金具
      m.add(slab(50, 8, 14, 2), COL.dark, 0, hs + 41, FACE_Z - 9);                           // 台車
      for (const sx of [-1, 1]) {
        m.add(cyl(5, 5, 18), COL.steel, sx * 17, hs + 49.5, FACE_Z - 4, Math.PI / 2);          // 車輪
        screw(m, sx * 25, hs - 17, FACE_Z); screw(m, sx * 25, hs + 14, FACE_Z);
        p.add(cyl(4.6, 2.4, 18), COL.black, sx * 20, hs - 2, FACE_Z, Math.PI / 2);              // ランプの台座
      }
      m.add(box(7.4, 1.4, cl), COL.steel, 0, cmh - (R + 0.7) * cny, cmz - (R + 0.7) * cnz, alpha);  // シュートの底
      p.mesh(plasticMat, slot); m.mesh(metalMat, slot);
    }
    const namePlate = new THREE.Mesh(new THREE.PlaneGeometry(44, 12), flat(plateTex()));
    namePlate.position.set(0, hs + 29, FACE_Z + 0.2);
    const slotHole = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 31), new THREE.MeshBasicMaterial());   // コインは縦に入るので、スリットも縦長
    slotHole.position.set(0, hs, FACE_Z + 1.1);
    slot.add(namePlate, slotHole);
    const lampMat = new THREE.MeshBasicMaterial();
    const acrylic = new THREE.MeshStandardMaterial({ color: lin(0xfff0d8), roughness: 0.08, transparent: true, opacity: 0.22, depthWrite: false });
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(3.3, 12, 8), lampMat);
      l.position.set(sx * 20, hs - 2, FACE_Z + 0.8);
      const rl = new THREE.Mesh(box(0.8, 2 * R + 2, cl), acrylic);             // シュートの側面
      rl.position.set(sx * 4.1, cmh, cmz); rl.rotation.x = alpha;
      slot.add(l, rl);
      metal.add(slab(10, 26, 16, 2), COL.dark, sx * (W / 2 + 26), hs + 47, FACE_Z - 12);
    }
    metal.add(box(W + 60, 3, 9), COL.dark, 0, hs + 45.5, FACE_Z - 9);          // レール
    const guideGeo = new THREE.BufferGeometry();
    const guidePos = new Float32Array(6);
    guideGeo.setAttribute('position', new THREE.BufferAttribute(guidePos, 3));
    const guide = new THREE.Line(guideGeo, new THREE.LineDashedMaterial({ color: lin(0xfff0cc), dashSize: 3, gapSize: 3, transparent: true, opacity: 0.55 }));
    guide.frustumCulled = false; scene.add(guide);
    metal.mesh(metalMat, scene); plastic.mesh(plasticMat, scene);
    upperM.mesh(metalMat, scene).castShadow = false; upperP.mesh(plasticMat, scene).castShadow = false;

    /* ───── メダル（種類ごとに1つのメッシュで、まとめて描く） ───── */
    const CAP = 720, TH = 5;
    const K = {};
    const medal = medalGeo(R, TH, small ? 22 : 28);
    // 1枚ずつ、くすみ方が少しちがう
    const TONES = [0xffffff, 0xf4efe8, 0xe6dccd, 0xfffaf0, 0xe0d4c2, 0xf0e8dc, 0xffffff, 0xd6c8b2].map(lin);
    for (const v of [1, 3, 10]) {
      const [map, bumpMap] = medalTex(v);
      const mat = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.5, metalness: v === 10 ? 0.45 : 0.8, roughness: 0.32, envMapIntensity: 1 });
      const mesh = new THREE.InstancedMesh(medal, mat, CAP);
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, TONES[0]); mesh.count = 0;
      scene.add(mesh);
      K[v] = { mesh, th: TH, n: 0 };
      if (v === 10) continue;
      const rnd = seeded(90 + v), n = v === 1 ? 26 : 5, im = new THREE.InstancedMesh(medal, mat, n);      // カップの中のメダル
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, r = Math.sqrt(rnd()) * 9;
        dummy.position.set(CUP.x + Math.cos(a) * r, 50 + (i / n) * 9 + (9 - r) * 0.5, CUP.z + Math.sin(a) * r);
        dummy.rotation.set((rnd() - 0.5) * 1.3, rnd() * 6, (rnd() - 0.5) * 1.3); dummy.scale.setScalar(0.94); dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, TONES[i % 8]);
      }
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    }

    // 傾けて置く（重なって乗り上げたコイン用）。tilt は水平の向き (dx, dz) へ θ だけ持ち上げる
    const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), upY = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();
    function putTilt(v, x, y, z, ry, dx, dz, theta, tone = 0) {
      const k = K[v === 10 ? 10 : v === 3 ? 3 : 1];
      if (k.n >= CAP) return;
      qYaw.setFromAxisAngle(upY, ry);
      axis.set(-dz, 0, dx).normalize();
      qTilt.setFromAxisAngle(axis, theta);
      dummy.position.set(x, y + k.th / 2, z);
      dummy.quaternion.copy(qTilt).multiply(qYaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      k.mesh.setColorAt(k.n, TONES[tone]);
      k.mesh.setMatrixAt(k.n++, dummy.matrix);
    }

    function put(v, x, y, z, ry, scale = 1, tx = 0, tz = 0, tone = 0) {
      const k = K[v === 10 ? 10 : v === 3 ? 3 : 1];
      if (k.n >= CAP) return;
      dummy.position.set(x, y + k.th / 2, z);
      dummy.rotation.set(tx, ry, tz);
      dummy.scale.set(scale, 1, scale);
      dummy.updateMatrix();
      k.mesh.setColorAt(k.n, TONES[tone]);
      k.mesh.setMatrixAt(k.n++, dummy.matrix);
    }

    /* ───── 外から使う関数 ───── */
    const tv = new THREE.Vector3();
    function project(x, y, z = 0) {
      tv.set(x - W / 2, z, y).project(camera);
      const p = Stage.inFrame(tv, F);
      return { x: p.x * SW, y: p.y * SH, s: 1 };
    }

    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ZD);
    const hit = new THREE.Vector3();
    function pick(clientX, clientY, rect) {
      if (F) rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(plane, hit) ? hit.x + W / 2 : null;
    }

    let parallax = 0, parallaxTarget = 0;
    const LIT = {
      idle: lin(0xffd27a).multiplyScalar(1.6), stroke: lin(0x6dffa0).multiplyScalar(1.8), fever: lin(0xffe0a0).multiplyScalar(2.2),
      hole: lin(0xffedb8).multiplyScalar(1.6), holeOff: lin(0x050302), lamp: lin(0xffb636).multiplyScalar(2.4), lampOff: lin(0x7a4a12),
      beacon: lin(0xffc09a).multiplyScalar(3), beaconOff: lin(0x7a3020),
      rim: lin(0xffdca0), rimFever: lin(0xff5a34), rimLucky: lin(0x7dffbe),
    };
    let party = 0;                    // フィーバーの照明の効き具合（0〜1）
    let warm = null;
    let jpLucky = null;

    function render(s) {
      if (lost) return;
      const t = s.clock;
      parallax += (parallaxTarget - parallax) * 0.06;
      const sh = s.shake > 0 ? s.shake * 14 : 0;

      // 視点の切り替えは、なめらかに動かす
      const dtv = Math.min(0.1, Math.max(0.001, t - lastT));
      lastT = t;
      const kv = 1 - Math.exp(-dtv * 5.5);
      const tgt = VIEWS[viewName];
      for (let i = 0; i < 3; i++) {
        cur.pos[i] += (tgt.pos[i] - cur.pos[i]) * kv;
        cur.look[i] += (tgt.look[i] - cur.look[i]) * kv;
      }
      cur.sway += (tgt.sway - cur.sway) * kv;
      cur.fov += (tgt.fov - cur.fov) * kv;
      if (Math.abs(camera.fov - cur.fov) > 0.005) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }

      // 台の手ごたえ：山を押しているときの細かい振動と、板が戻るときの、わずかな沈み込み
      const rb = s.rumble || 0, kk = s.kick || 0;
      const rx = rb ? Math.sin(t * 61) * rb * 2.4 : 0, ry = (rb ? Math.sin(t * 73 + 1) * rb * 2 : 0) - kk * kk * 6;
      camera.position.set(
        cur.pos[0] + (Math.sin(t * 0.45) * 9 + parallax * 34) * cur.sway + (sh ? (Math.random() - 0.5) * sh : 0) + rx,
        cur.pos[1] + Math.sin(t * 0.33) * 4 * cur.sway + (sh ? (Math.random() - 0.5) * sh : 0) + ry,
        cur.pos[2]);
      camera.lookAt(cur.look[0] + parallax * 10 * cur.sway + rx * 2.4, cur.look[1] + ry * 2.2, cur.look[2]);      // 視線そのものを揺らす（位置だけだと、ほとんど動いて見えない）
      camera.updateMatrixWorld();

      // 動く板
      const fever = s.feverT > 0, lucky = s.power.lucky > 0, stroke = s.power.stroke > 0;
      deck.position.z = s.front;
      const pulse = 0.5 + 0.5 * Math.sin(t * 10);                   // 1秒に約1.6回（まぶしくない速さ）
      faceMat.emissiveIntensity = fever ? 1.3 + 0.5 * pulse : 0.3;
      const lens = fever ? LIT.fever : stroke ? LIT.stroke : LIT.idle, ls = Math.floor(t * (fever ? 7 : stroke ? 5 : 1.5));
      for (let i = 0; i < 10; i++) lenses.setColorAt(i, ((i % 5) + 5 - (ls % 5)) % 5 < (fever ? 3 : 1) ? lens : BULB.off);
      lenses.instanceColor.needsUpdate = true;

      // 看板と電球：ふだんは、ゆっくり流れるだけ。フィーバーで、速く明るく
      const step = Math.floor(t * (fever ? 8 : 2.5));
      for (let i = 0; i < spots.length; i++) {
        const q = (i + step) % 3;
        bulbs.setColorAt(i, q === 2 || (q === 1 && !fever) ? BULB.off : fever ? BULB.fever : BULB.on);
      }
      bulbs.instanceColor.needsUpdate = true;
      sign.emissiveIntensity = fever ? 1.5 + 0.3 * pulse : 0.5;
      glass.emissiveIntensity = fever ? 1.3 : 0.42;
      domeMat.emissiveIntensity = fever ? 1.5 : 0.05;
      mirrorMat.color.copy(fever ? LIT.beacon : LIT.beaconOff);
      if (fever) mirrors.forEach((m, i) => { m.rotation.y = t * 7 + i * 1.7; });

      // 投入口
      slot.position.x = s.dropX - W / 2;
      const on = s.slotGlow > 0;
      slotHole.material.color.copy(on ? LIT.hole : LIT.holeOff);
      lampMat.color.copy(on ? LIT.lamp : LIT.lampOff);
      guidePos.set([slot.position.x, PB.h - R, PB.z, slot.position.x, ZD + 3, R + 8]);
      guideGeo.attributes.position.needsUpdate = true;
      guide.computeLineDistances();

      // ジャックポットポケット
      const jw = s.jpX1 - s.jpX0;
      jp.position.x = (s.jpX0 + s.jpX1) / 2 - W / 2;
      jpPlate.scale.x = jpLip.scale.x = jw;
      for (const m of jpSides) m.position.x = m.userData.s * (jw / 2 + 1.5);
      if (jpLucky !== lucky) { jpLucky = lucky; jpMat.map = jpMat.emissiveMap = jpTex[lucky ? 1 : 0]; }
      jpMat.emissiveIntensity = lucky || fever ? 0.85 + 0.3 * Math.sin(t * 6) : 0.22;
      lipMat.emissiveIntensity = lucky ? 0.35 + 0.2 * Math.sin(t * 6) : 0;

      // 照明：フィーバーでは、上の明かりを落として、回転灯の赤い光を盤面に回す
      party += ((fever ? 1 : 0) - party) * 0.07;
      sun.intensity = 1.7 - 1.0 * party;
      rimFront.position.set(Math.sin(t * 5) * 150 * party, 60 + 60 * party, H + 50 - (150 - Math.cos(t * 5) * 120) * party);
      rimFront.color.copy(fever ? LIT.rimFever : lucky ? LIT.rimLucky : LIT.rim);
      effects(s, dtv);
      rimFront.intensity = 0.7 + 7 * party + s.flash * 2 + payGlow * 1.3;
      rayMat.opacity = 0.5 * party; rays.forEach((g, i) => { g.visible = party > 0.02; g.rotation.y = mirrors[i].rotation.y; });
      rimBack.color.copy(fever ? LIT.rimFever : LIT.rim);
      ambient.intensity = 0.25 + s.flash * 1.1;

      // コイン
      for (const v of [1, 3, 10]) K[v].n = 0;
      // コインの積み重なり：物理が決めた段（lv）と高さ（hz）で置く。乗り上げたコインは、下のコインの方へ傾ける
      const grid = new Map();
      for (const c of s.coins) {
        if (c.ry === undefined) { c.ry = Math.random() * Math.PI * 2; c.tx = (Math.random() - 0.5) * 0.05; c.tz = (Math.random() - 0.5) * 0.05; }
        if (c.fall) continue;
        const key = (Math.floor((c.x - W / 2) / 30) * 4096 + Math.floor((c.y + 60) / 30)) + (c.deck ? 1e7 : 0) + (c.lv || 0) * 2e7;
        let list = grid.get(key);
        if (!list) { list = []; grid.set(key, list); }
        list.push({ x: c.x - W / 2, z: c.y });
      }
      for (const c of s.coins) {
        const k = c.v === 10 ? 10 : c.v === 3 ? 3 : 1;
        const px = c.x - W / 2, tone = Math.floor(c.ry * 97) % 8;
        const yaw = c.sp !== undefined ? c.sp : c.ry;
        if (c.fall) {
          const p = Math.min(1, c.fall / 0.45);
          put(k, px, -p * 34 + 0.2, c.y, yaw, 1 - p * 0.4, c.tx, c.tz, tone);
          continue;
        }
        const base = c.deck ? ZD + 0.3 : (c.z || 0) + 0.3;
        const hz = c.hz || 0;
        if (hz > 0.5) {
          // 乗っているコイン（1つ下の段）のうち、いちばん近いものを探して、そちら側を持ち上げる
          let sup = null, supD = 1e9;
          const low = (c.lv || 1) - 1;
          const cx = Math.floor(px / 30), cz = Math.floor((c.y + 60) / 30);
          for (let gx = cx - 1; gx <= cx + 1; gx++) {
            for (let gz = cz - 1; gz <= cz + 1; gz++) {
              const list = grid.get(gx * 4096 + gz + (c.deck ? 1e7 : 0) + low * 2e7);
              if (!list) continue;
              for (const j of list) {
                const d = Math.hypot(j.x - px, j.z - c.y);
                if (d < supD) { supD = d; sup = j; }
              }
            }
          }
          if (sup && supD < 2 * R) {
            const theta = Math.min(0.26, (supD / (2 * R)) * 0.34);
            putTilt(k, px, base + hz, c.y, yaw, sup.x - px || 0.001, sup.z - c.y, theta, tone);
            continue;
          }
        }
        put(k, px, base + hz + (c.ry % 1) * 0.5, c.y, yaw, 1, c.tx, c.tz, tone);
      }
      // 投入されたコイン：スリットから縁を下にして出て、シュートを転がり、端から倒れながら台へ落ちる
      const T = s.inTime || 0.5, ta = T * 0.6, HALF = Math.PI / 2;
      for (const g of s.incoming) {
        if (g.t < 0) continue;
        const kth = K[g.v === 10 ? 10 : g.v === 3 ? 3 : 1].th;
        const x0 = g.sx === undefined ? g.x : g.sx;
        let x, hc, z, tilt, ry;
        if (g.t < ta) {                                    // シュートを転がる（だんだん速くなる）
          const u = g.t / ta, e = u * u;
          x = x0; z = PA.z + (PB.z - PA.z) * (tf + (1 - tf) * e); hc = PA.h + (PB.h - PA.h) * (tf + (1 - tf) * e);
          tilt = HALF; ry = e * 5;
        } else {                                           // 端から離れて、倒れ込みながら落ちる
          const u = Math.min(1, (g.t - ta) / (T - ta)), sm = u * u * (3 - 2 * u);
          x = x0 + (g.x - x0) * sm; z = PB.z + ((R + 8) - PB.z) * u;
          hc = PB.h + ((ZD + kth / 2) - PB.h) * u * u;
          tilt = HALF * (1 - sm); ry = 5 + u * 3;
        }
        putTilt(g.v, x - W / 2, hc - kth / 2, z, ry, 1, 0, tilt);
      }
      for (const v of [1, 3, 10]) {
        K[v].mesh.count = K[v].n;
        K[v].mesh.instanceMatrix.needsUpdate = true;
        K[v].mesh.instanceColor.needsUpdate = true;
      }

      fitRes();
      if (!warm) warm = brew(renderer, scene, camera);
      if (warm()) { fin.render(shot); fin.pace(); }
    }

    return {
      render, project, pick,
      setPointer(nx) { parallaxTarget = Math.max(-1, Math.min(1, nx)); },
      views: Object.keys(VIEWS).map((id) => ({ id, label: VIEWS[id].label })),
      setView(name) {
        if (!Object.prototype.hasOwnProperty.call(VIEWS, name)) return false;
        viewName = name;
        return true;
      },
      get view() { return viewName; },
      get lost() { return lost; },
    };
  }

  /* 質感のプログラム（シェーダー）は、1つずつ描きながら作ると、そのつど完成を待って画面が止まる。
   * 先に全部を頼んでおき、並行して作らせる。返す関数は、そろったら true（待つ間は、描かずに待つ） */
  function brew(renderer, scene, camera) {
    const gl = renderer.getContext(), px = gl.getExtension('KHR_parallel_shader_compile'), t0 = performance.now();
    renderer.debug.checkShaderErrors = false;                 // 調べると、完成を待ってしまう
    renderer.compile(scene, camera);
    let ok = !px;
    return () => ok || (ok = performance.now() - t0 > 20000 || renderer.info.programs.every((p) => gl.getProgramParameter(p.program, px.COMPLETION_STATUS_KHR) !== false));
  }

  // ほかの台（stage3d.js）でも、同じ素材を使う
  const kit = { TAU, FONT, INK, lin, seeded, paint, steel, rub, letters, wood, sweep, medalTex, medalGeo, MEDAL, brew };

  return { create, kit };
})();
