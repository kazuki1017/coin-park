'use strict';

/*
 * ボール抽選の抽選機（Three.js）：商店街の福引会場。
 * 透明なドームの中で、30個のボールが風で舞い、1個ずつ管を通って、手前の受け台に並ぶ。
 * どの番号が出るかは bingo.js が先に決める。ここは、その番号のボールを、管へ送り出す。
 * 当たると、はっぴのペンギンが、当たり鐘を振る。
 */
const Bingo3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint } = Stage;
  const N = 30, R = 0.43, DOME = 3.05, CY = 3.2;
  const COL = ['#c8432a', '#2f6fa8', '#3f8a5c'], PALE = ['#f6d9cb', '#d3e2ef', '#d6e8d6'];
  let stage = null, A = null;
  const st = { air: 0, bell: 0, look: 'idle', near: 0, big: 0, gold: 0 };

  const ballTex = (n, gold) => paint(256, 128, (x, w, h) => {
    const k = Math.floor((n - 1) / 10);
    x.fillStyle = gold ? '#d9a02c' : COL[k]; x.fillRect(0, 0, w, h);
    if (gold) { const rnd = seeded(n); for (let i = 0; i < 70; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,240,180,.5)' : 'rgba(120,70,5,.25)'; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 3); } }
    for (const cx of [w * 0.25, w * 0.75]) {                  // 前と後ろに、番号の丸
      x.fillStyle = gold ? '#fff6d8' : '#f8f3e4'; x.beginPath(); x.ellipse(cx, h / 2, 34, 40, 0, 0, TAU); x.fill();
      x.strokeStyle = gold ? '#8a5a10' : COL[k]; x.lineWidth = 2.5; x.beginPath(); x.ellipse(cx, h / 2, 29, 34.5, 0, 0, TAU); x.stroke();
      x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1c1512'; x.save(); x.translate(cx, h / 2 + 2); x.scale(0.84, 1); x.fillText(String(n), 0, 0); x.restore();
      if (n === 6 || n === 9) x.fillRect(cx - 11, h / 2 + 20, 22, 3.5);
    }
  });
  const curtain = () => paint(2048, 900, (x, w, h) => {        // 紅白幕
    for (let i = 0; i < 16; i++) { const a = (i * w) / 16, g = x.createLinearGradient(a, 0, a + w / 16, 0), c = i % 2 ? ['#efe6d2', '#fbf5e6', '#d6cbb2'] : ['#9a2316', '#c4331f', '#7d1b10']; g.addColorStop(0, c[0]); g.addColorStop(0.45, c[1]); g.addColorStop(1, c[2]); x.fillStyle = g; x.fillRect(a, 0, w / 16 + 1, h); }
    x.fillStyle = '#1f2f52'; x.fillRect(0, 0, w, 120); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 120, w, 16);
    x.font = `900 86px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.cream; x.fillText('歳 末 大 抽 選 会', w / 2, 64);
    const g = x.createLinearGradient(0, h * 0.6, 0, h); g.addColorStop(0, 'rgba(20,8,4,0)'); g.addColorStop(1, 'rgba(20,8,4,.6)'); x.fillStyle = g; x.fillRect(0, h * 0.6, w, h * 0.4);
  });
  const frontTex = () => paint(1536, 330, (x, w, h) => {
    x.fillStyle = '#b52c1a'; x.fillRect(0, 0, w, h);
    x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip(); for (let i = -20; i <= 20; i++) { x.fillStyle = i % 2 ? '#c93a22' : '#a52616'; x.beginPath(); x.moveTo(w / 2, h * 1.8); x.lineTo(w / 2 + i * 120 - 60, -40); x.lineTo(w / 2 + i * 120 + 60, -40); x.fill(); } x.restore();
    x.strokeStyle = INK.gold; x.lineWidth = 9; x.strokeRect(16, 16, w - 32, h - 32); x.lineWidth = 3; x.strokeRect(28, 28, w - 56, h - 56);
    Stage.letters(x, 'ボール抽選', w * 0.5, h * 0.53, 190, INK.cream, INK.brown, INK.gold);
  });
  const lantern = (s) => paint(512, 256, (x, w, h) => {
    x.fillStyle = '#d8402a'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(70,10,0,.4)'; for (let y = 8; y < h; y += 17) x.fillRect(0, y, w, 2.5); x.fillStyle = '#1c1512'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14);
    x.font = `900 118px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fbf0d8'; for (const f of [0.25, 0.75]) { x.save(); x.translate(w * f, h / 2 + 4); x.scale(0.85, 1); x.fillText(s, 0, 0); x.restore(); }
  });

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0x1c0d08); scene.environment = Stage.env('hall');
    const camera = new THREE.PerspectiveCamera(30, 360 / 350, 1, 90);
    scene.add(new THREE.HemisphereLight(lin(0xfff0da), lin(0x3a2010), 0.5));
    Stage.sun(scene, { pos: [-5, 16, 11], at: [0, 1.5, 0], r: 9.5, far: 44, k: 1.35, nb: 0.02 });
    Stage.lamp(scene, 0xffb676, 0.8, 26, 5, 8, 3);
    const { slab, box, cyl, lathe } = Stage;
    Stage.plane(38, 19, Stage.mat.print(curtain(), { roughness: 0.9 }), scene, 0, 4.2, -6.5);
    const metal = Stage.bin(), plas = Stage.bin(), ST = lin(0xc2bfb8), RD = lin(0xb83018), GD = lin(0xc79a45), WD = lin(0x5b351e), CR = lin(0xe6dcc2);

    // 台と、赤いもうせん
    plas.add(box(24, 0.5, 9), lin(0x9e2415), 0, -2.75, 1.5); plas.add(box(24, 4, 0.3), lin(0x7d1b10), 0, -4.8, 5.9);
    // 抽選機の胴
    plas.add(slab(7.2, 2.0, 4.2, 0.35, 0.12), RD, 0, -1.35, -0.2); metal.add(slab(7.5, 0.2, 4.5, 0.08, 0.05), GD, 0, -0.32, -0.2); metal.add(slab(7.5, 0.2, 4.5, 0.08, 0.05), GD, 0, -2.38, -0.2);
    Stage.plane(6.7, 1.44, Stage.mat.print(frontTex(), { roughness: 0.35 }), scene, 0, -1.35, 1.92);
    metal.add(lathe([[1.5, -0.3], [1.75, 0], [1.9, 0.28], [1.7, 0.36], [0.6, 0.3], [0.001, 0.3]], 56), ST, 0, 0, 0);
    // ドーム
    const pts = []; for (let i = 0; i <= 34; i++) { const a = 0.6 + (i / 34) * (Math.PI - 0.6 - 0.2); pts.push([Math.sin(a) * DOME, CY - Math.cos(a) * DOME]); }
    const shell = new THREE.Mesh(lathe(pts, 72), Stage.mat.glass({ side: THREE.DoubleSide, opacity: 0.1 })); shell.renderOrder = 3; scene.add(shell);
    const rimT = new THREE.Mesh(lathe(pts, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, vertexShader: 'varying float f; void main(){ vec4 p = modelViewMatrix*vec4(position,1.0); vec3 n = normalize(normalMatrix*normal); f = 1.0-abs(dot(n, normalize(-p.xyz))); gl_Position = projectionMatrix*p; }', fragmentShader: 'varying float f; void main(){ gl_FragColor = vec4(1.0,0.97,0.9, pow(f,3.2)*0.55); }' })); rimT.renderOrder = 4; scene.add(rimT);
    metal.add(new THREE.TorusGeometry(0.66, 0.12, 12, 40), ST, 0, CY + DOME - 0.02, 0, Math.PI / 2); metal.add(new THREE.TorusGeometry(1.76, 0.12, 12, 56), ST, 0, CY - 2.5, 0, Math.PI / 2);
    // 管：ドームのてっぺんから、右を回って、手前の受け台へ
    const path = new THREE.CatmullRomCurve3([[0, 5.6, 0], [0, 6.75, 0], [0.9, 7.55, 0.1], [2.6, 7.3, 0.4], [3.9, 5.6, 0.9], [4.15, 3.2, 1.5], [4.1, 0.9, 2.2], [3.9, -0.55, 3.0], [3.45, -1.05, 3.6]].map((p) => new THREE.Vector3(...p)));
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(path, 90, 0.56, 18), Stage.mat.glass({ opacity: 0.16, side: THREE.DoubleSide })); pipe.renderOrder = 5; scene.add(pipe);
    for (const k of [0.13, 0.36, 0.6, 0.82, 0.985]) { const p = path.getPointAt(k), t = path.getTangentAt(k), m = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.075, 10, 30), new THREE.MeshStandardMaterial({ color: GD, metalness: 0.95, roughness: 0.25 })); m.position.copy(p); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t); m.castShadow = true; scene.add(m); }
    // 受け台：7個ずつ、2段
    const slot = (i) => { const row = i < 7 ? 0 : 1, c = i % 7; return [-3.15 + c * 1.02, row ? -2.05 : -1.33, row ? 4.75 : 3.75]; };
    for (const row of [0, 1]) { const y = row ? -2.5 : -1.78, z = row ? 4.75 : 3.75; plas.add(slab(7.6, 0.24, 1.05, 0.08, 0.05), WD, -0.1, y, z); for (let c = 0; c < 7; c++) metal.add(new THREE.TorusGeometry(0.33, 0.055, 8, 28), GD, -3.15 + c * 1.02, y + 0.14, z, Math.PI / 2); }

    metal.mesh(Stage.mat.metal(), scene); plas.mesh(Stage.mat.plastic(), scene);
    // 提灯
    ['福', '引'].forEach((s, i) => { const l = new THREE.Mesh(lathe([[0.42, -1.05], [0.78, -0.8], [0.98, -0.35], [1.0, 0.2], [0.8, 0.78], [0.44, 1.05]], 40), Stage.mat.lit(lantern(s), 0.75)); l.position.set(i ? 6.3 : -6.3, 6.4, -2.4); l.rotation.y = Math.PI * (i ? 0.98 : 1.02); scene.add(l); });
    const bulbs = Stage.bulbs(scene, Stage.frameSpots(7.0, 1.72, 1.98, 0.5, -1.35), 0.085);

    // 係のペンギンと、当たり鐘
    const man = Figures.penguin({ body: 0x24365c, band: 'hachimaki', color: 0x1f3f7a }); man.root.scale.setScalar(1.42); man.root.position.set(-5.5, -2.5, 1.5); man.root.rotation.y = 0.42; scene.add(man.root);
    { const h = Stage.bin(), b = lin(0x2a4f94); h.add(new THREE.SphereGeometry(0.95, 40, 24, 0.95, TAU - 1.9 + 0.0, 0.75, 1.15), b, 0, 1.0, 0, 0, Math.PI / 2 * 0 + 1.57, 0, [1, 1.1, 0.97]); h.mesh(Stage.mat.plastic({ side: THREE.DoubleSide, roughness: 0.8 }), man.tilt); }
    const bell = new THREE.Group(); { const b = Stage.bin(); b.add(lathe([[0.62, -0.75], [0.52, -0.6], [0.36, -0.2], [0.3, 0.06], [0.001, 0.16]], 36), GD); b.add(Stage.ball(0.12), GD, 0, -0.72, 0); b.mesh(Stage.mat.metal({ roughness: 0.18, side: THREE.DoubleSide }), bell); const w = Stage.bin(); w.add(cyl(0.085, 0.8, 14, 0.11), WD, 0, 0.5, 0); w.mesh(Stage.mat.plastic(), bell); } bell.position.set(0.12, -1.2, 0.2); man.R.add(bell);
    man.L.rotation.z = -0.3;

    // ボール
    const geo = Stage.ball(R, 32, 22), rnd = seeded(12), mats = {};
    const matOf = (n, g) => { const k = n + (g ? 'g' : ''); return mats[k] || (mats[k] = new THREE.MeshPhysicalMaterial({ map: ballTex(n, g), roughness: g ? 0.25 : 0.22, metalness: g ? 0.45 : 0, clearcoat: 0.7, envMapIntensity: 0.65 })); };
    const balls = Array.from({ length: N }, (_, i) => { const m = new THREE.Mesh(geo, matOf(i + 1, false)); m.castShadow = true; scene.add(m); const a = rnd() * TAU, r = rnd() * 1.6; return { n: i + 1, m, p: new THREE.Vector3(Math.cos(a) * r, 1.2 + (i % 6) * 0.55, Math.sin(a) * r), v: new THREE.Vector3(), w: new THREE.Vector3(), out: -1, k: 0, sp: 1, ph: rnd() * 40 }; });
    const paper = Stage.paperShower(scene, 0.32, Stage.small ? 80 : 150, -2.4, 8), coins = Stage.medalShower(scene, 0.4, 70, -2.45, 26);

    const d = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3();
    const roll = (b, dt) => { const l = b.w.length(); if (l > 0.01) { q.setFromAxisAngle(ax.copy(b.w).multiplyScalar(1 / l), l * dt); b.m.quaternion.premultiply(q); } };
    const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0, 0));

    let gt = 0;
    function swarm(dt) {
      gt += dt;
      const inside = balls.filter((b) => b.out < 0), air = st.air;
      for (const b of inside) {
        const p = b.p, v = b.v, rr = Math.hypot(p.x, p.z);
        v.y -= 19 * dt;
        if (air > 0.02) {                                      // 真ん中から吹き上げ、外側を回って落ちる
          const core = Math.exp(-rr * rr * 0.75), hgt = Math.max(0, 1 - (p.y - 0.4) / 6.4);
          const gust = 1 + 0.75 * Math.sin(b.ph + gt * 3.1) + 0.4 * Math.sin(b.ph * 2.3 + gt * 7.7);   // 風は、むらがある
          v.y += 96 * core * hgt * gust * air * dt; v.x += (-p.z * 4 + (Math.random() - 0.5) * 60) * air * dt; v.z += (p.x * 4 + (Math.random() - 0.5) * 60) * air * dt;
          if (p.y > 4.2) { v.x += p.x * 9 * air * dt; v.z += p.z * 9 * air * dt; }                       // てっぺんで外へ散り、
          if (p.y < 1.9) { v.x -= p.x * 24 * air * dt; v.z -= p.z * 24 * air * dt; }                     // 底で、真ん中へ集まる
        }
        v.multiplyScalar(Math.exp(-dt * 0.7)); p.addScaledVector(v, dt);
      }
      for (let it = 0; it < 2; it++) {
        for (let i = 0; i < inside.length; i++) for (let j = i + 1; j < inside.length; j++) {
          const a = inside[i], b = inside[j]; d.subVectors(b.p, a.p); const L = d.length(); if (L >= R * 2 || L < 1e-4) continue;
          d.multiplyScalar(1 / L); const o = (R * 2 - L) / 2; a.p.addScaledVector(d, -o); b.p.addScaledVector(d, o);
          const vn = b.v.dot(d) - a.v.dot(d); if (vn < 0) { a.v.addScaledVector(d, vn * 0.88); b.v.addScaledVector(d, -vn * 0.88); }
        }
        for (const b of inside) {
          const p = b.p; if (p.y < 0.3 + R) { p.y = 0.3 + R; if (b.v.y < 0) b.v.y *= -0.35; b.v.x *= 0.96; b.v.z *= 0.96; }
          d.set(p.x, p.y - CY, p.z); const L = d.length(), m = DOME - R - 0.04; if (L > m) { d.multiplyScalar(1 / L); p.addScaledVector(d, m - L); const vn = b.v.dot(d); if (vn > 0) b.v.addScaledVector(d, -1.55 * vn); }
        }
      }
      for (const b of inside) { b.w.set(b.v.z, 0, -b.v.x).multiplyScalar(1.5); if (b.w.length() > 14) b.w.setLength(14); roll(b, dt); b.m.position.copy(b.p); }
    }

    A = { balls, matOf, paper, coins };
    let zoom = 0, gold = 0;
    return {
      scene, camera, exposure: 0.9,
      update(dt, t) {
        swarm(Math.min(dt, 0.033));
        for (const b of balls) {
          if (b.out < 0) continue;
          b.k = Math.min(1.6, b.k + dt * b.sp);
          const s = slot(b.out);
          if (b.k < 1) { const u = Stage.ease.inOut(b.k) * 0.35 + b.k * 0.65; path.getPointAt(u, b.m.position); b.w.set(9, 2, 6); roll(b, dt); if (b.k < 0.12) b.m.position.lerpVectors(b.p, b.m.position, b.k / 0.12); }
          else { const u = Stage.clamp01((b.k - 1) / 0.34), e = path.getPointAt(1), x = e.x + (s[0] - e.x) * Stage.ease.out(u); b.m.position.set(x, Math.max(s[1], e.y + (s[1] - e.y) * Math.min(1, u * 2.4)), e.z + (s[2] - e.z) * Math.min(1, u * 2)); if (u < 0.8) { b.w.set(0, 0, 14); roll(b, dt); } else { b.m.quaternion.slerp(face, Math.min(1, dt * 14)); if (!b.set) { b.set = true; Sfx.clink(0.16, 1.5, 0, true); } } }
        }
        for (const k of ['bell', 'big', 'near', 'gold']) st[k] = Math.max(0, st[k] - dt);
        const ring = st.bell > 0;
        man.R.rotation.z += ((ring ? 2.2 : 0.28) - man.R.rotation.z) * Math.min(1, dt * 9); man.R.rotation.x = ring ? Math.sin(t * 17) * 0.42 : 0; bell.rotation.z = ring ? Math.sin(t * 17 + 0.7) * 0.5 + Math.PI : 0;
        man.tilt.position.y = ring ? Math.abs(Math.sin(t * 8.5)) * 0.2 : 0; man.head.rotation.y = ring ? 0 : Math.sin(t * 0.8) * 0.3 + 0.2; man.head.rotation.x = st.near > 0 ? 0.14 : 0;
        bulbs.mode = st.big > 0 ? 'fever' : st.near > 0 || st.air > 0.5 ? 'chase' : 'idle'; bulbs.tick(t);
        zoom += ((st.near > 0 ? 1 : 0) - zoom) * Math.min(1, dt * 2.2); gold += ((st.gold > 0 ? 1 : 0) - gold) * Math.min(1, dt * 5);
        camera.position.set(0.15 + Math.sin(t * 0.24) * 0.5, 5.6 + zoom * 0.3, 26.6 - zoom * 3.2); camera.lookAt(-0.35 + zoom * 0.5, 1.75 - zoom * 0.25, 0);
        paper.tick(dt); coins.tick(dt);
      },
    };
  }

  return {
    init() { stage = Stage.define({ host: '#bnBox', w: 360, h: 350, build }); },
    show: () => stage.show(), hide: () => stage.hide(),
    get ok() { return !!stage && stage.ok; },
    // 抽選のはじめ：受け台のボールを、ドームへ戻す。金ボールは、金色に塗りかわる
    begin(goldNo) {
      if (!A) return; st.air = 1; st.near = st.big = st.bell = 0;
      A.balls.forEach((b) => { if (b.out >= 0) { b.p.set((Math.random() - 0.5) * 1.5, 4.8 + Math.random(), (Math.random() - 0.5) * 1.5); b.v.set(0, -3, 0); } b.out = -1; b.k = 0; b.set = false; b.m.material = A.matOf(b.n, b.n === goldNo); });
    },
    // i 番目に n が出る。sec: 受け台に着くまでの、おおよその時間
    draw(i, n, sec) { if (!A) return; const b = A.balls[n - 1]; b.out = i; b.k = 0; b.sp = 1 / Math.max(0.12, sec); b.v.set(0, 0, 0); },
    // 残りを全部、すぐ並べる
    rush(order) { if (A) order.forEach((n, i) => { const b = A.balls[n - 1]; if (b.out < 0) { b.out = i; b.k = 0.9; b.sp = 3; } }); },
    near() { st.near = 2.2; },
    line() { st.bell = 0.9; Sfx.handbell(0.55); },
    end(lines, gold) {
      st.air = 0; st.near = 0; if (!A || !lines) return;
      st.bell = 1.4 + lines * 0.5; Sfx.handbell(1.4 + lines * 0.4);
      A.coins.emit(Math.min(68, 8 + lines * 9), [0, -0.6, 2.4], { spread: [5, 0.3, 0.4], up: 11, out: 3, dir: [0, 0, 4], every: 0.02, life: 2.6 });
      if (lines >= 3 || gold) { st.big = 4; A.paper.emit(lines >= 5 ? 145 : 70, [0, 10, 2], { spread: [15, 1, 5], up: 0, out: 2, every: 0.02, life: 6 }); }
    },
  };
})();
