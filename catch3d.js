'use strict';

/*
 * コインキャッチの舞台（Three.js）：メダル補給機の裏側。天井の5つの口から、メダルが落ちてくる。
 * 位置と当たりの計算は catch.js（360×480 の平面）。ここは、それを立体にして見せる。
 */
const Catch3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint, steel } = Stage;
  const U = 30, X = (x) => (x - 180) / U, Y = (y) => (480 - y) / U;      // 平面の座標 → 世界の座標
  let stage = null, S = null;

  const panelTex = () => paint(1024, 1400, (x, w, h) => {      // 塗装した鉄板。継ぎ目・リベット・注意書き
    const rnd = seeded(33);
    x.fillStyle = '#7e9a8c'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) { x.fillStyle = rnd() < 0.5 ? `rgba(20,30,24,${rnd() * 0.06})` : `rgba(220,235,220,${rnd() * 0.06})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 90, 30 + rnd() * 160, 0, 0, TAU); x.fill(); }
    for (let i = 0; i < 36; i++) { const px = rnd() * w, py = rnd() * h * 0.7, l = 60 + rnd() * 260, g = x.createLinearGradient(0, py, 0, py + l); g.addColorStop(0, 'rgba(110,62,28,.34)'); g.addColorStop(1, 'rgba(110,62,28,0)'); x.fillStyle = g; x.fillRect(px, py, 2 + rnd() * 7, l); }
    for (const px of [0, w / 3, (w * 2) / 3, w]) { x.fillStyle = 'rgba(16,24,20,.55)'; x.fillRect(px - 3, 0, 6, h); for (let y = 30; y < h; y += 92) for (const s of [-20, 20]) { x.fillStyle = 'rgba(16,24,20,.5)'; x.beginPath(); x.arc(px + s + 1.5, y + 2, 7, 0, TAU); x.fill(); x.fillStyle = '#9db5a8'; x.beginPath(); x.arc(px + s, y, 6, 0, TAU); x.fill(); } }
    x.fillStyle = 'rgba(16,24,20,.55)'; x.fillRect(0, h * 0.52, w, 6);
    // 警告の帯と、文字
    x.save(); x.beginPath(); x.rect(0, h * 0.2, w, 62); x.clip(); for (let i = -2; i < 26; i++) { x.fillStyle = i % 2 ? INK.gold : '#1c1815'; x.beginPath(); x.moveTo(i * 46, h * 0.2); x.lineTo(i * 46 + 46, h * 0.2); x.lineTo(i * 46, h * 0.2 + 62); x.lineTo(i * 46 - 46, h * 0.2 + 62); x.fill(); } x.restore();
    const plate = (px, py, ww, hh, bg, rot, rows) => { x.save(); x.translate(px, py); x.rotate(rot); x.fillStyle = 'rgba(10,16,12,.35)'; x.fillRect(-ww / 2 + 5, -hh / 2 + 6, ww, hh); x.fillStyle = bg; x.fillRect(-ww / 2, -hh / 2, ww, hh); rows.forEach(([s, y, sz, c]) => { x.font = `900 ${sz}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(s, 0, y, ww - 24); }); x.restore(); };
    plate(w * 0.17, h * 0.4, 250, 200, INK.cream, -0.02, [['頭上', -46, 78, INK.red], ['注意', 44, 78, INK.red]]);
    plate(w * 0.83, h * 0.4, 260, 150, INK.red, 0.015, [['メダル', -34, 56, INK.cream], ['補給中', 34, 56, INK.cream]]);
    plate(w * 0.83, h * 0.72, 200, 120, '#e9e2cd', -0.03, [['点検 12/20', -22, 34, '#33302a'], ['ペンギン', 24, 34, '#33302a']]);
    x.save(); x.translate(w / 2, h * 0.4); x.font = `900 210px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(30,50,42,.42)'; x.fillText('3', 0, 0); x.restore();
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(8,14,12,.72)'); g.addColorStop(0.28, 'rgba(8,14,12,.1)'); g.addColorStop(0.8, 'rgba(8,14,12,0)'); g.addColorStop(1, 'rgba(8,14,12,.55)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  const cupTex = () => paint(1024, 300, (x, w, h) => {         // メダルカップの印刷
    x.fillStyle = '#c2321c'; x.fillRect(0, 0, w, h); x.fillStyle = INK.cream; x.fillRect(0, 26, w, 10); x.fillRect(0, h - 40, w, 14);
    for (let i = 0; i < 2; i++) { Stage.letters(x, 'COIN PARK', w * (0.25 + i * 0.5), h * 0.48, 78, INK.cream, INK.brown, null); x.font = `900 30px ${FONT}`; x.fillStyle = INK.cream; x.textAlign = 'center'; x.fillText('メダル専用', w * (0.25 + i * 0.5), h * 0.74); }
  });

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0x0d1210); scene.environment = Stage.env('hall');
    const camera = new THREE.PerspectiveCamera(19, 360 / 480, 1, 120);
    camera.position.set(0, 9.4, 47.5); camera.lookAt(0, 7.95, 0);
    scene.add(new THREE.HemisphereLight(lin(0xf0f4e8), lin(0x1a2a24), 0.42));
    Stage.sun(scene, { pos: [-6, 22, 16], at: [0, 6, 0], r: 13, far: 60, k: 1.35, nb: 0.03 });
    Stage.room(scene, -5, -1.6, 20);
    const { slab, box, cyl, lathe } = Stage;
    Stage.plane(14.4, 19.7, Stage.mat.print(panelTex(), { roughness: 0.55, metalness: 0.15 }), scene, 0, 8, -2.6);

    const metal = Stage.bin(), plas = Stage.bin(), ST = lin(0xa8a59e), DK = lin(0x23211e), RD = lin(0xb03018), CR = lin(0xcbb88f);
    // 天井の口：角ばったダクトと、開閉する板
    metal.add(slab(14, 1.5, 3.2, 0.2, 0.08), ST, 0, 16.6, -0.6);
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 2.55; metal.add(cyl(0.82, 1.5, 28, 0.98), ST, x, 15.4, 0); plas.add(new THREE.TorusGeometry(0.98, 0.11, 10, 36), RD, x, 14.66, 0, Math.PI / 2); plas.add(cyl(0.86, 0.06, 28), DK, x, 14.7, 0); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; metal.add(cyl(0.07, 0.12, 6), ST, x + Math.cos(a) * 0.93, 15.0, Math.sin(a) * 0.93); } }
    // 配管と、圧力計
    for (const [s, r] of [[-1, 0.2], [1, 0.27]]) { plas.add(Stage.tube([[s * 6.5, 17, -1.6], [s * 6.5, 11, -1.6], [s * 6.5, 7.6, -1.6], [s * 6.1, 6.8, -1.6], [s * 6.5, 6.0, -1.6], [s * 6.5, -1, -1.6]], r, 60, 12), s < 0 ? CR : RD); for (const y of [13, 9.6, 3.6]) metal.add(cyl(r + 0.1, 0.24, 18), ST, s * 6.5, y, -1.6); }
    metal.add(cyl(0.72, 0.3, 36), ST, 5.5, 9.0, -2.1, Math.PI / 2);
    const gauge = paint(256, 256, (x) => { x.fillStyle = '#f2ecda'; x.beginPath(); x.arc(128, 128, 128, 0, TAU); x.fill(); x.strokeStyle = '#1c1815'; for (let i = 0; i <= 10; i++) { const a = 2.35 + (i / 10) * 4.7; x.lineWidth = i % 5 ? 4 : 8; x.beginPath(); x.moveTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); x.lineTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90); x.stroke(); } x.strokeStyle = INK.red; x.lineWidth = 14; x.beginPath(); x.arc(128, 128, 100, 6.1, 7.05); x.stroke(); x.font = `900 26px ${FONT}`; x.textAlign = 'center'; x.fillStyle = '#1c1815'; x.fillText('残り秒', 128, 186); });
    const gd = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), Stage.mat.print(gauge)); gd.position.set(5.5, 9.0, -1.93); scene.add(gd);
    const needle = new THREE.Mesh(box(0.05, 0.56, 0.03), new THREE.MeshStandardMaterial({ color: lin(0xb02010) })); needle.geometry.translate(0, 0.2, 0); needle.position.set(5.5, 9.0, -1.88); scene.add(needle);
    // 手前の床
    metal.add(slab(15, 0.7, 4, 0.1, 0.06), DK, 0, -0.25, 0); metal.add(slab(15, 0.16, 0.5, 0.06, 0.04), ST, 0, 0.16, 1.8);
    metal.mesh(Stage.mat.metal({ roughness: 0.4 }), scene); plas.mesh(Stage.mat.plastic(), scene);
    // 回転灯：残り5秒で回る
    const beacon = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 6.2, 14.2, 0.9); const m = new THREE.MeshStandardMaterial({ color: lin(0x9a1a10), emissive: lin(0xff2a12), emissiveIntensity: 0.05, roughness: 0.15, transparent: true, opacity: 0.92 }); g.add(new THREE.Mesh(lathe([[0.42, 0], [0.42, 0.55], [0.3, 0.8], [0.001, 0.88]], 28), m)); const b = Stage.bin(); b.add(cyl(0.52, 0.2, 28), DK, 0, -0.08, 0); b.mesh(Stage.mat.plastic(), g); const l = Stage.lamp(g, 0xff3a1c, 0, 14, 0, 0.4, 1); scene.add(g); return { m, l }; });

    // カップ
    const cup = new THREE.Group(); scene.add(cup);
    const cw = 76 / U / 2;
    const side = new THREE.Mesh(new THREE.CylinderGeometry(cw * 1.12, cw * 0.88, 1.5, 56, 1, true), Stage.mat.print(cupTex(), { roughness: 0.3, side: THREE.DoubleSide })); side.rotation.y = 0.8; side.position.y = 0.75; side.castShadow = true; cup.add(side);
    { const b = Stage.bin(); b.add(new THREE.TorusGeometry(cw * 1.13, 0.085, 12, 56), lin(0xc2321c), 0, 1.5, 0, Math.PI / 2); b.add(cyl(cw * 0.88, 0.08, 40), lin(0x8f2415), 0, 0.04, 0); b.mesh(Stage.mat.plastic({ roughness: 0.3 }), cup); }
    const fill = new THREE.InstancedMesh(Stage.medalGeo(0.42, 0.09, 20), Stage.medalMat(1), 90), d = new THREE.Object3D(), rnd = seeded(6);
    for (let i = 0; i < 90; i++) { const r = Math.sqrt(rnd()) * (cw * 0.72), a = rnd() * TAU; d.position.set(Math.cos(a) * r, 0.12 + (i / 90) * 1.62 + (i > 70 ? (1 - r) * 0.35 : 0), Math.sin(a) * r); d.rotation.set((rnd() - 0.5) * 0.9, rnd() * 6, (rnd() - 0.5) * 0.9); d.updateMatrix(); fill.setMatrixAt(i, d.matrix); }
    fill.count = 0; fill.castShadow = true; cup.add(fill);

    // 落ちてくる物
    const pools = [1, 3, 10].map((k) => { const m = new THREE.InstancedMesh(Stage.medalGeo(k === 10 ? 0.62 : 0.54, 0.12, 28), Stage.medalMat(k), 26); m.castShadow = true; m.frustumCulled = false; scene.add(m); return [k, m]; });
    const bombs = Array.from({ length: 8 }, () => {
      const g = new THREE.Group(), b = Stage.bin(); b.add(Stage.ball(0.5, 32, 22), lin(0x1b1a1c)); b.add(cyl(0.17, 0.18, 18), lin(0x3a3836), 0, 0.52, 0); b.add(Stage.tube([[0, 0.6, 0], [0.06, 0.8, 0], [0.24, 0.92, 0.04], [0.36, 0.86, 0.06]], 0.045, 14, 8), lin(0xc0a26a));
      b.mesh(Stage.mat.plastic({ roughness: 0.22, envMapIntensity: 1 }), g); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: lin(0xffc45a).multiplyScalar(2.4), toneMapped: false })); s.position.set(0.38, 0.86, 0.06); g.add(s); g.userData.spark = s; g.visible = false; scene.add(g); return g;
    });
    const splash = Stage.medalShower(scene, 0.34, 90, 0.2, 36);
    const smoke = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshStandardMaterial({ color: lin(0x4a4744), roughness: 1, transparent: true, opacity: 0, flatShading: true })); m.visible = false; scene.add(m); return { m, t: 1 }; });
    let lastX = 180, lean = 0, squash = 0;
    S.fx = {
      catch(x, k) { splash.emit(k === 1 ? 2 : k === 3 ? 5 : 16, [X(x), Y(428) + 0.4, 0.2], { spread: [0.6, 0.1, 0.4], up: 9, out: 3, every: 0.008, life: 1.1 }); squash = 1; },
      boom(x) { smoke.forEach((s, i) => { s.t = 0; s.m.position.set(X(x) + (Math.random() - 0.5), Y(428) + 0.5 + Math.random(), 0.6 + Math.random()); s.v = [Math.cos(i) * 3.2, 2 + Math.random() * 3, Math.sin(i) * 2]; }); splash.emit(26, [X(x), Y(428) + 0.8, 0.2], { spread: [1, 0.2, 0.6], up: 13, out: 6, every: 0, life: 1.4 }); },
    };
    return {
      scene, camera, exposure: 0.94,
      update(dt, t) {
        const n = { 1: 0, 3: 0, 10: 0 }; let bi = 0;
        for (const it of S.items()) {
          if (it.seed === undefined) it.seed = Math.random() * 9;
          if (it.k === 'bomb') { const g = bombs[bi++]; if (!g) continue; g.visible = true; g.position.set(X(it.x), Y(it.y), 0); g.rotation.z = Math.sin(t * 3 + it.seed) * 0.35; g.userData.spark.scale.setScalar(0.7 + Math.random() * 0.8); g.userData.spark.rotation.set(t * 20, t * 13, 0); continue; }
          const p = pools.find((q) => q[0] === it.k)[1]; if (n[it.k] >= 26) continue;
          d.position.set(X(it.x), Y(it.y), 0); d.rotation.set(1.25 + Math.sin(it.seed) * 0.5 + t * (2.4 + (it.seed % 2)), it.seed + t * 1.2, 0); d.updateMatrix(); p.setMatrixAt(n[it.k]++, d.matrix);
        }
        for (const [k, m] of pools) { m.count = n[k]; m.instanceMatrix.needsUpdate = true; }
        for (; bi < bombs.length; bi++) bombs[bi].visible = false;
        const bx = S.x(); lean += ((lastX - bx) * 0.05 - lean) * Math.min(1, dt * 14); lastX = bx; squash = Math.max(0, squash - dt * 6);
        cup.position.set(X(bx), Y(480 - 30), 0); cup.rotation.z = Math.max(-0.3, Math.min(0.3, lean)); cup.scale.set(1 + squash * 0.05, 1 - squash * 0.09, 1 + squash * 0.05);
        fill.count = Math.min(90, Math.round(S.score() * 1.1));
        needle.rotation.z = 2.35 - (S.left() / 30) * 4.7 + (S.rush() ? Math.sin(t * 40) * 0.05 : 0);
        beacon.forEach((b, i) => { const k = S.rush() ? Math.pow(Math.max(0, Math.sin(t * 5.5 + i * Math.PI)), 3) : 0; b.m.emissiveIntensity = 0.05 + k * 2.2; b.l.intensity = k * 2.4; });
        for (const s of smoke) { if (s.t >= 1) { s.m.visible = false; continue; } s.t += dt * 1.5; s.m.visible = true; s.m.position.x += s.v[0] * dt; s.m.position.y += s.v[1] * dt; s.m.position.z += s.v[2] * dt; s.m.scale.setScalar(0.6 + s.t * 1.8); s.m.material.opacity = 0.75 * (1 - s.t); }
        splash.tick(dt);
        camera.position.x = Math.sin(t * 0.2) * 0.8; camera.lookAt(0, 7.95, 0);
      },
    };
  }

  return {
    init(state) { S = state; stage = Stage.define({ host: '#catchBox', w: 360, h: 480, build }); },
    show: () => stage.show(), hide: () => stage.hide(),
    get ok() { return !!stage && stage.ok; },
    caught(x, k) { if (S.fx) S.fx.catch(x, k); },
    boom(x) { if (S.fx) S.fx.boom(x); },
  };
})();
