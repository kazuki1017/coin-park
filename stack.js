'use strict';

/*
 * つみ氷：つり下げた角氷を、ちょうどの所で落として積む。はみ出した分は、切れて落ちる。何段積めたかを競う。
 */
const Tumi = (() => {
  const W0 = 3.2, A = 2.9, JUST = 0.13, H = 0.72;             // W0: はじめの幅 / A: 振れ幅 / JUST: ぴったりとみなすずれ
  const om = (n) => 1.3 + 1.5 * (1 - Math.exp(-n / 26));      // 振れる速さ。段が上がるほど速い
  const make = () => ({ n: 0, x: 0, w: W0, ph: -Math.PI / 2, run: 0, over: false });
  const pos = (r) => Math.sin(r.ph) * A;
  // 落とす。{ x, w: 残った氷 / cut: 切れた氷 [中心, 幅] / just }
  function drop(r) {
    const x = pos(r), d = x - r.x, w = r.w - Math.abs(d);
    r.ph = r.n % 2 ? -Math.PI / 2 : Math.PI / 2;
    if (Math.abs(d) <= JUST) { r.run++; if (r.run >= 3) r.w = Math.min(W0, r.w + 0.14); r.n++; return { x: r.x, w: r.w, just: true }; }
    r.run = 0;
    if (w < 0.12) { r.over = true; return { x, w: 0, cut: [x, r.w] }; }
    const s = Math.sign(d), cut = [r.x + s * (r.w / 2 + Math.abs(d) / 2), Math.abs(d)];
    r.x += d / 2; r.w = w; r.n++; return { x: r.x, w, cut };
  }
  // 確認用：sd 秒だけ、押す時刻がずれる人が積んだ段数
  function sim(sd, rnd = Math.random) {
    const r = make(), g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283);
    while (!r.over && r.n < 400) { r.ph = Math.asin(Math.max(-1, Math.min(1, r.x / A))) + g() * sd * om(r.n); drop(r); }
    return r.n;
  }
  return { W0, A, H, om, make, pos, drop, sim };
})();

