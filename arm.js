'use strict';

/*
 * 腕ずもう（地下）。ボタンを続けて押して、相手の腕を倒す。
 * 相手が力をためた（「！」）ときに押すと、はね返される。息を吐いた（「ふう」）ときは、よくきく。5羽ぬいたら、強くなって2周目。
 */
const Arm = (() => {
  // back: 1秒に押し返す量 / tense: ためる長さ / calm: 次の動きまでの間
  const FOES = [
    { name: 'チビてつ', back: 0.17, tense: 0.85, calm: [1.7, 2.6], pt: 20 },
    { name: 'リーゼントのケン', back: 0.21, tense: 0.95, calm: [1.4, 2.3], pt: 30 },
    { name: 'モヒカンのガオ', back: 0.25, tense: 1.0, calm: [1.1, 2.0], pt: 40 },
    { name: '片目のギン', back: 0.285, tense: 1.1, calm: [0.9, 1.7], pt: 50 },
    { name: 'ボスのドン', back: 0.32, tense: 1.2, calm: [0.8, 1.5], pt: 70 },
  ];
  const TIME = 22, TELL = 0.36, BREATH = 0.85, GAIN = 0.045, MAX = 11;       // TELL: 「！」が出てから、はね返されるまでの猶予 / MAX: 1秒に数える回数
  const make = () => ({ n: 0, x: 0, t: 0, st: 'push', s: 1.6, over: false, taps: 0, cool: 0, pt: 0, slam: 0 });
  const foe = (r) => { const f = FOES[r.n % 5], lap = Math.floor(r.n / 5); return { ...f, back: f.back * (1 + lap * 0.28), pt: f.pt + lap * 20, lap }; };
  const next = (r) => { r.n++; Object.assign(r, { x: 0, t: 0, st: 'push', s: 1.5, slam: 0, cool: 0 }); };
  // 押した。'push' / 'big' / 'back'（はね返された） / ''
  function tap(r) {
    if (r.over || r.slam || r.cool > 0) return ''; r.cool = 1 / MAX;
    if (r.st === 'tense' && r.el > TELL) { r.x -= 0.15; r.cool = 0.32; return 'back'; }
    const big = r.st === 'breath'; r.x += GAIN * (big ? 1.6 : 1); return big ? 'big' : 'push';
  }
  // 時間を進める。'tense' / 'breath' / 'push': 相手の動きが変わった / 'win' / 'lose' / 'late'
  function tick(r, dt, rnd = Math.random) {
    if (r.over || r.slam) return ''; const f = foe(r); let ev = ''; r.t += dt; r.cool -= dt; r.s -= dt; r.el = (r.el || 0) + dt;
    r.x -= f.back * dt * (r.st === 'breath' ? 0.15 : r.st === 'tense' ? 0.35 : 1);
    if (r.s <= 0) { r.el = 0; if (r.st === 'push') { r.st = 'tense'; r.s = TELL + f.tense * (0.75 + rnd() * 0.5); } else if (r.st === 'tense') { r.st = 'breath'; r.s = BREATH; } else { r.st = 'push'; r.s = f.calm[0] + rnd() * (f.calm[1] - f.calm[0]); } ev = r.st; }
    r.x = Math.min(1, r.x);
    if (r.x >= 1) { r.slam = 1; const left = Math.max(0, TIME - r.t); r.got = f.pt + Math.round(left); r.pt += r.got; return 'win'; }
    if (r.x <= -1) { r.slam = -1; r.over = true; return 'lose'; } if (r.t >= TIME) { r.slam = -1; r.over = true; return 'late'; }
    return ev;
  }
  // rate: 1秒に押す回数 / react: 「！」に気づくまで（秒） / slip: 気づかない割合
  function sim(rate, react, slip, rnd = Math.random) {
    const r = make(); let next1 = 0, miss = false, seen = -1; const dt = 1 / 60;
    while (!r.over && r.n < 15) { const e = tick(r, dt, rnd); if (e === 'tense') { miss = rnd() < slip; seen = react * (0.75 + rnd() * 0.6); } if (e === 'win') { next(r); continue; } next1 -= dt; const hold = r.st === 'tense' && !miss && r.el > seen; if (!hold && next1 <= 0) { const q = tap(r); if (q === 'back') miss = false, seen = 0; next1 = (0.8 + rnd() * 0.4) / rate; } }
    return r.pt;
  }
  return { FOES, TIME, TELL, make, foe, next, tap, tick, sim };
})();

