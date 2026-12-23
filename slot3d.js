'use strict';

/*
 * ペンギンスロットの筐体（Three.js）。リールは本物と同じ円筒で、紙の帯に20コマの絵柄を刷ってある。
 * どのコマで止まるかは slot.js が決める。ここは見た目と演出だけ。
 * 氷山ランプの色は、当たっている役を示す（slot.js の LAMP と同じ）：白＝魚、黄＝ペンギン、緑＝氷山、赤＝BAR、虹＝7
 */
const Slot3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint, letters } = Stage;
  const N = 20, RAD = N / TAU, RW = 2.36, GAP = 0.16;       // 1コマの高さを1とする
  const SEA = { night: '#0d2338', deep: '#123a52', teal: '#2f7f86', ice: '#bfe0e6', aurora: '#8fc7a0' };

  /* ───── 絵柄。看板と同じ、版ずれのある3〜4色刷り ───── */
  function sym(x, id, s) {
    const poly = (pts, fill, lw = 0) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a * s, b * s) : x.moveTo(a * s, b * s))); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } if (lw) { x.lineWidth = lw * s; x.strokeStyle = INK.brown; x.stroke(); } };
    const disc = (cx, cy, rx, ry, fill, rot = 0) => { x.beginPath(); x.ellipse(cx * s, cy * s, rx * s, ry * s, rot, 0, TAU); x.fillStyle = fill; x.fill(); };
    x.lineJoin = x.lineCap = 'round';
    if (id === 'seven') {
      const p = () => { x.beginPath(); x.moveTo(-0.46 * s, -0.5 * s); x.lineTo(0.5 * s, -0.5 * s); x.lineTo(0.5 * s, -0.27 * s); x.bezierCurveTo(0.24 * s, -0.02 * s, 0.13 * s, 0.2 * s, 0.13 * s, 0.5 * s); x.lineTo(-0.2 * s, 0.5 * s); x.bezierCurveTo(-0.18 * s, 0.18 * s, -0.04 * s, -0.04 * s, 0.14 * s, -0.24 * s); x.lineTo(-0.24 * s, -0.24 * s); x.lineTo(-0.3 * s, -0.06 * s); x.lineTo(-0.46 * s, -0.06 * s); x.closePath(); };
      x.save(); x.translate(0.05 * s, 0.05 * s); p(); x.lineWidth = 0.16 * s; x.strokeStyle = x.fillStyle = INK.brown; x.stroke(); x.fill(); x.restore();
      p(); x.lineWidth = 0.16 * s; x.strokeStyle = INK.brown; x.stroke();
      x.lineWidth = 0.09 * s; x.strokeStyle = INK.gold; x.stroke();
      const g = x.createLinearGradient(0, -0.5 * s, 0, 0.5 * s); g.addColorStop(0, '#e8492c'); g.addColorStop(0.45, '#c22a18'); g.addColorStop(1, '#8f1a10');
      x.fillStyle = g; x.fill();
      x.save(); p(); x.clip(); x.fillStyle = 'rgba(255,214,180,.5)'; x.fillRect(-0.46 * s, -0.47 * s, 0.94 * s, 0.06 * s); x.restore();
    } else if (id === 'bar') {
      for (const [dy, a, b] of [[-0.25, SEA.night, INK.cream], [0.25, INK.red, INK.cream]]) {
        x.save(); x.translate(0, dy * s);
        poly([[-0.74, -0.2], [0.74, -0.2], [0.74, 0.2], [-0.74, 0.2]], INK.brown); poly([[-0.7, -0.165], [0.7, -0.165], [0.7, 0.165], [-0.7, 0.165]], INK.gold); poly([[-0.66, -0.13], [0.66, -0.13], [0.66, 0.13], [-0.66, 0.13]], a);
        x.font = `900 ${0.3 * s}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = b; x.save(); x.scale(1.5, 1); x.fillText('BAR', 0, 0.015 * s); x.restore();
        x.restore();
      }
    } else if (id === 'berg') {
      poly([[-0.72, 0.13], [0.74, 0.13], [0.52, 0.34], [0.2, 0.52], [-0.18, 0.46], [-0.52, 0.32]], SEA.deep, 0.05);
      poly([[-0.4, 0.13], [0.3, 0.13], [0.12, 0.42], [-0.16, 0.36]], SEA.teal);
      poly([[-0.66, 0.13], [-0.52, -0.1], [-0.36, -0.06], [-0.2, -0.36], [-0.02, -0.52], [0.16, -0.3], [0.26, -0.34], [0.44, -0.06], [0.68, 0.13]], '#f3f0e2', 0.06);
      poly([[-0.02, -0.52], [0.16, -0.3], [0.08, -0.08], [0.2, 0.13], [-0.14, 0.13], [-0.06, -0.12]], SEA.ice); poly([[0.26, -0.34], [0.44, -0.06], [0.68, 0.13], [0.36, 0.13], [0.3, -0.04]], '#8fbccb'); poly([[-0.52, -0.1], [-0.36, -0.06], [-0.4, 0.13], [-0.66, 0.13]], SEA.ice);
      x.strokeStyle = INK.cream; x.lineWidth = 0.045 * s;
      for (const [a, b] of [[-0.86, -0.56], [0.56, 0.9]]) { x.beginPath(); x.moveTo(a * s, 0.15 * s); x.quadraticCurveTo((a + b) / 2 * s, 0.08 * s, b * s, 0.15 * s); x.strokeStyle = SEA.teal; x.stroke(); }
    } else if (id === 'peng') {
      disc(0, 0, 0.58, 0.54, INK.brown); disc(0, 0, 0.53, 0.49, INK.gold);
      x.save(); x.beginPath(); x.ellipse(0, 0, 0.53 * s, 0.49 * s, 0, 0, TAU); x.clip();
      for (let i = 0; i < 9; i++) { x.save(); x.rotate((i / 9) * TAU); poly([[0, 0], [0.9, -0.12], [0.9, 0.12]], '#f0c25c'); x.restore(); }
      disc(0, 0.42, 0.44, 0.42, SEA.night); disc(0, 0.5, 0.3, 0.36, '#f3f0e2');
      disc(0, -0.08, 0.3, 0.32, SEA.night);
      disc(-0.13, -0.03, 0.15, 0.2, '#f3f0e2', 0.25); disc(0.13, -0.03, 0.15, 0.2, '#f3f0e2', -0.25); disc(0, 0.1, 0.16, 0.12, '#f3f0e2');
      disc(-0.11, -0.05, 0.042, 0.055, INK.brown); disc(0.11, -0.05, 0.042, 0.055, INK.brown); disc(-0.095, -0.068, 0.014, 0.016, '#fff'); disc(0.125, -0.068, 0.014, 0.016, '#fff');
      poly([[-0.075, 0.03], [0.075, 0.03], [0, 0.14]], INK.orange, 0.02);
      poly([[-0.36, 0.24], [0.36, 0.24], [0.33, 0.34], [-0.33, 0.34]], INK.red); poly([[0.12, 0.3], [0.26, 0.3], [0.3, 0.56], [0.14, 0.56]], INK.red);
      x.restore();
    } else if (id === 'fish') {
      x.save(); x.rotate(-0.16);
      poly([[0.44, 0], [0.78, -0.26], [0.7, 0], [0.8, 0.24]], SEA.teal, 0.05);
      x.beginPath(); x.moveTo(-0.66 * s, 0.02 * s); x.bezierCurveTo(-0.4 * s, -0.36 * s, 0.2 * s, -0.34 * s, 0.5 * s, 0); x.bezierCurveTo(0.2 * s, 0.32 * s, -0.4 * s, 0.32 * s, -0.66 * s, 0.02 * s); x.closePath();
      x.fillStyle = '#e9e3cf'; x.fill(); x.save(); x.clip();
      x.fillStyle = SEA.teal; x.fillRect(-s, -s, 2 * s, 0.98 * s); x.strokeStyle = SEA.night; x.lineWidth = 0.06 * s;
      for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo((-0.3 + i * 0.12) * s, -0.34 * s); x.quadraticCurveTo((-0.24 + i * 0.12) * s, -0.2 * s, (-0.31 + i * 0.12) * s, -0.09 * s); x.stroke(); }
      x.strokeStyle = 'rgba(43,26,16,.35)'; x.lineWidth = 0.03 * s; x.beginPath(); x.arc(-0.62 * s, 0, 0.28 * s, -1, 1); x.stroke();
      x.restore(); x.lineWidth = 0.05 * s; x.strokeStyle = INK.brown; x.stroke();
      disc(-0.47, -0.05, 0.055, 0.055, '#f3f0e2'); disc(-0.47, -0.05, 0.032, 0.032, INK.brown);
      poly([[-0.08, 0.05], [0.12, 0.02], [0.08, 0.16]], INK.orange, 0.03);
      x.restore();
    } else if (id === 'shell') {
      const R = 0.52 * s;
      x.save(); x.translate(0, 0.32 * s);
      poly([[-0.2, -0.03], [0.2, -0.03], [0.26, 0.15], [-0.26, 0.15]], INK.orange, 0.05);
      x.beginPath(); x.moveTo(0, 0.06 * s);
      for (let i = 0; i <= 7; i++) { const a = Math.PI + 0.18 + ((Math.PI - 0.36) * i) / 7, b = Math.PI + 0.18 + ((Math.PI - 0.36) * (i + 0.5)) / 7; x.lineTo(Math.cos(a) * R * 1.14, Math.sin(a) * R * 1.36); if (i < 7) x.quadraticCurveTo(Math.cos(b) * R * 1.32, Math.sin(b) * R * 1.56, Math.cos(a + (Math.PI - 0.36) / 7) * R * 1.14, Math.sin(a + (Math.PI - 0.36) / 7) * R * 1.36); }
      x.closePath(); x.fillStyle = '#f0b48c'; x.fill(); x.save(); x.clip();
      for (let i = 0; i <= 7; i++) { const a = Math.PI + 0.18 + ((Math.PI - 0.36) * i) / 7; x.strokeStyle = '#c9603a'; x.lineWidth = 0.055 * s; x.beginPath(); x.moveTo(0, 0.05 * s); x.lineTo(Math.cos(a) * R * 1.6, Math.sin(a) * R * 1.6); x.stroke(); }
      x.strokeStyle = 'rgba(255,244,220,.55)'; x.lineWidth = 0.05 * s; x.beginPath(); x.arc(0, 0, R * 1.0, Math.PI, TAU); x.stroke();
      x.restore(); x.lineWidth = 0.055 * s; x.strokeStyle = INK.brown; x.stroke(); x.restore();
    } else if (id === 're') {
      x.lineWidth = 0.2 * s; x.strokeStyle = INK.brown;
      const arc = (a, b) => { x.beginPath(); x.ellipse(0, 0, 0.52 * s, 0.4 * s, 0, a, b); x.stroke(); };
      const tip = (a, c, k) => { const px = Math.cos(a) * 0.52, py = Math.sin(a) * 0.4; x.save(); x.translate(px * s, py * s); x.rotate(Math.atan2(Math.cos(a) * 0.4, -Math.sin(a) * 0.52)); poly([[-0.02 * k, -0.2 * k], [0.26 * k, 0], [-0.02 * k, 0.2 * k]], c); x.restore(); };
      arc(-2.7, -0.55); arc(0.44, 2.6); tip(-0.55, INK.brown, 1.25); tip(2.6, INK.brown, 1.25);
      x.lineWidth = 0.12 * s; x.strokeStyle = SEA.teal; arc(-2.7, -0.55); arc(0.44, 2.6); tip(-0.55, SEA.teal, 0.85); tip(2.6, SEA.teal, 0.85);
      x.font = `italic 900 ${0.24 * s}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 0.09 * s; x.strokeStyle = INK.cream; x.strokeText('REPLAY', 0, 0.01 * s); x.fillStyle = INK.brown; x.fillText('REPLAY', 0, 0.01 * s);
    }
  }

  // 1本分の帯。blur: 回転中の、流れて見える絵
  function strip(list, blur) {
    const w = 288, ch = 126;
    const sharp = document.createElement('canvas'); sharp.width = w; sharp.height = ch * N;
    const x = sharp.getContext('2d'), rnd = seeded(91);
    x.fillStyle = '#efe6cf'; x.fillRect(0, 0, w, ch * N);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(90,60,25,${rnd() * 0.035})`; x.fillRect(rnd() * w, rnd() * ch * N, 4 + rnd() * 90, 1 + rnd() * 3); }
    x.fillStyle = SEA.night; x.fillRect(0, 0, 7, ch * N); x.fillRect(w - 7, 0, 7, ch * N);
    list.forEach((id, n) => {
      const cy = ch * (N - n - 0.5);
      if (id === 'seven' || id === 'bar') { x.fillStyle = 'rgba(232,169,43,.22)'; x.fillRect(7, cy - ch / 2, w - 14, ch); }
      x.save(); x.translate(w / 2, cy); sym(x, id, ch * 0.9); x.restore();
    });
    return paint(w, ch * N, (g) => {
      if (!blur) { g.drawImage(sharp, 0, 0); return; }
      g.fillStyle = '#efe6cf'; g.fillRect(0, 0, w, ch * N);
      const n = 26, span = ch * 1.15;
      for (let i = 0; i < n; i++) { g.globalAlpha = 1 / (i + 1); const o = (i / (n - 1) - 0.5) * span; for (const q of [-ch * N, 0, ch * N]) g.drawImage(sharp, 0, o + q); }
    });
  }
  function reelGeo() {
    const P = [], Nn = [], U = [], I = [], n = 100;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
      for (const q of [0, 1]) { P.push((q - 0.5) * RW, s * RAD, c * RAD); Nn.push(0, s, c); U.push(q, i / n + 0.5 / N); }
      if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return g;
  }

  /* ───── 印刷 ───── */
  // 看板：極夜の氷原。オーロラは、昔のスキー場のポスターのような帯
  const marquee = () => paint(2048, 560, (x, w, h) => {
    const rnd = seeded(5), hy = h * 0.72;
    x.fillStyle = SEA.night; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { x.fillStyle = INK.cream; x.globalAlpha = 0.3 + rnd() * 0.7; x.beginPath(); x.arc(rnd() * w, rnd() * hy, 0.8 + rnd() * 2.2, 0, TAU); x.fill(); }
    x.globalAlpha = 1;
    ['#1d5a62', SEA.teal, '#5aa58f', SEA.aurora, '#d9dfae'].forEach((c, i) => {
      x.strokeStyle = c; x.lineWidth = 30; x.beginPath();
      for (let px = -40; px <= w + 40; px += 16) { const y = 90 + i * 29 + Math.sin(px * 0.0042 + 0.6) * 62 + Math.sin(px * 0.011) * 14; if (px > -40) x.lineTo(px, y); else x.moveTo(px, y); }
      x.stroke();
    });
    const mt = (cx, ww, hh, a, b) => { x.fillStyle = a; x.beginPath(); x.moveTo(cx - ww, hy + 4); x.lineTo(cx - ww * 0.45, hy - hh * 0.5); x.lineTo(cx - ww * 0.28, hy - hh * 0.44); x.lineTo(cx, hy - hh); x.lineTo(cx + ww * 0.3, hy - hh * 0.52); x.lineTo(cx + ww * 0.5, hy - hh * 0.56); x.lineTo(cx + ww, hy + 4); x.fill(); x.fillStyle = b; x.beginPath(); x.moveTo(cx, hy - hh); x.lineTo(cx + ww * 0.3, hy - hh * 0.52); x.lineTo(cx + ww * 0.5, hy - hh * 0.56); x.lineTo(cx + ww, hy + 4); x.lineTo(cx + ww * 0.22, hy + 4); x.lineTo(cx + ww * 0.08, hy - hh * 0.4); x.fill(); };
    mt(260, 330, 250, INK.cream, SEA.ice); mt(1800, 360, 290, INK.cream, SEA.ice); mt(1420, 220, 130, SEA.ice, '#8fbccb'); mt(640, 190, 110, SEA.ice, '#8fbccb');
    x.fillStyle = '#d8e6e2'; x.fillRect(0, hy, w, h - hy);
    x.fillStyle = SEA.deep; x.beginPath(); x.moveTo(0, h); x.lineTo(0, hy + 90); x.quadraticCurveTo(w * 0.25, hy + 40, w * 0.5, hy + 84); x.quadraticCurveTo(w * 0.8, hy + 128, w, hy + 60); x.lineTo(w, h); x.fill();
    for (const [px, k, f] of [[150, 1, 1], [212, 0.8, -1], [1872, 1.06, -1], [1932, 0.74, 1]]) {   // 見物のペンギン
      x.save(); x.translate(px, hy + 56); x.scale(k * f, k);
      x.fillStyle = INK.brown; x.beginPath(); x.ellipse(0, -44, 27, 46, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(0, -92, 21, 0, TAU); x.fill();
      x.fillStyle = INK.cream; x.beginPath(); x.ellipse(5, -38, 16, 34, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(9, -90, 9, 0, TAU); x.fill();
      x.fillStyle = INK.orange; x.beginPath(); x.moveTo(18, -95); x.lineTo(38, -90); x.lineTo(18, -85); x.fill(); x.fillRect(-16, 0, 13, 6); x.fillRect(4, 0, 13, 6);
      x.restore();
    }
    letters(x, 'ペンギン', w * 0.35, h * 0.42, 224, INK.cream, INK.brown, INK.red);
    letters(x, 'スロット', w * 0.65, h * 0.71, 224, INK.gold, INK.brown, INK.red);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(5,10,20,.5)'); g.addColorStop(0.3, 'rgba(255,230,180,.08)'); g.addColorStop(1, 'rgba(5,10,20,.45)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  // 胴の印刷
  const belly = () => paint(1536, 460, (x, w, h) => {
    x.fillStyle = SEA.deep; x.fillRect(0, 0, w, h);
    ['#0f3046', '#184a60', SEA.teal, INK.cream, INK.red].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(w / 2, h * 1.55, 720 - i * 92, 0, TAU); x.fill(); });
    [['fish', 0.13], ['shell', 0.87]].forEach(([id, f]) => { x.save(); x.translate(w * f, h * 0.5); x.rotate(f < 0.5 ? -0.2 : 0.2); sym(x, id, 190); x.restore(); });
    x.save(); x.translate(w / 2, h * 0.66); sym(x, 'peng', 320); x.restore();
  });
  const payTable = () => paint(300, 760, (x, w, h) => {
    x.fillStyle = INK.cream; x.fillRect(0, 0, w, h); x.fillStyle = INK.red; x.fillRect(0, 0, w, 66);
    x.font = `900 40px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.cream; x.fillText('配当', w / 2, 35);
    [['seven', 300], ['bar', 100], ['berg', 30], ['peng', 12], ['fish', 5], ['shell', 2], ['re', 1]].forEach(([id, m], i) => {
      const y = 118 + i * 95; if (i % 2) { x.fillStyle = 'rgba(207,63,34,.1)'; x.fillRect(0, y - 47, w, 95); }
      x.save(); x.translate(82, y); sym(x, id, 74); x.restore();
      x.fillStyle = INK.brown; x.font = `900 50px ${FONT}`; x.textAlign = 'right'; x.fillText(String(m), w - 22, y + 2);
    });
  });

  const LAMP = { fish: 0xf4f6ff, peng: 0xffc93a, berg: 0x4fe08a, bar: 0xff3a22, seven: 'rainbow' };
  let S = null;                                              // slot.js から渡される、いまの状態
  const ev = { lamp: null, lampT: 0, dark: 0, glow: 0, glowSym: '', pay: 0, press: [0, 0, 0], lever: 0, near: false, over: 0, big: 0 };
  let stage = null, out = null, paper = null;

  function build() {
    const scene = new THREE.Scene();
    scene.background = lin(0x120c09);
    scene.environment = Stage.env('hall');
    const camera = new THREE.PerspectiveCamera(25, 360 / 430, 1, 100);
    const cam0 = [0, 1.3, 34.2], look0 = [0, -0.72, 0];
    scene.add(new THREE.HemisphereLight(lin(0xfff0da), lin(0x2a1a10), 0.5));
    Stage.sun(scene, { pos: [-7, 15, 17], at: [0, -1, 0], r: 11, far: 50, k: 1.25, nb: 0.03 });
    const mqLight = Stage.lamp(scene, 0xffe0b0, 0.7, 9, 0, 6.4, 4.4);
    Stage.room(scene, -10, -9, 21);
    const metal = Stage.bin(), plas = Stage.bin(), dark = Stage.bin();
    const C = { steel: lin(0xb9b6b0), black: lin(0x14100d), red: lin(0xb83318), cream: lin(0xd2c094), navy: lin(0x12303f), gold: lin(0xc79a45), wood: lin(0x3c2112) };
    const { slab, box, cyl, ball } = Stage;
    const W = 11.6;

    // 胴体
    dark.add(box(W + 1, 16, 1), C.wood, 0, -0.5, -7.2);
    for (const s of [-1, 1]) {
      plas.add(slab(0.5, 16, 8, 0.2, 0.1), C.red, s * (W / 2 + 0.05), -0.6, -3);
      metal.add(cyl(0.13, 16, 12), C.steel, s * (W / 2 + 0.05), -0.6, 1.1);
    }
    // 窓の枠
    const tw = RW * 3 + GAP * 2, wh = 4.36;
    for (const s of [-1, 1]) {
      plas.add(box(W, 1.5, 0.9), C.black, 0, s * (wh / 2 + 0.75), 0.35);
      metal.add(slab(tw + 0.5, 0.13, 0.4, 0.05, 0.04), C.steel, 0, s * (wh / 2 + 0.02), 0.72);
      metal.add(slab(0.13, wh + 0.16, 0.4, 0.05, 0.04), C.steel, s * (tw / 2 + 0.19), 0, 0.72);
      plas.add(box(1.78, wh, 0.9), C.navy, s * (tw / 2 + 1.12), 0, 0.3);
      plas.add(box(GAP * 0.86, wh, 0.5), C.black, s * (RW / 2 + GAP / 2), 0, 0.06);
    }
    dark.add(box(tw + 0.4, 9, 0.1), C.black, 0, 0, -5.6);
    // 看板
    Stage.plane(W - 0.6, 2.95, Stage.mat.lit(marquee(), 0.85), scene, 0, 4.72, 0.72);
    plas.add(slab(W + 0.5, 3.75, 1, 0.3, 0.1), C.navy, 0, 4.72, 0.1);
    for (const s of [-1, 1]) { metal.add(slab(W - 0.3, 0.14, 0.24, 0.06, 0.04), C.steel, 0, 4.72 + s * 1.53, 0.76); metal.add(slab(0.14, 3.1, 0.24, 0.06, 0.04), C.steel, s * (W / 2 - 0.24), 4.72, 0.76); }
    const bulbs = Stage.bulbs(scene, Stage.frameSpots(W + 0.1, 3.38, 0.72, 0.62, 4.72), 0.105);
    // 胴の印刷と、操作台
    const bl = Stage.plane(W - 0.6, 2.2, Stage.mat.lit(belly(), 0.34), scene, 0, -5.85, 0.98, -0.08);
    plas.add(slab(W + 0.2, 2.8, 0.7, 0.2, 0.1), C.navy, 0, -5.75, 0.55, -0.08);
    const deckY = -3.72;
    plas.add(slab(W + 0.3, 2.5, 0.5, 0.35, 0.12), C.cream, 0, deckY, 1.55, -1.02);
    metal.add(slab(W + 0.36, 0.16, 0.3, 0.07, 0.04), C.steel, 0, deckY - 0.72, 2.72, -1.02);
    const deck = new THREE.Group(); deck.position.set(0, deckY, 1.55); deck.rotation.x = -1.02; scene.add(deck);
    // 停止ボタン：回っている間は赤く、止めると消える
    const stops = [0, 1, 2].map((i) => {
      const g = new THREE.Group(); g.position.set((i - 1) * 2.1 + 0.4, -0.2, 0.26);
      const rim = Stage.bin(); rim.add(cyl(0.78, 0.3, 32, 0.84), C.steel, 0, 0, 0, Math.PI / 2); rim.mesh(Stage.mat.metal(), g);
      const cap = new THREE.Mesh(Stage.lathe([[0.6, 0], [0.6, 0.14], [0.54, 0.25], [0.36, 0.32], [0.001, 0.34]], 32), new THREE.MeshStandardMaterial({ color: lin(0xb3221a), emissive: lin(0xff3014), emissiveIntensity: 0, roughness: 0.22, envMapIntensity: 0.9 }));
      cap.rotation.x = Math.PI / 2; cap.position.z = 0.12; cap.castShadow = true;
      g.add(cap); g.userData.stop = i; cap.userData.stop = i; deck.add(g);
      return { g, cap };
    });
    // レバー
    const lever = new THREE.Group(); lever.position.set(-4.35, -0.3, 0.3); deck.add(lever);
    { const b = Stage.bin(); b.add(cyl(0.62, 0.24, 28, 0.7), C.steel, 0, 0, 0, Math.PI / 2); b.add(cyl(0.14, 1.2, 14), C.steel, 0, 0.2, 0.6, 1.2); b.mesh(Stage.mat.metal(), lever); }
    const knob = new THREE.Mesh(ball(0.5, 28, 20), new THREE.MeshStandardMaterial({ color: lin(0x15120f), roughness: 0.14, envMapIntensity: 1.3 }));
    knob.position.set(0, 0.42, 1.2); knob.castShadow = true; lever.add(knob); lever.userData.lever = knob.userData.lever = true;
    // メダルの投入口
    metal.add(slab(1.5, 0.95, 0.16, 0.2, 0.05), C.steel, 4.3, deckY + 0.02, 1.78, -1.02); plas.add(slab(0.9, 0.12, 0.2, 0.05, 0.02), C.black, 4.3, deckY + 0.02, 1.85, -1.02);
    // 受け皿
    const tray = Stage.bin();
    tray.add(box(W, 0.3, 2.4), C.steel, 0, -7.75, 2.1); tray.add(slab(W, 0.95, 0.2, 0.15, 0.06), C.steel, 0, -7.4, 3.25); tray.mesh(Stage.mat.metal({ roughness: 0.42 }), scene);
    plas.add(box(3, 0.62, 0.3), C.black, 0, -7.05, 1.0);

    // リール
    const geo = reelGeo();
    const lightMap = paint(8, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#000'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    const reels = S.strips.map((list, i) => {
      const a = strip(list, false), b = strip(list, true);
      for (const t of [a, b]) t.wrapT = THREE.RepeatWrapping;
      const m = new THREE.MeshStandardMaterial({ map: a, emissiveMap: a, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.3, roughness: 0.6, envMapIntensity: 0.25 });
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set((i - 1) * (RW + GAP), 0, -RAD);
      scene.add(mesh);
      return { mesh, m, a, b, on: false };
    });
    // 窓の、上下の陰
    const shade = paint(8, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(12,7,4,.9)'); g.addColorStop(0.2, 'rgba(12,7,4,.42)'); g.addColorStop(0.4, 'rgba(12,7,4,0)'); g.addColorStop(0.6, 'rgba(12,7,4,0)'); g.addColorStop(0.8, 'rgba(12,7,4,.42)'); g.addColorStop(1, 'rgba(12,7,4,.9)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    Stage.plane(tw + 0.3, wh, new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }), scene, 0, 0, 0.16);
    const blind = Stage.plane(tw + 0.3, wh, new THREE.MeshBasicMaterial({ color: 0x050302, transparent: true, opacity: 0, depthWrite: false }), scene, 0, 0, 0.2);
    // 中段の枠：当たると光る
    const line = new THREE.Group(); scene.add(line);
    const lm = new THREE.MeshBasicMaterial({ color: lin(0xcf3f22), toneMapped: false });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(box(tw + 0.3, 0.035, 0.03), lm); m.position.set(0, s * 0.53, 0.3); line.add(m); const t = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 3), lm); t.rotation.z = -s * Math.PI / 2; t.position.set(-s * (tw / 2 + 0.36), 0, 1.0); line.add(t); }
    // 窓のガラス
    const refl = paint(256, 256, (x, w, h) => { x.fillStyle = 'rgba(255,255,255,.09)'; x.beginPath(); x.moveTo(20, 0); x.lineTo(92, 0); x.lineTo(20, h); x.lineTo(-52, h); x.fill(); x.fillStyle = 'rgba(255,255,255,.05)'; x.beginPath(); x.moveTo(112, 0); x.lineTo(130, 0); x.lineTo(58, h); x.lineTo(40, h); x.fill(); });
    Stage.plane(tw + 0.3, wh, new THREE.MeshBasicMaterial({ map: refl, transparent: true, depthWrite: false }), scene, 0, 0, 0.6);

    // 左：氷山ランプ
    const lampX = -(tw / 2 + 1.12);
    const iceMat = new THREE.MeshStandardMaterial({ color: lin(0x9cc3cf), emissive: lin(0xffffff), emissiveIntensity: 0, roughness: 0.12, metalness: 0, flatShading: true, envMapIntensity: 1.1 });
    const ice = new THREE.Group(); ice.position.set(lampX, 0.75, 0.85); scene.add(ice);
    for (const [x, h, r, z, rz] of [[0, 1.7, 0.46, 0, 0.05], [-0.38, 1.05, 0.34, 0.08, 0.2], [0.4, 1.2, 0.34, 0.05, -0.16], [0.12, 0.7, 0.32, 0.3, -0.05]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), iceMat); m.position.set(x, h / 2 - 0.85, z); m.rotation.set(0, x * 4, rz); ice.add(m); }
    metal.add(slab(1.6, 0.18, 0.7, 0.06, 0.04), C.steel, lampX, -0.18, 0.95);
    const iceLight = Stage.lamp(scene, 0xffffff, 0, 8, lampX, 0.9, 2.2);
    const plate = paint(360, 110, (x, w, h) => { x.fillStyle = INK.brown; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.cream; x.fillText('光れば当たり', w / 2, h / 2 + 2, w - 44); });
    Stage.plane(1.56, 0.48, Stage.mat.print(plate), scene, lampX, -0.62, 0.78);
    // 払い出しの数字
    const led = Stage.screen(900, 100, (x, w, h, pay, cnt) => {
      x.fillStyle = '#120605'; x.fillRect(0, 0, w, h);
      const f = (n) => String(Math.min(99999, n)).padStart(5, ' ');
      [['払出', pay, '#ff4a2a', '#2c0d08'], ['回転', cnt, '#ffb03a', '#2b1806']].forEach(([s, v, a, b], i) => {
        const o = i * 460;
        x.fillStyle = INK.cream; x.font = `900 40px ${FONT}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(s, o + 24, h / 2 + 2);
        Stage.seg(x, f(v), o + 150, 18, 34, 64, a, b);
      });
    });
    led.set(0, 0);
    Stage.plane(6.6, 0.73, new THREE.MeshBasicMaterial({ map: led.tex, toneMapped: false }), scene, 0, -2.6, 0.83);
    // 色の見かた
    const legend = paint(300, 460, (x, w, h) => {
      x.fillStyle = INK.cream; x.fillRect(0, 0, w, h);
      [['#ffffff', 'fish'], ['#ffc93a', 'peng'], ['#4fc07a', 'berg'], ['#e2402a', 'bar'], ['', 'seven']].forEach(([c, id], i) => {
        const y = 48 + i * 91; if (i % 2) { x.fillStyle = 'rgba(47,127,134,.14)'; x.fillRect(0, y - 45, w, 91); }
        for (let k = 0; k < 6; k++) { x.fillStyle = c || ['#e2402a', '#f0a030', '#f2dc4a', '#4fc07a', '#3d8bd8', '#9a5cc8'][k]; x.fillRect(30 + k * 14, y - 26, 14.5, 52); }
        x.strokeStyle = INK.brown; x.lineWidth = 4; x.strokeRect(30, y - 26, 84, 52);
        x.save(); x.translate(212, y); sym(x, id, 72); x.restore();
      });
    });
    Stage.plane(1.56, 1.36 * 1.0, Stage.mat.print(legend), scene, lampX, -1.6, 0.78);
    // 右：配当表
    Stage.plane(1.62, 4.1, Stage.mat.lit(payTable(), 0.25), scene, -lampX, 0, 0.77);

    metal.mesh(Stage.mat.metal(), scene); plas.mesh(Stage.mat.plastic(), scene); dark.mesh(Stage.mat.matte(), scene);
    // 受け皿に、はじめから何枚か入っている
    out = Stage.medalShower(scene, 0.42, Stage.small ? 70 : 130, (x) => -7.52 + Math.max(0, 0.3 - Math.abs(x) * 0.05) * Math.random(), 34);
    { const rnd = seeded(8), g = Stage.medalGeo(0.42, 0.085, 20), few = new THREE.InstancedMesh(g, Stage.medalMat(1), 26), d = new THREE.Object3D(); for (let i = 0; i < 26; i++) { d.position.set((rnd() - 0.5) * 9.4, -7.55 + (i % 3) * 0.09, 1.5 + rnd() * 1.4); d.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3); d.updateMatrix(); few.setMatrixAt(i, d.matrix); } few.castShadow = few.receiveShadow = true; scene.add(few); }

    const rain = new THREE.Color();
    let shown = 0, punch = 0;
    return {
      scene, camera, exposure: 0.86,
      update(dt, t) {
        const spin = S.reels.some((r) => r.mode === 'spin');
        S.reels.forEach((r, i) => {
          const q = reels[i], fast = r.mode === 'spin' && r.v > 7;
          q.mesh.rotation.x = (r.y / N) * TAU;
          if (fast !== q.on) { q.on = fast; q.m.map = q.m.emissiveMap = fast ? q.b : q.a; }
          const hit = ev.glow > 0 ? 0.42 + 0.3 * Math.sin((ev.glow * 2 + i * 0.22) * TAU * 0.8) : 0.3;
          q.m.emissiveIntensity = ev.big > 0 ? hit : (ev.glow > 0 ? 0.42 : 0.3);
          const live = r.mode === 'spin';
          stops[i].cap.material.emissiveIntensity += ((live ? 0.95 : 0) - stops[i].cap.material.emissiveIntensity) * Math.min(1, dt * (live ? 20 : 7));
          ev.press[i] = Math.max(0, ev.press[i] - dt * 5);
          stops[i].cap.position.z = 0.12 - Math.sin(ev.press[i] * Math.PI) * 0.16;
        });
        ev.lever = Math.max(0, ev.lever - dt * 3.4);
        lever.rotation.x = Math.sin(ev.lever * Math.PI) * 0.62;
        for (const k of ['glow', 'dark', 'over', 'big']) ev[k] = Math.max(0, ev[k] - dt);
        blind.material.opacity += ((ev.dark > 0 ? 0.86 : 0) - blind.material.opacity) * Math.min(1, dt * 16);
        lm.color.copy(lin(ev.glow > 0 ? 0xffd05a : 0xcf3f22)).multiplyScalar(ev.glow > 0 ? 1.3 + Math.sin(t * 9) * 0.5 : 1);

        // 氷山ランプ：つくのは速く、消えるのは遅い
        const on = !!ev.lamp;
        if (on) { if (ev.lamp === 'rainbow') rain.setHSL((t * 0.45) % 1, 0.95, 0.55); else rain.copy(lin(ev.lamp)); iceMat.emissive.copy(rain); iceLight.color.copy(rain); }
        const goal = on ? 1.15 + Math.sin(t * 8) * 0.2 : 0;
        iceMat.emissiveIntensity += (goal - iceMat.emissiveIntensity) * Math.min(1, dt * (on ? 22 : 3.5));
        iceLight.intensity = iceMat.emissiveIntensity * 1.6;

        bulbs.mode = ev.big > 0 ? 'fever' : ev.glow > 0 || ev.near ? 'chase' : 'idle';
        bulbs.tick(t);
        mqLight.intensity = ev.dark > 0 ? 0.1 : 0.7;
        shown += (ev.pay - shown) * Math.min(1, dt * 5);
        led.set(Math.round(ev.glow > 0 || ev.big > 0 ? shown : ev.pay), S.games());
        out.tick(dt); paper.tick(dt);

        // リーチのときと大当たりは、窓に寄る
        const want = ev.near ? 0.5 : 0;
        punch += (want - punch) * Math.min(1, dt * 3);
        camera.position.set(cam0[0] + Math.sin(t * 0.3) * 0.5 * (spin ? 0.3 : 1), cam0[1] - punch * 1.6, cam0[2] - punch * 15);
        camera.lookAt(look0[0], look0[1] + punch * 0.7, 0);
        bl.material.emissiveIntensity = ev.big > 0 ? 0.6 : 0.34;
      },
      pick: [...stops.map((s) => s.g), lever],
      prep() { paper = Stage.paperShower(scene, 0.3, 90, -7.4, 9); },
    };
  }

  return {
    init(state, on) {
      S = state;
      stage = Stage.define({ host: '#slBox', w: 360, h: 430, build() { const v = build(); v.prep(); return v; } });
      $('#slBox').addEventListener('pointerdown', (e) => {
        const h = stage.ok && stage.hit(e, stage.view.pick);
        let o = h && h.object;
        while (o && o.userData.stop === undefined && !o.userData.lever) o = o.parent;
        if (!o) return;
        if (o.userData.lever) on.lever(); else on.stop(o.userData.stop);
      });
    },
    show: () => stage.show(),
    hide: () => stage.hide(),
    get ok() { return !!stage && stage.ok; },
    // 演出のきっかけ
    lever() { ev.lever = 1; ev.pay = 0; ev.lamp = null; ev.near = false; ev.glow = ev.big = 0; },
    press(i) { ev.press[i] = 1; },
    lamp(sym) { ev.lamp = LAMP[sym] || null; },
    dark(sec) { ev.dark = sec; },
    near(on) { ev.near = on; },
    end() { ev.near = false; ev.lamp = null; },
    win(sym, pay, mult) {
      ev.near = false; ev.pay = pay; ev.glow = mult >= 30 ? 4 : mult >= 5 ? 2.4 : 1.2; ev.big = mult >= 30 ? 4.5 : 0;
      if (mult < 5) ev.lamp = null;
      if (!out) return;
      const n = Math.min(110, sym === 're' ? 3 : Math.round(5 + Math.sqrt(mult) * 9));
      out.emit(n, [0, -6.95, 1.5], { spread: [2.4, 0.2, 0.2], up: 4.5, out: 3.4, dir: [0, 0, 3.2], every: mult >= 30 ? 0.04 : 0.05, life: 4 });
      if (mult >= 30) paper.emit(80, [0, 8, 3.5], { spread: [11, 1, 3], up: 0, out: 2, every: 0.03, life: 5 });
    },
    sym,
  };
})();
