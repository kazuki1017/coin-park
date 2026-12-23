'use strict';

/*
 * 図鑑のガチャ機（Three.js）。ハンドルを回すと、カプセルが受け口に転がり出て、開くと人形が出てくる。
 * 何が出るかは collection.js が先に決める。カプセルの色がレア度を示す（白=N 青=R 金=SR 虹=UR）。
 * SR 以上は、低い色のカプセルが、開く直前に色を変えることがある。
 */
const Gacha3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint } = Stage;
  const CR = 0.56;                                           // カプセルの半径
  const TONE = { N: 0xe9e4d6, R: 0x2f74b8, SR: 0xe0a52a, UR: 'rainbow' }, UP = { SR: 'R', UR: 'SR' };
  let stage = null, A = null;
  const st = { seq: null, t: 0, crank: 0, spin: 0, shake: 0, done: null, tapT: 0 };

  const cardTex = (names) => paint(1024, 760, (x, w, h) => {   // 台紙：氷山の海のなかま
    const sea = x.createLinearGradient(0, 0, 0, h); sea.addColorStop(0, '#f0c97e'); sea.addColorStop(0.42, '#e58f5a'); sea.addColorStop(0.43, '#2f7f86'); sea.addColorStop(1, '#123a52'); x.fillStyle = sea; x.fillRect(0, 0, w, h);
    x.fillStyle = INK.cream; x.beginPath(); x.arc(w * 0.72, h * 0.42, 120, Math.PI, 0); x.fill();
    x.fillStyle = '#f3f0e2'; x.beginPath(); [[90, 0.43], [160, 0.3], [220, 0.33], [330, 0.14], [430, 0.29], [480, 0.27], [590, 0.43]].forEach(([a, b], i) => (i ? x.lineTo(a, h * b) : x.moveTo(a, h * b))); x.fill(); x.fillStyle = '#bfe0e6'; x.beginPath(); [[330, 0.14], [430, 0.29], [480, 0.27], [590, 0.43], [380, 0.43], [350, 0.28]].forEach(([a, b], i) => (i ? x.lineTo(a, h * b) : x.moveTo(a, h * b))); x.fill(); x.fillStyle = '#1b5566'; x.beginPath(); [[90, 0.44], [590, 0.44], [500, 0.62], [330, 0.72], [180, 0.6]].forEach(([a, b], i) => (i ? x.lineTo(a, h * b) : x.moveTo(a, h * b))); x.fill();
    Stage.letters(x, '氷山の海の', w * 0.5, h * 0.56, 118, INK.cream, INK.brown, INK.red); Stage.letters(x, 'なかまたち', w * 0.5, h * 0.74, 142, INK.gold, INK.brown, INK.red);
    x.fillStyle = INK.brown; x.fillRect(0, h - 104, w, 104); x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.cream; x.fillText(`全${names}種　カプセルフィギュア`, w / 2, h - 50);
  });
  const price = () => paint(512, 200, (x, w, h) => { x.fillStyle = INK.cream; x.fillRect(0, 0, w, h); x.fillStyle = INK.red; x.fillRect(0, 0, w, 26); x.font = `900 108px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.red; x.fillText('100', w * 0.36, h * 0.6); x.font = `900 48px ${FONT}`; x.fillStyle = INK.brown; x.fillText('コイン', w * 0.76, h * 0.64); });
  const howto = () => paint(512, 300, (x, w, h) => { x.fillStyle = '#f2c44a'; x.fillRect(0, 0, w, h); x.fillStyle = INK.brown; x.font = `900 46px ${FONT}`; x.textAlign = 'left'; x.textBaseline = 'middle'; ['1 コインを入れる', '2 右へ回す', '3 カプセルを取る'].forEach((s, i) => x.fillText(s, 34, 62 + i * 88, w - 60)); });
  const floorTex = () => paint(1024, 1024, (x, w, h) => {      // リノリウムの市松
    const rnd = seeded(9), s = w / 6; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { x.fillStyle = (r + c) % 2 ? '#8f3a26' : '#d9cba8'; x.fillRect(c * s, r * s, s, s); }
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(40,20,10,${rnd() * 0.12})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 1 + rnd() * 12, 1 + rnd() * 4, rnd() * 3, 0, TAU); x.fill(); }
  });
  const backTex = () => paint(2048, 1024, (x, w, h) => {       // 奥に並ぶ、ほかの機械（ぼかした絵）
    x.fillStyle = '#2a1712'; x.fillRect(0, 0, w, h); const cs = ['#c4391f', '#2f7f86', '#d29a2e', '#5b3a7a', '#3f7f52', '#c4391f', '#33548a', '#d9823a'];
    for (let i = 0; i < 8; i++) { const a = i * 256 + 14; x.fillStyle = cs[i]; x.fillRect(a, 210, 228, 640); x.fillStyle = 'rgba(255,240,210,.72)'; x.fillRect(a + 24, 250, 180, 230); const r = seeded(i + 3); for (let k = 0; k < 34; k++) { x.fillStyle = cs[Math.floor(r() * 8)]; x.beginPath(); x.arc(a + 44 + r() * 140, 330 + r() * 130, 19, 0, TAU); x.fill(); } x.fillStyle = 'rgba(255,245,225,.85)'; x.beginPath(); x.arc(a + 114, 600, 42, 0, TAU); x.fill(); x.fillStyle = 'rgba(10,5,3,.7)'; x.fillRect(a + 64, 720, 100, 80); }
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; c.getContext('2d').drawImage(x.canvas, 0, 0, 128, 64); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(15,7,4,.8)'); g.addColorStop(0.4, 'rgba(15,7,4,.35)'); g.addColorStop(1, 'rgba(15,7,4,.7)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  function build(total) {
    const scene = new THREE.Scene(); scene.background = lin(0x1a0d08); scene.environment = Stage.env('hall');
    const camera = new THREE.PerspectiveCamera(30, 360 / 340, 0.5, 90);
    scene.add(new THREE.HemisphereLight(lin(0xfff0da), lin(0x3a2010), 0.45));
    Stage.sun(scene, { pos: [-6, 14, 12], at: [0, 0, 3], r: 9, far: 44, k: 1.4, nb: 0.02 });
    const glow = Stage.lamp(scene, 0xffffff, 0, 12, 0, 1.4, 7.6);
    const { slab, box, cyl, lathe, ball } = Stage;
    const F = -5.1;                                          // 床の高さ
    { const f = floorTex(); f.wrapS = f.wrapT = THREE.RepeatWrapping; f.repeat.set(2, 2); Stage.plane(40, 40, Stage.mat.print(f, { roughness: 0.32, envMapIntensity: 0.6 }), scene, 0, F, 0, -Math.PI / 2); }
    Stage.plane(40, 20, new THREE.MeshBasicMaterial({ map: backTex() }), scene, 0, 3, -7);

    const metal = Stage.bin(), plas = Stage.bin(), RD = lin(0xc2341e), DR = lin(0x8f2212), ST = lin(0xc4c1ba), BK = lin(0x15100d), CR2 = lin(0xe8dfc8);
    // 胴。上の窓の中に、カプセルが見える
    const W = 6.6;
    plas.add(slab(W, 0.5, 4.6, 0.2, 0.1), RD, 0, 4.85, 0); for (const s of [-1, 1]) plas.add(slab(0.4, 4.1, 4.6, 0.15, 0.08), RD, s * (W / 2 - 0.2), 2.7, 0); plas.add(box(W - 0.6, 4, 0.2), CR2, 0, 2.7, -2.15);
    plas.add(slab(W, 5.4, 4.6, 0.3, 0.12), RD, 0, -2.0, 0); plas.add(slab(W + 0.1, 0.3, 4.7, 0.1, 0.06), DR, 0, -4.86, 0);
    metal.add(slab(W + 0.06, 0.16, 4.66, 0.06, 0.04), ST, 0, 0.72, 0);
    for (const s of [-1, 1]) metal.add(slab(0.16, 4.0, 0.2, 0.06, 0.04), ST, s * (W / 2 - 0.42), 2.7, 2.24);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.8, 3.95), Stage.mat.glass({ opacity: 0.09 })); win.position.set(0, 2.7, 2.25); win.renderOrder = 4; scene.add(win);
    Stage.plane(3.5, 2.6, Stage.mat.print(cardTex(total), { roughness: 0.35 }), scene, 0, 3.35, 1.62, -0.05);
    // ハンドルのまわり
    metal.add(cyl(1.28, 0.16, 56), ST, 0, -0.95, 2.36, Math.PI / 2);
    const crank = new THREE.Group(); crank.position.set(0, -0.95, 2.55); { const b = Stage.bin(); b.add(cyl(1.02, 0.3, 48, 1.08), CR2, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; b.add(box(0.1, 0.12, 0.3), CR2, Math.cos(a) * 1.07, Math.sin(a) * 1.07, 0, 0, 0, a); } b.add(slab(1.86, 0.52, 0.62, 0.22, 0.09), RD, 0, 0, 0.38); b.mesh(Stage.mat.plastic({ roughness: 0.26 }), crank); const m = Stage.bin(); m.add(cyl(0.16, 0.12, 20), ST, 0, 0, 0.72, Math.PI / 2); m.mesh(Stage.mat.metal(), crank); } scene.add(crank); crank.userData.crank = true;
    metal.add(slab(0.9, 1.1, 0.14, 0.12, 0.04), ST, 2.35, -0.7, 2.36); plas.add(slab(0.11, 0.66, 0.1, 0.03, 0.02), BK, 2.35, -0.7, 2.42);
    Stage.plane(1.5, 0.59, Stage.mat.print(price()), scene, -2.35, -0.5, 2.33); Stage.plane(1.5, 0.88, Stage.mat.print(howto()), scene, -2.35, -1.4, 2.33);
    // 受け口
    plas.add(slab(2.7, 1.9, 0.3, 0.25, 0.08), DR, 0, -3.35, 2.28); plas.add(box(2.1, 1.4, 0.2), BK, 0, -3.3, 2.38); metal.add(slab(2.5, 0.16, 1.1, 0.06, 0.04), ST, 0, -4.12, 2.75);
    const flap = Stage.plane(2.0, 1.2, Stage.mat.glass({ opacity: 0.28 }), scene, 0, -3.3, 2.52);

    metal.mesh(Stage.mat.metal(), scene); plas.mesh(Stage.mat.plastic({ roughness: 0.3 }), scene);
    const bulbs = Stage.bulbs(scene, Stage.frameSpots(W - 0.2, 0, 2.34, 0.55, 4.85).slice(0, 13), 0.1);

    // カプセル：上は透明、下は色つき
    const topG = new THREE.SphereGeometry(CR, 32, 16, 0, TAU, 0, Math.PI / 2), botG = new THREE.SphereGeometry(CR, 32, 16, 0, TAU, Math.PI / 2, Math.PI / 2), bandG = new THREE.TorusGeometry(CR, 0.035, 8, 40);
    const clear = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.06, clearcoat: 1, envMapIntensity: 1.1, side: THREE.DoubleSide, depthWrite: false });
    const cols = [0xc4391f, 0x2f74b8, 0xe0a52a, 0x3f8a5c, 0xe9e4d6, 0xe0823a].map(lin), rnd = seeded(5), d = new THREE.Object3D();
    const nIn = 46, inB = new THREE.InstancedMesh(botG, new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 0.6, side: THREE.DoubleSide }), nIn), inT = new THREE.InstancedMesh(topG, clear, nIn), heap = [];
    for (let i = 0; i < nIn; i++) {                          // 窓の中に、積む
      let x = 0, y = 0, z = 0; for (let k = 0; k < 40; k++) { x = (rnd() - 0.5) * 4.9; z = (rnd() - 0.5) * 3 - 0.2; y = 1.35 + Math.floor(i / 13) * 0.82 + rnd() * 0.1; if (heap.every((h) => Math.hypot(h[0] - x, h[1] - y, h[2] - z) > CR * 1.72)) break; }
      if (z > 0.9 && y > 2.2) z -= 1.5; heap.push([x, y, z, rnd() * 6, rnd() * 6, rnd() * 6]); inB.setColorAt(i, cols[i % 6]);
    }
    const place = (t, k) => { heap.forEach((h, i) => { const j = k * Math.abs(Math.sin(t * 13 + i * 1.7)); d.position.set(h[0], h[1] + j * 0.22, h[2]); d.rotation.set(h[3] + j * 0.5, h[4], h[5] + j * 0.4); d.updateMatrix(); inB.setMatrixAt(i, d.matrix); inT.setMatrixAt(i, d.matrix); }); inB.instanceMatrix.needsUpdate = inT.instanceMatrix.needsUpdate = true; };
    place(0, 0); inB.castShadow = true; scene.add(inB, inT);

    const caps = Array.from({ length: 10 }, () => { const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 0.8, side: THREE.DoubleSide, emissiveIntensity: 0 }); const b = new THREE.Mesh(botG, m), t = new THREE.Mesh(topG, clear), r = new THREE.Mesh(bandG, m); r.rotation.x = Math.PI / 2; b.castShadow = true; g.add(b, t, r); g.visible = false; scene.add(g); return { g, m, top: t, fig: null, ped: null }; });
    const pedG = cyl(0.5, 0.09, 40, 0.55);
    const paper = Stage.paperShower(scene, 0.26, 90, F + 0.02, 7);
    const rain = new THREE.Color();
    const tint = (m, r, t, k) => { if (TONE[r] === 'rainbow') { rain.setHSL((t * 0.4) % 1, 0.8, 0.55); m.color.copy(rain); m.emissive.copy(rain); } else { m.color.copy(lin(TONE[r])); m.emissive.copy(lin(TONE[r])); } m.emissiveIntensity = k; };
    A = { caps, paper };

    let zoom = 0;
    return {
      scene, camera, exposure: 0.92, crank: [crank],
      update(dt, t) {
        const q = st.seq;
        st.shake = Math.max(0, st.shake - dt);
        if (q) {
          q.t += dt * (q.skip ? 6 : 1);
          const n = q.list.length, one = n === 1, turn = 1.0, gap = one ? 0 : 0.13, rollT = 0.95, openAt = turn + gap * (n - 1) + rollT + 0.35, each = one ? 0 : 0.24;
          const kt = Stage.clamp01(q.t / turn);              // ハンドル：カチカチと、1回転
          crank.rotation.z = -(Math.floor(kt * 8) + Stage.ease.out((kt * 8) % 1)) / 8 * TAU;
          const click = Math.floor(kt * 8); if (click !== q.click && kt < 1) { q.click = click; Sfx.reelStop(); st.shake = 0.18; }
          flap.rotation.x = q.t > turn * 0.9 && q.t < turn + gap * n + 0.5 ? -0.9 : flap.rotation.x * Math.exp(-dt * 8);
          let hold = openAt;
          q.list.forEach((r, i) => {
            const c = caps[i], t0 = turn + i * gap, k = Stage.clamp01((q.t - t0) / rollT), col = i % 5, row = Math.floor(i / 5);
            const X = one ? 0 : (col - 2) * 1.5, Z = one ? 6.6 : 5.4 + row * 1.75;
            const big = r.r === 'SR' || r.r === 'UR', at = hold; hold += each + (big ? 0.75 : 0);
            c.g.visible = q.t > t0;
            if (!c.g.visible) return;
            const e = Stage.ease.out(k), y = F + CR + Math.abs(Math.cos(Math.min(1, k * 1.15) * Math.PI * 2.5)) * (1 - k) * 1.5;
            c.g.position.set(X * e, y, 2.7 + (Z - 2.7) * e); c.g.rotation.set((1 - k) * 9 * (i % 2 ? 1 : -1) * -1, (1 - k) * 3, 0);
            if (k >= 1 && !c.hit) { c.hit = true; Sfx.clink(0.2, 0.7, 0, true); }
            // 開く
            const wait = q.t - (at - (big ? 0.75 : 0.0)), up = big && r.up && q.t < at - 0.22;
            const shakeK = big && wait > 0 && q.t < at ? 1 : 0; c.g.rotation.z = shakeK ? Math.sin(q.t * 44) * 0.09 : 0;
            tint(c.m, up ? UP[r.r] : r.r, t, shakeK ? 0.25 + 0.5 * Math.abs(Math.sin(q.t * 9)) : r.r === 'UR' ? 0.3 : 0);
            if (big && r.up && !up && !c.chg) { c.chg = true; Sfx.lamp(); }
            const o = Stage.clamp01((q.t - at) / 0.42);
            if (o > 0) {
              if (!c.fig) { c.fig = Figures.make(r.id); c.fig.root.scale.setScalar(0.01); c.ped = new THREE.Mesh(pedG, new THREE.MeshPhysicalMaterial({ color: lin(Figures.BASE[r.r]), roughness: 0.3, clearcoat: 0.6 })); c.ped.castShadow = c.ped.receiveShadow = true; scene.add(c.fig.root, c.ped); if (q.onOpen) q.onOpen(i); if (r.r === 'UR') A.paper.emit(85, [X, 3, Z], { spread: [6, 1, 3], up: 3, out: 3, every: 0.01, life: 4 }); }
              const s = Stage.ease.out(o), sz = one ? 0.86 : 0.44;
              c.top.position.y = s * 1.6; c.top.rotation.x = -s * 2.4; c.top.visible = o < 0.95; c.g.scale.setScalar(o < 1 ? 1 : 0.0001);
              c.ped.position.set(X, F + 0.05, Z); c.ped.scale.set(one ? 1.9 : 1, 1, one ? 1.9 : 1); c.ped.visible = o > 0.3;
              c.fig.root.position.set(X, F + 0.1 + Math.sin(o * Math.PI) * 0.7, Z); c.fig.root.scale.setScalar(Math.max(0.01, sz * Stage.ease.back(o))); c.fig.root.rotation.y = -0.35 + (one ? t * 0.7 : Math.sin(t * 0.8 + i) * 0.3) + (1 - s) * 5;
              if (o < 1 || one) { glow.color.copy(c.m.color); glow.intensity = (r.r === 'N' ? 0.5 : 1.8) * (one ? 1 : 1 - o * 0.5); glow.position.set(X, F + 2.4, Z + 1.6); }
            }
          });
          if (!q.fin && q.t > hold + (one ? 0.5 : 0.35)) { q.fin = true; const cb = st.done; st.done = null; if (cb) cb(); }
        }
        place(t, st.shake > 0 ? st.shake * 3 : 0);
        glow.intensity *= Math.exp(-dt * 0.6);
        bulbs.mode = q && !q.fin ? 'chase' : 'idle'; bulbs.tick(t);
        const want = q && q.t > 1.15 ? 1 : 0; zoom += (want - zoom) * Math.min(1, dt * 2.8);
        const one = q && q.list.length === 1, sway = Math.sin(t * 0.25) * 0.5;
        const px = sway, py = 2.4 + zoom * (one ? -3.4 : 1.6), pz = 21.4 - zoom * (one ? 5.4 : 3.8);
        camera.position.set(px, py, pz); camera.lookAt(0, -0.05 - zoom * (one ? 3.4 : 3.5), 1 + zoom * 4.4);
        paper.tick(dt);
      },
    };
  }

  function clear() {
    if (!A) return;
    for (const c of A.caps) {
      c.g.visible = false; c.g.scale.setScalar(1); c.top.visible = true; c.top.position.y = 0; c.top.rotation.x = 0; c.hit = c.chg = false;
      if (c.fig) { c.fig.root.parent.remove(c.fig.root, c.ped); c.fig = c.ped = null; }
    }
  }

  return {
    init(total, onCrank) {
      stage = Stage.define({ host: '#zkBox', w: 360, h: 340, build: () => build(total) });
      $('#zkBox').addEventListener('pointerdown', (e) => {
        if (!stage.ok) return;
        if (st.seq && !st.seq.fin) { st.seq.skip = true; return; }     // 演出の間は、触ると早送り
        if (stage.hit(e, stage.view.crank)) onCrank();
      });
    },
    show: () => stage.show(), hide() { stage.hide(); if (st.done) { const cb = st.done; st.done = null; cb(); } if (st.seq) st.seq.fin = true; },
    get ok() { return !!stage && stage.ok; },
    get busy() { return !!st.seq && !st.seq.fin; },
    // list: [{ id, r }]。全部開いたら done
    play(list, onOpen, done) {
      clear();
      st.seq = { t: 0, click: -1, fin: false, skip: false, onOpen, list: list.map((x) => ({ ...x, up: Math.random() < 0.55 })) };
      st.done = done;
    },
    // 持っている人形を、1体だけ置いて眺める
    view(id, r) { clear(); st.seq = { t: 60, click: 99, fin: true, skip: false, list: [{ id, r, up: false }] }; },
  };
})();
