'use strict';

/*
 * 画面まわりの絵：メダルコーナーのじゅうたん・木目の化粧板・ゲーム選択の看板。
 * すべて canvas で描いて、背景画像として貼る（画像ファイルは使わない）。WebGL は使わない。
 */
const Decor = (() => {
  const { INK, FONT, TAU, seeded, letters, wood } = Pusher3D.kit;
  const root = document.documentElement;
  function art(w, h, fn, type = 'image/jpeg') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    return `url(${c.toDataURL(type, 0.86)})`;
  }

  /* ───── じゅうたん：80年代のゲームコーナーにあった、図形をまき散らした柄（つなぎ目なし） ───── */
  const carpet = (x, w, h) => {
    const rnd = seeded(88), cs = ['#6e2f2a', '#28514f', '#7d5a22', '#54283a', '#2f3e5e'];
    x.fillStyle = '#241418'; x.fillRect(0, 0, w, h);
    const put = (px, py, fn) => { for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) { x.save(); x.translate(px + a, py + b); fn(); x.restore(); } };
    for (let i = 0; i < 46; i++) {
      const px = (i % 7) * 80 + rnd() * 50, py = Math.floor(i / 7) * 80 + rnd() * 50, rot = rnd() * 6, s = 12 + rnd() * 20, k = i % 5, c = cs[Math.floor(rnd() * 5)];
      put(px, py, () => {
        x.rotate(rot); x.fillStyle = x.strokeStyle = c; x.lineWidth = 5; x.lineCap = x.lineJoin = 'round';
        if (k === 0) { x.beginPath(); x.moveTo(0, -s); x.lineTo(s, s * 0.7); x.lineTo(-s, s * 0.7); x.closePath(); x.stroke(); }
        else if (k === 1) { x.beginPath(); x.arc(0, 0, s * 0.62, 0, TAU); x.fill(); }
        else if (k === 2) { x.beginPath(); for (let q = -3; q <= 3; q++) { if (q === -3) x.moveTo(q * 9, q % 2 ? 7 : -7); else x.lineTo(q * 9, q % 2 ? 7 : -7); } x.stroke(); }
        else if (k === 3) { for (let q = 0; q < 3; q++) x.fillRect(-s, -8 + q * 9, s * 2, 3.6); }
        else { x.beginPath(); x.arc(0, 0, s * 0.8, 0.3, 3.5); x.stroke(); }
      });
    }
    for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${rnd() * 0.3})` : `rgba(255,230,200,${rnd() * 0.05})`; x.fillRect(rnd() * w, rnd() * h, 1.4, 1.4); }   // 毛足
  };
  root.style.setProperty('--carpet', art(560, 560, carpet));
  root.style.setProperty('--panel', art(900, 1200, (x, w, h) => {
    x.save(); x.translate(w, 0); x.rotate(Math.PI / 2); wood(x, h, w, 52, '#3b2417'); x.restore();
    x.fillStyle = 'rgba(28,17,12,.42)'; x.fillRect(0, 0, w, h);
  }));

  /* ───── ゲーム選択の看板 ───── */
  const rays = (x, w, h, a, b, n = 18) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let i = 0; i < n; i++) { if (i % 2) continue; const p = Math.PI + (i / n) * Math.PI, q = Math.PI + ((i + 1) / n) * Math.PI; x.beginPath(); x.moveTo(w / 2, h * 1.25); x.lineTo(w / 2 + Math.cos(p) * w, h * 1.25 + Math.sin(p) * w); x.lineTo(w / 2 + Math.cos(q) * w, h * 1.25 + Math.sin(q) * w); x.fill(); } };
  const sym = (x, id, px, py, s, rot = 0) => { x.save(); x.translate(px, py); x.rotate(rot); Slot3D.sym(x, id, s); x.restore(); };
  const medal = (x, px, py, r) => { for (const [k, c] of [[1.1, INK.brown], [1, '#e0b257'], [0.78, '#b9832f'], [0.68, '#d9a94e']]) { x.fillStyle = c; x.beginPath(); x.arc(px, py, r * k, 0, TAU); x.fill(); } x.font = `900 ${r}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.brown; x.fillText('C', px, py + r * 0.05); };
  const dieFace = (x, px, py, s, v, rot) => { x.save(); x.translate(px, py); x.rotate(rot); x.fillStyle = INK.brown; x.fillRect(-s / 2 - 3, -s / 2 - 3, s + 6, s + 6); x.fillStyle = '#f2ecda'; x.fillRect(-s / 2, -s / 2, s, s); const p = { 1: [[0, 0]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[v]; for (const [a, b] of p) { x.fillStyle = v === 1 ? '#c4291a' : INK.brown; x.beginPath(); x.arc(a * s * 0.26, b * s * 0.26, v === 1 ? s * 0.2 : s * 0.09, 0, TAU); x.fill(); } x.restore(); };
  const word = (x, w, h, s, fill, shadow, size = 62) => { letters(x, s, w / 2, h * 0.55, Math.min(size, (w * 0.86) / s.length), fill, INK.brown, shadow); };

  const SIGNS = {
    pusher: (x, w, h) => { rays(x, w, h, INK.red, '#b5321a'); medal(x, 34, h - 22, 27); medal(x, 78, h - 6, 22); medal(x, w - 34, h - 22, 27); medal(x, w - 78, h - 6, 22); word(x, w, h, 'プッシャー', INK.cream, INK.gold, 66); },
    hyozan: (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0f2f55'); g.addColorStop(1, '#2f7fae'); x.fillStyle = g; x.fillRect(0, 0, w, h); sym(x, 'berg', 52, h * 0.56, 96); sym(x, 'berg', w - 50, h * 0.6, 84); word(x, w, h, '氷山クルーン', '#f3f7f4', '#1b5a8a', 66); },
    bingo: (x, w, h) => { for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#efe6d2' : '#c4331f'; x.fillRect((i * w) / 12, 0, w / 12 + 1, h); } [['7', '#c8432a', 38], ['21', '#3f8a5c', w - 38]].forEach(([n, c, px]) => { x.fillStyle = INK.brown; x.beginPath(); x.arc(px, h * 0.58, 33, 0, TAU); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(px, h * 0.58, 30, 0, TAU); x.fill(); x.fillStyle = '#f8f3e4'; x.beginPath(); x.arc(px, h * 0.58, 18, 0, TAU); x.fill(); x.font = `900 22px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.brown; x.fillText(n, px, h * 0.6); }); word(x, w, h, 'ボール抽選', INK.gold, '#7d1b10', 66); },
    horse: (x, w, h) => { x.fillStyle = '#0d2338'; x.fillRect(0, 0, w, h); ['#1d5a62', '#2f7f86', '#5aa58f', '#8fc7a0'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 11; x.beginPath(); for (let p = -10; p < w + 20; p += 12) x.lineTo(p, 16 + i * 10 + Math.sin(p * 0.02 + 0.5) * 11); x.stroke(); }); x.fillStyle = '#cfe0e0'; x.fillRect(0, h * 0.72, w, h); sym(x, 'peng', 42, h * 0.56, 74); word(x, w, h, 'ダービー', INK.cream, INK.red, 70); },
    slot: (x, w, h) => { x.fillStyle = '#123a52'; x.fillRect(0, 0, w, h); ['#0f3046', '#2f7f86', INK.cream, INK.red].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(w / 2, h * 1.9, 210 - i * 22, 0, TAU); x.fill(); }); sym(x, 'seven', 38, h * 0.5, 78, -0.1); sym(x, 'seven', w - 38, h * 0.5, 78, 0.1); word(x, w, h, 'スロット', INK.gold, INK.red, 70); },
    dice: (x, w, h) => { wood(x, w, h, 7, '#4a2c19'); dieFace(x, 40, h * 0.52, 44, 1, -0.2); dieFace(x, w - 42, h * 0.52, 44, 5, 0.24); word(x, w, h, 'チンチロ', INK.cream, '#27477e', 70); },
    sushi: (x, w, h) => { x.fillStyle = '#1c6677'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3f93a3'; x.lineWidth = 5; for (let r = 0; r < 4; r++) { x.beginPath(); for (let p = -10; p < w + 20; p += 10) x.lineTo(p, 18 + r * 26 + Math.sin(p * 0.05 + r * 1.6) * 6); x.stroke(); } for (const [id, px] of [['salmon', 44], ['roe', w - 44]]) { x.fillStyle = '#e8f2f3'; x.beginPath(); x.ellipse(px, h * 0.66, 42, 24, 0, 0, TAU); x.fill(); Sushi3D.icon(x, id, px, h * 0.5, 62); } word(x, w, h, '流氷亭', INK.cream, INK.red, 74); },
    toss: (x, w, h) => { rays(x, w, h, '#1f5c58', '#2a706a'); medal(x, 44, h * 0.52, 34); medal(x, w - 44, h * 0.52, 34); word(x, w, h, 'コイントス', INK.cream, INK.brown, 66); },
    catch: (x, w, h) => { x.fillStyle = '#7e9a8c'; x.fillRect(0, 0, w, h); for (let i = -2; i < 22; i++) { x.fillStyle = i % 2 ? INK.gold : '#1c1815'; x.beginPath(); x.moveTo(i * 20, 0); x.lineTo(i * 20 + 20, 0); x.lineTo(i * 20 + 6, 15); x.lineTo(i * 20 - 14, 15); x.fill(); } medal(x, 36, 44, 16); medal(x, w - 40, 38, 16); x.fillStyle = INK.brown; x.beginPath(); x.moveTo(w - 72, h - 40); x.lineTo(w - 8, h - 40); x.lineTo(w - 18, h); x.lineTo(w - 62, h); x.fill(); x.fillStyle = INK.red; x.beginPath(); x.moveTo(w - 68, h - 36); x.lineTo(w - 12, h - 36); x.lineTo(w - 21, h); x.lineTo(w - 59, h); x.fill(); word(x, w, h, 'メダルキャッチ', INK.cream, INK.red, 72); },
  };
  // 実績のメダル。まだのものは、型だけ
  const badge = (on) => art(160, 160, (x, w) => {
    const c = w / 2, P = on ? [INK.brown, '#c4943f', '#8a5f22', '#d9ad58', '#f3d592'] : ['#1b0f09', '#3a291c', '#24170e', '#33241a', '#46342680'];
    [[78, 0], [73, 1], [60, 2], [56, 3]].forEach(([r, k]) => { x.fillStyle = P[k]; x.beginPath(); x.arc(c, c, r, 0, TAU); x.fill(); });
    x.fillStyle = P[4]; for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; x.beginPath(); x.arc(c + Math.cos(a) * 66.5, c + Math.sin(a) * 66.5, 2.6, 0, TAU); x.fill(); }
    x.strokeStyle = x.fillStyle = P[on ? 0 : 2]; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.arc(c, c - 6, 27, 0, TAU); x.stroke();
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI + 0.2; x.lineWidth = 3.4; x.beginPath(); x.moveTo(c - Math.cos(a) * 27, c - 6 - Math.sin(a) * 27); x.lineTo(c + Math.cos(a) * 27, c - 6 + Math.sin(a) * 27); x.stroke(); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; x.beginPath(); x.arc(c + Math.cos(a) * 27, c - 6 + Math.sin(a) * 27, 5, 0, TAU); x.fill(); }
    x.lineWidth = 5; x.beginPath(); x.moveTo(c - 17, c + 36); x.lineTo(c, c - 6); x.lineTo(c + 17, c + 36); x.stroke();
  }, 'image/png');
  root.style.setProperty('--medal', badge(true));
  root.style.setProperty('--medal-off', badge(false));

  $$('.tab').forEach((t) => {
    const f = SIGNS[t.dataset.game];
    if (!f) return;
    t.style.backgroundImage = art(360, 104, (x, w, h) => {
      f(x, w, h);
      const g = x.createLinearGradient(0, 0, 0, h);                // 裏の蛍光灯の、むら
      g.addColorStop(0, 'rgba(20,6,0,.42)'); g.addColorStop(0.4, 'rgba(255,230,180,.12)'); g.addColorStop(1, 'rgba(20,6,0,.38)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
    t.classList.add('sign');
    t.setAttribute('aria-label', t.textContent.trim());
  });
  return { signs: SIGNS, carpet };                       // フロア（hall3d.js）でも使う
})();