/* ───── 台 ───── */
(() => {
  const { H, W0 } = Tumi, MAX = 420;
  let V = null, r = Tumi.make(), fall = 0, res = null, cam = 0;
  const act = Booth.btn('primary bt-hold', '落とす');
  const a = Arcade.open('stack', {
    lead: '左右にゆれる角氷を、下の氷に合わせて落とす。はみ出した分は切れて、だんだん細くなる。',
    w: 400, h: 330, go: '積む', hello: 'ベットを決めて、積みはじめる。', swap: act, space: false, unit: '段', at: [0, 3, 0],
    table: [[4, 0.2], [7, 0.5], [10, 0.8], [13, 1], [17, 1.3], [22, 1.7], [28, 2.2], [36, 3], [46, 4], [60, 5]], house: [48, 32, 21, 14, 7],
    rules: ['「落とす」か、画面のどこかを押すと、氷が真下に落ちます（スペースキーでも）。', '下の氷からはみ出した分は、切れて落ちます。氷がまったく乗らなかったら終わりです。', 'ずれがほとんどなければ「ぴったり」で、切れません。3回つづけると、そのたびに氷が少し太くなります。'],
    begin() { r = Tumi.make(); fall = 0; res = null; V.reset(); }, ready() { r = Tumi.make(); fall = 0; res = null; V.reset(); },
    build,
  }), b = a.b;
  const go = () => { if (a.live() && !fall && !r.over) { fall = 0.001; res = null; Sfx.lever(); } };
  b.hold(act, go, () => {}); b.box.addEventListener('pointerdown', go); a.keys('Space', go); a.keys('ArrowDown', go);

  // 町の絵。下から、町並み・山・空・夕方・夜
  function town(x, w, h) {
    const q = Craft.seeded(12), { cut, brush, wash, tooth } = Craft, U = w / 56, Y = (v) => h - (v + 6) * U;
    [[50, 34, ['#26344c', '#2b3b54', '#223049']], [35, 24, ['#4a5f78', '#54687e', '#445a74']], [25, 15, ['#8498a0', '#90a2a4', '#7b929e']], [16, 6, ['#bfc6b6', '#c9ccb8', '#b4c0b6']], [8, -6, ['#d8d2b6', '#dcd6bc', '#cfcdb6']]].forEach(([t, u, c]) => wash(x, 0, Y(t), w, (t - u) * U, c, q, 70));
    for (let i = 0; i < 90; i++) { const v = 34 + q() * 16; x.fillStyle = '#efe6cc'; x.globalAlpha = 0.5 + q() * 0.5; x.beginPath(); x.arc(q() * w, Y(v), 1.5 + q() * 2.6, 0, 7); x.fill(); } x.globalAlpha = 1;
    x.fillStyle = '#efe0a8'; x.beginPath(); x.arc(w * 0.62, Y(40), 46, 0, 7); x.fill(); x.fillStyle = '#2b3b54'; x.beginPath(); x.arc(w * 0.62 + 20, Y(40) - 8, 42, 0, 7); x.fill();
    for (const [px, v, s] of [[0.36, 27, 1.2], [0.63, 22, 0.9], [0.24, 18, 0.8], [0.7, 31, 1]]) for (let i = 0; i < 5; i++) brush(x, px * w - 130 * s + i * 24, Y(v) + (i % 3) * 13, px * w + (40 + i * 30) * s, Y(v) + (i % 3) * 13 - 4, 26 * s, i % 2 ? '#e6dfca' : '#d9d5c4', q, 0.7);
    // 山
    cut(x, [[0, Y(6)], [w * 0.13, Y(10)], [w * 0.24, Y(7)], [w * 0.38, Y(13.5)], [w * 0.52, Y(7.5)], [w * 0.66, Y(11)], [w * 0.82, Y(6.5)], [w, Y(9)], [w, h], [0, h]], '#8b9f99', q, 9);
    for (const [px, v, s] of [[0.38, 13.4, 1.2], [0.66, 10.9, 0.8], [0.13, 9.9, 0.7]]) cut(x, [[px * w, Y(v)], [px * w + 74 * s, Y(v - 2 * s)], [px * w + 40 * s, Y(v - 1.7 * s)], [px * w + 16 * s, Y(v - 2.6 * s)], [px * w - 20 * s, Y(v - 1.8 * s)], [px * w - 66 * s, Y(v - 2.1 * s)]], '#ece8d8', q, 5);
    // 銭湯の煙突・奴だこ・アドバルーン・からす・飛行機
    const X = (u) => w / 2 + u * U;
    cut(x, [[X(-8.7), Y(0)], [X(-8.45), Y(13)], [X(-7.55), Y(13)], [X(-7.3), Y(0)]], '#a4705a', q, 3); for (const v of [11.8, 12.6]) brush(x, X(-8.5), Y(v), X(-7.5), Y(v), 10, '#5e3b30', q); Craft.kanban(x, '湯', X(-8), Y(10.4), 34, '#efe4c8', '#a4705a', q);
    for (let i = 0; i < 7; i++) brush(x, X(-8 + i * 0.7), Y(13.4 + i * 0.55), X(-6.6 + i * 1.1), Y(13.9 + i * 0.6), 26 + i * 5, '#c9c6b6', q, 0.8);
    x.save(); x.translate(X(5.4), Y(17)); x.rotate(-0.16); cut(x, [[-40, -74], [40, -74], [44, -20], [110, -34], [104, 16], [44, 16], [38, 78], [-38, 78], [-44, 16], [-104, 16], [-110, -34], [-44, -20]], '#efe4c8', q, 4); cut(x, [[-38, -28], [38, -28], [40, 14], [100, 10], [102, -26], [44, -14], [-44, -14], [-102, -26], [-100, 10], [-40, 14]], '#a83a26', q, 3); cut(x, [[-34, 18], [34, 18], [32, 72], [-32, 72]], '#2f4f6e', q, 3); cut(x, [[-34, -70], [34, -70], [30, -56], [-30, -56]], '#241a16', q, 2); x.fillStyle = '#241a16'; for (const s of [-1, 1]) { brush(x, s * 8, -46, s * 26, -50, 6, '#241a16', q, 0); x.beginPath(); x.arc(s * 16, -40, 4, 0, 7); x.fill(); } brush(x, -12, -32, 12, -32, 5, '#a83a26', q, 0); x.restore();
    x.strokeStyle = '#6a5a48'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(5.3), Y(15)); x.quadraticCurveTo(X(9), Y(8), X(10), Y(1)); x.stroke();
    x.fillStyle = '#b8472e'; x.beginPath(); x.ellipse(X(-5.2), Y(24), 58, 64, 0, 0, 7); x.fill(); cut(x, [[X(-5.2) - 13, Y(24) - 62], [X(-5.2) + 13, Y(24) - 62], [X(-5.2) + 17, Y(24) + 60], [X(-5.2) - 17, Y(24) + 60]], '#efe4c8', q, 3); x.strokeStyle = '#4a3a30'; x.beginPath(); x.moveTo(X(-5.2), Y(24) + 62); x.lineTo(X(-5), Y(12)); x.stroke(); cut(x, [[X(-5.75), Y(21.6)], [X(-4.6), Y(21.6)], [X(-4.5), Y(16)], [X(-5.65), Y(16)]], '#efe4c8', q, 3); [...'大売出し'].forEach((c, i) => Craft.kanban(x, c, X(-5.12), Y(20.9 - i * 1.3), 36, '#a83a26', '#efe4c8', q));
    for (const [u, v, s] of [[2.2, 14.2, 1], [3.1, 14.9, 0.8], [1.5, 15.4, 0.7], [-2.6, 28.4, 0.9]]) { brush(x, X(u) - 24 * s, Y(v) - 10 * s, X(u), Y(v), 6, '#2a2522', q, 0.1); brush(x, X(u), Y(v), X(u) + 26 * s, Y(v) - 13 * s, 6, '#2a2522', q, 0.1); }
    x.save(); x.translate(X(3.6), Y(31)); x.rotate(-0.1); cut(x, [[-86, -8], [70, -12], [92, 0], [70, 12], [-80, 9]], '#dcd8c8', q, 2); cut(x, [[-16, 0], [20, 0], [-22, 60], [-40, 60]], '#b9b8ae', q, 2); cut(x, [[-86, -8], [-62, -8], [-92, -40], [-104, -40]], '#a83a26', q, 2); x.restore();
    // 家なみ。左から：長屋・氷屋・菓子屋・蔵
    const tile = (x0, x1, y0, y1, c) => { cut(x, [[X(x0), Y(y0)], [X(x0 + 0.7), Y(y1)], [X(x1 - 0.7), Y(y1)], [X(x1), Y(y0)]], c, q, 3); for (let u = x0 + 0.5; u < x1 - 0.2; u += 0.42) brush(x, X(u), Y(y0) - 3, X(u + (u < (x0 + x1) / 2 ? 0.12 : -0.12)), Y(y1) + 4, 3, 'rgba(28,22,20,.45)', q, 0.2); brush(x, X(x0 + 0.6), Y(y1), X(x1 - 0.6), Y(y1), 11, '#ece8d8', q, 0.7); };
    const house = (x0, x1, top, wall) => { x.save(); x.beginPath(); x.rect(X(x0), Y(top), (x1 - x0) * U, h); x.clip(); x.fillStyle = wall; x.fillRect(X(x0), Y(top), (x1 - x0) * U, h); for (let u = x0; u < x1; u += 0.34) brush(x, X(u), Y(top), X(u), Y(-1), 11, u * 100 % 3 < 1.5 ? 'rgba(40,22,12,.22)' : 'rgba(255,232,196,.12)', q, 0.2); x.restore(); };
    const mado = (u, v, uw, vh, light) => { x.fillStyle = '#3a271c'; x.fillRect(X(u) - 5, Y(v) - 5, uw * U + 10, vh * U + 10); x.fillStyle = light; x.fillRect(X(u), Y(v), uw * U, vh * U); x.fillStyle = '#4a3324'; for (let i = 1; i < 4; i++) x.fillRect(X(u) + (i * uw * U) / 4 - 2, Y(v), 4, vh * U); x.fillRect(X(u), Y(v) + (vh * U) / 2 - 2, uw * U, 4); };
    house(-28, -16, 4.4, '#8a6c50'); tile(-28.6, -15.4, 4.2, 6.4, '#5a6468'); mado(-25, 3.2, 3, 1.6, '#d8c48e'); mado(-20.4, 3.2, 3, 1.6, '#b9b69c');
    house(12.4, 28, 5, '#d6cdb4'); tile(11.8, 28.6, 4.9, 7.6, '#4d565a'); mado(16, 3.6, 2.4, 1.6, '#8f9a90'); for (let u = 13; u < 28; u += 0.8) { x.strokeStyle = 'rgba(60,56,50,.5)'; x.lineWidth = 2.4; x.strokeRect(X(u), Y(0.6), 0.8 * U, 0.8 * U); }
    house(-15, -5.4, 5.2, '#9b7a56'); tile(-15.8, -4.8, 5, 7.4, '#6a4a40'); mado(-13.6, 4, 2.4, 1.7, '#d8c48e'); mado(-9.6, 4, 2.4, 1.7, '#d8c48e');
    house(-4.6, 5.4, 5.4, '#6b4c34'); tile(-5.4, 6.2, 5.2, 8, '#4f5c62'); x.fillStyle = '#2a1c14'; x.fillRect(X(-3.4), Y(3), 7.4 * U, 6 * U); mado(-3.2, 7 - 2.2, 7, 1.1, '#cfc6a0');
    for (let i = 0; i < 4; i++) { const u = -3.5 + i * 1.9; cut(x, [[X(u), Y(3.2)], [X(u + 1.8), Y(3.2)], [X(u + 1.84), Y(1.3)], [X(u - 0.02), Y(1.25)]], '#e9e0c6', q, 3); } brush(x, X(-3.9), Y(3.25), X(4.4), Y(3.25), 9, '#3a271c', q, 0); [...'こおりや'].forEach((c, i) => Craft.kanban(x, c, X(-2.6 + i * 1.9), Y(2.3), 50, '#2f4f6e', '#e9e0c6', q));
    house(6.4, 11.6, 4.2, '#a08a62'); tile(5.9, 12.2, 4, 5.8, '#5e5148'); mado(7.2, 2.8, 3.6, 2, '#c9b47c');
    // 電柱と、電線
    for (const u of [-16.2, 5.9]) { brush(x, X(u), Y(-2), X(u + 0.1), Y(10.4), 12, '#3e2f26', q, 0); brush(x, X(u - 1), Y(9.7), X(u + 1.2), Y(9.6), 8, '#3e2f26', q, 0); brush(x, X(u - 0.7), Y(9), X(u + 0.9), Y(8.95), 7, '#3e2f26', q, 0); }
    x.strokeStyle = '#3a302a'; x.lineWidth = 2; for (const [v, o] of [[9.8, -0.8], [9.7, 1], [9.1, 0]]) { x.beginPath(); x.moveTo(0, Y(v - 0.6)); x.quadraticCurveTo(X(-22), Y(v - 1.6), X(-16.2 + o), Y(v)); x.quadraticCurveTo(X(-5), Y(v - 2.2), X(5.9 + o), Y(v)); x.quadraticCurveTo(X(17), Y(v - 2.4), w, Y(v - 0.4)); x.stroke(); }
    wash(x, 0, Y(-1.2), w, 5 * U, ['#d9d6c6', '#e6e2d2', '#cbcab8'], q, 40);
    tooth(x, w, h, q, 1.1);
  }

  function build() {
    const { box, cyl, lin, plane, slab, paint } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 30, w: 400, h: 330, cam: [0, 4.6, 17.5], at: [0, 3.1, 0], r: 9, bg: 0x25334b, sun: [-6, 14, 9], k: 1.15 });
    const back = plane(56, 56, new THREE.MeshBasicMaterial({ map: paint(2048, 2048, town) }), scene, 0, 0, -15); back.receiveShadow = false;
    const rig = new THREE.Group(); scene.add(rig);           // 塔と地面。積むほど、下へ動かす
    const gT = Craft.mat('snow'), gr = Stage.bin().add(box(60, 0.4, 26), 0xd6d2c2, 0, -0.62, -2).geo(), ground = new THREE.Mesh(gr, gT); ground.receiveShadow = true; rig.add(ground);
    const W = Stage.bin(), WD = 0x9a7048, DK = 0x5b3c26;
    // そり台：角材を組んだもの
    for (const x of [-1.6, 0, 1.6]) W.add(slab(0.34, 0.34, 3.2, 0.04, 0.02), DK, x, -0.26, 0); for (let i = 0; i < 6; i++) W.add(slab(4.4 - (i % 2) * 0.12, 0.1, 0.46, 0.03, 0.02), WD, (i % 3) * 0.03 - 0.03, -0.05, -1.28 + i * 0.51);
    // 物差し：段の目もり（いちばん下の台氷は、数えない）
    W.mesh(mat('wood'), rig);
    const pole = plane(0.52, 61 * H, new THREE.MeshStandardMaterial({ map: paint(64, 4096, (x, w, h) => { const q = Craft.seeded(4); x.fillStyle = '#c9ae7c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const y = h - (i + 2) * (h / 61), t = (i + 1) % 5 === 0; Craft.brush(x, 0, y, t ? 40 : 18, y, t ? 7 : 4, (i + 1) % 10 ? '#3a271c' : '#a83a26', q, 0.1); if (t) { x.fillStyle = (i + 1) % 10 ? '#3a271c' : '#a83a26'; x.font = `900 30px ${Stage.FONT}`; x.textAlign = 'center'; x.fillText(String(i + 1), 40, y + 38); } } Craft.tooth(x, w, h, q, 1.4); }), roughness: 0.95 }), rig, -4.1, 30.5 * H, -1.2); pole.castShadow = true;
    // 切り出した氷の山・のこぎり・おがくず
    const iceM = mat('ice'), I = Stage.bin(); for (const [x, y, z, r1, w1] of [[4.6, -0.06, -2.4, 0.12, 1.7], [6.5, -0.06, -2.7, -0.08, 1.7], [5.4, 0.68, -2.5, 0.05, 1.8], [-6.6, -0.06, -3, 0.2, 1.9]]) I.add(slab(w1, 0.72, 1.5, 0.05, 0.03), 0x92bcc2, x, y, z, 0, r1, 0); I.mesh(iceM, rig);
    const t = Stage.bin(); t.add(slab(1.9, 0.34, 0.03, 0.02, 0.01), 0x8d9290, 4.0, 0.2, -0.6, -0.5, 0.35, 0.1); t.add(cyl(0.07, 0.6, 10), DK, 2.95, 0.12, -0.25, 0, 0, 1.2); for (let i = 0; i < 26; i++) t.add(new THREE.DodecahedronGeometry(0.07 + (i % 4) * 0.02, 0), 0xc99f63, 2.6 + ((i * 37) % 23) * 0.09, -0.4, 0.2 + ((i * 53) % 17) * 0.09, i, i); t.mesh(mat('paint'), rig);
    // 氷旗
    const flag = new THREE.Group(); flag.position.set(5.7, -0.4, 0.4); rig.add(flag); Stage.bin().add(cyl(0.05, 5, 8), 0x6b4a30, 0, 2.5, 0).add(cyl(0.035, 1.9, 8), 0x6b4a30, -0.85, 4.75, 0, 0, 0, Math.PI / 2).mesh(mat('wood', { axis: 'y' }), flag);
    const fg = new THREE.PlaneGeometry(1.6, 2.2, 8, 10), cloth = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, map: paint(320, 440, (x, w, h) => { const q = Craft.seeded(8); x.fillStyle = '#efe8d4'; x.fillRect(0, 0, w, h); x.fillStyle = '#2f5f86'; for (let row = 0; row < 3; row++) for (let i = -1; i < 5; i++) { x.strokeStyle = '#2f5f86'; for (let k = 0; k < 3; k++) { x.lineWidth = 9 - k * 2; x.beginPath(); x.arc(i * 80 + (row % 2) * 40 + 20, h - 6 - row * 34 + 26, 44 - k * 14, Math.PI, 0); x.stroke(); } } Craft.brush(x, 0, 10, w, 10, 24, '#2f5f86', q, 0.1); Craft.kanban(x, '氷', w / 2, h * 0.42, 210, '#b0321f', '#efe8d4', q); Craft.tooth(x, w, h, q, 1.2); }) })); cloth.position.set(-0.85, 3.62, 0); cloth.castShadow = true; flag.add(cloth); const fp = fg.attributes.position.array.slice();
    // 親方
    const p = Figures.penguin({ body: 0x2a3550, band: true, color: 0x2f5f86 }); Craft.hariko(p.root); p.root.scale.setScalar(0.84); p.root.position.set(-5.4, -0.42, 0.9); p.root.rotation.y = 0.75; rig.add(p.root); Craft.blob(rig, 1).position.set(-5.4, -0.4, 0.9);

    const blocks = new THREE.InstancedMesh(Stage.bin().add(slab(1, H - 0.02, 2.4, 0.035, 0.02), 0x9cc6cb).geo(), iceM, MAX), d = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0); blocks.castShadow = blocks.receiveShadow = true; blocks.frustumCulled = false; rig.add(blocks);
    const put = (i, x, y, w, rz = 0, z = 0) => { d.position.set(x, y, z); d.rotation.set(0, 0, rz); d.scale.set(w, 1, 1); d.updateMatrix(); blocks.setMatrixAt(i, d.matrix); blocks.instanceMatrix.needsUpdate = true; };
    // つり具：綱と、氷ばさみ
    const hook = new THREE.Group(); rig.add(hook); { const h = Stage.bin(); h.add(cyl(0.05, 14, 8), 0xb79a6a, 0, 8.2, 0); h.add(new THREE.TorusGeometry(0.16, 0.05, 8, 16), 0x3c3a38, 0, 1.2, 0); for (const s of [-1, 1]) h.add(Stage.tube([[0, 1.06, 0], [s * 0.34, 0.92, 0], [s * 0.62, 0.62, 0], [s * 0.5, 0.36, 0]], 0.055, 14, 7), 0x3c3a38); h.mesh(mat('paint'), hook); }
    const chips = Craft.bits(rig, new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: lin(0xc2dcdc), roughness: 0.9 }), 70);
    let cuts = [], top = 0, squash = 0;                     // cuts: 切れて落ちる氷
    const LIVE = MAX - 1;
    V = { reset() { for (let i = 0; i < MAX; i++) blocks.setMatrixAt(i, zero); put(0, 0, H / 2, W0); cuts = []; top = 1; squash = 0; } };
    V.reset();
    function land() {
      const y0 = (r.n + 1) * H + H / 2, was = { x: r.x, w: r.w }, q = Tumi.drop(r); res = q;
      if (q.w) { put(top, q.x, top * H + H / 2, q.w); top = Math.min(MAX - 40, top + 1); squash = 1; }
      if (q.cut) { cuts.push({ x: q.cut[0], w: q.cut[1], y: y0, vx: Math.sign(q.cut[0] - was.x) * 1.4, vy: 0, rz: 0, i: MAX - 2 - (cuts.length % 30) }); chips.emit(9, q.cut[0] - Math.sign(q.cut[0] - was.x) * q.cut[1] / 2, y0 - H / 2, 1.1, 1.6, 2.4); }
      if (r.over) { Sfx.thud(0.5, 1.2); a.finish('氷が落ちた'); return; }
      a.set(r.n);
      if (q.just) { Sfx.thud(0.5, 0.9); Sfx.clink(0.4, 0.8 + Math.min(12, r.run) * 0.07, 0, true); Haptics.buzz(16); if (r.run > 1) b.pop(`ぴったり ${r.run}`, q.x + 0.4, 3.4, 1.4); chips.emit(5, q.x - q.w / 2, y0 - H / 2, 1.2, 1.2, 1.6); chips.emit(5, q.x + q.w / 2, y0 - H / 2, 1.2, 1.2, 1.6); }
      else { Sfx.thud(0.62, 1); Sfx.clink(0.2, 0.5, 0.05, true); }
    }
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0), idle = a.ph === 'idle';
        const y = (r.n + 1) * H + H / 2, gap = 1.5;
        if (dt && !r.over) { if (fall) { fall += dt; if (fall >= 0.15) { fall = 0; land(); } } else r.ph += dt * Tumi.om(r.n); }
        const x = Tumi.pos(r), k = fall / 0.15, show = !r.over && a.ph !== 'end', by = y + gap * (1 - k * k);
        if (show && !idle) put(LIVE, x, by, r.w, Math.cos(r.ph) * (fall ? 0 : 0.035)); else blocks.setMatrixAt(LIVE, zero);
        hook.visible = !idle && show; hook.position.set(x, fall ? y + gap + k * 2 : by, 0); hook.rotation.z = Math.cos(r.ph) * 0.05;
        cuts = cuts.filter((c) => { c.vy -= 17 * dt0; c.x += c.vx * dt0; c.y += c.vy * dt0; c.rz -= c.vx * dt0 * 1.5; if (c.y < -0.1 && c.y > -1 && c.vy < 0 && c.vy > -30) { if (!c.hit) { c.hit = 1; Sfx.clink(0.2, 0.45, 0, true); chips.emit(8, c.x, 0, 1, 2.4, 3); } blocks.setMatrixAt(c.i, zero); return false; } if (c.y < y - 14) { blocks.setMatrixAt(c.i, zero); return false; } put(c.i, c.x, c.y, c.w, c.rz); return true; });
        squash = Math.max(0, squash - dt0 * 5); blocks.instanceMatrix.needsUpdate = true;
        const goal = idle ? 0 : a.ph === 'end' && a.end > 0.5 ? Math.max(0, r.n * H * 0.5 - 1) : Math.max(0, (r.n - 3) * H); cam += (goal - cam) * Math.min(1, dt0 * (a.ph === 'end' ? 1.6 : 4)); rig.position.y = -cam - squash * squash * 0.05; back.position.y = 22 - cam * 0.42;
        const f = fg.attributes.position; for (let i = 0; i < f.count; i++) f.array[i * 3 + 2] = Math.sin(t * 2.2 + fp[i * 3] * 1.6 - fp[i * 3 + 1]) * 0.09 * (1.1 - fp[i * 3 + 1]); f.needsUpdate = true;
        p.pose(a.ph === 'end' ? (a.lv > 2 ? 'win' : 'lose') : a.ph === 'play' ? 'idle' : 'watch', t, dt0); if (a.ph === 'play') p.head.rotation.x = -0.35;
        chips.tick(dt0);
      },
    };
  }
  Games.stack.a = a; Games.stack.run = () => r; Games.stack.go = go; Games.stack.sim = Tumi.sim;
})();
