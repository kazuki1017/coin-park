'use strict';

/*
 * コイントスの台（Three.js）。帳場のカルトン（お金をのせる皿）の上に、記念メダルを投げる。
 * 表か裏かは toss.js が先に決める。ここは、その面が上になるように、回転の数を合わせて見せる。
 * 3連勝からは、たまに、縁で立ってから倒れる。連勝の数だけ、横にメダルが積まれる。
 */
const Toss3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint, wood } = Stage;
  const R = 2.25, TH = 0.36;
  let stage = null, A = null;
  const st = { t: -1, from: 0, half: 0, edge: false, done: null, land: false, wob: 0, face: 0, up: 0, streak: 0, glow: 0 };
  const FLY = 1.0, HOP = 0.3, ROLL = 0.62, EDGE = 0.95;

  /* ───── 面の浮き彫り。表はペンギン、裏は氷山 ───── */
  function relief(x, back, n = 512) {
    x.save(); x.translate(n / 2, n / 2); x.lineJoin = x.lineCap = 'round';
    x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 226, 0, TAU); x.stroke();
    for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; x.beginPath(); x.arc(Math.cos(a) * 240, Math.sin(a) * 240, 4.4, 0, TAU); x.fill(); }
    const ring = (s, r, up) => { x.font = `900 32px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; [...s].forEach((c, i) => { const a = (i - (s.length - 1) / 2) * 0.19; x.save(); x.rotate(up ? a : -a); x.fillText(c, 0, up ? -r : r); x.restore(); }); };
    ring('COIN PARK', 194, true); ring(back ? '氷山' : 'MEDAL CORNER', 194, false);
    if (!back) {
      x.beginPath(); x.ellipse(0, 34, 84, 112, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(0, -82, 60, 0, TAU); x.fill();
      for (const s of [-1, 1]) { x.save(); x.translate(s * 88, 14); x.rotate(s * -0.32); x.beginPath(); x.ellipse(0, 0, 18, 66, 0, 0, TAU); x.fill(); x.restore(); x.beginPath(); x.ellipse(s * 40, 146, 34, 11, 0, 0, TAU); x.fill(); }
      x.globalCompositeOperation = 'destination-out'; x.lineWidth = 7; x.beginPath(); x.ellipse(0, 52, 54, 88, 0, 0, TAU); x.stroke(); for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 22, -92, 8, 0, TAU); x.fill(); } x.beginPath(); x.moveTo(-15, -74); x.lineTo(15, -74); x.lineTo(0, -52); x.fill(); x.globalCompositeOperation = 'source-over';
    } else {
      const p = (pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
      p([[-140, 26], [-104, -40], [-66, -26], [-22, -118], [18, -140], [56, -68], [84, -78], [144, 26]]); x.fill();
      p([[-120, 46], [124, 46], [84, 104], [22, 142], [-40, 122], [-88, 88]]); x.lineWidth = 8; x.stroke();
      for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-74 + i * 12, 62 + i * 18); x.lineTo(78 - i * 16, 62 + i * 18); x.lineWidth = 6; x.stroke(); }
      x.globalCompositeOperation = 'destination-out'; x.lineWidth = 6; x.beginPath(); x.moveTo(18, -140); x.lineTo(2, -40); x.lineTo(30, 26); x.moveTo(-66, -26); x.lineTo(-52, 26); x.moveTo(84, -78); x.lineTo(74, -20); x.lineTo(92, 26); x.stroke(); x.globalCompositeOperation = 'source-over';
    }
    x.restore();
  }
  const stamp = (back, col) => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = x.strokeStyle = col; relief(x, back); return c; };
  function faceMat(back) {
    const map = paint(512, 512, (x) => {
      const rnd = seeded(back ? 71 : 70), g = x.createRadialGradient(256, 256, 30, 256, 256, 256); g.addColorStop(0, '#cf9f4c'); g.addColorStop(1, '#b98836'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
      const dark = stamp(back, '#5c3a10'); x.globalAlpha = 0.5; x.shadowColor = '#5c3a10'; x.shadowBlur = 14; x.drawImage(dark, 0, 0); x.shadowBlur = 0; x.globalAlpha = 1; x.drawImage(stamp(back, '#edcb80'), 0, 0);
      x.fillStyle = '#edcb80'; x.beginPath(); x.arc(256, 256, 256, 0, TAU); x.arc(256, 256, 247, 0, TAU, true); x.fill();
      for (let i = 0; i < 60; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(255,250,230,.15)' : 'rgba(40,20,0,.14)'; x.lineWidth = 0.6 + rnd() * 1.3; const a = rnd() * 6, px = rnd() * 512, py = rnd() * 512, l = 20 + rnd() * 100; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    });
    const bumpMap = paint(512, 512, (x) => { x.fillStyle = '#404040'; x.fillRect(0, 0, 512, 512); x.shadowColor = '#e8e8e8'; x.shadowBlur = 4; x.drawImage(stamp(back, '#e0e0e0'), 0, 0); x.shadowBlur = 0; x.fillStyle = '#fff'; x.beginPath(); x.arc(256, 256, 256, 0, TAU); x.arc(256, 256, 246, 0, TAU, true); x.fill(); }, false);
    return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.09, metalness: 0.92, roughness: 0.27, envMapIntensity: 1.1 });
  }

  const matTex = () => paint(1024, 768, (x, w, h) => {        // カルトンの、つぶつぶのゴム
    x.fillStyle = '#17483f'; x.fillRect(0, 0, w, h);
    for (let r = 0; r < h / 16; r++) for (let i = 0; i < w / 18 + 1; i++) { const px = i * 18 + (r % 2) * 9, py = r * 16; x.fillStyle = 'rgba(4,20,17,.6)'; x.beginPath(); x.arc(px + 1.5, py + 2, 5.4, 0, TAU); x.fill(); x.fillStyle = '#2b6a5d'; x.beginPath(); x.arc(px, py, 4.6, 0, TAU); x.fill(); }
  });
  const counter = () => paint(2048, 1400, (x, w, h) => { wood(x, w, h, 63, '#3f2718'); x.fillStyle = 'rgba(20,14,10,.2)'; x.fillRect(0, 0, w, h); });
  const wall = () => paint(2048, 900, (x, w, h) => {           // 奥の壁：メダルコーナーのポスター
    x.fillStyle = '#5a2318'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { x.save(); x.translate(w / 2, h * 1.02); x.rotate(((i - 15) / 30) * Math.PI); x.fillStyle = i % 2 ? '#7a2c1a' : '#5a2318'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-130, -1700); x.lineTo(130, -1700); x.fill(); x.restore(); }
    x.fillStyle = INK.gold; x.beginPath(); x.arc(w / 2, h * 1.02, 470, Math.PI, 0); x.fill(); x.fillStyle = INK.orange; x.beginPath(); x.arc(w / 2, h * 1.02, 400, Math.PI, 0); x.fill();
    Stage.letters(x, '表', w * 0.2, h * 0.42, 300, INK.cream, INK.brown, INK.red); Stage.letters(x, '裏', w * 0.8, h * 0.42, 300, INK.cream, INK.brown, INK.teal);
  });

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0x1a0d08); scene.environment = Stage.env('hall');
    const camera = new THREE.PerspectiveCamera(33, 360 / 280, 0.5, 90);
    scene.add(new THREE.HemisphereLight(lin(0xfff0da), lin(0x3a2010), 0.4));
    Stage.sun(scene, { pos: [-4, 16, 7], at: [0, 0, 0], r: 11, far: 40, k: 1.5, nb: 0.02 });
    Stage.lamp(scene, 0xffc27a, 0.8, 30, 5, 7, -4);
    const { slab } = Stage;
    Stage.plane(44, 30, Stage.mat.print(counter(), { roughness: 0.34, envMapIntensity: 0.6 }), scene, 0, -0.62, -4, -Math.PI / 2);
    Stage.plane(38, 16.7, Stage.mat.lit(wall(), 0.3), scene, 0, 5.2, -13);
    // カルトン
    const tray = Stage.bin(), blk = lin(0x1c2b28);
    tray.add(slab(13.2, 9.6, 0.36, 1.3, 0.12), blk, 0, -0.42, 0, Math.PI / 2);
    for (const s of [-1, 1]) { tray.add(slab(13.2, 0.55, 0.42, 0.2, 0.12), blk, 0, -0.12, s * 4.6, Math.PI / 2); tray.add(slab(0.55, 9.4, 0.42, 0.2, 0.12), blk, s * 6.4, -0.12, 0, Math.PI / 2); }
    tray.mesh(Stage.mat.plastic({ roughness: 0.3 }), scene);
    Stage.plane(12.3, 8.8, Stage.mat.print(matTex(), { roughness: 0.8, envMapIntensity: 0.25 }), scene, 0, -0.2, 0, -Math.PI / 2);

    const coin = new THREE.Group(); scene.add(coin);
    const edge = paint(1024, 32, (x, w, h) => { x.fillStyle = '#c4943f'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(70,40,5,.55)'; for (let i = 0; i < 128; i++) x.fillRect(i * 8, 0, 3, h); });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, TH, 96), [Stage.mat.print(edge, { metalness: 0.9, roughness: 0.3, envMapIntensity: 1 }), faceMat(false), faceMat(true)]);
    body.castShadow = body.receiveShadow = true; body.rotation.y = Math.PI / 2; coin.add(body);
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.075, 10, 96), new THREE.MeshStandardMaterial({ color: lin(0xe0b762), metalness: 0.95, roughness: 0.22 })); t.rotation.x = Math.PI / 2; t.position.y = s * TH * 0.44; coin.add(t); }

    // 連勝の山
    const mg = Stage.medalGeo(0.68, 0.15, 28), rnd = seeded(3), pile = new THREE.InstancedMesh(mg, Stage.medalMat(1), 40), d = new THREE.Object3D();
    for (let i = 0; i < 40; i++) { const c = Math.floor(i / 10); d.position.set(4.6 + (c % 2) * 1.0 - 0.3, -0.1 + (i % 10) * 0.155, -2.9 + Math.floor(c / 2) * 1.55 + (c % 2) * 0.5); d.position.x += (rnd() - 0.5) * 0.09; d.rotation.y = rnd() * 6; d.updateMatrix(); pile.setMatrixAt(i, d.matrix); }
    pile.castShadow = pile.receiveShadow = true; pile.count = 0; scene.add(pile);
    const coins = Stage.medalShower(scene, 0.5, 60, -0.16, 32), paper = Stage.paperShower(scene, 0.32, 80, -0.18, 8);
    A = { pile, coins, paper };

    const e = new THREE.Euler(), axis = new THREE.Vector3(1, 0, 0.12).normalize(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v = new THREE.Vector3();
    let lift = 0, drop = 0;
    return {
      scene, camera, exposure: 0.92,
      update(dt, t) {
        const rest = -0.2 + TH / 2;
        let y = rest, x = 0, z = 0, tilt = 0, prec = 0, spin = st.face * Math.PI, onEdge = 0, roll = 0;
        if (st.t >= 0) {
          st.t += dt;
          const T = st.t, a = FLY, b = a + HOP, c = b + (st.edge ? EDGE : 0), f = c + ROLL;
          if (T < a) { const k = T / a; y = rest + 4 * 7.6 * k * (1 - k); spin = (st.from + st.half * k) * Math.PI; x = Math.sin(k * Math.PI) * 0.5; z = Math.sin(k * Math.PI) * 1.2; }
          else {
            if (!st.land) { st.land = true; Sfx.thud(0.5, 1.15); Sfx.clink(0.6, 0.8, 0.01, true); Haptics.buzz(18); }
            spin = (st.from + st.half) * Math.PI;
            if (T < b) { const k = (T - a) / HOP; y = rest + 4 * 1.0 * k * (1 - k) + Math.sin(k * Math.PI) * 0.3; tilt = 0.5 * k; prec = T * 9; if (st.edge) onEdge = Stage.ease.out(k); }
            else if (T < c) { const k = (T - b) / EDGE; onEdge = 1; roll = Math.sin(k * 5) * 0.8 * (1 - k * 0.5); if (st.wob < 1 && k > 0.1) { st.wob = 1; Sfx.reach(); } }
            else if (T < f) { const k = (T - c) / ROLL; if (st.edge && k < 0.2) onEdge = 1 - k / 0.2; tilt = 0.42 * Math.pow(1 - k, 1.5); prec = 9 * T + 26 * k * k; if (T > st.nextTick) { st.nextTick = T + 0.09 * (1 - k * 0.8); Sfx.clink(0.14 * (1 - k), 1.0 + k * 0.5, 0, true); } }
            else { st.face = (((st.from + st.half) % 2) + 2) % 2; st.t = -1; spin = st.face * Math.PI; const cb = st.done; st.done = null; if (cb) cb(); }
          }
        }
        // 投げている間は、斜めの軸で回る。落ちたあとは、縁をこするように、ゆれながら倒れる
        qa.setFromAxisAngle(st.t >= 0 && st.t < FLY ? axis : v.set(1, 0, 0), spin);
        if (onEdge > 0) { qb.setFromEuler(e.set(0, roll, (Math.PI / 2) * onEdge)); y = rest + (R - TH / 2) * onEdge; x = roll * 0.6; qa.premultiply(qb); }
        else if (tilt > 0.001) { v.set(Math.cos(prec), 0, Math.sin(prec)); qb.setFromAxisAngle(v, tilt); qa.premultiply(qb); y += Math.sin(tilt) * R * 0.98; }
        coin.position.set(x, y, z); coin.quaternion.copy(qa);

        lift += ((st.t >= 0 && st.t < FLY ? (y - rest) * 0.34 : 0) - lift) * Math.min(1, dt * 7);
        drop += ((onEdge ? 1 : 0) - drop) * Math.min(1, dt * 4);
        camera.position.set(Math.sin(t * 0.25) * 0.3 + drop * 1.2, 12.2 + lift * 0.4 - drop * 5.6, 10.6 + lift * 0.4 - drop * 0.4);
        camera.lookAt(0.25, 0.2 + lift + drop * 1.0, -0.7);
        coins.tick(dt); paper.tick(dt);
      },
    };
  }

  return {
    init() { stage = Stage.define({ host: '#tossBox', w: 360, h: 280, build }); },
    show: () => stage.show(),
    hide() { stage.hide(); },
    get ok() { return !!stage && stage.ok; },
    // 投げる。長さ（秒）を返す
    flip(back, streak, done) {
      const face = back ? 1 : 0, odd = ((st.face + face) % 2 + 2) % 2;
      Object.assign(st, { t: 0, from: st.face, half: 10 + odd, edge: streak >= 3 && Math.random() < 0.4, done, land: false, wob: 0, nextTick: 0 });
      return FLY + HOP + ROLL + (st.edge ? EDGE : 0);
    },
    settle(back) { st.t = -1; st.done = null; st.face = back ? 1 : 0; },
    result(win, streak) {
      if (!A) return;
      A.pile.count = win ? Math.min(40, streak * 4) : 0;
      if (win) { A.coins.emit(6 + Math.min(30, streak * 4), [0, 1.2, 0], { spread: [2, 0.3, 2], up: 11, out: 4, every: 0.02, life: 2 }); if (streak && streak % 5 === 0) A.paper.emit(78, [0, 11, 0], { spread: [12, 1, 8], up: 0, out: 2, every: 0.02, life: 5 }); }
    },
  };
})();
