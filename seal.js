'use strict';

/*
 * アザラシたたき。30秒の間に、9つの穴から出るアザラシを、ハンマーでたたく。
 *   アザラシ +1 / 金のアザラシ +3 / 迷いこんだペンギンは −2。だんだん速くなる。
 *   点数で配当が決まる（PRIZE）。腕前のゲームなので、還元率は決まっていない。
 */
(() => {
  const TIME = 30, PRIZE = [[40, 3], [32, 2], [25, 1.5], [18, 1], [10, 0.5]];
  const COL = [-3.5, 0, 3.5], ROW = [-2.7, 0, 2.7], AT = ROW.flatMap((z) => COL.map((x) => [x, z]));
  const S = { on: false, t: 0, next: 0, score: 0, list: AT.map(() => ({ kind: '', t: 0, up: 1, hit: 0, y: 0 })) };
  let A = null;
  const rate = (n) => (PRIZE.find((p) => n >= p[0]) || [0, 0])[1];

  const b = Booth.open('seal', {
    lead: '穴から出るアザラシを、30秒でたたけるだけたたく。金のアザラシは3点。ペンギンはたたかない。',
    w: 360, h: 330, bets: [10, 50, 100, 500], go: 'スタート', hello: 'ベットを決めて、スタート。', start,
    rules: ['出てきたアザラシを、押すとたたけます。アザラシ +1点、金のアザラシ +3点、ペンギン −2点。', 'パソコンのテンキー（1〜9）は、穴の並びと同じです。', '配当（ベットに対する倍率）：10点 ×0.5 ／ 18点 ×1 ／ 25点 ×1.5 ／ 32点 ×2 ／ 40点 ×3。', '時間がたつほど、出てくるのも、引っこむのも速くなります。'],
    build,
  });
  b.box.classList.add('play');

  function start() {
    if (b.busy || !b.stake()) return;
    Object.assign(S, { on: true, t: TIME, next: 0.5, score: 0 }); for (const h of S.list) h.kind = '';
    b.lock(true, 'たたけ'); b.say('はじまり'); Sfx.gate();
  }
  function finish() {
    S.on = false;
    const k = rate(S.score), got = b.pay(b.cost * k);
    b.lock(false);
    b.say(got ? `${S.score}点　×${k}　${Booth.num(got)}枚` : `${S.score}点　配当は10点から`, got > b.cost ? 'win' : got ? '' : 'lose');
    if (A && got > b.cost) A.coins.emit(14 + Math.round(k * 12), [0, 3, 2], { spread: [6, 0.5, 2], up: 9, out: 3, life: 2.4 });
    if (A && k >= 2) A.paper.emit(70, [0, 9, 0], { spread: [11, 1, 6], up: 0, out: 1, life: 4 });
  }
  function whack(i) {
    if (!S.on) return;
    const h = S.list[i], [x, z] = AT[i];
    A.swing(x, z);
    if (!h.kind || h.hit || h.y < 0.35) { Sfx.thud(0.3, 1.2); return; }
    h.hit = 0.001;
    const p = h.kind === 'gold' ? 3 : h.kind === 'peng' ? -2 : 1;
    S.score = Math.max(0, S.score + p);
    b.pop(p > 0 ? `+${p}` : `${p}`, x, 2.6, z, p < 0 ? 'bad' : p > 1 ? 'big' : '');
    if (p < 0) Sfx.lose(); else { Sfx.thud(0.8, 0.9); if (p > 1) Sfx.lamp(); else Sfx.tick(); }
    Haptics.buzz(p < 0 ? [20, 30, 20] : 16);
  }
  b.box.addEventListener('pointerdown', (e) => { if (!S.on || !A) return;
    const i = b.near(e, S.list.map((h, k) => (h.kind && !h.hit && h.y > 0.3 ? [AT[k][0], 1.5, AT[k][1]] : null)), 0.17); if (i >= 0) { whack(i); return; }        // 少しずれても、出ているアザラシに当たる
    const h = b.hit(e, A.pads); if (h) whack(h.object.userData.i);
  });
  b.box.addEventListener('pointermove', (e) => { if (!A || e.pointerType === 'touch') return; const h = b.hit(e, A.pads); if (h) A.aim(h.point.x, h.point.z); });
  for (let n = 1; n <= 9; n++) { const i = (2 - Math.floor((n - 1) / 3)) * 3 + ((n - 1) % 3); b.key('Numpad' + n, () => whack(i)); b.key('Digit' + n, () => whack(i)); }

  function head(gold) {
    const g = Stage.bin(), { ball, lathe } = Stage, C = gold ? 0xe0a93a : 0xaab3b8, L = gold ? 0xf6dc92 : 0xe8e8e2, K = 0x15100d;
    g.add(lathe([[0.001, 0], [0.95, 0], [1, 0.5], [0.96, 1.1], [0.86, 1.55], [0.001, 1.9]], 36), C);
    g.add(ball(0.86, 30, 22), C, 0, 1.72, 0.06, 0, 0, 0, [1, 0.92, 0.96]);
    for (const s of [-1, 1]) { g.add(ball(0.3), L, s * 0.23, 1.56, 0.8, 0, 0, 0, [1, 0.8, 0.75]); g.add(ball(0.12), K, s * 0.38, 1.92, 0.75); g.add(ball(0.035), 0xffffff, s * 0.35, 1.97, 0.855); for (let i = 0; i < 3; i++) g.add(ball(0.025, 8, 6), K, s * (0.2 + i * 0.09), 1.55 - (i % 2) * 0.08, 1.0 - i * 0.03); if (!gold) g.add(ball(0.1), 0x6f7a80, s * 0.55, 2.3, 0.2, 0, 0, 0, [1, 0.5, 1]); }
    g.add(ball(0.13), K, 0, 1.72, 1.0, 0, 0, 0, [1.2, 0.8, 0.8]);
    g.add(ball(0.72), L, 0, 0.75, 0.42, 0, 0, 0, [0.85, 1.1, 0.8]);
    return g.mesh(gold ? new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.25, envMapIntensity: 1.1 }) : Booth.vinyl());
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 34, w: 360, h: 330, cam: [0, 15.2, 17], at: [0, 1.75, -0.9], r: 12, room: [-13, -6, 24], sun: [-6, 16, 8] });
    const { slab, box, cyl, lin, mat, INK, TAU } = Stage, P = Stage.bin(), M = Stage.bin(), rnd = Stage.seeded(12);
    // 箱と、雪の台
    P.add(slab(13.4, 11, 1.6, 0.6, 0.2), 0xb83018, 0, -1.05, 0.1, Math.PI / 2); P.add(slab(12.8, 10.4, 5, 0.4, 0.1), 0x27476b, 0, -4, 0, Math.PI / 2);
    for (const s of [-1, 1]) { M.add(cyl(0.16, 10.4, 16), 0xc79a45, s * 6.35, 0.02, 0.1, Math.PI / 2); P.add(slab(0.5, 6.4, 0.5, 0.1, 0.05), 0x2b1a10, s * 5.6, 2.6, -5.1); }
    const snow = Stage.paint(1024, 800, (x, w, h) => {
      x.fillStyle = '#dbe7ea'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(150,185,200,.22)'; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 60, 5 + rnd() * 16, rnd() * 3, 0, TAU); x.fill(); }
      for (const [hx, hz] of AT) { const px = w / 2 + (hx / 12.2) * w, py = h / 2 + (hz / 9.6) * h; [['#a9c6d1', 118], ['#6ea0b4', 104], ['#123247', 92], ['#0a1f2e', 78]].forEach(([c, r]) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }); }
    });
    Stage.plane(12.2, 9.6, mat.print(snow, { roughness: 0.7 }), scene, 0, -0.22, 0, -Math.PI / 2);
    const I = Stage.bin();
    for (const [x, z] of AT) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + rnd() * 0.3; I.add(new THREE.DodecahedronGeometry(0.2 + rnd() * 0.16, 0), i % 3 ? 0xf2f8f8 : 0xbfe0e6, x + Math.cos(a) * 1.28, -0.14, z + Math.sin(a) * 1.28, rnd() * 3, rnd() * 3, 0); }
    for (let i = 0; i < 9; i++) I.add(new THREE.ConeGeometry(0.5 + rnd() * 0.5, 1.2 + rnd() * 2, 6), i % 2 ? 0xe2f1f3 : 0x9ccbd8, -5 + i * 1.25, 0.4, -4.5 + rnd() * 0.3, 0, rnd() * 3, 0);
    I.mesh(Booth.ice(), scene);
    P.mesh(mat.plastic(), scene); M.mesh(mat.metal(), scene);
    // 奥の看板と、点数の表示
    const mq = Booth.marquee(scene, 'seal', 9.4, 0, 6.6, -5.2, -0.18);
    const led = Stage.screen(1024, 200, (x, w, h, t, n) => { x.fillStyle = '#120a06'; x.fillRect(0, 0, w, h); x.font = `900 44px ${Stage.FONT}`; x.fillStyle = INK.gold; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('のこり', 50, h / 2); x.fillText('点', 900, h / 2); Stage.seg(x, String(t).padStart(2, ' '), 220, 46, 64, 108, '#ff6a3a', '#2c130b'); Stage.seg(x, String(n).padStart(2, ' '), 660, 46, 64, 108, '#7fe08a', '#10260f'); });
    P.add(box(0.01, 0.01, 0.01), 0);
    Stage.plane(9.4, 1.84, mat.lit(led.tex, 0.9), scene, 0, 3.95, -5.0, -0.18).receiveShadow = false;
    // 当たりの判定（見えない板）
    const pads = AT.map(([x, z], i) => { const m = new THREE.Mesh(cyl(1.5, 2.6, 14), new THREE.MeshBasicMaterial()); m.visible = false; m.position.set(x, 1.1, z); m.userData.i = i; scene.add(m); return m; });
    const mob = AT.map(([x, z]) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      const seal = head(false), gold = head(true), p = Figures.penguin({ body: 0x22304e, color: 0xc4391f }); p.root.scale.setScalar(0.84); g.add(seal, gold, p.root);
      return { g, seal, gold, peng: p.root, p };
    });
    // ハンマー
    const ham = new THREE.Group(), hb = Stage.bin(), hm = Stage.bin();
    hb.add(cyl(0.62, 1.5, 28), 0xc4391f, 0, 0, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) hb.add(cyl(0.68, 0.22, 28), 0xefe0bd, s * 0.72, 0, 0, 0, 0, Math.PI / 2); hb.add(cyl(0.13, 3.4, 14), 0x8a5a2e, 0, 0, 1.9, Math.PI / 2); hm.add(cyl(0.16, 0.3, 14), 0xc79a45, 0, 0, 0.72, Math.PI / 2);
    const hx = new THREE.Group(); hx.position.z = -3; hb.mesh(Booth.vinyl(), hx); hm.mesh(mat.metal(), hx); ham.add(hx); scene.add(ham);
    const H = { x: 3.5, z: 2.7, tx: 5, tz: 4, sw: 9 };
    const coins = Stage.medalShower(scene, 0.36, 60, -0.1, 26), paper = Stage.paperShower(scene, 0.3, 80, -0.1, 8);
    A = { pads, coins, paper, aim(x, z) { H.tx = x; H.tz = z; }, swing(x, z) { H.tx = H.x = x; H.tz = H.z = z; H.sw = 0; } };

    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        if (S.on) {
          const o = Math.ceil(S.t); S.t -= dt; S.next -= dt;
          if (Math.ceil(S.t) !== o && S.t < 5 && S.t > 0) Sfx.tick();
          const k = 1 - S.t / TIME;
          if (S.next <= 0 && S.t > 0.5) {
            const free = S.list.map((h, i) => (h.kind ? -1 : i)).filter((i) => i >= 0);
            if (free.length) { const h = S.list[free[Math.floor(Math.random() * free.length)]], r = Math.random(); Object.assign(h, { kind: r < 0.08 ? 'gold' : r < 0.23 ? 'peng' : 'seal', t: 0, up: (r < 0.08 ? 0.8 : 1.15) - k * 0.42, hit: 0 }); }
            S.next = (0.86 - k * 0.46) * (0.75 + Math.random() * 0.5);
          }
          if (S.t <= 0) finish();
        }
        S.list.forEach((h, i) => {
          const m = mob[i]; let y = 0;
          if (h.kind) {
            h.t += dt;
            if (h.hit) { h.hit += dt; y = Math.max(0, 0.8 - h.hit * 3.4); if (h.hit > 0.3) h.kind = ''; } else { const a = 0.13, e = h.t - a - h.up; y = h.t < a ? Stage.ease.out(h.t / a) : e > 0 ? 1 - e / 0.14 : 1; if (e > 0.14 || (!S.on && h.t > a)) h.kind = ''; }
          } else if (!S.on) { const w = Math.sin(t * 0.7 + i * 2.4); if (i % 4 === 0 && w > 0.4) y = Math.min(0.62, (w - 0.4) * 2.4); }      // 待っている間は、ときどき顔を出す
          h.y = y;
          const kind = h.kind || (S.on ? h.last : 'seal'); if (h.kind) h.last = h.kind;
          m.seal.visible = kind === 'seal'; m.gold.visible = kind === 'gold'; m.peng.visible = kind === 'peng'; m.g.visible = y > 0.01;
          m.g.position.y = -2.75 + y * 2.55; const q = h.hit ? 0.72 : 1; m.g.scale.set(2 - q, q, 2 - q); m.g.rotation.y = Math.sin(t * 1.3 + i) * 0.16;
          if (m.peng.visible) m.p.pose(h.hit ? 'lose' : 'idle', t, dt);
        });
        H.sw += dt; H.x += (H.tx - H.x) * Math.min(1, dt * 22); H.z += (H.tz - H.z) * Math.min(1, dt * 22);
        const s = H.sw < 0.07 ? H.sw / 0.07 : Math.max(0, 1 - (H.sw - 0.12) / 0.16);
        ham.position.set(H.x, 2.6, H.z + 3.2); ham.rotation.x = 0.75 - s * 1.05; ham.rotation.y = 0.12;
        led.set(S.on ? Math.max(0, Math.ceil(S.t)) : TIME, S.score);
        mq.mode = S.on ? (S.t < 5 ? 'fever' : 'chase') : 'idle'; mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.seal.auto = (p = 0.8) => { if (S.on) S.list.forEach((h, i) => { if (h.kind && h.kind !== 'peng' && !h.hit && h.t > 0.3 && h.y > 0.4 && Math.random() < p * 0.2) whack(i); }); return [S.score, S.t]; };   // 動作の確認用
})();
