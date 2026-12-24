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
  /* 新しい台の看板 */
  const card = (x, px, py, s, id, rot) => { x.save(); x.translate(px, py); x.rotate(rot); x.fillStyle = INK.brown; x.fillRect(-s * 0.37 - 3, -s / 2 - 3, s * 0.74 + 6, s + 6); x.fillStyle = '#f7f0dd'; x.fillRect(-s * 0.37, -s / 2, s * 0.74, s); Slot3D.sym(x, id, s * 0.56); x.restore(); };
  const fishy = (x, px, py, s, c, rot) => { x.save(); x.translate(px, py); x.rotate(rot); x.fillStyle = c; x.strokeStyle = INK.brown; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); x.ellipse(0, 0, s, s * 0.42, 0, 0, TAU); x.moveTo(-s * 0.85, 0); x.lineTo(-s * 1.5, -s * 0.46); x.lineTo(-s * 1.34, 0); x.lineTo(-s * 1.5, s * 0.46); x.closePath(); x.stroke(); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(s * 0.6, -s * 0.08, s * 0.13, 0, TAU); x.fill(); x.fillStyle = INK.brown; x.beginPath(); x.arc(s * 0.63, -s * 0.08, s * 0.07, 0, TAU); x.fill(); x.restore(); };
  const sealy = (x, px, py, s) => { x.save(); x.translate(px, py); x.lineWidth = 4; x.strokeStyle = INK.brown; x.fillStyle = '#b9c3c8'; x.beginPath(); x.moveTo(-s, s * 1.1); x.quadraticCurveTo(-s, -s, 0, -s); x.quadraticCurveTo(s, -s, s, s * 1.1); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#eef0ea'; for (const q of [-1, 1]) { x.beginPath(); x.ellipse(q * s * 0.24, s * 0.2, s * 0.32, s * 0.25, 0, 0, TAU); x.fill(); } x.fillStyle = INK.brown; for (const [a, b2, r] of [[-0.44, -0.24, 0.12], [0.44, -0.24, 0.12], [0, 0.02, 0.13]]) { x.beginPath(); x.arc(a * s, b2 * s, r * s, 0, TAU); x.fill(); } x.restore(); };
  const beams = (x, w, h, cs, bg) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); cs.forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 13; x.beginPath(); for (let p = -10; p < w + 20; p += 12) x.lineTo(p, 14 + i * 13 + Math.sin(p * 0.021 + i * 0.5) * 12); x.stroke(); }); };
  Object.assign(SIGNS, {
    seal: (x, w, h) => { rays(x, w, h, '#2f7f86', '#3a8f95'); x.fillStyle = '#e4eff0'; x.beginPath(); x.ellipse(w / 2, h * 1.1, w * 0.6, 26, 0, 0, TAU); x.fill(); sealy(x, 40, h * 0.62, 30); sealy(x, w - 40, h * 0.62, 30); word(x, w, h, 'アザラシたたき', INK.cream, INK.red, 54); },
    crane: (x, w, h) => { x.fillStyle = '#7d5a22'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#8f6a2c' : '#7d5a22'; x.fillRect(i * 40, 0, 40, h); } for (const px of [42, w - 42]) { x.strokeStyle = INK.cream; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, 26); x.stroke(); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(px, 26); x.lineTo(px + s * 22, 44); x.lineTo(px + s * 9, 70); x.stroke(); } } word(x, w, h, '氷上クレーン', INK.cream, '#1f5c58', 60); },
    roulette: (x, w, h) => { beams(x, w, h, ['#2f7f86', '#4fa58c', '#9fd0a4', '#7a5a92'], '#0f1f3c'); for (const px of [36, w - 36]) { for (let i = 0; i < 12; i++) { x.fillStyle = ['#2a63a6', '#2f8a5f', '#7a4fa3'][i % 3]; x.beginPath(); x.moveTo(px, h * 0.6); x.arc(px, h * 0.6, 30, (i / 12) * TAU, ((i + 1) / 12) * TAU); x.fill(); } x.fillStyle = INK.gold; x.beginPath(); x.arc(px, h * 0.6, 13, 0, TAU); x.fill(); } word(x, w, h, 'オーロラルーレット', INK.cream, INK.brown, 42); },
    poker: (x, w, h) => { x.fillStyle = '#6a2030'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 4; x.strokeRect(8, 8, w - 16, h - 16); card(x, 32, h * 0.54, 60, 'fish', -0.2); card(x, 60, h * 0.56, 60, 'shell', 0.1); card(x, w - 32, h * 0.54, 60, 'berg', 0.2); card(x, w - 60, h * 0.56, 60, 'peng', -0.1); word(x, w, h, 'ペンギンポーカー', INK.cream, INK.brown, 46); },
    smart: (x, w, h) => { wood(x, w, h, 14, '#8a5a2e'); for (let i = 0; i < 8; i++) { x.fillStyle = ['#cf3f22', '#e8a92b', '#2f6fa8', '#3f8a5c'][i % 4]; for (const y of [15, h - 13]) { x.beginPath(); x.arc(24 + i * 45, y, 9, 0, TAU); x.fill(); } } word(x, w, h, 'スマートボール', INK.cream, INK.red, 54); },
    fish: (x, w, h) => { x.fillStyle = '#dfeaec'; x.fillRect(0, 0, w, h); x.fillStyle = '#16455e'; x.beginPath(); x.ellipse(w / 2, h * 1.02, w * 0.52, h * 0.62, 0, 0, TAU); x.fill(); fishy(x, 58, h * 0.68, 27, '#c9775f', -0.2); fishy(x, w - 48, h * 0.7, 25, '#d9b05a', 0.2); word(x, w, h, '氷穴つり', INK.cream, '#0f2f45', 68); },
    hockey: (x, w, h) => { x.fillStyle = '#e9f1f1'; x.fillRect(0, 0, w, h); x.fillStyle = '#27476b'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); x.strokeStyle = '#c4391f'; x.lineWidth = 7; x.beginPath(); x.moveTo(w / 2, 14); x.lineTo(w / 2, h - 14); x.stroke(); for (const [px, c] of [[40, '#cf3f22'], [w - 40, '#2f7f86']]) { x.fillStyle = INK.brown; x.beginPath(); x.arc(px, h / 2, 29, 0, TAU); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(px, h / 2, 25, 0, TAU); x.fill(); x.fillStyle = INK.cream; x.beginPath(); x.arc(px, h / 2, 11, 0, TAU); x.fill(); } word(x, w, h, 'エアホッケー', '#f4c04a', '#27476b', 58); },
    cave: (x, w, h) => { x.fillStyle = '#12384e'; x.fillRect(0, 0, w, h); x.fillStyle = '#5fa9bf'; for (let i = 0; i < 15; i++) { x.beginPath(); x.moveTo(i * 26 - 10, 0); x.lineTo(i * 26 + 14, 0); x.lineTo(i * 26 + 2, 18 + ((i * 7) % 5) * 7); x.fill(); } x.fillStyle = '#bfe0e6'; for (let i = 0; i < 14; i++) { x.beginPath(); x.moveTo(i * 28 - 8, h); x.lineTo(i * 28 + 18, h); x.lineTo(i * 28 + 4, h - 14 - ((i * 5) % 4) * 7); x.fill(); } word(x, w, h, '氷の洞くつ', INK.cream, '#0a1f2e', 64); },
    stack: (x, w, h) => { const q = Craft.seeded(3), C = Craft; C.wash(x, 0, 0, w, h, ['#7f97a2', '#8aa1a9', '#768f9b'], q, 26); for (const [a, b, c] of [[14, 84, 74], [22, 58, 60], [17, 32, 52]]) { C.cut(x, [[a, b - 24], [a + c, b - 24], [a + c, b], [a, b]], '#dfeae6', q, 1.5); C.cut(x, [[a, b - 6], [a + c, b - 6], [a + c, b], [a, b]], '#a9c5c8', q, 1); } C.brush(x, 0, 92, w, 92, 14, '#e8e3d2', q, 0.2); C.kanban(x, 'つみ', 156, h * 0.5, 72, '#f3ecd8', '#7f97a2', q); C.kanban(x, '氷', 282, h * 0.5, 84, '#b0321f', '#7f97a2', q); },
    daruma: (x, w, h) => { const q = Craft.seeded(5), C = Craft; C.wash(x, 0, 0, w, h, ['#5f6f52', '#677858', '#58674b'], q, 26); x.fillStyle = '#ab3320'; x.beginPath(); x.arc(46, 48, 35, 0, TAU); x.fill(); x.fillStyle = '#efe0c2'; x.beginPath(); x.ellipse(46, 45, 24, 19, 0, 0, TAU); x.fill(); for (const s of [-1, 1]) { C.brush(x, 46 + s * 3, 34, 46 + s * 20, 30, 5, '#1c1512', q, 0); x.strokeStyle = '#1c1512'; x.lineWidth = 2; x.beginPath(); x.arc(46 + s * 10, 44, 6.5, 0, TAU); x.stroke(); } x.fillStyle = '#1c1512'; x.beginPath(); x.arc(36, 45, 2.6, 0, TAU); x.fill(); C.brush(x, 41, 57, 51, 57, 3, '#a3301e', q, 0); C.cut(x, [[8, 84], [84, 84], [84, 104], [8, 104]], '#d2a02f', q, 1.5); C.kanban(x, 'だるま落とし', 224, h * 0.52, 42, '#f3ecd8', '#5f6f52', q); },
    shoot: (x, w, h) => { const q = Craft.seeded(6), C = Craft; C.wash(x, 0, 0, w, h, ['#24405c', '#28465f', '#203a54'], q, 26); [[132, '射'], [232, '的']].forEach(([a, c]) => { x.fillStyle = '#e8ddc2'; x.beginPath(); x.arc(a, h / 2, 44, 0, TAU); x.fill(); C.kanban(x, c, a, h * 0.52, 62, '#a83a26', '#e8ddc2', q); }); C.cut(x, [[22, 40], [68, 40], [68, 86], [22, 86]], '#d2a02f', q, 1.5); C.cut(x, [[22, 55], [68, 55], [68, 70], [22, 70]], '#6b3a22', q, 1); C.brush(x, 34, 62, 56, 62, 5, '#efe4c8', q, 0); C.cut(x, [[304, 34], [326, 34], [330, 86], [300, 86]], '#8fbfae', q, 1.5); C.cut(x, [[308, 20], [322, 20], [323, 34], [307, 34]], '#2f5f86', q, 1); C.cut(x, [[301, 56], [329, 56], [330, 72], [300, 72]], '#efe4c8', q, 1); C.brush(x, 0, 92, w, 92, 12, '#a83a26', q, 0.2); },
    curl: (x, w, h) => { const q = Craft.seeded(8), C = Craft; C.wash(x, 0, 0, w, h, ['#bfd0cf', '#cad8d4', '#b3c7c8'], q, 26); for (const [r, c] of [[62, '#2f5f86'], [46, '#dfe6e0'], [30, '#a83a26']]) { x.fillStyle = c; x.beginPath(); x.ellipse(54, 82, r, r * 0.42, 0, 0, TAU); x.fill(); } x.fillStyle = '#c99a34'; x.beginPath(); x.ellipse(54, 58, 28, 21, 0, 0, TAU); x.fill(); C.brush(x, 78, 58, 98, 40, 7, '#c99a34', q, 0); C.brush(x, 34, 68, 74, 68, 9, '#a87c22', q, 0.2); x.strokeStyle = '#5b3520'; x.lineWidth = 4; x.beginPath(); x.arc(54, 42, 22, Math.PI, 0); x.stroke(); x.fillStyle = '#1c1512'; x.fillRect(49, 32, 10, 6); C.kanban(x, 'やかん', 226, 32, 38, '#a83a26', '#bfd0cf', q); C.kanban(x, 'カーリング', 226, 74, 42, '#24405c', '#bfd0cf', q); },
    mochi: (x, w, h) => { const q = Craft.seeded(9), C = Craft; C.wash(x, 0, 0, w, h, ['#c2a878', '#cbb182', '#b89d6e'], q, 26); C.cut(x, [[104, 8], [350, 8], [350, 92], [104, 92]], '#2f5f86', q, 2); for (const p of [165, 226, 288]) C.cut(x, [[p, 40], [p + 3, 40], [p + 5, 96], [p - 2, 96]], '#c2a878', q, 1); C.cut(x, [[18, 54], [88, 54], [74, 76], [82, 98], [24, 98], [32, 76]], '#8d6238', q, 2); x.fillStyle = '#f0eadb'; x.beginPath(); x.ellipse(53, 53, 30, 13, 0, 0, TAU); x.fill(); C.cut(x, [[44, 8], [62, 8], [62, 40], [44, 40]], '#a97a48', q, 1.5); C.brush(x, 62, 18, 100, 6, 5, '#c7a068', q, 0); C.kanban(x, 'もちつき', 227, h * 0.47, 55, '#f3ecd8', '#2f5f86', q); },
    iai: (x, w, h) => { const q = Craft.seeded(11), C = Craft; C.wash(x, 0, 0, w, h, ['#e6dcc6', '#ece3cf', '#ddd2bb'], q, 26); for (const [u, k] of [[18, 13], [40, 10], [62, 14]]) { let y = 104; while (y > -10) { C.brush(x, u, y, u, y - 30, k, '#4c6442', q, 0); y -= 33; } } C.brush(x, 96, 88, 366, 58, 15, '#a83a26', q, 0.7); C.kanban(x, '居合斬り', 226, h * 0.47, 62, '#231a16', '#e6dcc6', q); },
    fuse: (x, w, h) => { const q = Craft.seeded(31), C = Craft; C.wash(x, 0, 0, w, h, ['#2f2b2c', '#383334', '#292526'], q, 26); x.strokeStyle = '#d8c49a'; x.lineWidth = 6; x.beginPath(); x.moveTo(-6, 90); x.bezierCurveTo(60, 60, 70, 104, 122, 92); x.bezierCurveTo(210, 74, 260, 102, 316, 84); x.stroke(); for (let i = 0; i < 9; i++) { const a = i * 0.7; C.brush(x, 322 + Math.cos(a) * 7, 80 + Math.sin(a) * 7, 322 + Math.cos(a) * 24, 80 + Math.sin(a) * 24, 4, i % 2 ? '#ffb23a' : '#ffe2a0', q, 0); } C.kanban(x, '導火線', 176, h * 0.42, 68, '#e8542e', '#2f2b2c', q); },
    cups: (x, w, h) => { const q = Craft.seeded(33), C = Craft; C.wash(x, 0, 0, w, h, ['#7c2a20', '#852f24', '#73261d'], q, 26); for (const u of [36, 324]) { C.cut(x, [[u - 15, 26], [u + 15, 26], [u + 24, 82], [u - 24, 82]], '#c8903e', q, 1.5); C.cut(x, [[u - 27, 78], [u + 27, 78], [u + 27, 87], [u - 27, 87]], '#9a6a2c', q, 1); } C.kanban(x, 'カップ当て', 180, h * 0.5, 45, '#f1e6cc', '#7c2a20', q); },
    arm: (x, w, h) => { const q = Craft.seeded(35), C = Craft; C.wash(x, 0, 0, w, h, ['#c79a3c', '#d0a446', '#bb8f34'], q, 26); C.brush(x, 30, 96, 58, 42, 20, '#2a3550', q, 0); C.brush(x, 92, 96, 62, 42, 20, '#5a4a44', q, 0); x.fillStyle = '#2a3550'; x.beginPath(); x.arc(58, 34, 15, 0, TAU); x.fill(); x.fillStyle = '#5a4a44'; x.beginPath(); x.arc(68, 28, 12, 0, TAU); x.fill(); C.kanban(x, '腕ずもう', 228, h * 0.5, 58, '#2b1a14', '#c79a3c', q); },
    baccarat: (x, w, h) => { x.fillStyle = '#4a141e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d9ad58'; x.lineWidth = 4; x.strokeRect(7, 7, w - 14, h - 14); x.lineWidth = 1.5; x.strokeRect(13, 13, w - 26, h - 26); for (const [u, r, t] of [[42, -0.16, '9'], [318, 0.16, '8']]) { x.save(); x.translate(u, h / 2); x.rotate(r); x.fillStyle = '#f7f0dd'; x.fillRect(-19, -28, 38, 56); x.fillStyle = '#b8402a'; x.font = `900 34px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 3); x.restore(); } Stage.letters(x, 'バカラ', w / 2, h * 0.53, 62, '#f0cf86', '#1b0709', null); },
    yuki: (x, w, h) => { const q = Craft.seeded(23), C = Craft; C.wash(x, 0, 0, w, h, ['#3d6f86', '#447a90', '#376779'], q, 26); C.cut(x, [[0, 74], [50, 58], [110, 76], [180, 62], [260, 78], [320, 60], [360, 72], [360, 104], [0, 104]], '#e9e6dc', q, 3); for (const [u, v, s] of [[40, 34, 15], [322, 30, 12], [300, 62, 7], [66, 62, 7]]) { x.fillStyle = '#f2efe5'; x.beginPath(); x.ellipse(u, v, s, s * 0.94, 0, 0, 7); x.fill(); C.brush(x, u - s * 0.6, v + s * 0.4, u + s * 0.5, v + s * 0.6, s * 0.5, 'rgba(120,150,160,.6)', q, 0.4); } C.kanban(x, '雪合戦', 181, h * 0.5 + 3, 70, '#1f3a48', '#3d6f86', q); C.kanban(x, '雪合戦', 178, h * 0.5, 70, '#f4efe0', '#3d6f86', q); },
    jump: (x, w, h) => { beams(x, w, h, ['#2f7f86', '#4fa58c', '#9fd0a4'], '#16305a'); x.fillStyle = '#14506b'; x.fillRect(0, h * 0.8, w, h); x.fillStyle = '#eef6f6'; for (const [a, b] of [[-6, 92], [126, 236], [268, w + 6]]) { x.beginPath(); x.moveTo(a, h * 0.72); x.lineTo(b, h * 0.72); x.lineTo(b - 9, h * 0.9); x.lineTo(a + 9, h * 0.9); x.fill(); } sym(x, 'peng', 40, h * 0.44, 66, 0.2); sealy(x, w - 36, h * 0.52, 22); word(x, w, h, '流氷ジャンプ走', INK.cream, INK.red, 50); },
  });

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

  $$('.tab').forEach((t) => { if (SIGNS[t.dataset.game]) { t.classList.add('sign'); t.setAttribute('aria-label', t.textContent.trim()); } });
  // 台の一覧の看板。はじめて一覧を出すときに描く
  let hung = false;
  const hang = () => !hung && (hung = true) && $$('.tab.sign').forEach((t) => {
    const f = SIGNS[t.dataset.game];
    t.style.backgroundImage = art(360, 104, (x, w, h) => {
      f(x, w, h);
      const g = x.createLinearGradient(0, 0, 0, h);                // 裏の蛍光灯の、むら
      g.addColorStop(0, 'rgba(20,6,0,.42)'); g.addColorStop(0.4, 'rgba(255,230,180,.12)'); g.addColorStop(1, 'rgba(20,6,0,.38)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
  });
  return { signs: SIGNS, carpet, hang };                       // フロア（hall3d.js）でも使う
})();
