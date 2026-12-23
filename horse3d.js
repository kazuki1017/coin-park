'use strict';

/*
 * ペンギンダービーのコース映像（Three.js）：オーロラの出た夜の、氷上競馬場。1200m の直線。
 * 8羽の位置は horse.js が決めて、毎フレーム render() で渡す。描画のくり返しは stage3d.js。
 * 直線の終わりでは、腹ばいになって滑る。1着と2着の差が小さいときは、photo() で判定写真を撮る。
 * カメラ：実況（場面ごとに切り替わる）／自分の1羽／俯瞰。
 */
const HorseCourse = (() => {
  const { INK, FONT, TAU, lin, seeded, paint } = Stage;
  const W = 360, H = 292;
  const START = 6, LEN = 150, FIN = START + LEN;             // 世界の座標。x 方向にゴールへ走る
  const LANES = 8, LANE_W = 2.1, SC = 0.76;                  // SC：ペンギンの大きさ
  const laneZ = (i) => (i - (LANES - 1) / 2) * LANE_W;
  const EDGE = (LANES * LANE_W) / 2;
  let stage = null, mode = 'tv', snap = true, colors = [], A = null;
  let S = { t: -9, p: new Array(8).fill(0), fin: null, order: null, running: false, over: false, pick: 2 };

  /* ───── 絵 ───── */
  // 遠景：オーロラと山。スロットの看板と同じ、昔の観光ポスターの刷り方
  const skyTex = () => paint(4096, 1024, (x, w, h) => {
    const rnd = seeded(14), hy = h * 0.8;
    const g = x.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, '#081626'); g.addColorStop(0.55, '#123450'); g.addColorStop(1, '#3f7f8a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { x.fillStyle = INK.cream; x.globalAlpha = 0.25 + rnd() * 0.75; x.beginPath(); x.arc(rnd() * w, rnd() * hy * 0.8, 0.7 + rnd() * 2, 0, TAU); x.fill(); }
    ['#1d5a62', '#2f7f86', '#5aa58f', '#8fc7a0', '#d9dfae'].forEach((c, i) => { x.globalAlpha = 0.85; x.strokeStyle = c; x.lineWidth = 34; x.beginPath(); for (let px = -40; px <= w + 40; px += 16) { const a = (px / w) * TAU, y = 210 + i * 33 + Math.sin(a * 2) * 78 + Math.sin(a * 5 + 1) * 24; if (px > -40) x.lineTo(px, y); else x.moveTo(px, y); } x.stroke(); });
    x.globalAlpha = 1;
    const range = (n, y0, hh, a, b, seed) => { const r = seeded(seed); for (let i = 0; i < n; i++) { const cx = ((i + 0.5) / n) * w + (r() - 0.5) * 90, ww = (w / n) * (0.7 + r() * 0.5), k = hh * (0.5 + r() * 0.6); for (const o of [-w, 0, w]) { x.fillStyle = a; x.beginPath(); x.moveTo(cx + o - ww, y0); x.lineTo(cx + o - ww * 0.42, y0 - k * 0.52); x.lineTo(cx + o - ww * 0.26, y0 - k * 0.46); x.lineTo(cx + o, y0 - k); x.lineTo(cx + o + ww * 0.32, y0 - k * 0.5); x.lineTo(cx + o + ww * 0.48, y0 - k * 0.55); x.lineTo(cx + o + ww, y0); x.fill(); x.fillStyle = b; x.beginPath(); x.moveTo(cx + o, y0 - k); x.lineTo(cx + o + ww * 0.32, y0 - k * 0.5); x.lineTo(cx + o + ww * 0.48, y0 - k * 0.55); x.lineTo(cx + o + ww, y0); x.lineTo(cx + o + ww * 0.2, y0); x.lineTo(cx + o + ww * 0.07, y0 - k * 0.42); x.fill(); } } };
    range(13, hy + 10, 260, '#8fb7bf', '#5f93a2', 4); range(9, hy + 20, 200, '#e6e4d6', '#a9cdd2', 8);
    x.fillStyle = '#b9d2d4'; x.fillRect(0, hy + 14, w, h);
  });
  const iceTex = () => paint(1024, 1024, (x, w, h) => {
    const rnd = seeded(23); x.fillStyle = '#a9c9d2'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { x.fillStyle = rnd() < 0.5 ? `rgba(70,128,150,${rnd() * 0.16})` : `rgba(240,250,250,${rnd() * 0.2})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 140, 6 + rnd() * 34, 0, 0, TAU); x.fill(); }
    x.lineCap = 'round';
    for (let i = 0; i < 520; i++) { const px = rnd() * w, py = rnd() * h, l = 20 + rnd() * rnd() * 420; x.strokeStyle = rnd() < 0.62 ? `rgba(255,255,255,${0.12 + rnd() * 0.45})` : `rgba(40,88,110,${0.08 + rnd() * 0.22})`; x.lineWidth = 0.6 + rnd() * 1.6; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + l / 2, py + (rnd() - 0.5) * 16, px + l, py + (rnd() - 0.5) * 10); x.stroke(); }
    for (let i = 0; i < 9; i++) { let px = rnd() * w, py = rnd() * h; x.strokeStyle = 'rgba(245,252,252,.6)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 9; k++) { px += (rnd() - 0.4) * 80; py += (rnd() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); }
  });
  const ADS = [['ペンギン運輸', '#c4391f', INK.cream], ['おさかな堂', '#1f5c58', INK.gold], ['COIN PARK', '#2b1a10', INK.gold], ['ブリザード缶コーヒー', '#efe0bd', '#8f2415'], ['氷山観光ホテル', '#27477e', INK.cream]];
  const adTex = () => paint(4096, 220, (x, w, h) => { const n = 8; for (let i = 0; i < n; i++) { const [s, bg, fg] = ADS[i % 5], a = (i * w) / n; x.fillStyle = bg; x.fillRect(a, 0, w / n, h); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(a + 12, 12, w / n - 24, h - 24); x.font = `italic 900 92px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.fillText(s, a + w / n / 2, h / 2 + 4, w / n - 70); } });

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0x0b1d30); scene.environment = Stage.env('snow'); scene.fog = new THREE.Fog(lin(0x3a6b78), 60, 230);
    const camera = new THREE.PerspectiveCamera(36, W / H, 0.5, 600), photoCam = new THREE.OrthographicCamera(-4.4, 4.4, 2.76, -2.76, 40 - EDGE - 0.3, 80);
    scene.add(new THREE.HemisphereLight(lin(0xa9cfe6), lin(0x5d7f8c), 0.55));
    const sun = Stage.sun(scene, { pos: [0, 30, 20], at: [0, 0, 0], r: 17, far: 90, k: 1.5, color: 0xfff0d2, nb: 0.03 });
    const { slab, box, cyl } = Stage;

    const sky = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 150, 64, 1, true), new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false })); sky.position.y = 44; sky.scale.x = -1; scene.add(sky);
    const ice = iceTex(); ice.wrapS = ice.wrapT = THREE.RepeatWrapping; ice.repeat.set(13, 1.5);
    const track = Stage.plane(LEN + 160, EDGE * 2 + 1.2, new THREE.MeshStandardMaterial({ map: ice, roughness: 0.16, metalness: 0, envMapIntensity: 0.55 }), scene, START + LEN / 2 + 10, 0, 0, -Math.PI / 2); track.receiveShadow = true;
    const snowTex = paint(512, 512, (x, w, h) => { const r = seeded(3); x.fillStyle = '#dfe9ea'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = r() < 0.5 ? `rgba(120,160,180,${r() * 0.12})` : `rgba(255,255,255,${r() * 0.4})`; x.beginPath(); x.ellipse(r() * w, r() * h, 5 + r() * 40, 3 + r() * 14, 0, 0, TAU); x.fill(); } }); snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping; snowTex.repeat.set(30, 12);
    Stage.plane(700, 300, Stage.mat.print(snowTex, { roughness: 0.95 }), scene, START + LEN / 2, -0.06, 0, -Math.PI / 2);

    const plas = Stage.bin(), metal = Stage.bin(), snow = Stage.bin(), rnd = seeded(31), WT = lin(0xf1ead8), RD = lin(0xb83018), ST = lin(0xa9adae), NV = lin(0x1d3350), SN = lin(0xeef4f4);
    // レーンの線（氷の下に引いた、染料の線）と、枠の番号
    for (let i = 0; i <= LANES; i++) Stage.plane(LEN + 10, 0.07, new THREE.MeshStandardMaterial({ color: lin(i === 0 || i === LANES ? 0xb83018 : 0x3c7f96), transparent: true, opacity: 0.7, roughness: 0.2, depthWrite: false }), scene, START + LEN / 2 + 2, 0.012, (i - LANES / 2) * LANE_W, -Math.PI / 2);
    // 200m ごとの残り距離
    for (let k = 1; k < 6; k++) { const x0 = FIN - (k * LEN) / 6, t = paint(512, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = `900 120px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(28,90,112,.75)'; x.fillText(String(k * 200), w / 2, h / 2 + 6); }); Stage.plane(7, 1.75, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.2, depthWrite: false }), scene, x0, 0.02, 0, -Math.PI / 2, 0, Math.PI / 2); for (const s of [-1, 1]) { plas.add(cyl(0.13, 2.4, 14), WT, x0, 1.2, s * (EDGE + 0.9)); for (let q = 0; q < 3; q++) plas.add(cyl(0.135, 0.36, 14), RD, x0, 0.5 + q * 0.76, s * (EDGE + 0.9)); plas.add(Stage.ball(0.26, 18, 12), RD, x0, 2.5, s * (EDGE + 0.9)); } }
    // 雪の土手と、らち
    for (const s of [-1, 1]) {
      for (let i = 0; i < 118; i++) snow.add(new THREE.SphereGeometry(1, 9, 6), SN, START - 26 + i * 1.75 + rnd(), -0.25, s * (EDGE + 1.7 + rnd() * 0.5), 0, rnd() * 3, 0, [1.3 + rnd() * 0.7, 0.5 + rnd() * 0.42, 0.75 + rnd() * 0.4]);
      metal.add(cyl(0.055, LEN + 70, 8), WT, START + LEN / 2, 1.0, s * (EDGE + 0.72), 0, 0, Math.PI / 2);
      for (let x0 = START - 30; x0 < FIN + 40; x0 += 3.4) metal.add(cyl(0.05, 1.0, 8), WT, x0, 0.5, s * (EDGE + 0.72));
    }
    // 広告板と、スタンド
    const far = -EDGE - 4.2, ad = adTex(); ad.wrapS = THREE.RepeatWrapping; ad.repeat.set((LEN + 80) / 62, 1);
    Stage.plane(LEN + 80, 1.7, Stage.mat.lit(ad, 0.35), scene, START + LEN / 2, 0.95, far); plas.add(box(LEN + 80, 1.9, 0.3), NV, START + LEN / 2, 0.92, far - 0.2);
    const TI = 5, SX = START - 14, SL = LEN + 44;
    for (let r = 0; r < TI; r++) plas.add(box(SL, 1.0, 1.7), lin(r % 2 ? 0x51606b : 0x46545f), SX + SL / 2, 1.3 + r * 0.95, far - 2 - r * 1.7);
    plas.add(box(SL, 9, 0.5), lin(0x24323f), SX + SL / 2, 4.5, far - 11.2); plas.add(box(SL + 2, 0.34, 9), lin(0x8f2a1a), SX + SL / 2, 10.1, far - 7, -0.1); plas.add(box(SL + 2, 0.7, 0.14), WT, SX + SL / 2, 9.65, far - 2.5);
    for (let x0 = SX + 4; x0 < SX + SL; x0 += 15) metal.add(cyl(0.16, 9.6, 10), ST, x0, 5, far - 3.2);
    const rl = Stage.bulbs(scene, Array.from({ length: Math.floor(SL / 2.2) }, (_, i) => [SX + 1 + i * 2.2, 9.2, far - 2.45]), 0.15);
    // 観客のペンギン
    const NC = Stage.small ? 260 : 430, cb = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshStandardMaterial({ roughness: 0.6 }), NC), cf = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: lin(0xf1ead8), roughness: 0.6 }), NC), ch = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.5 }), NC), cw = new THREE.InstancedMesh(new THREE.TorusGeometry(0.34, 0.12, 6, 14), new THREE.MeshStandardMaterial({ roughness: 0.8 }), NC);
    const dm = new THREE.Object3D(), crowd = [], wool = ['#c4391f', '#e8a92b', '#1f7f78', '#efe0bd', '#27477e', '#e2742a'];
    for (let i = 0; i < NC; i++) { const r = i % TI; crowd.push([SX + 1 + ((i - r) / NC) * (SL - 2) + rnd() * 0.9, 2.3 + r * 0.95, far - 1.75 - r * 1.7 + rnd() * 0.3, rnd() * 6, 0.85 + rnd() * 0.3]); cb.setColorAt(i, lin(0x22304e)); ch.setColorAt(i, lin(0x22304e)); cw.setColorAt(i, new THREE.Color(wool[Math.floor(rnd() * 6)]).convertSRGBToLinear()); }
    scene.add(cb, cf, ch, cw);
    const seat = (t, ex) => { crowd.forEach(([x, y, z, ph, s], i) => { const j = Math.abs(Math.sin(t * (4 + ph % 2) + ph)) * 0.42 * ex; dm.rotation.set(0, 0, Math.sin(t * 2 + ph) * 0.07); dm.position.set(x, y + j, z); dm.scale.set(0.42 * s, 0.6 * s, 0.4 * s); dm.updateMatrix(); cb.setMatrixAt(i, dm.matrix); dm.position.set(x, y + j - 0.04, z + 0.12); dm.scale.set(0.3 * s, 0.48 * s, 0.32 * s); dm.updateMatrix(); cf.setMatrixAt(i, dm.matrix); dm.position.set(x, y + j + 0.66 * s, z); dm.scale.setScalar(0.31 * s); dm.updateMatrix(); ch.setMatrixAt(i, dm.matrix); dm.position.set(x, y + j + 0.44 * s, z); dm.rotation.x = Math.PI / 2; dm.scale.setScalar(s); dm.updateMatrix(); cw.setMatrixAt(i, dm.matrix); }); for (const m of [cb, cf, ch, cw]) m.instanceMatrix.needsUpdate = true; };
    seat(0, 0);
    // 照明塔
    const halo = paint(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,244,214,1)'); g.addColorStop(0.2, 'rgba(255,232,180,.45)'); g.addColorStop(1, 'rgba(255,225,170,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
    for (let x0 = START - 6; x0 < FIN + 40; x0 += 34) { metal.add(cyl(0.22, 17, 10, 0.4), ST, x0, 8.5, far - 13); plas.add(box(5, 2.3, 0.4), NV, x0, 17.4, far - 12.8, 0.24); for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.46, 20), new THREE.MeshBasicMaterial({ color: lin(0xfff2d4).multiplyScalar(2.6), toneMapped: false, fog: false })); m.position.set(x0 - 1.8 + a * 1.2, 16.9 + b * 1.05, far - 12.5 + b * -0.2); m.rotation.x = 0.24; scene.add(m); } const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.set(15, 11, 1); s.position.set(x0, 17.4, far - 12); scene.add(s); }

    // 発馬機：8つの枠。0秒で、扉が左右に開く
    const doors = [];
    for (let i = 0; i <= LANES; i++) { const z = (i - LANES / 2) * LANE_W; metal.add(slab(0.22, 3.2, 3.2, 0.08, 0.04), lin(0x2c5c54), START - 0.7, 1.7, z, 0, Math.PI / 2 * 0); metal.add(box(3.2, 0.18, 0.18), lin(0x2c5c54), START - 0.8, 3.2, z); }
    plas.add(slab(1.5, 1.0, EDGE * 2 + 0.5, 0.12, 0.06), lin(0x1f4a43), START - 0.6, 3.75, 0);
    const gateT = paint(2048, 128, (x, w, h) => { x.fillStyle = '#163a34'; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const cx = ((7 - i + 0.5) * w) / 8; x.fillStyle = colors[i]; x.beginPath(); x.arc(cx, h / 2, 52, 0, TAU); x.fill(); x.font = `900 78px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#15120f'; x.fillText(String(i + 1), cx, h / 2 + 5); } });
    Stage.plane(EDGE * 2, 0.82, Stage.mat.print(gateT), scene, START + 0.17, 3.75, 0, 0, Math.PI / 2);
    for (let i = 0; i < LANES; i++) for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(START + 0.85, 0, laneZ(i) + s * (LANE_W / 2 - 0.1)); const b = Stage.bin(); b.add(box(0.07, 1.5, 0.84), WT, 0, 1.3, -s * 0.46); for (let q = 0; q < 4; q++) b.add(box(0.09, 0.07, 0.84), lin(0x2c5c54), 0, 0.7 + q * 0.4, -s * 0.46); b.mesh(Stage.mat.plastic(), g); scene.add(g); doors.push([g, s]); }

    // ゴール：門と、氷に引いた線
    const goalT = paint(1024, 150, (x, w, h) => { x.fillStyle = INK.red; x.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? INK.brown : INK.cream; x.fillRect((i * w) / 24, 0, w / 24, 20); x.fillRect(((i + 1) * w) / 24 - w / 24, h - 20, w / 24, 20); } Stage.letters(x, 'ゴール', w / 2, h / 2 + 2, 92, INK.cream, INK.brown, INK.gold); });
    for (const s of [-1, 1]) Stage.plane(EDGE * 2 + 2, 2.6, Stage.mat.lit(goalT, 0.5), scene, FIN + s * 0.26, 6.0, 0, 0, s * Math.PI / 2);
    plas.add(slab(0.4, 2.8, EDGE * 2 + 2.3, 0.1, 0.05), INK_L.brown(), FIN, 6.0, 0); for (const s of [-1, 1]) { for (let q = 0; q < 7; q++) plas.add(cyl(0.3, 0.72, 20), q % 2 ? WT : RD, FIN, 0.36 + q * 0.72, s * (EDGE + 1.1)); }
    const gb = Stage.bulbs(scene, Array.from({ length: 22 }, (_, i) => [FIN - 0.3, i % 2 ? 7.4 : 4.6, -EDGE - 0.8 + (Math.floor(i / 2) * (EDGE * 2 + 1.6)) / 10]), 0.14);
    const chk = paint(64, 1024, (x) => { for (let r = 0; r < 64; r++) for (let c = 0; c < 4; c++) { x.fillStyle = (r + c) % 2 ? '#efe9da' : '#1c1512'; x.fillRect(c * 16, r * 16, 16, 16); } }); Stage.plane(1.05, EDGE * 2, new THREE.MeshStandardMaterial({ map: chk, roughness: 0.2 }), scene, FIN + 0.52, 0.02, 0, -Math.PI / 2);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, EDGE * 2 + 1.6), new THREE.MeshStandardMaterial({ color: lin(0xf6f0e0) })); tape.position.set(FIN - 0.05, 1.25, 0); scene.add(tape);

    metal.mesh(Stage.mat.plastic({ roughness: 0.4 }), scene); plas.mesh(Stage.mat.plastic(), scene); const sm = snow.mesh(Stage.mat.matte(), scene); sm.castShadow = false;

    // 走者
    const pens = colors.map((c, i) => { const p = Figures.penguin({ color: c, no: i + 1 }); p.root.scale.setScalar(SC); p.root.rotation.y = Math.PI / 2; scene.add(p.root); return { ...p, x: START - 1, down: 0, ph: i * 1.7, v: 0 }; });
    const mark = new THREE.Group(); { const b = Stage.bin(); b.add(new THREE.ConeGeometry(0.42, 0.66, 4), INK_L.gold(), 0, 0, 0, Math.PI); b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.3, emissive: lin(0xe8a92b), emissiveIntensity: 0.45 }), mark); } scene.add(mark);

    // 雪けむりと、降る雪
    const NP = 220, puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: lin(0xf2f8f8), roughness: 1 }), NP), P = []; puff.frustumCulled = false; scene.add(puff); let ph = 0; const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < NP; i++) puff.setMatrixAt(i, zero);
    const spray = (x, z, k) => { P[ph] = { x, y: 0.1, z, vx: -2 - Math.random() * 5 * k, vy: 2 + Math.random() * 4.5 * k, vz: (Math.random() - 0.5) * 5 * k, t: 0, s: 0.05 + Math.random() * 0.11 * k }; ph = (ph + 1) % NP; };
    const nf = 320, fp = new Float32Array(nf * 3); for (let i = 0; i < nf; i++) { fp[i * 3] = (Math.random() - 0.5) * 56; fp[i * 3 + 1] = Math.random() * 17; fp[i * 3 + 2] = (Math.random() - 0.5) * 46; } const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); const flake = paint(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }); const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ map: flake, size: 0.26, transparent: true, opacity: 0.8, depthWrite: false })); flakes.frustumCulled = false; scene.add(flakes);
    const paper = Stage.paperShower(scene, 0.36, 130, 0.04, 9);

    const cp = new THREE.Vector3(), cl = new THREE.Vector3(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
    let shot = '', heat = 0, parade = 1;
    A = { scene, camera, photoCam, pens, mark, paper, won: false };
    const aim = (dt, t) => {
      const xs = pens.map((p) => p.x), so = [...xs].sort((a, b) => b - a), lead = so[0], pack = (so[0] + so[1] + so[2] + so[3]) / 4; let s = '';
      const prog = Math.max(...S.p);
      if (S.over && S.order) { const w = pens[S.order[0]]; s = 'win'; const a = 0.5 + Math.sin(t * 0.2) * 0.3; tp.set(w.x + Math.cos(a) * 8.6, 3.0, Math.min(EDGE - 0.4, laneZ(S.order[0]) + Math.sin(a) * 8.6 + 1)); tl.set(w.x, 1.35, laneZ(S.order[0])); }
      else if (!S.running) { s = 'gate'; const z = laneZ(S.pick) * 0.55 + Math.sin(t * 0.22) * 3.4; tp.set(START + 15.5 - (1 - parade) * 3, 3.1, z + 2.6); tl.set(START + 2, 1.55, z * 0.8); }
      else if (mode === 'mine') { s = 'mine'; const p = pens[S.pick]; tp.set(p.x - 5.6, 3.0, laneZ(S.pick) + 6.8); tl.set(p.x + 3.4, 1.0, laneZ(S.pick) - 0.6); }
      else if (mode === 'wide') { s = 'wide'; const x = Math.max(START + 4, lead * 0.5 + pack * 0.5); tp.set(x - 2, 21, 17); tl.set(x + 1, 0, -0.6); }
      else if (lead > FIN - 24) { s = 'goal'; tp.set(FIN - 6.5 + (lead - FIN) * 0.1, 3.1, EDGE + 8.6); tl.set(FIN - 0.5 + Math.min(0, lead - FIN) * 0.42, 1.5, -1); }
      else if (prog > 0.36 && prog < 0.66) { s = 'front'; tp.set(lead + 12.5, 2.7, 6.6); tl.set(lead - 3, 1.2, -0.6); }
      else { s = 'chase'; const x = Math.max(START + 3, lead * 0.55 + pack * 0.45); tp.set(x - 10, 6.4, EDGE + 7.6); tl.set(x + 3.5, 0.9, -0.6); }
      const cut = s !== shot || snap; shot = s; snap = false;
      const k = cut ? 1 : 1 - Math.exp(-dt * (s === 'gate' ? 2 : 5)); cp.lerp(tp, k); cl.lerp(tl, k); camera.position.copy(cp); camera.lookAt(cl);
    };

    return {
      scene, camera, exposure: 0.92,
      update(dt, t) {
        if (S.over) S.t += dt;                                 // ゴールのあとも、少し滑って止まる
        parade += ((S.fin || S.over ? 0 : 1) - parade) * Math.min(1, dt * 2.6);
        pens.forEach((q, i) => {
          let x = START - 1.0 + S.p[i] * (LEN + 1.0) + parade * 5.4;
          const after = S.fin && S.t > S.fin[i] ? S.t - S.fin[i] : 0; if (after) x += 15 * (1 - Math.exp(-after * 0.75));
          q.v = dt > 0 ? (x - q.x) / dt : 0; q.x = x;
          const run = S.running && S.t > 0 && (S.p[i] < 1 || after < 1.4), last = S.p[i] > 0.74 + ((i * 37) % 11) * 0.012, lie = run && last ? 1 : 0;
          q.down += (lie - q.down) * Math.min(1, dt * (lie ? 9 : 4));
          const w = run ? 1 - q.down : 0, a = t * 15 + q.ph, sit = !run && !S.over;
          const cheer = S.over && S.order && S.order[0] === i && after > 1.5, sad = S.over && !cheer && after > 1.8;
          q.root.position.set(x, Math.abs(Math.sin(a)) * 0.24 * w + (cheer ? Math.abs(Math.sin(t * 6.5)) * 0.6 : 0) + q.down * 0.34, laneZ(i));
          q.root.rotation.y = Math.PI / 2 - (S.over ? Math.min(1, Math.max(0, after - 1.3)) * (cheer ? 1.1 : 0.7) : 0);
          q.tilt.rotation.x = q.down * 1.36 + w * 0.16 + (sad ? 0.2 : 0); q.tilt.rotation.z = Math.sin(a) * 0.24 * w + (sit ? Math.sin(t * 1.5 + q.ph) * 0.035 : 0); q.tilt.position.y = q.down * 0.5; q.tilt.position.z = -q.down * 1.0;
          q.head.rotation.x = -q.down * 1.05 + (sad ? 0.5 : 0) + (sit ? 0.04 : 0); q.head.rotation.y = sit ? Math.sin(t * 0.9 + q.ph * 2) * 0.35 : 0; q.head.rotation.z = -Math.sin(a) * 0.12 * w;
          const f = 0.95 * w + q.down * 0.5 + (cheer ? 1.9 + Math.sin(t * 15) * 0.4 : 0.2); q.L.rotation.z = -f - Math.sin(a) * 0.3 * w; q.R.rotation.z = f - Math.sin(a) * 0.3 * w; q.L.rotation.x = q.R.rotation.x = q.down * 0.7;
          q.fl.position.y = 0.1 + Math.max(0, Math.sin(a)) * 0.3 * w; q.fr.position.y = 0.1 + Math.max(0, -Math.sin(a)) * 0.3 * w; q.fl.position.z = q.fr.position.z = 0.12 - q.down * 0.9; q.fl.rotation.x = q.fr.rotation.x = q.down * 1.3;
          if (run && dt > 0) { if (q.down > 0.5) { spray(x - 0.4, laneZ(i) + (Math.random() - 0.5), 1); if (Math.random() < 0.5) spray(x, laneZ(i), 0.8); } else if (Math.random() < 0.16) spray(x - 0.3, laneZ(i), 0.45); }
        });
        const pk = pens[S.pick]; mark.position.set(pk.x + pk.down * 0.6, 3.35 - pk.down * 0.9 + Math.sin(t * 5) * 0.12, laneZ(S.pick)); mark.rotation.y = t * 2.2; mark.visible = !S.over;
        const open = S.running && S.t > 0 ? Math.min(1, S.t / 0.28) : 0; doors.forEach(([g, s]) => { g.rotation.y = s * open * 1.75; });
        const first = S.fin && S.order ? S.t - S.fin[S.order[0]] : -1; tape.visible = first < 0;
        if (first >= 0 && !A.won && S.running) { A.won = true; paper.emit(125, [FIN + 6, 11, 0], { spread: [22, 2, 16], up: 0, out: 3, every: 0.012, life: 6 }); }
        if (first < 0) A.won = false;
        const prog = Math.max(...S.p); heat += ((S.over ? 1 : S.running && S.t > 0 ? 0.25 + prog * 0.75 : 0.06) - heat) * Math.min(1, dt * 2); seat(t, heat);
        for (let i = 0; i < NP; i++) { const q = P[i]; if (!q) continue; q.t += dt * 1.5; if (q.t > 1) { P[i] = null; puff.setMatrixAt(i, zero); continue; } q.vy -= 13 * dt; q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt; dm.position.set(q.x, q.y, q.z); dm.rotation.set(q.t * 6, 0, q.t * 4); dm.scale.setScalar(q.s * (1 + q.t) * (1 - q.t)); dm.updateMatrix(); puff.setMatrixAt(i, dm.matrix); } puff.instanceMatrix.needsUpdate = true;
        aim(dt, t);
        const fa = flakes.geometry.attributes.position; for (let i = 0; i < nf; i++) { let y = fa.getY(i) - dt * (1.3 + (i % 5) * 0.25), x = fa.getX(i) + dt * 0.7; if (y < 0) y += 17; if (x > 28) x -= 56; fa.setXY(i, x, y); } fa.needsUpdate = true; flakes.position.set(cp.x, 0, cp.z * 0.3);
        sky.position.x = cp.x; sun.position.set(cl.x - 9, 27, 17); sun.target.position.set(cl.x, 0, 0);
        rl.tick(t); gb.mode = first >= 0 ? 'chase' : 'idle'; gb.tick(t); paper.tick(dt);
      },
    };
  }
  const INK_L = { brown: () => lin(0x2b1a10), gold: () => lin(0xe8a92b) };

  return {
    W, H, LEN,
    init(cols) { colors = cols; stage = Stage.define({ host: '#hrBox', w: W, h: H, build }); return Stage.usable; },
    get ok() { return !!stage && stage.ok; },
    show: () => stage.show(), hide: () => stage.hide(),
    setMode(m) { mode = m; snap = true; },
    /*
     * o.t : レースの時刻（秒。0 でゲートが開く） o.p : 8羽の進み具合（0〜1） o.fin : 8羽のゴール時刻 o.order : 着順
     * o.running / o.over / o.pick（0 始まり）
     */
    render(o) { const cut = S.running !== o.running && !o.over; S = { ...o }; if (cut) snap = true; },
    // 判定写真：ゴールの線の真横から。白黒で、少し荒い
    photo(canvas) {
      if (!A || !S.order) return false;
      const c = A.photoCam; c.position.set(FIN, 8.5, 40); c.lookAt(FIN, 1.5, 0); c.updateMatrixWorld();
      A.mark.visible = false;
      if (!Stage.snapshot(A.scene, c, canvas, 300, 188, 1.15)) return false;
      const x = canvas.getContext('2d'), im = x.getImageData(0, 0, 300, 188), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const g = d[i + 3] ? d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 : 40, v = Math.max(0, Math.min(255, (g - 110) * 1.35 + 120 + (Math.random() - 0.5) * 34)); d[i] = v; d[i + 1] = v * 0.98; d[i + 2] = v * 0.93; d[i + 3] = 255; }
      x.putImageData(im, 0, 0); return true;
    },
    // ペンギンの頭の上の、画面の座標（応援の火花を出すため）
    screenPos(i) { if (!A) return { x: W / 2, y: H / 2 }; const v = new THREE.Vector3(A.pens[i].x, 3, laneZ(i)).project(A.camera), p = Stage.inFrame(v, Stage.F); return { x: p.x * W, y: p.y * H }; },
  };
})();
