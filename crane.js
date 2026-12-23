'use strict';

/*
 * 氷上クレーン。ボタンを押している間だけ、アームが右へ・奥へ動く。はなすと、おりて、つかむ。
 *   景品には倍率の札がある。真上でつかめたときに、落とさず運べる確率は 0.92 ÷ 倍率。ずれるほど下がる。
 *   したがって、ねらいが完璧なら還元率は92%。
 */
(() => {
  const KIND = [['sardine', 1.5, 22], ['shell', 2, 20], ['crab', 2, 18], ['seal', 3, 14], ['snowman', 3, 10], ['otter', 5, 8], ['polar', 5, 5], ['whale', 10, 2.4], ['mammoth', 20, 0.6]];
  const NAME = { sardine: 'イワシ', shell: 'ホラガイ', crab: 'カニ', seal: 'アザラシ', snowman: '雪だるま', otter: 'ラッコ', polar: 'シロクマ', whale: 'クジラ', mammoth: 'マンモス' };
  const HOME = [-4.3, 2.7], X1 = 4.4, Z0 = -2.9, KEEP = 0.92, TOP = 7.6;
  const SPOT = [[-1.6, 2.3], [0.7, 2.5], [3.1, 2.2], [-3.4, -0.3], [-0.9, 0.0], [1.7, -0.1], [3.9, -0.4], [-2.4, -2.5], [0.4, -2.6], [3.0, -2.7]];
  const S = { ph: 'idle', x: HOME[0], z: HOME[1], y: TOP, open: 1, t: 0, go: false, take: null, slip: 0, stock: SPOT.map(() => null), tr: 0 };
  let A = null;
  const pick = () => { let r = Math.random() * KIND.reduce((a, k) => a + k[2], 0); for (const k of KIND) { r -= k[2]; if (r < 0) return k; } return KIND[0]; };
  const grip = (d) => (d < 0.3 ? 1 : d > 1.15 ? 0 : 1 - (d - 0.3) / 0.85);          // ずれと、つかむ力

  const right = Booth.btn('primary bt-hold', '右へ'), deep = Booth.btn('primary bt-hold', '奥へ');
  const b = Booth.open('crane', {
    lead: 'ボタンを押している間だけ、アームが動く。右、奥の順に合わせて、はなすとつかみに行く。',
    w: 360, h: 350, bets: [10, 50, 100, 500], go: '入れる', hello: 'ベットを決めて、入れる。', start, keys: [right, deep], release,
    rules: ['「右へ」を押している間、アームが右に動き、はなすと止まります。つぎに「奥へ」。はなすと、おりてつかみます。', 'キーボードは、→キーと↑キーを押したままにします。', '札の数字が、ベットに対する倍率です。景品を出口まで運べたら、その枚数がもらえます。', '床の輪が、アームの真下です。景品の真上でつかんだとき、落とさず運べる確率は 0.92 ÷ 倍率（×2なら46%、×10なら約9%）。ずれるほど下がります。', 'ねらいが完璧なとき、還元率は92%です。とれた景品の場所には、つぎの景品が入ります。'],
    build,
  });
  const buttons = () => { right.disabled = S.ph !== 'x'; deep.disabled = S.ph !== 'z'; right.classList.toggle('on', S.ph === 'x'); deep.classList.toggle('on', S.ph === 'z'); };
  buttons();
  function start() {
    if (b.busy || !b.stake()) return;
    Object.assign(S, { ph: 'x', go: false, x: HOME[0], z: HOME[1], y: TOP, open: 1 });
    b.lock(true, '操作中'); buttons(); b.say('「右へ」を押している間、動く'); Sfx.lever();
  }
  function down(ph) { if (S.ph === ph && !S.go) { S.go = true; Sfx.tick(); } }
  function release() {
    if (!S.go) return;
    S.go = false;
    if (S.ph === 'x') { S.ph = 'z'; b.say('つぎは「奥へ」'); } else if (S.ph === 'z') { S.ph = 'down'; S.t = 0; aim(); b.say('おりる'); }
    Sfx.reelStop(0); buttons();
  }
  b.hold(right, () => down('x'), () => { if (S.ph === 'x') release(); }); b.hold(deep, () => down('z'), () => { if (S.ph === 'z') release(); });
  b.key('ArrowRight', () => down('x'), () => { if (S.ph === 'x') release(); }); b.key('ArrowUp', () => down('z'), () => { if (S.ph === 'z') release(); });

  // つかめるかどうかは、おりる時に決まる
  function aim() {
    let best = null, bd = 9;
    S.stock.forEach((p, i) => { const d = Math.hypot(p.x - S.x, p.z - S.z); if (d < bd) { bd = d; best = i; } });
    const g = grip(bd); S.take = g > 0 ? best : null;
    S.ok = g > 0 && Math.random() < (KEEP / S.stock[best].mult) * g;
    S.slip = S.ok ? 0 : 0.25 + Math.random() * 0.65; S.g = g;                          // 途中で落とす高さ（0〜1）
  }
  function end(p) {
    S.ph = 'home'; S.open = 1;
    if (p) {
      const got = b.pay(b.cost * p.mult);
      b.say(`${NAME[p.id]}　×${p.mult}　${Booth.num(got)}枚`, 'win');
      A.coins.emit(10 + Math.min(44, p.mult * 5), [HOME[0], 1.5, HOME[1] + 1.8], { spread: [1.6, 0.2, 0.6], up: 8, out: 3, dir: [1.5, 0, 1], life: 2.6 });
      if (p.mult >= 5) A.paper.emit(80, [0, 9, 1], { spread: [10, 1, 6], up: 0, out: 1, life: 4 });
      if (!A.sim) A.refill(p.i);
    } else { b.pay(0); b.say(S.take === null ? '空ぶり' : `${NAME[S.stock[S.take].id]}を落とした`, 'lose'); }
    S.take = null; b.lock(false); buttons();
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 32, w: 360, h: 350, cam: [0, 9.2, 25.5], at: [0, 4.6, 0], r: 12, room: [-12, -7, 26], sun: [-5, 17, 12], k: 1.2, hemi: 0.55 });
    const { slab, box, cyl, ball, lin, mat, TAU } = Stage, P = Stage.bin(), M = Stage.bin(), I = Stage.bin(), rnd = Stage.seeded(31);
    // 箱
    P.add(slab(12.6, 9, 5.2, 0.4, 0.15), 0x1f5c58, 0, -3.0, 0, Math.PI / 2); P.add(slab(12.7, 9.1, 0.5, 0.4, 0.12), 0xefe0bd, 0, -0.36, 0, Math.PI / 2);
    for (const s of [-1, 1]) for (const z of [-4.2, 4.2]) P.add(slab(0.42, 9.4, 0.42, 0.1, 0.05), 0xb83018, s * 5.95, 4.4, z);
    P.add(slab(12.6, 9, 0.7, 0.4, 0.12), 0xb83018, 0, 9.3, 0, Math.PI / 2);
    for (const z of [-3.9, 3.9]) M.add(box(11.6, 0.22, 0.3), 0xc2bfb8, 0, 8.75, z);
    const back = Stage.paint(900, 700, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16405c'); g.addColorStop(1, '#7fb4c2'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (const [c, y0, a] of [['#5b8ea3', 0.62, 210], ['#a9cbd4', 0.8, 150]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let p = 0; p <= w + 100; p += 100) x.lineTo(p, h * y0 - rnd() * a); x.lineTo(w + 100, h); x.fill(); } for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.arc(rnd() * w, rnd() * h * 0.8, 1.5 + rnd() * 3.5, 0, TAU); x.fill(); } });
    Stage.plane(11.6, 9, mat.lit(back, 0.35), scene, 0, 4.4, -4.25);
    // 雪の床と、出口
    I.add(slab(11.6, 8.4, 0.3, 0.2, 0.05), 0xe9f3f4, 0, -0.12, 0, Math.PI / 2);
    for (let i = 0; i < 46; i++) { const x = (rnd() - 0.5) * 11, z = (rnd() - 0.5) * 7.8; if (x < -3 && z > 1.2) continue; I.add(ball(0.5 + rnd() * 0.7, 14, 8), i % 3 ? 0xf4fafa : 0xcfe6ea, x, -0.12, z, 0, 0, 0, [1.4, 0.28, 1]); }
    I.mesh(Booth.ice({ roughness: 0.5, emissiveIntensity: 0.05 }), scene);
    P.add(box(2.5, 0.02, 2.4), 0x0c0806, HOME[0], 0.06, HOME[1]); for (const s of [-1, 1]) { P.add(box(0.12, 1.1, 2.5), 0xe8a92b, HOME[0] + s * 1.28, 0.5, HOME[1]); P.add(box(2.6, 1.1, 0.12), 0xe8a92b, HOME[0], 0.5, HOME[1] + s * 1.22); }
    P.add(slab(2.8, 1.5, 0.2, 0.15, 0.05), 0x2b1a10, HOME[0], -1.9, 4.55); P.mesh(mat.plastic(), scene); M.mesh(mat.metal(), scene);
    const pane = new THREE.Mesh(box(11.6, 8.8, 0.05), mat.glass({ opacity: 0.07 })); pane.position.set(0, 4.4, 4.3); scene.add(pane);
    Stage.plane(6.4, 1.85, mat.lit(Stage.paint(720, 208, (c) => { c.scale(2, 2); Decor.signs.crane(c, 360, 104); }), 0.4), scene, 1.9, -1.9, 4.56);
    const mq = Booth.marquee(scene, 'crane', 8.4, 0, 11.1, 4);
    Stage.lamp(scene, 0xfff0d0, 0.7, 14, 0, 8, 2);
    // 景品と、倍率の札
    const tags = {}, tag = (n) => tags[n] || (tags[n] = Stage.paint(200, 110, (x, w, h) => { x.fillStyle = '#2b1a10'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, h, 16) : x.rect(0, 0, w, h); x.fill(); x.fillStyle = n >= 10 ? '#ffd46a' : n >= 5 ? '#f3b08a' : '#f4ead0'; x.fillRect(9, 9, w - 18, h - 18); x.font = `900 ${n === 1.5 ? 58 : 66}px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#8f2415'; x.fillText('×' + n, w / 2, h / 2 + 4); }));
    const models = {};
    function refill(i, k = pick()) {
      const old = S.stock[i]; if (old) scene.remove(old.g);
      const g = new THREE.Group(), f = (models[k[0]] || (models[k[0]] = Figures.make(k[0]).root)).clone(), tg = Stage.plane(0.98, 0.54, new THREE.MeshBasicMaterial({ map: tag(k[1]), toneMapped: false }), g, 0, 2.15, 0.2);
      f.scale.setScalar(0.62); tg.receiveShadow = false; g.add(f); scene.add(g);
      const [x, z] = SPOT[i], p = { i, id: k[0], mult: k[1], g, f, tg, x: x + (Math.random() - 0.5) * 0.5, z: z + (Math.random() - 0.5) * 0.4, y: 3, vy: 0, ry: (Math.random() - 0.5) * 1.2 };
      S.stock[i] = p; return p;
    }
    SPOT.forEach((_, i) => refill(i)); for (const p of S.stock) p.y = 0;
    // アーム
    const rail = new THREE.Mesh(box(0.4, 0.26, 8), new THREE.MeshStandardMaterial({ color: lin(0xd8d3c8), metalness: 0.8, roughness: 0.3 })), arm = new THREE.Group(), cable = new THREE.Mesh(cyl(0.06, 1, 8), new THREE.MeshStandardMaterial({ color: lin(0x2b2620) }));
    scene.add(rail, arm, cable);
    const ab = Stage.bin(); ab.add(cyl(0.72, 0.5, 28, 0.6), 0xe8a92b, 0, 0.5, 0); ab.add(ball(0.55), 0xc4391f, 0, 0.72, 0, 0, 0, 0, [1, 0.7, 1]); ab.add(cyl(0.3, 0.4, 18), 0x2b1a10, 0, 0.18, 0); ab.mesh(Booth.vinyl(), arm);
    const claws = [0, 1, 2].map((i) => { const g = new THREE.Group(), c = Stage.bin(); c.add(Stage.tube([[0, 0, 0], [0.62, -0.35, 0], [0.86, -1.0, 0], [0.42, -1.62, 0]], 0.09, 20, 8), 0xdad6cc); c.add(ball(0.13, 12, 8), 0xc4391f, 0.42, -1.62, 0); c.mesh(mat.metal(), g); const h = new THREE.Group(); h.rotation.y = (i / 3) * TAU + Math.PI / 2; h.add(g); g.position.set(0.18, 0.2, 0); arm.add(h); return g; });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 32), new THREE.MeshBasicMaterial({ color: lin(0xffb03a), transparent: true, opacity: 0.85, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; scene.add(ring);
    const coins = Stage.medalShower(scene, 0.32, 60, -5, 26), paper = Stage.paperShower(scene, 0.3, 90, 0, 8);
    A = { coins, paper, refill };
    const hold = () => (S.take === null ? null : S.stock[S.take]);

    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        S.t += dt;
        const cl = (v) => Math.min(1, v), p = hold();
        if (S.go) { S.tr += dt; if (S.tr > 0.09) { S.tr = 0; Sfx.ball(); } if (S.ph === 'x') { S.x += 3.0 * dt; if (S.x >= X1) { S.x = X1; release(); } } else if (S.ph === 'z') { S.z -= 2.6 * dt; if (S.z <= Z0) { S.z = Z0; release(); } } }
        if (S.ph === 'down') { S.y = TOP - (TOP - 1.72) * Stage.ease.inOut(cl(S.t / 1.5)); if (S.t > 1.5) { S.ph = 'grab'; S.t = 0; Sfx.thud(0.4, 1.1); } }
        else if (S.ph === 'grab') { S.open = 1 - cl(S.t / 0.45); if (S.t > 0.75) { S.ph = 'up'; S.t = 0; S.held = !!p; Sfx.clunk(0.4); } }
        else if (S.ph === 'up') { const k = cl(S.t / 1.9); S.y = 1.72 + (TOP - 1.72) * k; if (p && S.held) { p.y = S.y - 1.72; p.x += (S.x - p.x) * dt * 4; p.z += (S.z - p.z) * dt * 4; if (!S.ok && k > S.slip * (0.35 + S.g * 0.65)) { S.held = false; p.vy = 0; Sfx.tick(); } } if (k >= 1) { S.ph = 'back'; S.t = 0; S.fx = S.x; S.fz = S.z; } }
        else if (S.ph === 'back') { const k = Stage.ease.inOut(cl(S.t / 1.7)); S.x = S.fx + (HOME[0] - S.fx) * k; S.z = S.fz + (HOME[1] - S.fz) * k; if (p && S.held) { p.x = S.x; p.z = S.z; p.y = S.y - 1.72; } if (S.t > 1.8) { if (p && S.held) { S.ph = 'drop'; S.t = 0; p.vy = 0; Sfx.lever(); } else end(null); } }
        else if (S.ph === 'drop') { S.open = cl(S.t / 0.3); if (S.t > 0.15) { p.vy -= 24 * dt; p.y += p.vy * dt; } if (p.y < -2.4) { Sfx.thud(0.6, 0.9); end(p); } }
        else if (S.ph === 'home') { S.open += (1 - S.open) * dt * 4; }
        for (const q of S.stock) {
          const mine = q === p && (S.ph === 'drop' || (S.held && (S.ph === 'up' || S.ph === 'back')));
          if (!mine && q.y > 0) { q.vy -= 22 * dt; q.y += q.vy * dt; if (q.y <= 0) { q.y = 0; if (q.vy < -5) { q.vy *= -0.3; q.y = 0.01; Sfx.thud(0.3, 1.2); } } }
          q.g.position.set(q.x, q.y + 0.05, q.z); q.f.rotation.y = q.ry; q.f.rotation.z = mine ? Math.sin(t * 5) * 0.12 : 0; q.tg.visible = !mine; q.tg.rotation.x = -0.24;
        }
        const sway = S.go || S.ph === 'back' ? Math.sin(t * 7) * 0.05 : Math.sin(t * 2) * 0.012;
        rail.position.set(S.x, 8.5, 0); arm.position.set(S.x, S.y, S.z); arm.rotation.z = sway; cable.scale.y = Math.max(0.1, 8.4 - S.y - 0.9); cable.position.set(S.x, (8.4 + S.y + 0.9) / 2, S.z);
        for (const c of claws) c.rotation.z = 0.12 + S.open * 0.5 - 0.1;
        ring.visible = b.busy && S.ph !== 'home' && S.ph !== 'drop'; ring.position.set(S.x, 0.12, S.z);
        mq.mode = b.busy ? 'chase' : 'idle'; mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.crane.sim = (n = 200000) => { let w = 0; for (let i = 0; i < n; i++) { const m = pick()[1]; if (Math.random() < KEEP / m) w += m; } return w / n; };
  Games.crane.state = S; Games.crane.down = down; Games.crane.up = release;
})();
