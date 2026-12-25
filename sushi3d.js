'use strict';

/*
 * 流氷亭の台（Three.js）：夜明けの流氷の海。まん中の氷の島に屋台があり、板前のペンギンがシャリ玉を投げる。
 * まわりを14枚の流氷が、ネタをのせて回る。奥の雪の岸に、お客が3組。手前の氷には、釣り穴が3つ。
 * どの流氷に落ちるかは sushi.js が先に決める。ここは、動いている流氷の行き先へ、届くように投げる。
 */
const Sushi3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint } = Stage;
  const RX = 6.3, RZ = 3.9, SPIN = 0.1;                  // 流氷の通り道と、回る速さ
  let stage = null, A = null, FL = [], who = [];
  const st = { near: 0, fish: 0, look: 'idle', lookT: 0, big: 0, board: ['流氷亭', ''] };
  st.lv = 0; st.want = []; st.aim = 0; st.k = 0; st.flash = 0;
  const look = (l, sec) => { st.look = l; st.lookT = sec; };

  /* ───── ネタの絵（注文票と、2D表示用） ───── */
  function icon(x, id, px, py, s) {
    x.save(); x.translate(px, py); x.scale(s / 100, s / 100); x.lineJoin = x.lineCap = 'round';
    const line = (w = 4) => { x.strokeStyle = '#2b1a10'; x.lineWidth = w; x.stroke(); };
    const oval = (a, b, rx, ry, c, l) => { x.fillStyle = c; x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, TAU); x.fill(); if (l) line(l); };
    if (id === 'hole') { oval(0, 0, 40, 28, '#8fc3d0', 4); oval(0, 3, 27, 17, '#0f3a4c'); x.restore(); return; }
    if (id === 'roe' || id === 'urchin') {                 // 軍艦：のりの帯の上に
      x.fillStyle = '#24352b'; x.beginPath(); x.moveTo(-40, -8); x.lineTo(-36, 30); x.quadraticCurveTo(0, 42, 36, 30); x.lineTo(40, -8); x.closePath(); x.fill(); line();
      oval(0, -8, 40, 17, '#f4efdf', 4);
      if (id === 'roe') for (const [a, b] of [[-26, -9], [-13, -16], [0, -10], [13, -17], [26, -9], [-14, -3], [13, -3], [0, -22]]) { oval(a, b, 9, 9, '#e2582a', 2.5); oval(a - 3, b - 3, 2.6, 2.6, '#ffd9b0'); }
      else for (const [a, b, r] of [[-22, -11, -0.4], [-4, -17, 0.3], [15, -12, -0.2], [-8, -5, 0.5], [25, -6, 0.6]]) { x.save(); x.translate(a, b); x.rotate(r); oval(0, 0, 15, 7.5, '#dc9a28', 2.5); x.restore(); }
      x.restore(); return;
    }
    x.fillStyle = '#f7f3e6'; x.beginPath(); x.moveTo(-36, 6); x.quadraticCurveTo(-40, 34, -22, 34); x.lineTo(22, 34); x.quadraticCurveTo(40, 34, 36, 6); x.closePath(); x.fill(); line();
    const top = (c) => { x.fillStyle = c; x.beginPath(); x.moveTo(-45, 12); x.quadraticCurveTo(-44, -26, 0, -28); x.quadraticCurveTo(44, -26, 45, 12); x.quadraticCurveTo(0, 0, -45, 12); x.closePath(); x.fill(); };
    if (id === 'egg') { x.fillStyle = '#f3c53c'; x.beginPath(); x.rect(-43, -22, 86, 30); x.fill(); line(); x.fillStyle = '#e0a526'; x.fillRect(-41, -3, 82, 4); x.fillStyle = '#24352b'; x.beginPath(); x.rect(-9, -23, 18, 57); x.fill(); line(3); }
    if (id === 'salmon') { top('#ee8352'); line(); x.strokeStyle = '#fbd3b5'; x.lineWidth = 5; for (const a of [-24, -4, 16]) { x.beginPath(); x.moveTo(a, -20); x.quadraticCurveTo(a + 15, -10, a + 11, 2); x.stroke(); } }
    if (id === 'shrimp') { top('#f6e2d2'); x.save(); x.clip(); x.fillStyle = '#e4663f'; for (const a of [-34, -14, 6, 26]) { x.beginPath(); x.moveTo(a - 5, -30); x.lineTo(a + 6, -30); x.lineTo(a + 12, 14); x.lineTo(a + 1, 14); x.fill(); } x.restore(); top('rgba(0,0,0,0)'); line(); x.fillStyle = '#d5482a'; x.beginPath(); x.moveTo(41, 4); x.lineTo(50, -16); x.lineTo(48, 2); x.lineTo(50, 18); x.closePath(); x.fill(); line(3); }
    if (id === 'squid') { top('#fbfaf4'); line(); x.strokeStyle = '#b9c4c4'; x.lineWidth = 2.5; for (let i = -28; i <= 28; i += 11) { x.beginPath(); x.moveTo(i, -18); x.lineTo(i + 7, -2); x.stroke(); } oval(0, -24, 7, 4, '#6a9a4c', 2); }
    x.restore();
  }

  /* ───── ネタの模型。sit: にぎりになったあと（シャリの上） ───── */
  function piece(id, sit) {
    const b = Stage.bin(), gun = id === 'roe' || id === 'urchin', y = sit ? 0.36 : 0.05, S = Stage.ball(1, 18, 12);
    const rice = lin(0xf6f1e2), nori = lin(0x15241c);
    if (sit) {
      if (gun) { b.add(Stage.cyl(1, 1, 26), nori, 0, 0.24, 0, 0, 0, 0, [0.62, 0.48, 0.4]); b.add(Stage.cyl(1, 1, 26), rice, 0, 0.26, 0, 0, 0, 0, [0.57, 0.5, 0.35]); }
      else { b.add(S, rice, 0, 0.2, 0, 0, 0, 0, [0.58, 0.24, 0.32]); const r = seeded(4); for (let i = 0; i < 26; i++) { const a = r() * TAU; b.add(S, rice, Math.cos(a) * 0.55, 0.1 + r() * 0.18, Math.sin(a) * 0.3, 0, r() * 3, 0, [0.075, 0.045, 0.045]); } }
    } else if (gun) b.add(Stage.lathe([[0.001, 0.02], [0.36, 0.02], [0.52, 0.24], [0.48, 0.24], [0.34, 0.07], [0.001, 0.07]], 28), lin(0xb9402a), 0, 0, 0);
    if (id === 'egg') { b.add(Stage.slab(1.24, 0.6, 0.27, 0.06, 0.04), 0xf0bd35, 0, y + 0.15, 0, Math.PI / 2); b.add(Stage.slab(1.26, 0.62, 0.05, 0.06, 0.02), 0xd99a22, 0, y + 0.13, 0, Math.PI / 2); b.add(Stage.box(0.22, sit ? 0.62 : 0.31, 0.66), nori, 0, sit ? 0.33 : y + 0.15, 0); }
    if (id === 'salmon' || id === 'shrimp' || id === 'squid') {
      const base = { salmon: 0xe8703c, shrimp: 0xf4ddca, squid: 0xf7f6ef }[id], mark = { salmon: 0xf9cba8, shrimp: 0xdb5630, squid: 0xd5dcd8 }[id];
      const n = 15;                                        // 切り身：細い板を、ゆるい弓なりに並べる
      for (let i = 0; i < n; i++) { const k = (i / (n - 1)) * 2 - 1, on = id === 'squid' ? i % 2 : i % 3 === 1; b.add(S, on ? mark : base, k * 0.66, y + 0.13 - k * k * 0.12, 0, 0, id === 'salmon' ? 0.45 : 0.12, -k * 0.35, [0.085, 0.095, 0.36 - k * k * 0.07]); }
      if (id === 'shrimp') for (const s of [-1, 1]) b.add(S, 0xd0451f, 0.86, y + 0.06, s * 0.12, 0, s * -0.5, 0.2, [0.2, 0.04, 0.09]);
      if (id === 'squid') b.add(S, 0x5f8f44, 0, y + 0.25, 0, 0, 0, 0, [0.09, 0.05, 0.09]);
    }
    if (id === 'roe') { const r = seeded(8), h = sit ? 0.52 : 0.2; for (let i = 0; i < 30; i++) { const a = r() * TAU, q = Math.sqrt(r()); b.add(S, 0xe4511f, Math.cos(a) * q * (sit ? 0.5 : 0.36), h + (1 - q) * 0.13, Math.sin(a) * q * (sit ? 0.29 : 0.36), 0, 0, 0, 0.105); } }
    if (id === 'urchin') { const r = seeded(5), h = sit ? 0.54 : 0.2; for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, q = i % 3 ? 1 : 0.35; b.add(S, i % 2 ? 0xdf9422 : 0xeba938, Math.cos(a) * q * (sit ? 0.42 : 0.3), h + (1 - q) * 0.12, Math.sin(a) * q * (sit ? 0.23 : 0.3), 0, r() * 3, 0.2, [0.2, 0.08, 0.1]); } }
    const m = b.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: id === 'egg' ? 0.5 : 0.24, clearcoat: id === 'egg' ? 0 : 0.6, envMapIntensity: 0.6 }));
    m.rotation.y = 0.35;
    return m;
  }

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0xe9a982); scene.environment = Stage.env('snow');
    scene.fog = new THREE.Fog(lin(0xdda58c), 34, 80);
    const camera = new THREE.PerspectiveCamera(34, 360 / 330, 0.5, 140);
    scene.add(new THREE.HemisphereLight(lin(0xffe6d2), lin(0x24586a), 0.55));
    Stage.sun(scene, { pos: [-9, 15, 9], at: [0, 0, 0], r: 11, far: 50, k: 1.45, color: 0xffe3c0, nb: 0.02 });
    const { slab, box, cyl, lathe, ball } = Stage;
    // 空：朝焼けと、遠くの氷山
    Stage.plane(76, 15.2, new THREE.MeshBasicMaterial({ fog: false, map: paint(1536, 640, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3f6d93'); g.addColorStop(0.45, '#c6a6a4'); g.addColorStop(0.72, '#f2b07c'); g.addColorStop(1, '#f7cf9a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = '#fbe6bd'; x.beginPath(); x.arc(w * 0.68, h * 0.7, 40, 0, TAU); x.fill();
      const r = seeded(21); for (const [c, y, a] of [['#a9a7b8', 0.74, 95], ['#7f9db3', 0.8, 70]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 26; i++) x.lineTo((i / 26) * w, h * y + (i % 2 ? -a * r() : a * 0.25)); x.lineTo(w, h); x.fill(); }
    }) }), scene, 0, 6.9, -20);
    // 海
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(76, 40, 60, 36), new THREE.MeshPhysicalMaterial({ color: lin(0x1c6677), roughness: 0.16, clearcoat: 0.5, envMapIntensity: 0.9, flatShading: true }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.32, 0); sea.receiveShadow = true; scene.add(sea);
    const sp = sea.geometry.attributes.position;

    const ice = Stage.bin(), wood = Stage.bin(), rnd = seeded(77);
    const floe = (r, th, sx = 1, sz = 1, seed = 1) => {       // でこぼこの氷の板
      const q = seeded(seed), s = new THREE.Shape(); for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, k = r * (0.88 + q() * 0.17); if (i) s.lineTo(Math.cos(a) * k * sx, Math.sin(a) * k * sz); else s.moveTo(Math.cos(a) * k * sx, Math.sin(a) * k * sz); }
      const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); g.translate(0, -th, 0); return g;
    };
    const SNOW = lin(0xeef5f6), BLUE = lin(0x9fd0dc), W1 = lin(0x8a5a34), W2 = lin(0x5b351e);
    ice.add(floe(2.7, 0.7, 1.15, 0.8, 5), SNOW, 0, 0.12, 0);
    ice.add(floe(9, 1.2, 1.45, 0.42, 9), SNOW, 0, 0.75, -9.2); ice.add(floe(7, 0.7, 1.3, 0.34, 12), SNOW, 0, 0.05, 8.1);
    for (const [x, z, s] of [[-12.5, -16, 2.6], [11, -16.5, 3.2], [15.5, -17, 2.2], [1.2, -17.5, 1.7]]) ice.add(new THREE.ConeGeometry(s, s * 1.5, 6), BLUE, x, s * 0.4, z, 0, rnd() * 3, 0.1);
    ice.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.3, envMapIntensity: 0.5, flatShading: true }), scene);
    // 屋台：低いまな板の台と、のれん
    wood.add(slab(3.5, 0.72, 0.9, 0.08, 0.05), W1, 0, 0.5, 1.15); wood.add(slab(3.8, 0.14, 1.15, 0.05, 0.04), lin(0xd3a870), 0, 0.93, 1.15);
    for (const s of [-1, 1]) wood.add(cyl(0.1, 4.3, 12), W2, s * 2.0, 2.2, -0.75);
    wood.add(slab(4.7, 0.2, 0.24, 0.05, 0.04), W2, 0, 4.3, -0.75); wood.add(slab(5.0, 0.12, 1.5, 0.05, 0.04), lin(0x27476b), 0, 4.62, -0.7, 0.2);
    wood.add(lathe([[0.001, 0], [0.6, 0], [0.66, 0.42], [0.58, 0.42], [0.54, 0.1], [0.001, 0.1]], 32), lin(0xc99a5c), 1.15, 1.0, 1.15); wood.add(ball(0.5), lin(0xf6f1e2), 1.15, 1.2, 1.15, 0, 0, 0, [1, 0.5, 1]);
    wood.mesh(Stage.mat.matte({ roughness: 0.7 }), scene);
    // のれんを兼ねた、電光板
    const board = Stage.screen(1024, 256, (x, w, h, a, b) => {
      x.fillStyle = '#1f3f66'; x.fillRect(0, 0, w, h); x.fillStyle = '#17304f'; for (let i = 1; i < 4; i++) x.fillRect((i * w) / 4 - 3, h * 0.3, 6, h);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      if (!b) Stage.letters(x, a, w / 2, h * 0.52, 150, INK.cream, INK.brown, INK.red);
      else { x.font = `900 78px ${FONT}`; x.fillStyle = INK.cream; x.fillText(a, w * 0.25, h * 0.54); x.font = `900 150px ${FONT}`; x.fillStyle = INK.gold; x.fillText(b, w * 0.67, h * 0.54); }
    });
    Stage.plane(3.9, 0.98, Stage.mat.lit(board.tex, 0.45), scene, 0, 3.72, -0.6);

    const chef = Figures.penguin({ body: 0x24365c, band: 'hachimaki', color: 0xb8402a }); chef.root.scale.setScalar(1.12); chef.root.position.set(-0.25, 0.14, 0.1); scene.add(chef.root);

    // 流氷：葉の上にネタ。ひとまわり分を、同じ間隔で
    const iceM = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.4, envMapIntensity: 0.55, flatShading: true });
    const floes = FL.map((id, i) => {
      const g = new THREE.Group(), b = Stage.bin();
      b.add(floe(1.08, 0.34, 1, 0.86, 30 + i), SNOW, 0, 0.12, 0);
      if (id === 'hole') { b.add(cyl(0.62, 0.02, 28), lin(0x0e3a4b), 0, 0.2, 0, 0, 0, 0, [1, 1, 0.8]); b.add(new THREE.TorusGeometry(0.64, 0.09, 8, 28), BLUE, 0, 0.2, 0, Math.PI / 2, 0, 0, [1, 0.8, 1]); }
      else b.add(ball(1, 18, 10), lin(0x4c7f45), 0, 0.2, 0, 0, 0.35, 0, [0.86, 0.035, 0.44]);
      b.mesh(iceM, g);
      const raw = id === 'hole' ? null : piece(id, false), sit = id === 'hole' ? null : piece(id, true);
      if (raw) { raw.position.y = sit.position.y = 0.21; raw.scale.setScalar(1.08); sit.visible = false; g.add(raw, sit); }
      scene.add(g);
      return { id, g, raw, sit, a: (i / FL.length) * TAU, dip: 0, pop: 0, on: false, ph: i * 1.7, i };
    });
    // 欲しいネタの流氷を囲む、光る輪
    const halo = floes.map((f) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.075, 8, 44), new THREE.MeshBasicMaterial({ color: lin(0xffc23a).multiplyScalar(2.2), transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = Math.PI / 2; m.scale.set(1, 0.86, 1); m.position.y = 0.24; f.g.add(m); f.glow = 0; f.tip = 0; return m; });
    const lamp = new THREE.PointLight(lin(0xffd9a0), 0, 9, 1.4); scene.add(lamp);
    let turn = 0;
    const at = (f, ahead = 0) => { const a = f.a + turn + ahead * SPIN; return [Math.cos(a) * RX, Math.sin(a) * RZ + 0.15]; };

    // シャリ玉と、水の輪
    const shari = new THREE.Mesh((() => { const b = Stage.bin(), r = seeded(3), s = ball(1, 12, 8); b.add(s, 0xf6f1e2, 0, 0, 0, 0, 0, 0, [0.4, 0.27, 0.29]); for (let i = 0; i < 40; i++) { const t = r() * TAU, u = Math.acos(2 * r() - 1); b.add(s, 0xfffbf0, Math.sin(u) * Math.cos(t) * 0.38, Math.cos(u) * 0.25, Math.sin(u) * Math.sin(t) * 0.27, 0, r() * 3, r(), [0.07, 0.04, 0.04]); } return b.geo(); })(), Stage.mat.matte());
    shari.castShadow = true; shari.visible = false; scene.add(shari);
    const rings = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = -0.2; scene.add(m); return { m, t: 9 }; });
    let rh = 0;
    const ripple = (x, z, y = -0.2) => { const r = rings[rh++ % 6]; r.t = 0; r.m.position.set(x, y, z); };

    // 岸のお客と、札
    const seats = [-7.0, -4.2, 5.4].map((x) => { const g = new THREE.Group(); g.position.set(x, 0.82, -7.4); scene.add(g); return { g, fig: null, id: '', hop: 0, enter: 1 }; });
    const cache = {};
    const seat = (i, id) => {
      const s = seats[i]; if (s.id === id) return;
      if (s.fig) s.g.remove(s.fig);
      if (!cache[id]) { const f = Figures.make(id), bb = new THREE.Box3().setFromObject(f.root), k = 2.7 / Math.max(bb.max.y - bb.min.y, (bb.max.x - bb.min.x) * 0.85); f.root.scale.setScalar(k); cache[id] = f.root; }
      s.fig = cache[id]; s.id = id; s.enter = 0; s.g.add(s.fig);
    };

    // 手前の釣り穴と、魚
    const holes = [-2.7, 0, 2.7].map((x) => { const b = Stage.bin(); b.add(cyl(0.78, 0.03, 30), lin(0x0e3a4b), 0, 0, 0); b.add(new THREE.TorusGeometry(0.82, 0.13, 8, 30), BLUE, 0, 0.02, 0, Math.PI / 2); const m = b.mesh(iceM, scene); m.position.set(x, 0.14, 7.7); return m; });
    const fish = new THREE.Group(); { const b = Stage.bin(), s = ball(1, 24, 16); b.add(s, 0x54788a, 0, 0.05, 0, 0, 0, 0, [0.95, 0.36, 0.2]); b.add(s, 0xe4e9e2, 0, -0.06, 0, 0, 0, 0, [0.9, 0.3, 0.19]); for (const q of [-1, 1]) { b.add(new THREE.ConeGeometry(0.2, 0.55, 10), 0x54788a, -1.08, q * 0.17, 0, 0, 0, q * 0.7 - Math.PI / 2, [1, 1, 0.25]); b.add(s, 0x120d0b, 0.62, 0.09, q * 0.15, 0, 0, 0, 0.06); } b.add(new THREE.ConeGeometry(0.3, 0.4, 10), 0x3f6072, -0.05, 0.42, 0, 0, 0, 0.3, [1, 1, 0.15]); b.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 0.8, envMapIntensity: 0.9 }), fish); } fish.visible = false; scene.add(fish);
    const paper = Stage.paperShower(scene, 0.3, Stage.small ? 70 : 130, 0.1, 8), coins = Stage.medalShower(scene, 0.32, 60, 0.2, 24);

    // 玉：跳ねる → 止まりかける
    let ball2 = null, wob = 0, cam = 0; const bp = new THREE.Vector3(0.7, 1.9, 1.0), from = new THREE.Vector3(), eye = new THREE.Vector3(), aimAt = new THREE.Vector3(), foc = new THREE.Vector3();
    let fly = null, haul = null, near = 0, down = 0;
    A = {
      seat, seats, coins, paper,
      hop(i, sec, first, k) { const f = floes[i]; if (first) { bp.set(0.7, 1.9, 1.0); look('throw', 0.45); } from.copy(bp); ball2 = { f, t: 0, sec, h: first ? 2.2 : Math.min(1.5, 0.3 + sec * 1.9), first }; wob = 0; st.k = k; shari.visible = true; },
      touch(i) { const f = floes[i], p = at(f); f.dip = 0.55; f.glow = 1; ripple(p[0], p[1]); },
      wobble(sec) { wob = sec; if (ball2) ball2.f.tip = 1; },
      toss(i, sec) { const f = floes[i]; fly = { f, t: 0, sec, to: at(f, sec) }; shari.visible = true; look('throw', 0.45); },
      land(i) { const f = floes[i], p = at(f); fly = null; ball2 = null; shari.visible = false; f.tip = 0; f.dip = 1; f.glow = 1.6; foc.set(p[0], 0.4, p[1]); f.on = true; ripple(p[0], p[1]); if (f.raw) { f.raw.visible = false; f.sit.visible = true; f.pop = 0.001; } },
      reset() { fly = null; ball2 = null; shari.visible = false; for (const f of floes) if (f.on) { f.on = false; f.dip = 0.4; if (f.raw) { f.raw.visible = true; f.sit.visible = false; } } },
      hook(h, k) { haul = { x: holes[h].position.x, t: 0, s: 0.55 + k * 0.95 }; },
    };
    const out = {
      scene, camera, exposure: 0.88,
      update(dt, t) {
        turn += SPIN * dt;
        for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(sp.getX(i) * 0.9 + t * 0.9) * 0.06 + Math.sin(sp.getY(i) * 1.3 - t * 0.7) * 0.06);
        sp.needsUpdate = true;
        for (const f of floes) {
          const p = at(f); f.dip = Math.max(0, f.dip - dt * 1.6);
          f.g.position.set(p[0], -0.1 + Math.sin(t * 1.3 + f.ph) * 0.045 - Math.sin(f.dip * Math.PI) * 0.22, p[1]);
          f.tip = Math.max(0, f.tip - dt * 0.5); f.glow = Math.max(0, f.glow - dt * 2.6); const on = !f.on && st.want.includes(f.id), hm = halo[f.i].material; hm.opacity += ((on ? (st.lv === 2 ? 0.75 + Math.sin(t * 9) * 0.25 : st.lv ? 0.75 : 0.42) : 0) + f.glow - hm.opacity) * Math.min(1, dt * 12);
          f.g.rotation.set(Math.sin(t * 1.1 + f.ph) * 0.03 + f.dip * 0.12 * Math.sin(t * 14) + f.tip * 0.13 * Math.sin(t * 8), 0, Math.cos(t * 0.9 + f.ph) * 0.03 + f.tip * 0.13 * Math.cos(t * 6.5));
          if (f.pop > 0 && f.pop < 1) { f.pop = Math.min(1, f.pop + dt * 3.2); f.sit.scale.setScalar(1.25 * Stage.ease.back(f.pop)); if (f.pop === 1) f.pop = 0; }
        }
        if (fly) {
          fly.t += dt; const k = Math.min(1, fly.t / fly.sec), e = k * 0.85 + Stage.ease.inOut(k) * 0.15;
          shari.position.set(0.7 + (fly.to[0] - 0.7) * e, 1.9 + (0.45 - 1.9) * e + Math.sin(k * Math.PI) * 2.3, 1.0 + (fly.to[1] - 1.0) * e);
          shari.rotation.set(t * 7, t * 3, 0); shari.scale.setScalar(1.25);
        }
        if (ball2) {                                         // 流氷も動くので、行き先を追いながら跳ぶ
          ball2.t += dt; const k = Math.min(1, ball2.t / ball2.sec), q = at(ball2.f), y = 0.62 + ball2.f.g.position.y; bp.set(from.x + (q[0] - from.x) * k, from.y + (y - from.y) * k + Math.sin(k * Math.PI) * ball2.h, from.z + (q[1] - from.z) * k); if (k === 1) { wob = Math.max(0, wob - dt); bp.x += Math.sin(t * 6.5) * 0.2 * ball2.f.tip; bp.z += Math.cos(t * 8) * 0.14 * ball2.f.tip; }
          shari.position.copy(bp); shari.rotation.set(t * (k < 1 ? 9 : 0) + ball2.f.tip * Math.sin(t * 8) * 0.5, t * 2, ball2.f.tip * Math.cos(t * 6.5) * 0.5); shari.scale.setScalar(1.25); foc.copy(bp);
        } else if (st.aim) { foc.set(-0.2, 1.4, 0.9); }
        for (const r of rings) { r.t += dt; const k = r.t / 1.1; r.m.material.opacity = k < 1 ? (1 - k) * 0.7 : 0; r.m.scale.setScalar(1 + k * 1.3); }
        st.lookT -= dt; if (st.lookT <= 0) st.look = st.near > 0 ? 'watch' : 'idle';
        chef.pose(st.look, t, dt);
        seats.forEach((s, i) => { s.hop = Math.max(0, s.hop - dt); s.enter = Math.min(1, s.enter + dt * 2.2); s.g.position.y = 0.82 + Math.abs(Math.sin(s.hop * 8)) * 0.6 * Math.min(1, s.hop * 2) + Math.sin(t * 1.4 + i * 2) * 0.02; s.g.scale.setScalar(0.4 + 0.6 * Stage.ease.out(s.enter)); if (s.fig) s.fig.rotation.y = -s.g.position.x * 0.045 + Math.sin(t * 0.6 + i) * 0.1; });
        if (haul) {                                          // 1.1秒ねばって、飛び出す
          haul.t += dt; const u = haul.t - 1.1; fish.visible = u > 0;
          if (u <= 0) { if (Math.floor(haul.t * 5) !== Math.floor((haul.t - dt) * 5)) ripple(haul.x, 7.7, 0.18); }
          else { const k = Math.min(1, u / 0.5); if (k < 1 && u - dt <= 0) coins.emit(26, [haul.x, 0.6, 7.6], { spread: [0.8, 0.2, 0.4], up: 8, out: 2.5, every: 0.02, life: 2.2 }); fish.position.set(haul.x * (1 - k * 0.6), 0.2 + Stage.ease.out(k) * 2.5 + Math.sin(t * 5) * 0.06, 7.6); fish.rotation.set(0, Math.sin(t * 3) * 0.35, 0.9 * (1 - k) + Math.sin(t * 11) * 0.12); fish.scale.setScalar(haul.s); }
        }
        if (!st.fish) { haul = null; fish.visible = false; }
        st.near = Math.max(0, st.near - dt); st.big = Math.max(0, st.big - dt);
        near += ((st.near > 0 ? 1 : 0) - near) * Math.min(1, dt * 2.4); down += ((st.fish ? 1 : 0) - down) * Math.min(1, dt * 3);
        const cy = 10.9 - near * 1.1 - down * 3.9, cz = 21.5 - near * 2.4 - down * 1.6;
        // さいごの1貫：まわりを暗くして、玉に寄る。止まる前ほど、近い
        const want = st.lv === 2 && !st.fish ? (st.aim ? 0.35 : ball2 ? 0.25 + 0.75 * Math.pow(st.k, 1.5) : 0.85) : 0; cam += (want - cam) * Math.min(1, dt * (want > cam ? 2.6 : 1.8)); st.flash = Math.max(0, st.flash - dt * 1.5);
        const bk = Stage.clamp01((RZ - foc.z) / (2 * RZ)); eye.set(foc.x * 0.92, 5 + 6.6 * bk, foc.z + 8.2 - 2.4 * bk); aimAt.lerp(foc, Math.min(1, dt * 5)); lamp.position.set(foc.x, 2.6, foc.z + 0.4); lamp.intensity = cam * 1.1; out.exposure = 0.88 - cam * 0.42 + st.flash * 0.9;
        camera.position.set(Math.sin(t * 0.2) * 0.5 * (1 - down) * (1 - cam), cy, cz).lerp(eye, cam * 0.9); camera.lookAt(aimAt.x * cam, (0.75 + down * 0.3) * (1 - cam) + aimAt.y * cam, (-1.0 + near * 0.8 + down * 7.6) * (1 - cam) + aimAt.z * cam);
        board.set(...st.board); paper.tick(dt); coins.tick(dt);
      },
    };
    return out;
  }

  const sit = () => { if (A) who.forEach((g, i) => A.seat(i, g.id)); };
  return {
    icon, piece,
    init(floes) { FL = floes; stage = Stage.define({ host: '#ssBox', w: 360, h: 330, build }); },
    show() { const r = stage.show(); sit(); return r; },
    hide: () => stage.hide(),
    get ok() { return !!stage && stage.ok; },
    guests(list) { who = list; sit(); },
    begin() { st.board = ['流氷亭', '']; st.lv = 0; st.aim = 0; },
    // 欲しいネタの輪を光らせる。lv 2 で、さいごの1貫の暗さと寄り
    want(ids, lv) { st.want = ids; st.lv = lv; st.aim = 0; st.k = 0; if (lv) st.board = ['あと', '1貫']; },
    aim(on) { st.aim = on ? 1 : 0; st.near = 5; look('watch', 5); },
    hop(i, sec, first, k) { st.aim = 0; if (A) A.hop(i, sec, first, k); },
    touch(i) { if (A) A.touch(i); }, wobble(sec) { if (A) A.wobble(sec); },
    flash() { st.flash = 1; if (A) A.paper.emit(90, [0, 9, 2], { spread: [14, 1, 6], up: 0, out: 2, every: 0.01, life: 5 }); },
    bonus() { st.lv = 0; st.board = ['おまけ', '+1']; st.flash = 0.6; look('win', 1.2); },
    toss(i, sec, slow) { if (slow) st.near = sec + 0.7; if (A) A.toss(i, sec); },
    land(i) { if (A) A.land(i); if (FL[i] === 'hole') Sfx.splash(); else Sfx.mark(); },
    happy(i) { if (A) A.seats[i].hop = 1.6; },
    win(k) { look('win', 2.4); st.lv = 0; st.want = []; if (A) { A.coins.emit(Math.min(56, 10 + Math.round(k * 4)), [0, 1.2, 2.2], { spread: [3, 0.3, 0.6], up: 9, out: 3.5, dir: [0, 0, 2], every: 0.02, life: 2.4 }); if (k >= 10) A.paper.emit(120, [0, 9, 2], { spread: [14, 1, 6], up: 0, out: 2, every: 0.02, life: 6 }); } },
    sad() { look('lose', 1.3); st.lv = 0; st.want = []; },
    bid(m, n) { st.board = ['競り', `×${m}`]; if (A && n) A.seats[(n * 2) % 3].hop = 0.5; },
    sold(m) { st.board = ['落札', `×${m}`]; look('win', 1.6); if (A) A.coins.emit(Math.min(56, Math.round(m * 12)), [0, 1.4, 2.2], { spread: [3, 0.3, 0.6], up: 9, out: 3, dir: [0, 0, 2], every: 0.02, life: 2.4 }); },
    bust() { st.board = ['値崩れ', '半額']; look('lose', 1.5); },
    fishing(on) { st.fish = on ? 1 : 0; if (on) st.board = ['一本', '釣り']; },
    hook(h, k) { if (A) A.hook(h, k); },
    reset() { st.board = ['流氷亭', '']; st.lv = 0; st.want = []; st.aim = 0; if (A) A.reset(); },
  };
})();
