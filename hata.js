'use strict';

/*
 * 旗あげ（縁日）。「赤あげて」「白さげないで」。言われたとおりに、2本の旗を上げ下げする。
 * ボタンを押すたびに、旗が上がる・下がる。「ないで」は、さわらないのが正解。3回まちがえると終わり。
 */
const Hata = (() => {
  const LIFE = 3, MAX = 60, win = (n) => Math.max(0.78, 1.75 - n * 0.032), rest = (n) => Math.max(0.2, 0.5 - n * 0.01);     // 答える時間 / つぎまでの間（秒）
  const FLAG = ['赤', '白'];
  // up: いまの旗 [赤, 白]。返す text: 言葉 / to: こうなれば正解 / no: さわらない
  function call(up, n, rnd = Math.random) {
    const f = rnd() < 0.5 ? 0 : 1, not = n > 3 && rnd() < Math.min(0.42, 0.2 + n * 0.012), say = (i, neg) => FLAG[i] + (up[i] ? 'さげ' : 'あげ') + (neg ? 'ないで' : 'て'), to = [...up];
    if (n > 13 && rnd() < 0.34) { const g = 1 - f, nf = not, ng = !nf && rnd() < 0.5; if (!nf) to[f] = !up[f]; if (!ng) to[g] = !up[g]; return { text: say(f, nf) + '、' + say(g, ng), to, no: false, two: true }; }
    if (n > 8 && rnd() < 0.12) { const all = up[0] === up[1]; if (all) return { text: up[0] ? '両方さげて' : '両方あげて', to: [!up[0], !up[1]], no: false, two: true }; }
    if (!not) to[f] = !up[f]; return { text: say(f, not), to, no: not, two: false };
  }
  const point = (left, run) => 10 + Math.round(Math.max(0, left) * 10) + Math.min(10, Math.floor(run / 5) * 2);      // left: 残り時間の割合
  function sim(react, slip, rnd = Math.random) { let n = 0, life = LIFE, pt = 0, run = 0; const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283); while (life && n < MAX) { const c = call([rnd() < 0.5, rnd() < 0.5], n, rnd), w = win(n) * (c.two ? 1.3 : 1), t = react * (c.two ? 1.55 : 1) + g() * 0.14 * react; n++; if ((!c.no && t > w) || rnd() < slip * (c.no ? 2 : 1)) { life--; run = 0; } else { run++; pt += point(c.no ? 0.3 : 1 - t / w, run); } } return pt; }
  return { LIFE, MAX, win, rest, call, point, sim };
})();

