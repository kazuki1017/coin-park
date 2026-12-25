'use strict';

/*
 * だるまさんがころんだ（縁日）。押しているあいだ歩き、はなすと止まる。
 * 鬼が「……だ！」でふりむいたとき、動いていたら見つかる。木までたどり着いて鬼にさわると、つぎの回へ。
 */
const Korobu = (() => {
  const LIFE = 3, SEC = 60, GOAL = 24, TOUCH = 20, V = 3.4, WORD = [...'だるまさんがころんだ'], GRACE = 0.2;      // GRACE: ふりむき始めてから、見つかるまで
  // 1回の言い方。at: それぞれの字を言う時刻 / end: ふりむく時刻
  function chant(n, rnd = Math.random) {
    const base = Math.max(0.1, 0.28 - n * 0.012), kind = rnd(), at = []; let t = 0.12;
    WORD.forEach((_, i) => { at.push(t); let g = base * (0.85 + rnd() * 0.3); if (kind < 0.3 && i < 5) g *= 1.7; if (kind < 0.3 && i >= 5) g *= 0.36; if (kind > 0.72 && i === 7) g *= 3.4; if (kind > 0.3 && kind < 0.5) g *= 0.6; if (n > 1 && kind > 0.5 && kind < 0.64 && i > 4) g *= 0.16; if (i === 8) g *= 1.1; t += g; }); return { at, end: at[9] + 0.04, look: 0.8 + rnd() * 0.9 };
  }
  function make(rnd = Math.random) { return { rnd, x: 0, v: 0, m: 0, n: 0, pt: 0, life: LIFE, left: SEC, ph: 'back', t: 0, c: chant(0, rnd), i: 0, best: 0, touch: 0, ev: [], over: '' }; }
  function tick(r, dt, go) {
    if (r.over) return; r.left -= dt; r.t += dt; const want = go && r.ph !== 'caught' && r.ph !== 'touch' ? V : 0; r.v += (want - r.v) * Math.min(1, dt * (want ? 9 : 17)); if (r.v < 0.06) r.v = 0; r.x += r.v * dt; const b = Math.max(r.best, r.x); if (Math.floor(b) > Math.floor(r.best) && r.x < GOAL) { r.pt += Math.floor(b) - Math.floor(r.best); r.ev.push(['m']); } r.best = b;
    if (r.ph === 'back') { while (r.i < WORD.length && r.t >= r.c.at[r.i]) r.ev.push(['say', r.i++]); if (r.t >= r.c.end) { r.ph = 'look'; r.t = 0; r.ev.push(['look', r.v > 0.25]); } }
    else if (r.ph === 'look') { if (r.t > GRACE && r.v > 0.55) { r.life--; r.ph = 'caught'; r.t = 0; r.ev.push(['caught']); } else if (r.t > r.c.look) again(r); }
    else if (r.ph === 'caught') { if (r.t > 1.25) { if (r.life < 1) { r.over = 'life'; return; } r.x = Math.max(0, r.x - 4); again(r); } }
    else if (r.ph === 'touch') { if (r.t > 1.5) { r.x = 0; r.best = 0; r.v = 0; again(r); r.ev.push(['new']); } }
    if (r.x >= GOAL && r.ph !== 'touch' && r.ph !== 'caught') { r.x = GOAL; r.touch++; r.pt += TOUCH; r.ph = 'touch'; r.t = 0; r.ev.push(['touch']); }
    if (r.left <= 0 && !r.over && r.ph !== 'touch') r.over = 'time';
  }
  function again(r) { r.n++; r.ph = 'back'; r.t = 0; r.i = 0; r.c = chant(r.n, r.rnd); r.ev.push(['back']); }
  // react: ふりむいてから、手をはなすまで（秒） / stop: 何文字目で、先に止まるか
  function sim(react, stop, rnd = Math.random) { const r = make(rnd), dt = 1 / 60, g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283); let t = 0, lag = react, s = stop, seen = -1; while (!r.over && t < 70) { t += dt; const p = r.ph; if (r.ph !== 'back') seen = -1; else if (seen < 0 && r.i >= s) seen = r.t; let go = r.ph === 'back' && r.t > 0.25 && (seen < 0 || r.t < seen + lag || s > 10); if (r.ph === 'look' && r.t < lag && s > 10) go = true; tick(r, dt, go); if (r.ph === 'back' && p !== 'back') { lag = Math.max(0.05, react + g() * 0.06); s = stop + Math.round(g() * 0.8); } r.ev.length = 0; } return r.pt; }
  return { LIFE, SEC, GOAL, TOUCH, V, WORD, GRACE, chant, make, tick, sim };
})();

