'use strict';

/*
 * 導火線（地下）。火をつけると倍率が上がっていく。爆発の前に、導火線を切れば、その倍率。
 * 爆発する倍率 B は、火をつけたときに決まる：m 倍まで行く確率は 0.96 ÷ m。どこで切っても、還元率は96%。×50 で自動で切れる。
 * 火が弱まることがある（見せかけ）。本当の爆発の前も、同じように弱まる。
 */
const Fuse = (() => {
  const RTP = 0.96, MAX = 50, RATE = 0.17;                             // 倍率は e^(RATE × 秒)
  const roll = (u = Math.random()) => RTP / Math.max(1e-9, 1 - u);
  const at = (t) => Math.min(MAX, Math.exp(RATE * t)), cents = (m) => Math.floor(m * 100 + 1e-6) / 100;
  // goal 倍で切ると決めて、n 回遊んだときの還元率
  const sim = (goal, n = 400000) => { let w = 0; for (let i = 0; i < n; i++) if (roll() >= goal) w += goal; return w / n; };
  return { MAX, RATE, roll, at, cents, sim };
})();

(() => {
  const { mk, btn, num } = Booth, X = (m) => `×${m.toFixed(2)}`, AUTO = [0, 1.5, 2, 3, 5, 10];
  const S = { ph: 'idle', t: 0, m: 1, B: 2, wait: 0, dim: 0, dimAt: 3, hist: [], lv: 0, tick: 0 }; let V = null, auto = Number(store.get('coinpark.fuse.auto', 0)); if (!AUTO.includes(auto)) auto = 0;
  const autos = AUTO.map((v) => { const c = btn('seg', v ? `×${v}` : '手動'); c.addEventListener('click', () => { if (b.busy) return; auto = v; store.set('coinpark.fuse.auto', v); Sfx.tick(); marks(); }); return c; });
  const log = mk('div', 'fu-log'), big = mk('div', 'fu-x'); big.hidden = true;
  const marks = () => autos.forEach((c, i) => { c.classList.toggle('active', AUTO[i] === auto); c.setAttribute('aria-pressed', String(AUTO[i] === auto)); c.disabled = b.busy; });
  const b = Booth.open('fuse', {
    lead: '爆発する前に、導火線を切る。待つほど、倍率が上がる。',
    w: 400, h: 310, bets: [10, 50, 100, 500], go: '火をつける', hello: 'ベットを決めて、火をつける。', start, build, panel: [Booth.row('fu-auto', '自動で切る倍率', ...autos), log],
    rules: ['火をつけると、倍率が ×1.00 から上がっていきます。「切る」を押したときの倍率が、配当です（スペースキーでも、絵を押しても切れます）。', '切る前に爆発したら、配当はありません。つけてすぐに爆発することもあります。', '火は、ときどき弱まります。そのまま持ち直すことも、爆発することもあります。', '「自動で切る」を選ぶと、その倍率になったときに、ひとりでに切ります。×50 まで行くと、必ず切れます。', 'm 倍まで行く確率は、96% ÷ m です。どこで切っても、還元率は96%です。下に並ぶ数字は、前に爆発した倍率です。次の回には関係しません。'],
  });
  b.hud.append(big); marks();
  const put = () => { big.textContent = X(Fuse.cents(S.m)); big.className = 'fu-x' + (S.ph === 'end' ? (S.won ? ' win' : ' bad') : S.m >= 10 ? ' hot' : S.m >= 3 ? ' warm' : ''); };
  function start() {
    if (S.ph === 'run') { cut(); return; }
    if (S.ph !== 'idle' || !b.stake()) return;
    Object.assign(S, { ph: 'light', wait: 0.9, t: 0, m: 1, B: Fuse.roll(), dim: 0, dimAt: 2 + Math.random() * 3.5, lv: 0, tick: 0, won: false });
    big.hidden = false; put(); b.lock(true, '火をつける', false); marks(); b.say('火をつける'); Sfx.lever(); V.reset();
  }
  function cut(m = S.m) {
    if (S.ph !== 'run') return;
    S.m = Fuse.cents(m); S.ph = 'cut'; S.wait = 1.0; S.won = true; put(); Sfx.slash(0.8); Haptics.buzz(24); V.snip(); b.lock(true, '切った', false); b.say('切った'); Thrill.on(S.m >= 5 ? 2 : 1);
  }
  function result(boom) {
    S.ph = 'end'; Thrill.off(); S.hist.unshift(S.B); S.hist.length = Math.min(10, S.hist.length); put();
    log.replaceChildren(mk('span', '', '前の爆発'), ...S.hist.map((v) => mk('i', v >= 10 ? 'g' : v >= 2 ? 'y' : '', v >= Fuse.MAX ? '×50以上' : X(Fuse.cents(Math.max(1, v))))));
    const got = b.pay(boom ? 0 : b.cost * S.m), to = S.B >= Fuse.MAX ? '×50まで、もった' : `${X(Fuse.cents(S.B))} で爆発だった`;
    if (boom) b.say(`${X(S.m)} で爆発`, 'lose'); else { b.say(`${X(S.m)}　${num(got)}枚　（${to}）`, 'win'); V.cheer(S.m); }
    b.after(boom ? 1.9 : 1.6, () => { S.ph = 'idle'; big.hidden = true; b.lock(false); marks(); V.reset(); });
  }
  b.box.addEventListener('pointerdown', () => { if (S.ph === 'run') cut(); });

  function step(dt) {
    if (S.ph === 'light') { S.wait -= dt; if (S.wait <= 0) { S.ph = 'run'; b.lock(true, '切る', true); b.say('燃えている'); Sfx.lamp(); } return; }
    if (S.ph === 'run') {
      S.t += dt; const m = Fuse.at(S.t);
      if (auto && m >= auto && S.B >= auto) { cut(auto); return; }
      if (m >= Fuse.MAX && S.B >= Fuse.MAX) { b.pop('燃えつきた', 0, 5, 0, 'big'); cut(Fuse.MAX); return; }
      if (m >= S.B) {                                       // 火が消えたように見えて……
        S.m = Fuse.cents(Math.max(1, S.B)); put(); S.ph = 'hush'; S.wait = 0.75 + Math.min(0.75, S.m * 0.06); S.dim = 9; b.lock(true, '……', false); b.say('……火が、消えた？'); Thrill.off(); return;
      }
      S.m = m; put(); b.label = `切る（${num(Math.floor(b.cost * Fuse.cents(m) + 1e-6))}枚）`; b.go.textContent = b.label;
      S.dim = Math.max(0, S.dim - dt); if (S.t > S.dimAt) { S.dim = 0.45 + Math.random() * 0.4; S.dimAt = S.t + 2.4 + Math.random() * 4; }
      const lv = m >= 10 ? 2 : m >= 3 ? 1 : 0; if (lv !== S.lv) { S.lv = lv; Thrill.on(lv, 30000); }
      if ((S.tick -= dt) <= 0 && !S.dim) { S.tick = Math.max(0.07, 0.3 - S.t * 0.011); Sfx.tick(); }
      return;
    }
    if (S.ph === 'hush') { S.wait -= dt; if (S.wait <= 0) { S.ph = 'boom'; S.wait = 0.55; Sfx.bomb(); Sfx.thud(1, 0.4); Haptics.buzz([120, 40, 200]); V.boom(); b.say('ドカン', 'lose'); b.pop('ドカン', 0, 3.2, 0, 'bad'); } return; }
    if (S.ph === 'boom' || S.ph === 'cut') { S.wait -= dt; if (S.wait <= 0) result(S.ph === 'boom'); }
  }

  function build() {
    const { box, cyl, ball, tube, lin } = Stage, { mat } = Craft, { scene, camera } = Craft.scene({ fov: 31, w: 400, h: 310, cam: [0, 5.2, 14.6], at: [0, 2.0, 0], r: 8, bg: 0x2a211c, sun: [-5, 13, 8], k: 1.1, hemi: 0.8 });
    Ura.room(scene, -5, 0, 9.5, ['導火線', '#ff5a3c']); const lamp = Stage.lamp(scene, 0xffa040, 0, 9, 0, 2, 2);
    const W = Stage.bin(), D = Stage.bin(), wood = mat('wood');
    for (const [x, z, s, r] of [[-5.6, -3, 1.7, 0.2], [-5.4, -2.9, 1.1, -0.3], [5.7, -3.2, 1.9, -0.15]]) { const y = s < 1.2 ? 1.7 : 0; W.add(box(s, s, s), 0x9a7048, x, y + s / 2, z, 0, r, 0); for (const k of [0.08, 0.92]) W.add(box(s * 1.05, s * 0.11, s * 1.05), 0x6b4a30, x, y + s * k, z, 0, r, 0); }
    W.add(box(3.2, 0.5, 2.2), 0x8a5f3a, 0, 0.25, -0.6); for (const x of [-1.2, 0, 1.2]) W.add(box(0.2, 0.54, 2.26), 0x5b3c26, x, 0.25, -0.6); W.mesh(wood, scene);
    for (const [x, z, c] of [[-7.3, -2, 0x8f3a26], [7.4, -2.6, 0x3f6a68]]) { D.add(cyl(0.75, 2, 28), c, x, 1, z); for (const k of [0.05, 0.7, 1.35, 1.95]) D.add(new THREE.TorusGeometry(0.76, 0.045, 8, 32), c, x, k, z, Math.PI / 2); } D.mesh(mat('tin'), scene);
    // 爆弾
    const bomb = new THREE.Group(), BB = Stage.bin(); bomb.position.set(0, 1.86, -0.6); scene.add(bomb); BB.add(ball(1.38, 40, 28), 0x34353c, 0, 0, 0); BB.add(cyl(0.4, 0.42, 26), 0x4c4e56, 0, 1.4, 0); for (const y of [1.28, 1.56]) BB.add(new THREE.TorusGeometry(0.41, 0.05, 8, 28), 0x5a5c64, 0, y, 0, Math.PI / 2); BB.mesh(mat('paint', { size: 1.4 }), bomb);
    const fc = Stage.plane(1.35, 1.35, new THREE.MeshStandardMaterial({ transparent: true, roughness: 1, map: Stage.paint(256, 256, (x) => { x.clearRect(0, 0, 256, 256); Craft.kanban(x, '危', 128, 132, 200, '#e8dcc0', '#34353c', Craft.seeded(2)); }) }), bomb, 0, 0.12, 1.37, -0.06); fc.receiveShadow = false;
    // 導火線：床を回って、爆弾の口へ
    const pts = [[-4.7, 0.08, 2.7], [-3.4, 0.08, 1.6], [-2.4, 0.08, 2.9], [-1.0, 0.08, 1.9], [0.2, 0.08, 3.0], [1.6, 0.08, 2.0], [2.8, 0.08, 3.0], [3.9, 0.08, 1.7], [3.2, 0.12, 0.3], [2.5, 1.0, -0.2], [1.7, 2.9, -0.4], [0.7, 4.0, -0.6], [0.05, 3.7, -0.6], [0, 3.3, -0.6]].map((p) => new THREE.Vector3(...p)), curve = new THREE.CatmullRomCurve3(pts), N = 260, geo = new THREE.TubeGeometry(curve, N, 0.075, 8), col = new Float32Array(geo.attributes.position.count * 3), c1 = lin(0xd8c49a), c2 = lin(0xa04a32);
    for (let i = 0; i < col.length / 3; i++) { const c = (Math.floor(i / 9) + (i % 9)) % 8 < 2 ? c2 : c1; col.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); const rope = new THREE.Mesh(geo, mat('cloth')); rope.castShadow = true; scene.add(rope);
    const ash = new THREE.Mesh(new THREE.TubeGeometry(curve, N, 0.05, 6), new THREE.MeshStandardMaterial({ color: lin(0x39322e), roughness: 1 })); scene.add(ash);
    const fire = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: lin(0xffd27a).multiplyScalar(2.2), toneMapped: false }), core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), glow), rays = [0, 1, 2, 3, 4, 5, 6].map(() => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.62, 5), glow); fire.add(m); return m; }); fire.add(core); scene.add(fire);
    const spark = Craft.bits(scene, new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: lin(0xffb84a).multiplyScalar(1.8), toneMapped: false }), 90, 9), shard = Craft.bits(scene, new THREE.DodecahedronGeometry(0.17, 0), new THREE.MeshStandardMaterial({ color: lin(0x3a3b42), roughness: 0.9 }), 60, 15);
    // はさみ
    const sc = new THREE.Group(), half = [-1, 1].map((s) => { const g = new THREE.Group(), q = Stage.bin(); q.add(new THREE.ConeGeometry(0.13, 1.5, 4), 0xb9b4a8, 0, 0.75, 0, 0, 0, 0, [1, 1, 0.3]); q.add(cyl(0.05, 0.6, 8), 0x9a3a2a, s * 0.08, -0.3, 0, 0, 0, s * 0.25); q.add(new THREE.TorusGeometry(0.24, 0.06, 8, 22), 0x9a3a2a, s * 0.24, -0.78, 0); q.mesh(mat('tin'), g); sc.add(g); return g; }); sc.visible = false; scene.add(sc);
    // 煙
    const puff = Array.from({ length: 34 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), i % 4 ? smoke1 : smoke2); m.visible = false; scene.add(m); return { m, a: i * 2.4, r: 0.3 + (i % 6) * 0.38, y: (i % 5) * 0.62 }; });
    const pen = (o, wear, s, x, z, ry) => { const p = Figures.penguin(o); Ura.dress(p, wear); p.root.scale.setScalar(s); p.root.position.set(x, 0, z); p.root.rotation.y = ry; scene.add(p.root); Craft.blob(scene, s * 1.4).position.set(x, 0.02, z); const own = []; p.root.traverse((q) => { if (q.isMesh) own.push([q, q.material]); }); return { p, x, soot(on) { for (const [q, m] of own) q.material = on ? sooty : m; } }; };
    const A = pen({ body: 0x3a3f4e }, ['goggles', 'jacket'], 1.05, -3.9, 0.1, 0.75), B = pen({ body: 0x4a4038 }, [['bandana', 0x2f5f86], 'jacket'], 0.95, 4.7, 0.0, -0.8);
    const coins = Stage.medalShower(scene, 0.26, 70, 0.02, 24), v = new THREE.Vector3(); let burn = 0, shake = 0, boom = 9, snip = 9, lit = 0, mood = 'idle';
    const show = (k) => { burn = k; geo.setDrawRange(Math.floor(k * N) * 48, Infinity); ash.geometry.setDrawRange(0, Math.floor(k * N) * 36); curve.getPoint(Math.min(1, k), fire.position); };
    V = {
      reset() { show(0); boom = 9; snip = 9; mood = 'idle'; bomb.visible = true; rope.visible = ash.visible = true; sc.visible = false; A.soot(false); B.soot(false); puff.forEach((q) => { q.m.visible = false; }); },
      snip() { snip = 0; sc.visible = true; curve.getPoint(Math.min(1, burn + 0.035), v); sc.position.copy(v); },
      boom() { boom = 0; shake = 1; bomb.visible = rope.visible = ash.visible = false; A.soot(true); B.soot(true); mood = 'lose'; shard.emit(46, 0, 2, 0, 8, 9, 0, 1.4); spark.emit(80, 0, 2, 0.5, 7, 8, 0, 1); puff.forEach((q) => { q.m.visible = true; }); },
      cheer(m) { mood = 'win'; coins.emit(Math.min(70, 14 + m * 4), [0, 4.4, 0.6], { spread: [2.5, 0.4, 0.6], up: 7, out: 2, life: 2.2 }); if (m >= 10) Sfx.crowd(); },
    };
    V.reset();
    return {
      scene, camera, exposure: 1.02,
      update(dt, t) {
        step(dt); const on = S.ph === 'run' || (S.ph === 'light' && S.wait < 0.35), dim = S.ph === 'hush' ? 0.02 : S.dim > 0 ? 0.24 : 1;
        if (S.ph === 'run') show(Math.min(0.985, 0.02 + 0.965 * (Math.log(S.m) / Math.log(Fuse.MAX)) ** 0.82));
        lit += ((on || S.ph === 'hush' ? dim : 0) - lit) * Math.min(1, dt * 14); fire.visible = lit > 0.01; fire.scale.setScalar(Math.max(0.01, lit * (0.85 + Math.sin(t * 47) * 0.18 + Math.min(0.7, S.m * 0.03))));
        rays.forEach((m, i) => { const a = i * 0.9 + Math.floor(t * 24) * 1.7, r = 0.3; m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.05); m.rotation.z = a - Math.PI / 2; }); core.rotation.set(t * 9, t * 7, 0);
        lamp.position.copy(fire.position); lamp.position.y += 0.6; lamp.intensity = boom < 0.25 ? 9 : lit * (1.5 + Math.sin(t * 38) * 0.4); if (lit > 0.5 && Math.random() < dt * 40) spark.emit(1, fire.position.x, fire.position.y, fire.position.z, 2, 3, 0, 0.5);
        if (snip < 1) { snip += dt * 3.2; const k = Math.min(1, snip * 1.6); half[0].rotation.z = 0.5 * (1 - k); half[1].rotation.z = -0.5 * (1 - k); sc.position.y = v.y + 0.75; sc.rotation.set(0, 0, Math.PI); } else if (S.ph !== 'cut') sc.visible = false;
        if (boom < 6) { boom += dt; const k = Stage.ease.out(Math.min(1, boom / 1.1)); puff.forEach((q, i) => { const s = (0.35 + k * (0.42 + (i % 4) * 0.16)) * Math.max(0, 1 - Math.max(0, boom - 0.7) / 1.1); q.m.scale.setScalar(Math.max(0.001, s)); q.m.position.set(Math.cos(q.a) * q.r * k * 1.5, 1.4 + q.y * k * 1.3 + boom * 0.7, -0.4 + Math.sin(q.a) * q.r * k * 0.9); q.m.rotation.y = q.a + t * 0.4; }); }
        shake = Math.max(0, shake - dt * 1.6); const j = Stage.calm ? 0 : shake * shake * 0.35; camera.position.set((Math.random() - 0.5) * j, 5.2 + (Math.random() - 0.5) * j, 14.6);
        const heat = S.ph === 'run' ? Math.min(1, S.m / 10) : 0; bomb.rotation.z = Math.sin(t * 34) * 0.012 * heat; bomb.scale.setScalar(1 + (S.ph === 'hush' ? -0.03 : heat * 0.05 * (0.5 + 0.5 * Math.sin(t * 9))));
        for (const [q, s] of [[A, -1], [B, 1]]) { const look = S.ph === 'run' || S.ph === 'light' ? 'watch' : S.ph === 'hush' ? 'idle' : mood; q.p.pose(look, t + (s > 0 ? 1.3 : 0), dt); const back = S.ph === 'run' ? heat * 0.7 : boom < 1.6 ? 1.0 : 0; q.p.root.position.x += (q.x + s * back - q.p.root.position.x) * Math.min(1, dt * (boom < 0.4 ? 14 : 3)); q.p.root.rotation.z = heat ? Math.sin(t * 26 + s) * 0.018 * heat : 0; if (S.ph === 'run' && S.m > 6) { q.p.L.rotation.z = -1.9; q.p.R.rotation.z = 1.9; } }      // こわくなると、耳をふさぐ
        spark.tick(dt, 0.04); shard.tick(dt, 0.1); coins.tick(dt);
      },
    };
  }
  const gray = (c) => new THREE.MeshStandardMaterial({ color: Stage.lin(c), roughness: 1, envMapIntensity: 0.3 }), smoke1 = window.THREE && gray(0x6f6963), smoke2 = window.THREE && gray(0xd98a4a), sooty = window.THREE && new THREE.MeshStandardMaterial({ vertexColors: true, color: Stage.lin(0x55504c), roughness: 1, envMapIntensity: 0.15 });
  Games.fuse.S = S; Games.fuse.sim = Fuse.sim; Games.fuse.cut = cut;
})();
