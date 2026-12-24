'use strict';

/*
 * 流氷ジャンプ走。ペンギンが自動で走る。ボタンは1つで、短く押すと小さく、長く押すと高く跳ぶ。
 * 割れ目・アザラシ・氷の柱をよけて、500m 先のゴールをめざす。50m ごとの旗で配当が上がり、失敗しても、そこまでの分は受け取れる。
 * 腕前のゲームなので、還元率は決まっていない（Games.jump.sim で、反応のずれごとの目安が出る）。
 * 前半はコースと動きの計算（画面を使わない）、後半は台と3D。長さの単位は m、時間は秒。
 */
const JumpRun = (() => {
  const GOAL = 500, EVERY = 50, MULT = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1.1, 1.4, 1.7, 2.1, 2.6], COIN = 0.01;
  const V0 = 16.2, UP = 33, DOWN = 54, CUT = 6.5, LEAST = 0.1;          // 跳び出しの速さ / 押している間の重力 / 離したあとの重力 / 離したときに残る速さ / 軽く押しても、この時間は押したことにする
  const speed = (x) => 9 + 5.5 * Math.max(0, Math.min(1, x / GOAL));

  // コース。floes: 氷 [a, b] / obs: よける物 / coins: コイン
  function course(rnd = Math.random) {
    const floes = [], obs = [], coins = [];
    let x = 30, a = -40, last = '';
    const gap = (w) => { floes.push({ a, b: x }); x += w; a = x; };
    const put = (t, w, h) => { obs.push({ t, x: x + w / 2, w, h }); x += w; };
    const arc = (c, half, top) => { for (let i = -2; i <= 2; i++) coins.push({ x: c + (i / 2) * half, y: 1.1 + top * (1 - (i * i) / 5), got: false }); };
    while (x < GOAL - 24) {
      const v = speed(x), d = x / GOAL, x0 = x;
      const kinds = ['gap', 'seal', ...(d > 0.12 ? ['wide', 'gap'] : []), ...(d > 0.2 ? ['pole', 'pole'] : []), ...(d > 0.3 ? ['hop', 'twin'] : []), ...(d > 0.5 ? ['both', 'wide', 'hop'] : [])].filter((k) => k !== last);
      const k = last = kinds[Math.floor(rnd() * kinds.length)], big = k === 'wide' || k === 'pole' || k === 'both';
      if (k === 'gap') gap(v * (0.26 + rnd() * 0.1));
      else if (k === 'wide') gap(v * (0.46 + rnd() * 0.1));
      else if (k === 'seal') put('seal', 1.5, 1);
      else if (k === 'twin') { put('seal', 1.5, 1); x += 0.2; put('seal', 1.5, 1); }
      else if (k === 'pole') put('pole', 1, 2.1);
      else if (k === 'both') { put('seal', 1.5, 1); x += 0.5; gap(v * 0.22); }
      else { gap(v * 0.27); x += v * 0.66; gap(v * 0.27); }
      if (k !== 'hop' && rnd() < 0.5) arc((x0 + x) / 2, v * (big ? 0.3 : 0.17), big ? 2.5 : 1.3);
      const rest = v * (1 - 0.22 * d + rnd() * 0.6);
      if (rnd() < 0.3) for (let i = 0; i < 4; i++) coins.push({ x: x + rest * 0.5 + (i - 1.5) * 1.1, y: 0.9, got: false });
      x += rest;
    }
    floes.push({ a, b: GOAL + 80 });
    coins.sort((p, q) => p.x - q.x);
    return { floes, obs, coins };
  }

  const make = (rnd) => ({ ...course(rnd), x: 0, y: 0, vy: 0, ground: true, jumping: false, held: false, up: 0, buf: 0, coy: 0, inv: 0, lives: 2, got: 0, flags: 0, over: '', ev: [], fi: 0, oi: 0, ci: 0 });
  const press = (r) => { r.held = true; r.buf = 0.15; };                  // buf: 着地の少し前に押しても、着地と同時に跳べる
  const release = (r) => { r.held = false; };
  const mult = (r) => MULT[r.flags] + Math.round(r.got * COIN * 100) / 100;

  function miss(r, kind) {
    if (r.inv <= 0) {
      if (r.lives < 2) { r.lives = 0; r.over = kind; r.ev.push(['over', kind]); return; }
      r.lives = 1; r.inv = 1.7; r.ev.push(['save', kind]);
    }
    Object.assign(r, { y: Math.max(r.y, 0), vy: 15, ground: false, jumping: false, coy: 0 });      // 浮き輪で、はね上がる。助かった直後は、続けて失敗しない
  }

  function step(r, dt) {
    if (r.over) return;
    r.x += speed(r.x) * dt; r.buf -= dt; r.inv -= dt; r.coy = r.ground ? 0.11 : r.coy - dt;       // coy: 端を踏みこえた直後も、まだ跳べる
    if (r.buf > 0 && r.coy > 0) { Object.assign(r, { vy: V0, ground: false, jumping: true, up: 0, buf: 0, coy: 0 }); r.ev.push(['jump']); }
    if (r.jumping && (r.up += dt) > LEAST && !r.held) { r.vy = Math.min(r.vy, CUT); r.jumping = false; }
    if (r.vy <= 0) r.jumping = false;
    while (r.fi < r.floes.length - 1 && r.x > r.floes[r.fi].b + 0.25) r.fi++;
    const f = r.floes[r.fi], on = r.x > f.a - 0.25;
    if (r.ground && !on) r.ground = false;
    if (!r.ground) {
      r.vy -= (r.jumping ? UP : DOWN) * dt; r.y += r.vy * dt;
      if (r.y <= 0 && r.vy <= 0 && on && r.y > -0.55) { r.ev.push(['land', -r.vy]); Object.assign(r, { y: 0, vy: 0, ground: true }); }
      else if (r.y < -1) miss(r, 'fall');
    }
    if (!r.over && r.inv <= 0) for (let i = r.oi; i < r.obs.length && r.obs[i].x < r.x + 3; i++) { const o = r.obs[i]; if (o.x < r.x - 3) r.oi = i + 1; if (Math.abs(r.x - o.x) < o.w / 2 + 0.15 && r.y < o.h - 0.4) { o.hit = true; miss(r, o.t); break; } }
    if (r.over) return;
    while (r.ci < r.coins.length && r.coins[r.ci].x < r.x - 1) r.ci++;
    for (let i = r.ci; i < r.coins.length && r.coins[i].x < r.x + 1; i++) { const c = r.coins[i]; if (!c.got && Math.abs(c.x - r.x) < 0.85 && Math.abs(c.y - r.y - 0.9) < 1.25) { c.got = true; r.got++; r.ev.push(['coin', c]); } }
    if (r.x >= (r.flags + 1) * EVERY) { r.flags++; r.ev.push(['flag', r.flags]); }
    if (r.x >= GOAL) { r.over = 'goal'; r.ev.push(['over', 'goal']); }
  }

  /* 自動で遊ぶ相手（難しさの確認用）。sd: 押す・離すときのずれ（秒） / slip: 見落とす割合 */
  const airs = [];                                          // 押している長さ（1/100 秒ごと）と、[跳んでいる時間, 高さ]
  for (let h = 0; h <= 50; h++) { let y = 0, v = V0, t = 0, top = 0, j = true; do { if (j && t >= Math.max(LEAST, h / 100)) { v = Math.min(v, CUT); j = false; } if (v <= 0) j = false; v -= (j ? UP : DOWN) / 240; y += v / 240; t += 1 / 240; top = Math.max(top, y); } while (y > 0); airs.push([t, top]); }
  function bot(r, sd, slip, rnd) {
    const g = () => (rnd() + rnd() + rnd() - 1.5) * 2 * sd;
    const list = [...r.obs.map((o) => [o.x - o.w / 2 - 0.15, o.x + o.w / 2 + 0.15, o.h - 0.4]), ...r.floes.slice(0, -1).map((f, i) => [f.b, r.floes[i + 1].a, 0.1])].sort((p, q) => p[0] - q[0]), jobs = [];
    for (const q of list) { const l = jobs[jobs.length - 1]; if (l && q[0] - l[1] < 1.2) { l[1] = q[1]; l[2] = Math.max(l[2], q[2]); } else jobs.push(q); }      // 続いている物は、まとめて1回で跳ぶ
    let plan = null, i = 0;
    return (dt) => {
      if (plan) { if ((plan.t -= dt) <= 0) { if (!plan.down) { press(r); plan = { down: true, t: plan.hold }; } else { release(r); plan = null; } } return; }
      while (i < jobs.length && jobs[i][0] <= r.x) i++;
      if (!r.ground || i >= jobs.length) return;
      const v = speed(r.x), [s, e, h] = jobs[i];
      if ((s - r.x) / v > 1) return;
      const need = (e - s) / v + (h > 1.5 ? 0.42 : h > 0.5 ? 0.22 : 0.1) + 0.1; let hold = airs.findIndex((q) => q[0] >= need && q[1] >= h + 0.6); if (hold < 0) hold = 50;
      const wait = ((s + e) / 2 - r.x) / v - airs[hold][0] / 2;
      if (wait > 0.12) return;
      i++; if (rnd() < slip) return;
      plan = { t: Math.max(0.001, wait + g()), hold: Math.max(0.03, hold / 100 + g() * 0.6) };
    };
  }
  function sim(n = 400, sd = 0.05, slip = 0.01, rnd = Math.random) {
    let sum = 0, sq = 0, goal = 0, dist = 0, coins = 0, sec = 0; const why = {};
    for (let i = 0; i < n; i++) {
      const r = make(rnd), b = bot(r, sd, slip, rnd);
      while (!r.over) { b(1 / 90); step(r, 1 / 90); sec += 1 / 90; r.ev.length = 0; }
      const m = mult(r); sum += m; sq += m * m; dist += r.x; coins += r.got; if (r.over === 'goal') goal++; why[r.over] = (why[r.over] || 0) + 1;
    }
    return { back: sum / n, sd: Math.sqrt(sq / n - (sum / n) ** 2), goal: goal / n, dist: dist / n, coins: coins / n, sec: sec / n, why };
  }
  return { GOAL, EVERY, MULT, COIN, speed, make, press, release, step, mult, sim, bot, airs };
})();