/* ───── 台 ───── */
(() => {
  let V = null, r = Arm.make(), wait = 0, mode = '', kick = 0, x = 0;
  const act = Booth.btn('primary bt-hold', '押す'), bar = Booth.mk('div', 'am-bar'), pin = Booth.mk('i'), time = Booth.mk('u'), face = Booth.mk('div', 'ar-sign am-sign'); bar.append(Booth.mk('b', '', '勝ち'), pin, Booth.mk('b', '', '負け'), time); bar.hidden = face.hidden = true;
  const a = Arcade.open('arm', {
    lead: '連打で、相手の腕を倒す。「！」が出たら止まる。「ふう」で一気に押す。',
    w: 400, h: 310, go: '組む', hello: 'ベットを決めて、手を組む。', swap: act, space: false, unit: '点', at: [0, 5, 0],
    table: [[30, 0.2], [60, 0.5], [110, 0.8], [150, 1], [210, 1.4], [290, 1.9], [390, 2.5], [520, 3.3], [680, 4.2], [880, 5]], house: [540, 380, 240, 140, 60],
    rules: ['「押す」か、画面のどこかを、続けて押します（スペースキーでも）。腕が左まで倒れたら、勝ちです。', '相手の頭に「！」が出たら、すぐに手を止めます。止めずに押すと、はね返されて、大きく戻されます。', '「ふう」と息を吐いたら、相手の力がぬけます。押すと、よくきいて、ほとんど押し返されません。', `1羽倒すと、相手ごとに ${Arm.FOES.map((f) => f.pt).join('・')}点。残った時間（最大${Arm.TIME}秒）が、1秒1点で足されます。`, `腕が右まで倒れるか、${Arm.TIME}秒たつと、負けで終わりです。5羽ぬくと、もっと強くなって、もう一度出てきます。`],
    begin() { reset(); }, ready() { reset(); }, live() { bar.hidden = false; V.foe(r.n); b.say(Arm.foe(r).name); }, build,
  }), b = a.b;
  b.hud.append(bar, face);
  function reset() { r = Arm.make(); wait = 0; mode = ''; x = 0; kick = 0; bar.hidden = face.hidden = true; if (V) V.foe(0); }
  const sign = (t, cls = '') => { face.hidden = !t; if (t) { face.textContent = t; face.className = 'ar-sign am-sign ' + cls; } };
  function push() {
    if (!a.live() || wait > 0) return; const q = Arm.tap(r); if (!q) return; r.taps++;
    if (q === 'back') { kick = -1; Sfx.wood(0.8, 0.45); Sfx.thud(0.6, 0.8); Haptics.buzz([40, 30, 80]); b.pop('はね返された', 0, 4.9, 1.5, 'bad'); }
    else { kick = 1; V.puff(q === 'big'); if (q === 'big') { Sfx.thud(0.4, 1.3); Haptics.buzz(14); } else Sfx.wood(0.16, 0.7 + (r.x + 1) * 0.35); }
  }
  b.hold(act, push, () => {}); b.box.addEventListener('pointerdown', push); a.keys('Space', push);
  function event(e) {
    if (e === 'tense') { sign('！', 'go'); Sfx.lamp(); b.say('ためている。止まる'); }
    else if (e === 'breath') { sign('ふう'); Sfx.slash(0.3); b.say('いまだ、押す'); V.sigh(); }
    else if (e === 'push') { sign(''); b.say(Arm.foe(r).name); }
    else if (e) { sign(''); mode = e; wait = e === 'win' ? 2.2 : 0.7; Thrill.on(2, 3000); b.say('ぐぐぐ……'); }                  // たおれる直前の、間
  }
  function after(dt) {
    const was = wait; wait -= dt; const at = (t) => was > t && wait <= t;
    if (mode === 'win') {
      if (at(1.55)) { Thrill.off(); Sfx.thud(1, 0.6); Sfx.wood(0.9, 0.5); Haptics.buzz([60, 30, 60]); V.slam(1); b.pop(`${Arm.foe(r).name} に勝ち`, 0, 6.3, 0, 'big'); a.set(r.pt); Sfx.crowd(); }
      if (at(0.35)) { Arm.next(r); x = 0; V.foe(r.n); const f = Arm.foe(r); b.say(f.lap && !(r.n % 5) ? `${f.name}　もう一周、強くなった` : `つぎは ${f.name}`); Sfx.gate(); }
      if (wait <= 0) mode = '';
    } else if (at(0)) { Thrill.off(); Sfx.thud(1, 0.5); Haptics.buzz([80, 40, 140]); V.slam(-1); a.finish(mode === 'late' ? '時間切れ。力つきた' : `${Arm.foe(r).name} に負けた`, 'lose', 1.3); mode = 'end'; bar.hidden = true; }
  }

  function build() {
    const { box, cyl, ball, lin } = Stage, { mat } = Craft, { scene, camera } = Craft.scene({ fov: 30, w: 400, h: 310, cam: [0, 5.9, 13.8], at: [0, 3.25, 0], r: 8, bg: 0x2a211c, sun: [-5, 13, 8], k: 1.15, hemi: 0.85 });
    Ura.room(scene, -5.5, -1, 10.5);
    const W = Stage.bin(), T = Stage.bin(); W.add(Stage.lathe([[0.001, -1.4], [1.75, -1.4], [2.05, 0.3], [1.95, 1.6], [0.001, 1.6]], 40), 0x8a5f3a); W.add(cyl(1.96, 0.14, 40), 0xa67c50, 0, 1.66, 0); W.mesh(mat('wood', { axis: 'y' }), scene); for (const [y, q] of [[1.36, 1.985], [0.2, 2.06], [-0.9, 1.86]]) T.add(new THREE.TorusGeometry(q, 0.07, 8, 48), 0x5a5650, 0, y, 0, Math.PI / 2); T.mesh(mat('tin'), scene);
    const pads = [-1, 1].map((s) => { const p = Stage.bin().add(Stage.slab(0.95, 0.12, 0.95, 0.12, 0.04), s < 0 ? 0x2f7f86 : 0xa83a26, 0, 0, 0).mesh(mat('cloth'), scene); p.position.set(s * 1.36, 1.8, 1.0); return p; });
    // 相手。1羽ずつ、出てくる
    const LOOK = [[{ body: 0x3a5a5a, belly: 0xe8dcc0 }, [['bandana', 0x2f5f86], 'jacket'], 1.85], [{ body: 0x2a3550 }, ['regent', 'jacket', 'bone'], 1.95], [{ body: 0x5a4a44 }, ['mohawk', 'jacket', 'scar'], 2.05], [{ body: 0x3a3f4e }, ['bandana', 'patch', 'jacket'], 2.1], [{ body: 0x2f2a36 }, ['suit', 'shades', 'chain'], 2.4]], made = [], foe = (i) => made[i] || (made[i] = (() => { const [o, w, s] = LOOK[i], p = Figures.penguin(o); Ura.dress(p, w); p.root.scale.setScalar(s); p.root.position.set(0, 4.75 - 2.2 * s, -2.7); p.root.visible = false; scene.add(p.root); p.c = o.body; return p; })()); LOOK.forEach((_, i) => foe(i));
    // 組んだ腕
    const arms = new THREE.Group(); arms.position.set(0, 1.75, 1.0); scene.add(arms);
    // ひじは台の上に置いたまま。にぎった手（arms）へ、毎回、ひれを向ける
    const mats = [0, 1, 2, 3].map(() => mat('paint', { size: 1.3 })), [mine, his, hm, hn] = mats, UP = new THREE.Vector3(0, 1, 0), H = new THREE.Vector3(), D = new THREE.Vector3(); mine.color.copy(lin(0x2f5478)); hm.color.copy(lin(0x2f5478));
    const limb = (m, x0, z0, cuff) => { const g = new THREE.Group(); g.position.set(x0, 1.86, z0); scene.add(g); Stage.bin().add(Stage.lathe([[0.001, -0.06], [0.24, -0.05], [0.4, 0.06], [0.45, 0.24], [0.42, 0.5], [0.33, 0.8], [0.22, 1], [0.001, 1.04]], 30), 0xffffff, 0, 0, 0, 0, 0, 0, [1, 1, 0.6]).mesh(m, g); Stage.bin().add(cyl(0.37, 0.12, 26), cuff, 0, 0.74, 0, 0, 0, 0, [1, 1, 0.62]).mesh(mat('cloth'), g); return g; }, L1 = limb(mine, 0.85, 1.7, 0xc4391f), L2 = limb(his, -0.85, 0.35, 0x2a2426);
    for (const [m, x0, z0, r0] of [[hm, -0.12, 0.2, 0.55], [hn, 0.12, -0.2, -0.55]]) Stage.bin().add(ball(1, 24, 18), 0xffffff, x0, 1.72, z0, 0, 0, r0, [0.5, 0.25, 0.24]).add(ball(1, 16, 12), 0xffffff, -x0 * 2, 1.9, z0 * 0.4, 0, 0, r0, [0.2, 0.13, 0.2]).mesh(m, arms);
    const reach = (g) => { D.subVectors(H, g.position); const l = D.length(); g.quaternion.setFromUnitVectors(UP, D.normalize()); g.scale.y = Math.max(0.5, l); };
    const dust = Craft.bits(scene, new THREE.DodecahedronGeometry(0.08, 0), new THREE.MeshStandardMaterial({ color: lin(0xd8c8a8), roughness: 1 }), 70, 10), air = Craft.bits(scene, new THREE.IcosahedronGeometry(0.16, 1), new THREE.MeshStandardMaterial({ color: lin(0xe8e4da), roughness: 1, transparent: true, opacity: 0.75 }), 24, -1.5), coins = Stage.medalShower(scene, 0.24, 50, 1.7, 24);
    let cur = foe(0), come = 1, lean = 0, hit = 0, red = 0;
    V = {
      foe(n) { const i = n % 5; if (cur !== foe(i)) cur.root.visible = false; cur = foe(i); cur.root.visible = true; come = Stage.calm ? 1 : 0; const c = lin(cur.c); his.color.copy(c); hn.color.copy(c); lean = 0; },
      puff(big) { dust.emit(big ? 5 : 2, arms.position.x - Math.sin(arms.rotation.z) * 1.9, 1.75 + Math.cos(arms.rotation.z) * 1.9, 1.1, big ? 3 : 1.6, big ? 4 : 2.2, 0, 0.5); }, sigh() { air.emit(9, 0, cur.root.position.y + 2.05 * cur.root.scale.y, cur.root.position.z + 1.5, 1.6, 1, 0, 0.9); },
      slam(s) { hit = 1; dust.emit(34, -s * 1.5, 1.9, 1.0, 4.5, 5, 0, 0.8); if (s > 0) coins.emit(18 + r.n * 5, [-1.4, 2.4, 1], { spread: [1, 0.2, 0.6], up: 7, out: 1.5, life: 1.8 }); },
    }; V.foe(0); come = 1;
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0); if (dt) { if (wait > 0) after(dt); else if (!r.over) { const e = Arm.tick(r, dt); if (e) event(e); if (!wait && r.x > 0.72 && !Thrill.level) Thrill.on(1, 2500); } }
        const play = a.ph === 'play' && a.wait <= 0, st = play && !wait ? r.st : ''; kick *= Math.exp(-dt0 * 12); hit = Math.max(0, hit - dt0 * 2.4);
        // 腕：たおれる直前は、台の少し上でふるえてから、一気に落ちる
        let to = r.slam && !(mode === 'win' && wait < 0.35) ? r.slam * ((mode === 'win' ? wait > 1.55 : wait > 0) ? 0.86 : 1) : r.x * 0.84; if (!play && a.ph !== 'end') to = 0; x += (to - x) * Math.min(1, dt0 * (Math.abs(to) === 1 ? 30 : 12)); arms.rotation.z = x * 1.36 + kick * 0.05 + (play && !hit ? Math.sin(t * 38) * (wait > 0 && Math.abs(to) < 1 ? 0.03 : 0.009) : 0);
        H.set(-Math.sin(arms.rotation.z) * 1.62, 1.75 + Math.cos(arms.rotation.z) * 1.62 + 0.1, 1.0); reach(L1); reach(L2);
        pin.style.left = `${50 - x * 43}%`; time.style.width = `${Math.max(0, 1 - r.t / Arm.TIME) * 100}%`;
        come = Math.min(1, come + dt0 * 2.6); const c = cur, ez = Stage.ease.out(come), won = r.slam > 0 && !(wait > 1.55), lost = r.slam < 0 && !wait; lean += ((st === 'tense' ? 1 : 0) - lean) * Math.min(1, dt0 * 16); red += ((st === 'breath' ? 1 : 0) - red) * Math.min(1, dt0 * 8);
        c.pose(won ? 'lose' : (lost || mode === 'end') && r.slam < 0 ? 'win' : 'idle', t, dt0);
        if (!won && !(r.slam < 0 && !(wait > 0))) { c.tilt.rotation.x = 0.16 + lean * 0.2 - red * 0.16; c.head.rotation.x = 0.1 + lean * 0.26 - red * 0.42; c.head.rotation.y = Math.sin(t * (st === 'tense' ? 60 : 1.2)) * (st === 'tense' ? 0.035 : 0.05); c.R.rotation.x = -1.1; c.L.rotation.x = -0.75; c.L.rotation.z = -0.5; }
        c.root.position.z = -2.7 - (1 - ez) * 3; c.root.rotation.z = -x * 0.14; c.root.position.x = -x * 0.3; c.root.scale.y = c.root.scale.x * (1 + lean * 0.05 - red * 0.04);
        const j = Stage.calm ? 0 : hit * hit * 0.22; camera.position.set((Math.random() - 0.5) * j, 5.9 + (Math.random() - 0.5) * j, 13.8); pads.forEach((p, i) => { p.position.y = 1.8 - (hit > 0.5 && (i ? x < 0 : x > 0) ? 0.05 : 0); }); dust.tick(dt0, 1.76); air.tick(dt0); coins.tick(dt0);
      },
    };
  }
  Games.arm.a = a; Games.arm.run = () => r; Games.arm.push = push; Games.arm.sim = Arm.sim;
})();