(() => {
  let V = null, R = null, go = false;
  const walk = Booth.btn('primary bt-hold', '歩く'), a = Arcade.open('korobu', {
    lead: '押すと歩く。ふりむく前に手をはなす。', w: 400, h: 310, go: 'あそぶ', swap: walk, space: false, unit: '点', at: [0, 4, 0],
    table: [[20, 0.2], [50, 0.5], [80, 0.9], [105, 1.4], [135, 2.2], [165, 4], [200, 8]], house: [174, 128, 86, 52, 24],
    rules: ['「歩く」か絵を押しているあいだ、前へ歩きます。はなすと止まります（スペースキーでも）。', '鬼がふりむいたときに動いていると、見つかって少し戻されます。3回で終わり。', '1m進むごとに1点。鬼にさわると20点もらって、つぎの回へ進みます。', '言いかたは毎回ちがいます。きゅうに早口になることも。60秒までです。'],
    begin() { reset(); }, ready() { reset(); }, release() { go = false; }, build,
  }), b = a.b;
  function reset() { R = Korobu.make(); go = false; if (V) V.fresh(); }
  const down = () => { if (a.live()) go = true; }, up = () => { go = false; };
  b.hold(walk, down, up); b.box.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) down(); }); for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, up); a.keys('Space', down, up); a.keys('ArrowUp', down, up);
  function events() {
    for (const [k, v] of R.ev.splice(0)) {
      if (k === 'say') { V.say(Korobu.WORD.slice(0, v + 1).join('')); Sfx.chirp(v > 8 ? 760 : 470 + (v % 3) * 40); if (v === 6) Thrill.on(1, 900); }
      else if (k === 'm') a.set(R.pt);
      else if (k === 'look') { Sfx.ka(1); V.look(v); if (v) V.wobble(); }
      else if (k === 'back') V.back();
      else if (k === 'caught') { Thrill.off(); V.lives(R.life); V.caught(); b.pop('みーつけた！', 0, 4.4, -2, 'bad'); Sfx.wood(0.9, 0.42); Sfx.thud(0.6, 0.8); Haptics.buzz([50, 30, 90]); go = false; if (R.life > 0) b.say(`あと${R.life}回`, 'lose'); }
      else if (k === 'touch') { Thrill.off(); a.set(R.pt); V.touch(); b.pop('タッチ！　+20', 0, 4.2, -2, 'big'); b.say('さわった！　つぎの回', 'win'); Sfx.gold(); Sfx.don(1); Haptics.buzz([30, 30, 60]); go = false; }
      else if (k === 'new') V.back();
    }
    if (R.over && a.ph === 'play') { V.say(''); a.finish(R.over === 'time' ? 'じかん！' : '3回見つかった', 'lose', 1.1); }
  }

  function build() {
    const { box, cyl } = Stage, { mat, wash, brush, tooth, seeded } = Craft, { scene, camera } = Matsuri.scene({ fov: 40, cam: [0, 3.5, 9.6], at: [0, 1.6, -6], r: 15, sun: [-9, 13, 6] }); scene.fog = new THREE.Fog(Stage.lin(0xb98a7c), 24, 60);
    Matsuri.back(scene, 86, 36, 10.0, -36, (x, w, h, q) => { Matsuri.dusk(x, w, h, q, 0.76); Matsuri.town(x, w, h, q, 0.73); wash(x, 0, h * 0.75, w, h * 0.25, ['#97785f', '#a18268', '#8a6c55'], q, 40); }, 12);
    const gt = Stage.paint(1024, 1024, (x, w, h) => { const q = seeded(8); wash(x, 0, 0, w, h, ['#b08e6e', '#bb9979', '#a38263'], q, 60); for (let i = 0; i < 800; i++) { x.fillStyle = ['#8c7056', '#cdb08e', '#7a8a5a'][i % 3]; x.beginPath(); x.ellipse(q() * w, q() * h, 2 + q() * 5, 1.4 + q() * 2, q() * 3, 0, 7); x.fill(); } for (let i = 0; i < 26; i++) { const u = q() * w, v = q() * h; brush(x, u, v, u + 60, v + 6, 7, 'rgba(120,92,68,.4)', q, 0.7); } tooth(x, w, h, q); }); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(7, 7); const road = Stage.plane(90, 90, new THREE.MeshStandardMaterial({ map: gt, roughness: 1, envMapIntensity: 0.2 }), scene, 0, 0, -14, -Math.PI / 2);
    // 進むと、鬼と木のほうが近づいてくる。world をずらす
    const world = new THREE.Group(); scene.add(world); const FAR = -Korobu.GOAL - 0.4, T = Stage.bin(), G = Stage.bin(), q = seeded(4); T.add(cyl(0.95, 9, 16, 1.4), 0x6b4a34, 0, 4.5, FAR - 1.4); for (let i = 0; i < 5; i++) T.add(cyl(0.2, 3.4, 8, 0.36), 0x6b4a34, Math.cos(i * 1.3) * 1.4, 6.6 + i * 0.4, FAR - 1.4, 0, 0, Math.cos(i * 1.3) * -0.9); T.mesh(mat('wood', { axis: 'y' }), world);
    for (let i = 0; i < 20; i++) G.add(new THREE.DodecahedronGeometry(1.5 + q() * 1.3, 1), [0x4a6a44, 0x57794e, 0x3f5c3a, 0x5f7f50][i % 4], (q() - 0.5) * 9, 7.6 + q() * 3.6, FAR - 1.6 + (q() - 0.5) * 3.4); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const z = 1 - i * 5; G.add(new THREE.DodecahedronGeometry(1 + q() * 0.7, 1), [0x4a6a44, 0x5f7f50][i % 2], s * (6.6 + q() * 2.4), 0.5, z); G.add(new THREE.DodecahedronGeometry(0.7 + q() * 0.5, 1), 0x3f5c3a, s * (7.9 + q()), 0.4, z + 1.4); } G.mesh(mat('paint'), world);
    Stage.bin().add(new THREE.TorusGeometry(1.24, 0.15, 10, 36), 0xd9c48c, 0, 3.7, FAR - 1.4, Math.PI / 2).mesh(mat('cloth'), world); const lane = Stage.bin(); for (let m = 0; m <= 20; m += 5) lane.add(box(7.4, 0.02, 0.1), 0xf0e6d0, 0, 0.015, -m - 0.4); lane.mesh(mat('cloth'), world).castShadow = false; for (const s of [-1, 1]) { Matsuri.string(world, [s * 4.9, 4.1, 2], [s * 4.9, 4.1, FAR + 1], 16, 0.26, 0.3); const pl = Stage.bin(); for (let i = 0; i < 4; i++) pl.add(cyl(0.07, 4.2, 8), 0x7d5a36, s * 4.9, 2.1, 2 - i * 8.2); pl.mesh(mat('wood', { axis: 'y' }), world); }
    const oni = Matsuri.pen(world, { body: 0x3a2f4e, color: 0xc4391f }, 1.05, 0, 0, FAR, Math.PI), me = Matsuri.pen(scene, { body: 0x22304e, color: 0xe0a93a }, 0.8, 0, 0, 2.6, Math.PI), pals = [[-2.4, 0x5a4a44, 3], [2.5, 0x2f5f5a, 1.4]].map(([x, c, z], i) => ({ p: Matsuri.pen(world, { body: c, band: !!i }, 0.72, x, 0, 0, Math.PI), m: z, z0: z, x, out: 0, v: 0, i }));
    const mark = Stage.plane(1.1, 1.1, new THREE.MeshBasicMaterial({ map: Stage.paint(160, 160, (x) => { x.clearRect(0, 0, 160, 160); const r = seeded(2); Craft.kanban(x, '！', 80, 84, 140, '#d8361a', '#fbf1d8', r); }), transparent: true, depthTest: false }), world, 0, 4.2, FAR + 0.4); mark.receiveShadow = false; mark.visible = false; const dust = Craft.bits(scene, new THREE.DodecahedronGeometry(0.07, 0), new THREE.MeshStandardMaterial({ color: Stage.lin(0xcdb08e), roughness: 1 }), 50, 5);
    const say = Booth.mk('div', 'mt-say chant'), hearts = Booth.mk('div', 'mt-life'), clock = Booth.mk('div', 'mt-sec'); say.hidden = true; b.hud.append(say, hearts, clock); let face = 0, wob = 0, joy = 0, sad = 0, st = 0, cam = 0;
    V = {
      fresh() { face = 0; wob = joy = sad = 0; V.say(''); V.lives(3); mark.visible = false; for (const o of pals) { o.m = o.z0; o.out = 0; } }, say(s) { say.textContent = s; say.hidden = !s; say.classList.toggle('end', s.length > 9); }, look() { face = 1; mark.visible = true; for (const o of pals) if (!o.out && Math.random() < 0.09) o.out = 3; }, back() { face = 0; mark.visible = false; V.say(''); joy = 0; }, wobble() { wob = 0.7; }, caught() { sad = 1.2; }, touch() { joy = 1.5; mark.visible = false; V.say(''); face = 1; },
      lives(n) { hearts.replaceChildren(...[0, 1, 2].map((i) => Booth.mk('i', i < n ? 'on' : ''))); },
    }; V.fresh();
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0), live = a.ph === 'play'; if (dt) { Korobu.tick(R, dt, go); events(); } hearts.hidden = clock.hidden = !live; const sc = String(Math.max(0, Math.ceil(R.left))); if (live && clock.textContent !== sc) clock.textContent = sc;
        cam += (R.x - cam) * Math.min(1, dt0 * (R.x < cam - 1 ? 3 : 14)); world.position.z = cam + 0; gt.offset.y = (cam / 90) * 7;
        wob = Math.max(0, wob - dt0); joy -= dt0; sad -= dt0; const mv = live ? R.v / Korobu.V : 0, was = st; st += mv * dt0 * 2.6; if (mv > 0.3 && Math.floor(was * 2) !== Math.floor(st * 2)) { Sfx.step(); dust.emit(2, 0, 0.1, 2.9, 0.8, 1.2); }
        me.pose(joy > 0 ? 'win' : sad > 0 ? 'lose' : 'idle', t, dt0); me.root.position.y = Math.abs(Math.sin(st * Math.PI * 2)) * 0.14 * mv; me.root.rotation.z = Math.sin(st * Math.PI * 2) * 0.1 * mv + Math.sin(t * 22) * 0.16 * wob; me.root.rotation.x = 0.0; if (mv < 0.1 && R.ph === 'look' && live) { me.L.rotation.z = -0.9; me.R.rotation.z = 0.9; }
        oni.pose(sad > 0 ? 'win' : joy > 0 ? 'lose' : 'idle', t, dt0); const to = face ? 0 : Math.PI; oni.root.rotation.y += (to - oni.root.rotation.y) * Math.min(1, dt0 * 20); if (!face) { oni.L.rotation.x = oni.R.rotation.x = -2.2; oni.head.rotation.x = 0.35; } mark.scale.setScalar(1 + Math.sin(t * 14) * 0.07); mark.position.y = 4.1;
        for (const o of pals) { const g = live && R.ph === 'back' && R.i > o.i && R.i < 8 && !o.out && dt; o.v += ((g ? 2.5 + o.i * 0.3 : 0) - o.v) * Math.min(1, dt0 * 8); o.m = Math.min(Korobu.GOAL - 1.6, o.m + o.v * dt0); if (o.out) { o.out -= dt0; if (o.out <= 0) { o.out = 0; o.m = Math.max(0, R.x - 1); } } if (o.m < R.x - 6) o.m = R.x - 4; if (o.m > R.x + 9) o.m = R.x + 9; o.p.root.position.set(o.x, Math.abs(Math.sin(t * 9 + o.i)) * 0.12 * (o.v / 2.6), 2.6 - 0 - o.m); o.p.pose(o.out ? 'lose' : 'idle', t, dt0); o.p.root.rotation.z = Math.sin(t * 9 + o.i) * 0.09 * (o.v / 2.6); }
        dust.tick(dt0, 0.05);
      },
    };
  }
  reset(); Object.assign(Games.korobu, { a, run: () => R, down, up, sim: Korobu.sim });
})();