/* ───── 台 ───── */
(() => {
  const { GOAL, EVERY, MULT, COIN } = JumpRun, FLAGS = GOAL / EVERY, ZW = 2.6;      // ZW: 氷の奥行きの半分
  const S = { ph: 'idle', wait: 0, end: 0, tick: 0, run: null, streak: 0, stT: 0, best: 0, shake: 0, coast: 0, pay: 0 };
  S.best = Math.max(0, Math.min(GOAL, Math.floor(Number(store.get('coinpark.jumpbest', 0))) || 0));
  let A = null, seen = 0;
  const x100 = (n) => (Math.round(n * 100) / 100).toString();

  const act = Booth.btn('primary bt-hold', 'ジャンプ');
  const b = Booth.open('jump', {
    lead: 'ペンギンは自動で走る。ボタン1つで跳んで、割れ目やアザラシをよける。長く押すと、高く跳ぶ。',
    w: 400, h: 290, bets: [10, 50, 100, 500], go: '走る', hello: 'ベットを決めて、走る。', start, swap: act, release, space: false,
    rules: ['ペンギンは自動で走ります。「ジャンプ」か、画面のどこかを押すと跳びます（スペースキー、↑キーでも）。', '短く押すと小さく、長く押すと高く、遠くまで跳びます。氷の柱と広い割れ目は、長押しで。', '浮き輪が1つあり、最初の1回は、ぶつかっても落ちても助かります。2回目で終わりです。',
      `配当（ベットに対する倍率）は、最後に通った旗で決まります：${MULT.slice(1).map((m, i) => `${(i + 1) * EVERY}m ×${m}`).join(' ／ ')}（ゴール）。失敗しても、そこまでの分を受け取れます。`, `コインは、10枚ひろうごとに ×${COIN * 10} が足されます。`, 'コースは毎回変わります。どのコースも、浮き輪なしでゴールできるように作ってあります。'],
    build,
  });
  b.box.classList.add('play');
  // 上の進みぐあい。旗と、自己ベストの印
  const bar = Booth.mk('div', 'jr-bar'), fill = Booth.mk('i'), mark = Booth.mk('u'); bar.append(fill, mark);
  for (let i = 1; i < FLAGS; i++) { const s = Booth.mk('s'); s.style.left = `${(i / FLAGS) * 100}%`; bar.append(s); }
  b.hud.append(bar); bar.hidden = true;

  function press() { if (S.ph === 'run' && S.wait <= 0) JumpRun.press(S.run); }
  function release() { if (S.run) JumpRun.release(S.run); }
  b.hold(act, press, release); b.hold(b.box, press, release); b.key('ArrowUp', press, release);
  b.key('Space', () => { if (S.ph === 'idle') { if (!b.go.disabled) start(); } else press(); }, release);

  function start() {
    if (b.busy || !b.stake()) return;
    Object.assign(S, { ph: 'run', wait: 1.1, end: 0, streak: 0, stT: 0, shake: 0, coast: 0, run: JumpRun.make() });
    A.lay(S.run); b.lock(true, '', true); act.disabled = false; bar.hidden = false; b.say('よーい'); Sfx.gate();
  }
  // 終わったあと。間を置いて、進んだ距離を数え、鼓動のあとで配当を出す
  function finish(why) {
    const r = S.run; S.ph = why === 'goal' ? 'goal' : why === 'fall' ? 'fall' : 'hit'; S.end = 0; S.tick = 0; act.disabled = true; Thrill.off();
    if (why === 'goal') { Sfx.crowd(); Sfx.handbell(); Haptics.buzz([40, 30, 40, 30, 120]); b.say('ゴール', 'win'); A.paper.emit(110, [4, 9, 0], { spread: [16, 1, 5], up: 0, out: 1, life: 4 }); }
    else { S.shake = 0.35; Haptics.buzz([60, 40, 140]); if (why === 'fall') { Sfx.splash(); A.puff(r.x, -0.5, 0, 16, 7); } else { Sfx.thud(0.9, 0.7); A.puff(r.x, 0.6, 0, 10, 4); } b.say(why === 'fall' ? '海に落ちた' : why === 'seal' ? 'アザラシにぶつかった' : '氷の柱にぶつかった', 'lose'); }
  }
  function count(dt) {
    const r = S.run, was = S.end; S.end += dt; const at = (t) => was < t && S.end >= t, m = JumpRun.mult(r), x = Math.min(GOAL, Math.floor(r.x));
    if (at(1.1)) { Thrill.on(r.flags >= 6 ? 2 : 1); b.say('記録を数える'); }
    if (S.end > 1.1 && S.end < 2.3) { const k = (S.end - 1.1) / 1.2; b.show(`${Math.floor(x * k)}m`, `×${x100(m * k)}`); if ((S.tick -= dt) <= 0) { S.tick = 0.06 + k * 0.07; Sfx.ball(); } }
    if (at(2.3)) { b.show(`${x}m`, `×${x100(m)}`); Sfx.reelStop(); }
    if (at(2.95)) {
      Thrill.off(); const got = b.pay(b.cost * m), rec = x > S.best;
      Progress.event('jumpDist', x); if (x >= GOAL) Progress.event('jumpGoal');
      if (rec) { S.best = x; store.set('coinpark.jumpbest', x); }
      b.say(`${x}m ×${x100(MULT[r.flags])}　コイン${r.got}枚 +${x100(r.got * COIN)}　${Booth.num(got)}枚${rec ? '　自己ベスト' : ''}`, got > b.cost ? 'win' : got ? '' : 'lose');
      if (got) A.coins.emit(Math.min(60, 6 + r.flags * 5), [1, 1, 1], { spread: [3, 0.2, 1], up: 10, out: 3, life: 2.4 });
      if (rec && r.flags > 1) { b.pop('自己ベスト', 3, 4.4, 0, 'big'); Sfx.gold(); }
      b.after(1.5, () => { S.ph = 'idle'; S.end = 0; bar.hidden = true; b.show(); A.lay(JumpRun.make()); b.lock(false); });      // 連打していても、すぐには次が始まらない
    }
  }
  function events(r) {
    for (const [k, v] of r.ev) {
      if (k === 'jump') { Sfx.hop(); A.puff(r.x, 0.1, 0, 4, 2); }
      else if (k === 'land') { Sfx.thud(0.16, 1.5); A.puff(r.x, 0.1, 0, v > 14 ? 7 : 4, 2.4); }
      else if (k === 'coin') { S.streak = S.stT > 0 ? S.streak + 1 : 0; S.stT = 0.8; Sfx.clink(0.35, 0.9 + Math.min(10, S.streak) * 0.06, 0, true); A.spark(v); }
      else if (k === 'flag') { if (v < FLAGS) { Sfx.combo(v); Haptics.buzz(12); b.pop(`×${MULT[v]}`, 4.6, 4.1, 0, v > 4 ? 'big' : ''); b.say(`${v * EVERY}m　いま ×${MULT[v]}　つぎは ×${MULT[v + 1]}`); if (v === FLAGS - 1) { Thrill.on(1, 6000); b.say('ゴールまで 50m'); } } }
      else if (k === 'save') { Sfx.splash(); Sfx.thud(0.7, 0.8); Haptics.buzz([40, 40, 60]); S.shake = 0.25; A.lose(); b.pop('浮き輪でセーフ', 2.5, 4, 0); b.say('浮き輪で助かった　つぎで終わり', 'lose'); A.puff(r.x, 0, 0, 12, 6); }
      else if (k === 'over') finish(v);
    }
    r.ev.length = 0;
  }

  function build() {
    const { slab, box, cyl, ball, lin, mat, TAU, INK } = Stage, MAX = 130, V = 0.62;
    const { scene, camera } = Booth.hall({ fov: 34, w: 400, h: 290, cam: [4.4, 5, 18.6], at: [6.3, 2.3, 0], r: 17, env: 'snow', bg: 0x0b1c3a, sun: [-5, 17, 9], k: 1.25, hemi: 0.75 }); scene.fog = new THREE.Fog(lin(0x35637c), 34, 120);
    const W = new THREE.Group(); scene.add(W);                // コース。ペンギンは x = 0 のまま、こちらを左へ流す
    const d = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0), rnd = Stage.seeded(61);
    const inst = (geo, m, n, parent = W, shadow = true) => { const q = new THREE.InstancedMesh(geo, m, n); q.castShadow = shadow; q.receiveShadow = true; q.frustumCulled = false; for (let i = 0; i < n; i++) q.setMatrixAt(i, zero); parent.add(q); return q; };
    const set = (q, i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(sx, sy, sz); d.updateMatrix(); q.setMatrixAt(i, d.matrix); };
    const put = (q) => { q.instanceMatrix.needsUpdate = true; };

    // 空・遠くの氷山・海
    Booth.sky(scene, -88, -9, 215);
    const far = [[-52, 0.1, 150, 0x6f9fb2, 0xa9cdd6, 9, 9], [-24, 0.32, 100, 0x8fc0d0, 0xe2f0f2, 7, 4.6]].map(([z, k, span, c1, c2, n, h]) => {
      const g = Stage.bin(); for (let i = 0; i < n; i++) { const x = ((i + rnd() * 0.6) / n) * span, s = h * (0.55 + rnd() * 0.6); g.add(new THREE.ConeGeometry(s * 0.95, s * 1.5, 5 + (i % 3)), i % 2 ? c1 : c2, x, s * 0.55 - 1.2, (rnd() - 0.5) * 8, 0, rnd() * 3, (rnd() - 0.5) * 0.2); g.add(new THREE.DodecahedronGeometry(s * 0.62, 0), i % 2 ? c2 : c1, x + s * 0.9, 0, 1 + rnd() * 2, rnd(), rnd() * 3, 0, [1.3, 0.7, 1]); }
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true, envMapIntensity: 0.6 }), geo = g.geo(), a = [-1, 0, 1].map(() => { const q = new THREE.Mesh(geo, m); scene.add(q); return q; });
      return (x) => { const off = (x * k) % span; a.forEach((q, i) => q.position.set((i - 1) * span - off, 0, z)); };
    });
    const seaT = Stage.paint(512, 512, (x, w, h) => { x.fillStyle = '#14506b'; x.fillRect(0, 0, w, h); const q = Stage.seeded(5); for (let i = 0; i < 150; i++) { x.strokeStyle = ['rgba(150,214,222,.34)', 'rgba(8,40,62,.5)', 'rgba(224,246,246,.26)'][i % 3]; x.lineWidth = 2 + q() * 4; const px = q() * w, py = q() * h, l = 20 + q() * 60; for (const o of [-w, 0, w]) { x.beginPath(); x.moveTo(px + o - l, py); x.quadraticCurveTo(px + o, py - 7, px + o + l, py); x.stroke(); } } });
    seaT.wrapS = seaT.wrapT = THREE.RepeatWrapping; seaT.repeat.set(24, 10);
    Stage.plane(240, 100, new THREE.MeshPhysicalMaterial({ map: seaT, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.16 }), scene, 0, -0.85, -34, -Math.PI / 2);

    // 流氷：左右の端（ぎざぎざ）と、伸ばせる中央。上は雪、下は氷
    const snowM = mat.matte({ roughness: 0.75, envMapIntensity: 0.5 }), iceM = Booth.ice({ emissiveIntensity: 0.4 });
    const edge = [[0, -ZW], [0.36, -2.3], [0.12, -1.4], [0.5, -0.6], [0.2, 0.4], [0.56, 1.3], [0.24, 2.2], [0, ZW]];
    const cap = (y0, y1, c, k) => { const s = new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x * k, -z))); return Stage.bin().add(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }), c, 0, y0, 0, -Math.PI / 2).geo(); };
    const mid = (y0, y1, c) => Stage.bin().add(box(1, y1 - y0, ZW * 2), c, 0.5, (y0 + y1) / 2, 0).geo();
    const floe = [[snowM, -0.24, 0, 0xf2f7f6, 1], [iceM, -1.3, -0.24, 0x9fd3e2, 1.25]].map(([m, y0, y1, c, k]) => [inst(mid(y0, y1, c), m, MAX), inst(cap(y0, y1, c, k), m, MAX), inst(cap(y0, y1, c, k), m, MAX)]);
    const lump = inst(Stage.bin().add(new THREE.DodecahedronGeometry(0.4, 0), 0xe4f1f3).geo(), iceM, 260), chip = inst(Stage.bin().add(new THREE.DodecahedronGeometry(0.6, 0), 0xc6e4ea).geo(), iceM, 150, W, false);

    // アザラシ（こちらを見ている）と、氷の柱
    const sg = Stage.bin(), GY = 0xa9b4ba, LT = 0xe9ece6, K = 0x15100d;
    sg.add(ball(1, 26, 18), GY, 0.16, 0.4, 0, 0, 0, 0.16, [0.84, 0.4, 0.46]); sg.add(ball(1, 22, 16), GY, -0.36, 0.62, 0.02, 0, 0, -0.5, [0.4, 0.5, 0.4]); sg.add(ball(1, 18, 12), LT, -0.4, 0.46, 0.16, 0, 0, -0.4, [0.34, 0.42, 0.32]);
    const hx = -0.5, hy = 1.0, hz = 0.12, face = (g, c, fx, fy, fz, sc) => { const q = -0.72, x = fx * Math.cos(q) + fz * Math.sin(q), z = -fx * Math.sin(q) + fz * Math.cos(q); sg.add(g, c, hx + x, hy + fy, hz + z, 0, q, 0, sc); };      // 顔は、斜め手前を向く
    face(ball(1, 24, 18), GY, 0, 0, 0, [0.38, 0.35, 0.36]); face(ball(0.055, 12, 8), K, 0, 0.0, 0.42, [1.3, 0.9, 0.8]);
    for (const s of [-1, 1]) { face(ball(1, 16, 12), LT, s * 0.11, -0.09, 0.29, [0.15, 0.12, 0.13]); face(ball(0.068, 14, 10), K, s * 0.19, 0.08, 0.29, 1); face(ball(0.02, 8, 6), 0xffffff, s * 0.19 + 0.02, 0.11, 0.35, 1); sg.add(ball(1, 14, 10), GY, 1.02, 0.5, s * 0.17, 0, -s * 0.5, 0.6, [0.27, 0.06, 0.14]); sg.add(ball(1, 14, 10), 0x7f8c93, -0.22, 0.1, s * 0.46, 0, s * 0.7, 0, [0.3, 0.06, 0.15]); }
    for (const [x, y] of [[0.3, 0.62], [0.55, 0.5], [0.05, 0.7]]) sg.add(ball(1, 10, 8), 0x7f8c93, x, y, 0.33, 0.6, 0, 0, [0.09, 0.03, 0.07]);
    const seals = inst(sg.geo(), Booth.vinyl(), 60);
    const pgeo = Stage.bin(); pgeo.add(cyl(0.42, 2.1, 7, 0.56), 0x7cc4da, 0, 1.05, 0); pgeo.add(new THREE.DodecahedronGeometry(0.5, 0), 0xf4f9f8, 0, 2.02, 0, 0.3, 0.4, 0, [1, 0.42, 1]); for (const [x, z, h, r] of [[-0.42, 0.4, 0.8, 0.2], [0.44, 0.3, 1.1, 0.22], [0.3, -0.42, 0.7, 0.2]]) pgeo.add(new THREE.ConeGeometry(r, h, 6), 0xbfe6ee, x, h / 2, z); pgeo.add(cyl(0.5, 0.24, 7, 0.53), 0xd8432a, 0, 1.35, 0); pgeo.add(cyl(0.53, 0.24, 7, 0.55), 0xd8432a, 0, 0.75, 0);
    const poles = inst(pgeo.geo(), iceM, 60), goldM = Stage.medalMat(1).clone(), money = inst(Stage.medalGeo(0.46, 0.1, 22), goldM, 220); Object.assign(goldM, { emissive: lin(0xffb02e), emissiveMap: goldM.map, emissiveIntensity: 0.75 });

    // 旗と、ゴールの門
    const flagTex = (t, s, c) => Stage.paint(384, 176, (x, w, h) => { x.fillStyle = c; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 9; x.strokeRect(6, 6, w - 12, h - 12); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK.cream; x.font = `900 84px ${Stage.FONT}`; x.fillText(t, w / 2, h * 0.41); x.font = `900 38px ${Stage.FONT}`; x.fillStyle = '#ffd98a'; x.fillText(s, w / 2, h * 0.8); });
    const flag = (x, t, s, c, h = 3.7, w = 2.1) => { const g = new THREE.Group(), p = Stage.bin(); p.add(cyl(0.06, h, 10), 0x6b432a, 0, h / 2, 0); p.add(ball(0.12, 12, 8), 0xe0a93a, 0, h, 0); p.mesh(mat.plastic(), g); const cloth = Stage.plane(w, w * 0.458, new THREE.MeshStandardMaterial({ map: flagTex(t, s, c), side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.4 }), g, w / 2, h - w * 0.26, 0.02); cloth.castShadow = true; g.position.set(x, 0, -2.2); W.add(g); return { g, cloth }; };
    const flags = MULT.slice(1, FLAGS).map((m, i) => flag((i + 1) * EVERY, `×${m}`, `${(i + 1) * EVERY}m`, i > 6 ? '#8f2415' : i > 3 ? '#1f5c58' : '#27476b')), mine = flag(0, '自己ベスト', '', '#96702f', 2.6, 1.9);
    const gate = new THREE.Group(), gb = Stage.bin(); gate.position.set(GOAL + 2, 0, -2.3); W.add(gate);
    for (const s of [-1, 1]) { gb.add(cyl(0.22, 5.4, 16), 0xb83018, s * 3.3, 2.7, 0); for (let i = 0; i < 4; i++) gb.add(cyl(0.232, 0.5, 16), 0xf4ead0, s * 3.3, 0.75 + i * 1.2, 0); } gb.mesh(Booth.vinyl(), gate);
    const gs = Booth.marquee(gate, 'jump', 6, 0, 5.4, 0.1), goalP = Stage.plane(4.6, 1.3, mat.lit(Stage.paint(736, 208, (x, w, h) => { x.fillStyle = '#8f2415'; x.fillRect(0, 0, w, h); Stage.letters(x, 'GOAL', w / 2, h * 0.54, 170, INK.cream, INK.brown, INK.gold); }), 0.6), gate, 0, 3.55, 0.1); goalP.receiveShadow = false;
    Stage.plane(1.6, ZW * 2, mat.print(Stage.paint(128, 416, (x, w, h) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 13; j++) { x.fillStyle = (i + j) % 2 ? '#2b1a10' : '#f4ead0'; x.fillRect(i * 32, j * 32, 32, 32); } })), W, GOAL, 0.012, 0, -Math.PI / 2);

    // ペンギンと、浮き輪
    const pg = Figures.penguin({ body: 0x22304e, color: 0xc4391f }); pg.root.scale.setScalar(V); pg.root.rotation.y = Math.PI / 2 - 0.25; scene.add(pg.root);
    const rg = Stage.bin(); for (let i = 0; i < 8; i++) rg.add(new THREE.TorusGeometry(0.98, 0.24, 12, 6, TAU / 8), i % 2 ? 0xf6f1e4 : 0xd8432a, 0, 0, 0, 0, 0, (i / 8) * TAU); const ring = rg.mesh(Booth.vinyl()); ring.rotation.x = Math.PI / 2; const ringG = new THREE.Group(); ringG.add(ring); scene.add(ringG);
    let ringFly = 0;
    // 雪けむり・水しぶき・コインのきらめき・降る雪
    const PF = 70, pf = [], puffs = inst(ball(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: lin(0x9fc4d0), emissiveIntensity: 0.35 }), PF, W, false); let ph = 0;
    const SP = 36, sp = [], sparks = inst(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: lin(0xffd873).multiplyScalar(1.7), toneMapped: false }), SP, W, false); let sh = 0;
    const SN = Stage.small ? 90 : 170, snow = inst(new THREE.SphereGeometry(0.055, 5, 4), new THREE.MeshBasicMaterial({ color: lin(0xeaf6f8) }), SN, scene, false), fl = Array.from({ length: SN }, () => [rnd() * 44, rnd() * 15, -9 + rnd() * 16, 0.8 + rnd() * 1.2]);
    const coins = Stage.medalShower(scene, 0.3, 60, 0, 24), paper = Stage.paperShower(scene, 0.28, 120, 0, 8);

    let run = null, stride = 0, lastStep = 0, cx = 0, pan = 0;
    A = {
      coins, paper,
      puff(x, y, z, n, up) { for (let i = 0; i < n; i++) { pf[ph] = { x: x + (Math.random() - 0.5) * 0.5, y, z: z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.3) * 4, vy: up * (0.4 + Math.random() * 0.7), vz: (Math.random() - 0.5) * 3, t: 0, s: 0.6 + Math.random() }; ph = (ph + 1) % PF; } },
      spark(c) { for (let i = 0; i < 4; i++) { const a = i * 1.57 + Math.random(); sp[sh] = { x: c.x, y: c.y, vx: Math.cos(a) * 3.4 + 7, vy: Math.sin(a) * 3.4, t: 0 }; sh = (sh + 1) % SP; } },
      lose() { ringFly = 0.001; },
      lay(r) {                                               // コースを並べる
        run = r; ringFly = 0; ringG.visible = true; stride = 0; for (const q of [...floe.flat(), lump, chip, seals, poles, money]) for (let i = 0; i < q.count; i++) q.setMatrixAt(i, zero);
        let l = 0; const q = Stage.seeded(1 + Math.floor(Math.random() * 1e6));
        r.floes.forEach((f, i) => { for (const [m, L, R] of floe) { set(m, i, f.a + 0.2, 0, 0, 0, 0, 0, Math.max(0.05, f.b - f.a - 0.4), 1, 1); set(L, i, f.a + 0.21, 0, 0, 0, Math.PI); set(R, i, f.b - 0.21, 0, 0); } for (let x = f.a + 1; x < Math.min(f.b, GOAL + 30) - 0.8 && l < 260; x += 3 + q() * 6) set(lump, l++, x, 0.02, q() < 0.62 ? -2.2 : 2.35, q() * 3, q() * 3, 0, 0.35 + q() * 0.8); });
        for (let i = 0; i < 150; i++) set(chip, i, -10 + (i / 150) * (GOAL + 50), -0.86, q() < 0.35 ? 4.4 + q() * 4 : -4 - q() * 12, q(), q() * 3, 0, 0.7 + q() * 1.7, 0.45, 0.8 + q());
        for (const m of [...floe.flat(), lump, chip, seals, poles, money]) put(m);
        mine.g.visible = S.best >= 10 && S.best < GOAL; mine.g.position.x = S.best;
      },
    };
    A.lay(JumpRun.make(Stage.seeded(3)));

    return {
      scene, camera, exposure: 1.02,
      update(dt, t) {
        const now = performance.now(); if (now - seen > 900 && S.ph === 'run' && S.end >= 0 && seen && S.wait <= 0) { S.wait = 1; b.say('再開します'); release(); } seen = now;      // 画面を離れて戻ったときは、間を置いて再開
        const r = run, go = S.ph === 'run';
        if (go) { if (S.wait > 0) { S.wait -= dt; if (S.wait <= 0) { b.say('スタート'); Sfx.lamp(); } } else { const n = Math.max(1, Math.ceil(dt / 0.009)); for (let i = 0; i < n && !r.over; i++) JumpRun.step(r, dt / n); S.stT -= dt; events(r); } }
        else if (S.ph !== 'idle') { if (S.ph === 'goal') { S.coast += dt; if (S.coast < 0.5) r.x += JumpRun.speed(r.x) * dt * (1 - S.coast / 0.5); r.y = Math.max(0, r.y - 9 * dt); } else if (S.ph === 'fall') r.y = Math.max(-3, r.y - 6 * dt); else { r.y = Math.max(0, r.y - 8 * dt); if (S.end < 0.35) r.x -= 3 * dt; } if (S.end < 2.95) count(dt); }
        const x = r.x, run2 = go && S.wait <= 0, sp1 = JumpRun.speed(x);
        if (S.ph !== 'idle' || S.end) { fill.style.width = `${Math.min(100, (x / GOAL) * 100)}%`; mark.style.left = `${(S.best / GOAL) * 100}%`; mark.hidden = !S.best; }
        if (go) b.show(`${Math.min(GOAL, Math.floor(x))}m`, `×${x100(JumpRun.mult(r))}`);

        // ペンギン
        const mv = run2 || (S.ph === 'goal' && S.coast < 0.45), k = Math.min(1, dt * 14), to = (o, ax, v, q = k) => { o.rotation[ax] += (v - o.rotation[ax]) * q; };
        pg.root.position.set(0, r.y + 0.02, 0);
        if (mv) {
          if (r.ground || S.ph === 'goal') { stride += dt * sp1 * 1.25; const w = Math.sin(stride); pg.tilt.rotation.x = 0.2; pg.tilt.rotation.z = w * 0.13; pg.fl.position.set(-0.34, 0.1 + Math.max(0, w) * 0.34, 0.12 + Math.cos(stride) * 0.36); pg.fr.position.set(0.34, 0.1 + Math.max(0, -w) * 0.34, 0.12 - Math.cos(stride) * 0.36); to(pg.L, 'z', -0.7 - w * 0.25); to(pg.R, 'z', 0.7 - w * 0.25); pg.tilt.position.y = Math.abs(w) * 0.1; const s = Math.floor(stride / Math.PI); if (s !== lastStep) { lastStep = s; if (go) Sfx.step(); if (s % 2) A.puff(x - 0.3, 0.06, 0, 1, 1.4); } }
          else { const up = r.vy > 0; to(pg.tilt, 'x', up ? -0.12 : 0.34); to(pg.tilt, 'z', 0); to(pg.L, 'z', up ? -2.1 : -1.5 - Math.sin(t * 40) * 0.35, k * 1.6); to(pg.R, 'z', up ? 2.1 : 1.5 + Math.sin(t * 40) * 0.35, k * 1.6); pg.fl.position.set(-0.34, 0.02, -0.12); pg.fr.position.set(0.34, 0.02, 0.05); }
          pg.head.rotation.x = 0.02; pg.head.rotation.y *= 0.9; pg.head.children[1].scale.y = 1;
        } else {
          pg.fl.position.set(-0.34, 0.1, 0.12); pg.fr.position.set(0.34, 0.1, 0.12); pg.tilt.rotation.z *= 0.8; if (S.ph !== 'hit') pg.pose(S.ph === 'goal' ? 'win' : 'idle', t, dt);
        }
        pg.root.rotation.x += ((S.ph === 'hit' ? -1.3 : 0) - pg.root.rotation.x) * Math.min(1, dt * 10); pg.root.rotation.order = 'YXZ';
        pg.root.rotation.y += ((S.ph === 'goal' && S.coast > 0.45 ? 0.1 : S.ph === 'idle' && !S.end ? 0.75 : Math.PI / 2 - 0.25) - pg.root.rotation.y) * Math.min(1, dt * 7);
        pg.root.visible = !(r.inv > 0 && go && Math.floor(t * 11) % 2 && !Stage.calm);
        if (ringFly) { ringFly += dt; ringG.position.x -= 9 * dt; ringG.position.y += (9 - ringFly * 26) * dt; ringG.rotation.z += dt * 9; if (ringFly > 1.4) ringG.visible = false; } else { ringG.scale.setScalar(V); ringG.position.set(0, r.y + 0.62 * V + 0.05 + pg.tilt.position.y * V, 0); ringG.rotation.set(0, 0, -pg.tilt.rotation.x * 0.8); ringG.visible = pg.root.visible && S.ph !== 'fall'; }

        // 見えている物だけ動かす
        let si = 0, pi = 0; for (const o of r.obs) { if (o.x < x - 26 || o.x > x + 60) continue; if (o.t === 'seal') { const q = Math.sin(t * 3 + o.x), hop = o.hit ? Math.max(0, Math.sin(Math.min(Math.PI, (S.shake || 0) * 8))) * 0.3 : 0; if (si < 60) set(seals, si++, o.x, hop, 0, 0, 0, q * 0.035, 1, 1 + q * 0.03, 1); } else if (pi < 60) set(poles, pi++, o.x, 0, 0, 0, o.x % 3); }
        for (; si < seals.last; si++) seals.setMatrixAt(si, zero); for (; pi < poles.last; pi++) poles.setMatrixAt(pi, zero); seals.last = poles.last = 60; put(seals); put(poles);
        r.coins.forEach((c, i) => { if (i >= 220) return; if (c.got || c.x < x - 26 || c.x > x + 60) { if (c.on) { c.on = false; money.setMatrixAt(i, zero); } return; } c.on = true; set(money, i, c.x, c.y + Math.sin(t * 3 + c.x) * 0.05, 0, Math.PI / 2, 0, t * 3.4 + c.x * 0.5); }); put(money);
        for (let i = 0; i < PF; i++) { const p = pf[i]; if (!p) continue; p.t += dt; if (p.t > 0.7) { pf[i] = null; puffs.setMatrixAt(i, zero); continue; } p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; set(puffs, i, p.x, p.y, p.z, 0, 0, 0, p.s * (1 - p.t / 0.7) * 1.3); } put(puffs);
        for (let i = 0; i < SP; i++) { const p = sp[i]; if (!p) continue; p.t += dt; if (p.t > 0.4) { sp[i] = null; sparks.setMatrixAt(i, zero); continue; } p.x += p.vx * dt; p.y += p.vy * dt; set(sparks, i, p.x, p.y, 0.4, 0, t * 9, 0, 1 - p.t / 0.4); } put(sparks);
        const dx = x - cx; cx = x; fl.forEach((f, i) => { f[1] -= f[3] * dt; f[0] -= (Math.abs(dx) < 3 ? dx * 0.8 : 0) + 0.6 * dt; if (f[1] < -1) f[1] += 15; if (f[0] < -14) f[0] += 44; if (f[0] > 30) f[0] -= 44; set(snow, i, f[0], f[1], f[2]); }); put(snow);

        flags.forEach((f, i) => { f.cloth.rotation.y = Math.sin(t * 3.2 + i) * 0.13; const near = Math.abs((i + 1) * EVERY - x) < 60; f.g.visible = near; }); mine.cloth.rotation.y = Math.sin(t * 3.4) * 0.13; gate.visible = GOAL - x < 70;
        W.position.x = -x; far.forEach((f) => f(x)); seaT.offset.x = (x / 10) % 1 + t * 0.004; gs.mode = S.ph === 'goal' ? 'fever' : 'chase'; gs.tick(t);
        S.shake = Math.max(0, S.shake - dt); const q = Stage.calm ? 0 : S.shake; pan += (((S.ph === 'run' && S.wait < 0.6) ? 0 : S.ph === 'goal' ? -5.6 : -3.6) - pan) * Math.min(1, dt * 3.2); camera.position.set(4.4 + pan + Math.sin(t * 47) * q * 0.5, 5 + Math.max(0, r.y) * 0.12 + Math.sin(t * 53) * q * 0.4, 18.6);
        coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.jump.state = S; Games.jump.sim = JumpRun.sim;
})();