(() => {
  let V = null, R = null;
  const pads = Matsuri.pads([['赤', 'red'], ['白', 'white']], (i) => flip(i));
  const a = Arcade.open('hata', {
    lead: '言われたとおりに旗を上げ下げ。', w: 400, h: 310, go: 'あげる', swap: pads, space: false, unit: '点', at: [0, 5, 1],
    table: [[100, 0.2], [250, 0.5], [400, 0.9], [550, 1.4], [750, 2.2], [1000, 3.5], [1300, 7]], house: [1120, 860, 600, 360, 150],
    rules: ['赤・白のボタンを押すたびに、その旗が上がり下がりします（←が赤、→が白）。', '「あげないで」「さげないで」と言われたら、さわらないのが正解。', '正解は10点。早いほど10点までふえ、5回つづくごとに2点ふえます。', 'だんだん早口になります。3回まちがえると終わりです。'],
    begin() { reset(); }, ready() { reset(); }, live() { R.gap = 0.3; }, build,
  }), b = a.b;
  function reset() { R = { up: [false, false], n: 0, life: Hata.LIFE, pt: 0, run: 0, c: null, t: 0, w: 1, gap: 0.5, done: 0 }; if (V) V.fresh(); }
  function next() { R.c = Hata.call(R.up, R.n); R.w = Hata.win(R.n) * (R.c.two ? 1.3 : 1); R.t = 0; R.n++; R.done = 0; V.call(R.c.text); const L = [...R.c.text].length; for (let i = 0; i < Math.min(8, L); i++) b.after(i * 0.055, () => Sfx.chirp(520 + ((i * 97) % 5) * 46)); }
  function flip(i) {
    if (!a.live()) return; R.up[i] = !R.up[i]; Sfx.flip(false); Haptics.buzz(8); V.wave(i); const c = R.c; if (!c || R.done) return;
    if (R.up[i] !== c.to[i]) { wrong(c.no ? 'つられた！' : 'ちがうよ'); return; }
    if (!c.no && R.up[0] === c.to[0] && R.up[1] === c.to[1]) R.done = 0.1;
  }
  function right() { const c = R.c, p = Hata.point(c.no ? 0.3 : 1 - R.t / R.w, ++R.run); R.pt += p; R.c = null; R.gap = Hata.rest(R.n); V.call(''); V.face('watch'); b.pop(`+${p}`, 0, 1.7, 1.6, R.run % 5 ? 'hit' : 'big'); Sfx.lamp(0.55); if (R.run % 5 === 0) { Sfx.combo(R.run / 5); V.face('win'); } a.set(R.pt); if (R.n >= Hata.MAX) a.finish('さいごまで言えた！　まいった！', 'win', 1.0); }
  function wrong(s) { const c = R.c; R.life--; R.run = 0; R.up = [...c.to]; R.c = null; R.gap = 0.95; V.call(''); V.lives(R.life); V.face('lose'); b.pop(s, 0, 2.0, 1.6, 'bad'); Sfx.wood(0.8, 0.42); Haptics.buzz([40, 30, 70]); if (R.life < 1) a.finish('3回まちがえた', 'lose', 1.1); else b.say(`あと${R.life}回`, 'lose'); }
  for (const [c, i] of [['ArrowLeft', 0], ['ArrowRight', 1], ['KeyF', 0], ['KeyJ', 1]]) a.keys(c, () => flip(i)); a.keys('Space', () => {});
  b.box.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !a.live()) return; const r = b.box.getBoundingClientRect(); flip(e.clientX < r.left + r.width / 2 ? 0 : 1); });

  function build() {
    const { box } = Stage, { mat, wash } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 4.3, 14.6], at: [0, 2.95, 0] });
    Matsuri.back(scene, 34, 17, 6.0, -7, (x, w, h, q) => { Matsuri.dusk(x, w, h, q, 0.72); Matsuri.town(x, w, h, q, 0.68); wash(x, 0, h * 0.7, w, h * 0.3, ['#8c6f5c', '#967863', '#806452'], q, 40); }, 9); Matsuri.string(scene, [-9, 7.6, -3], [9, 7.4, -3], 13, 0.34, 0.9);
    const W = Stage.bin(); W.add(box(30, 0.4, 10), 0x9b7a60, 0, -0.6, -1); W.add(box(5.0, 0.7, 3.0), 0xa67c50, 0, -0.05, 0.4); W.add(box(5.2, 0.12, 3.2), 0x8a5f3a, 0, 0.34, 0.4); W.mesh(mat('wood'), scene); const st = Stage.plane(4.9, 0.56, new THREE.MeshStandardMaterial({ map: Matsuri.board('旗あげ', 1100, 126, ['#b8331f', '#c13d27', '#ab2b18'], '#fbf1d8', 104), roughness: 1, envMapIntensity: 0.3 }), scene, 0, -0.05, 1.92); st.receiveShadow = true;
    const me = Matsuri.pen(scene, { body: 0x22304e, color: 0xe9e2d0 }, 1.12, 0, 0.4, 0.4, 0), boss = Matsuri.pen(scene, { body: 0x5a3a34, band: true }, 0.72, -4.0, -0.4, 1.0, 0.65, [['happi', 0x27476b]]), pal = Matsuri.pen(scene, { body: 0x2f5f5a }, 0.62, 4.1, -0.4, 0.4, -0.6), F = [0xc8321e, 0xf6f0de].map((c, i) => { const f = Matsuri.flag(c); f.scale.set(1.5 * (i ? 1 : -1), 1.5, 1.5); scene.add(f); return { f, k: 0, s: i ? 1 : -1, w: 0 }; });
    const horn = Stage.bin(); horn.add(new THREE.CylinderGeometry(0.34, 0.1, 0.75, 20, 1, true), 0xe0a93a, 0, 0, 0, Math.PI / 2); const hm = horn.mesh(mat('paint', { side: THREE.DoubleSide }), boss.head); hm.position.set(0, -0.12, 1.02);
    const say = Booth.mk('div', 'mt-say call'), bar = Booth.mk('i', 'mt-time'), hearts = Booth.mk('div', 'mt-life'); say.hidden = true; b.hud.append(say, bar, hearts); let face = 'idle', ft = 0;
    V = { fresh() { say.hidden = true; bar.style.transform = 'scaleX(0)'; V.lives(3); face = 'idle'; }, call(s) { say.hidden = !s; if (s) { say.textContent = s; say.classList.remove('go'); void say.offsetWidth; say.classList.add('go'); face = 'idle'; } else bar.style.transform = 'scaleX(0)'; }, wave(i) { F[i].w = 1; }, lives(n) { hearts.replaceChildren(...[0, 1, 2].map((i) => Booth.mk('i', i < n ? 'on' : ''))); }, face(f) { face = f; ft = 0.8; } }; V.fresh();
    return {
      scene, camera, exposure: 1.02,
      update(dt0, t) {
        const dt = a.step(dt0); hearts.hidden = a.ph === 'idle';
        if (dt) { if (R.c) { R.t += dt; bar.style.transform = `scaleX(${Math.max(0, 1 - R.t / R.w).toFixed(3)})`; if (R.done) { if ((R.done -= dt) <= 0) right(); } else if (R.t >= R.w * (R.c.no ? 0.72 : 1)) { if (R.c.no) right(); else wrong('おそい！'); } } else if ((R.gap -= dt) <= 0) next(); }
        if (a.ph === 'idle') { R.up[0] = Math.sin(t * 1.6) > 0.1; R.up[1] = Math.sin(t * 1.6 + 2) > 0.1; } ft -= dt0; if (ft <= 0) face = 'idle';
        me.pose(face === 'lose' ? 'lose' : 'idle', t, dt0); boss.pose(face === 'win' ? 'win' : 'idle', t, dt0); pal.pose(face, t, dt0); if (R.c && R.t < 0.5) boss.head.rotation.x = -0.12 + Math.sin(t * 34) * 0.05;
        F.forEach((f, i) => { f.k += ((R.up[i] ? 1 : 0) - f.k) * Math.min(1, dt0 * 20); f.w = Math.max(0, f.w - dt0 * 2.4); const k = f.k; f.f.position.set(f.s * (1.35 + k * 0.1), 1.5 + k * 1.05, 1.0); f.f.rotation.z = f.s * (-2.15 + k * 2.0) + Math.sin(t * 24) * 0.09 * f.w; me[i ? 'R' : 'L'].rotation.z = f.s * (0.45 + k * 1.75); f.f.cloth.rotation.y = Math.sin(t * 3 + i) * 0.14; }); 
      },
    };
  }
  reset(); Object.assign(Games.hata, { a, run: () => R, flip, sim: Hata.sim });
})();
