'use strict';

/*
 * カップ当て（地下）。玉の入ったカップを、目で追う。当てるたびに倍率が上がり、もらうか、続けるかを選ぶ。
 * 玉は、いつも入れたカップの中にある（すり替えない）。段が進むと、速く、多く、まぎらわしくなる。
 */
const Cups = (() => {
  const MULT = [1, 1.2, 1.6, 2.5, 4.5, 10], TIME = [0.5, 0.41, 0.34, 0.28, 0.235, 0.2], MOVES = [5, 6, 8, 10, 12, 14];
  // 動きの列。{ to: カップ i が行く場所, dur, fake: 途中で引き返す }
  function plan(lv, rnd = Math.random) {
    const out = [], T = TIME[lv], P = [[0, 1], [1, 2], [0, 2]]; let last = -1;
    while (out.length < MOVES[lv]) {
      let k = Math.floor(rnd() * 3); if (k === last && rnd() < 0.7) k = (k + 1) % 3; last = k; const u = rnd();
      if (lv > 2 && u < 0.2) { const d = rnd() < 0.5 ? 1 : 2; out.push({ map: [0, 1, 2].map((s) => (s + d) % 3), dur: T * 1.25 }); }      // 3つ同時
      else { const [a, c] = P[k], map = [0, 1, 2]; map[a] = c; map[c] = a; if (lv > 1 && u > 0.84) out.push({ map, dur: T * 1.1, fake: true }); else out.push({ map, dur: T * (0.9 + rnd() * 0.2) }); }
    }
    return out;
  }
  // 場所 s にあったものが、どこへ行ったか
  const follow = (s, moves) => moves.reduce((p, m) => (m.fake ? p : m.map[p]), s);
  return { MULT, TIME, MOVES, plan, follow };
})();

(() => {
  const { mk, btn, num } = Booth, N = ['左', '中', '右'], S = { ph: 'idle', lv: 0, ball: 1, moves: [], i: 0, k: 0, wait: 0, pick: -1 }; let V = null;
  const picks = N.map((n, i) => { const e = btn('primary', n); e.addEventListener('click', () => pick(i)); return e; }), take = btn('primary', 'もらう'), more = btn('primary', 'つづける'), three = mk('div', 'ar-three'), two = mk('div', 'ar-two'), swap = mk('div', 'cu-swap'), lad = mk('div', 'cv-lad cu-lad'), rungs = Cups.MULT.map((m) => { const s = mk('span', '', `×${m}`); lad.append(s); return s; });
  three.append(...picks); two.append(take, more); swap.append(three, two); take.addEventListener('click', collect); more.addEventListener('click', () => { if (S.ph === 'ask') { S.lv++; round(); } });
  const b = Booth.open('cups', {
    lead: '玉の入ったカップを、目で追って当てる。続けるほど、速くなる。',
    w: 400, h: 310, bets: [10, 50, 100, 500], go: '勝負', hello: 'ベットを決めて、勝負。', start, swap, space: false, panel: [lad], build,
    rules: ['はじめに、玉の入ったカップを見せます。カップが動きおわったら、玉のあるカップを選びます（カップを押しても、←↓→キーでも選べます）。', '当たると倍率が上がります。「もらう」と、その倍率で終わり。「つづける」と、次はもっと速くなります。外れると、配当はありません。', `倍率は、1回目から順に ${Cups.MULT.map((m) => '×' + m).join('、')} です。6回目を当てると、そこで終わりです。`, '3回目からは、動くふりだけのことがあります。4回目からは、3つが同時に動くことがあります。', '玉は、いつも、はじめに入れたカップの中にあります。すり替えはしません。外れたときも、どこにあったかを見せます。'],
  });
  const lamps = () => rungs.forEach((e, i) => { e.classList.toggle('on', S.won > i); e.classList.toggle('next', S.ph !== 'idle' && S.lv === i && S.won <= i); });
  function mode(ph) { S.ph = ph; three.hidden = ph === 'ask'; two.hidden = ph !== 'ask'; for (const e of picks) e.disabled = ph !== 'pick'; lamps(); }
  function start() { if (b.busy || !b.stake()) return; b.lock(true); S.lv = 0; S.won = 0; Sfx.lever(); round(); }
  function round() { S.ball = Math.floor(Math.random() * 3); S.moves = Cups.plan(S.lv); S.i = 0; S.k = 0; S.pick = -1; mode('show'); S.wait = 1.5; V.look(S.ball); b.show(`${S.lv + 1}回目`, `×${Cups.MULT[S.lv]}`); b.say('この中に、玉'); }
  function pick(i) { if (S.ph !== 'pick') return; S.pick = i; mode('drum'); S.wait = 1.35 + S.lv * 0.12; Sfx.wood(0.6, 1); Haptics.buzz(18); Thrill.on(S.lv > 2 ? 2 : 1); b.say(`${N[i]}のカップ……`); }
  function collect() { if (S.ph !== 'ask') return; end(b.cost * Cups.MULT[S.lv]); }
  function end(total) { const got = b.pay(total); mode('end'); if (got) { b.say(`${num(got)}枚`, got > b.cost ? 'win' : ''); V.cheer(S.won); } else b.say(`外れ　玉は${N[S.ball]}`, 'lose'); b.after(got ? 1.5 : 2.1, () => { mode('idle'); S.won = 0; lamps(); b.show(); V.reset(); b.lock(false); }); }
  function open() {
    Thrill.off(); const hit = S.pick === S.ball; V.lift(S.pick);
    if (!hit) { Sfx.wood(0.7, 0.45); Haptics.buzz([50, 30, 90]); b.say(`${N[S.pick]}は、からっぽ`, 'lose'); b.pop('からっぽ', V.x(S.pick), 3.6, 1.4, 'bad'); mode('miss'); S.wait = 0.9; return; }
    S.won = S.lv + 1; Sfx.combo(S.lv + 2); Sfx.clink(0.7, 1.2); Haptics.buzz(30); b.say(`あたり　×${Cups.MULT[S.lv]}`, 'win'); b.pop('あたり', V.x(S.pick), 3.9, 1.4, 'big'); V.happy();
    if (S.lv === Cups.MULT.length - 1) { mode('hold'); Sfx.crowd(); b.after(0.9, () => end(b.cost * Cups.MULT[S.lv])); return; }
    mode('hold'); b.after(0.85, () => { mode('ask'); take.textContent = `もらう（${num(Math.floor(b.cost * Cups.MULT[S.lv] + 1e-6))}）`; more.textContent = `つづける ×${Cups.MULT[S.lv + 1]}`; b.say('もらう？　つづける？'); });
  }
  ['ArrowLeft', 'ArrowDown', 'ArrowRight'].forEach((k, i) => b.key(k, () => { if (S.ph === 'pick') pick(i); else if (S.ph === 'ask' && i !== 1) (i ? more : take).click(); }));
  b.key('Space', () => { if (S.ph === 'idle' && !b.go.disabled) start(); });
  b.box.addEventListener('pointerdown', (e) => { if (S.ph !== 'pick') return; const i = b.near(e, [0, 1, 2].map((s) => [V.x(s), 2.4, 1.4]), 0.3); if (i >= 0) pick(i); });

  function step(dt) {
    if (S.ph === 'show') { const w = S.wait; S.wait -= dt; if (w > 0.55 && S.wait <= 0.55) { V.cover(); Sfx.wood(0.4, 0.9); } if (S.wait <= 0) { mode('move'); b.say('よく見て'); } return; }
    if (S.ph === 'move') {
      const m = S.moves[S.i]; if (!S.k) { Sfx.wood(0.22, 1.2 + Math.random() * 0.3); V.path(m); }
      S.k = Math.min(1, S.k + dt / m.dur); V.slide(m, S.k);
      if (S.k >= 1) { if (!m.fake) { S.ball = m.map[S.ball]; V.settle(m); } S.k = 0; S.i++; if (S.i >= S.moves.length) { mode('pick'); b.say('玉は、どれ？'); Sfx.lamp(); } }
      return;
    }
    if (S.ph === 'drum' || S.ph === 'miss') { S.wait -= dt; if (S.wait > 0) return; if (S.ph === 'drum') open(); else { mode('gone'); V.lift(S.ball); Sfx.ball(); b.after(0.7, () => end(0)); } }
  }

  function build() {
    const { box, cyl, lathe, ball, lin } = Stage, { mat } = Craft, { scene, camera } = Craft.scene({ fov: 30, w: 400, h: 310, cam: [0, 6.4, 13.2], at: [0, 2.3, 0], r: 7, bg: 0x2a211c, sun: [-4, 13, 7], k: 1.15, hemi: 0.85 });
    Ura.room(scene, -5.5, -1.5, 10.5, ['よく見な', '#6fe0d0']);
    const W = Stage.bin(), C = Stage.bin(); W.add(box(8.6, 0.4, 4.2), 0x8a5f3a, 0, 1.12, 0.9); W.add(box(8.2, 3, 3.6), 0x7a5232, 0, -0.5, 0.9); for (const x of [-4, -1.35, 1.35, 4]) W.add(box(0.36, 3.1, 3.8), 0x5b3c26, x, -0.5, 0.9); W.mesh(mat('wood'), scene);
    const cloth = Stage.paint(1024, 512, (x, w, h) => { const q = Craft.seeded(8); Craft.wash(x, 0, 0, w, h, ['#7c2a20', '#852f24', '#73261d'], q, 44); x.strokeStyle = '#d9a63f'; x.lineWidth = 7; x.strokeRect(24, 24, w - 48, h - 48); for (let i = 0; i < 3; i++) { x.lineWidth = 5; x.beginPath(); x.ellipse(w / 2 + (i - 1) * 306, h * 0.52, 118, 122, 0, 0, 7); x.stroke(); } Craft.tooth(x, w, h, q, 1.4); }); Stage.plane(8.2, 4, new THREE.MeshStandardMaterial({ map: cloth, roughness: 1, envMapIntensity: 0.2 }), scene, 0, 1.335, 0.9, -Math.PI / 2);
    const X = (s) => (s - 1) * 2.45, Y = 1.35, Z = 1.0;
    const cg = Stage.bin().add(lathe([[0.86, 0], [0.92, 0.04], [0.93, 0.16], [0.86, 0.22], [0.62, 1.62], [0.6, 1.72], [0.001, 1.76]], 40), 0xc8903e).add(new THREE.TorusGeometry(0.78, 0.035, 8, 40), 0x9a6a2c, 0, 0.62, 0, Math.PI / 2).add(new THREE.TorusGeometry(0.7, 0.03, 8, 40), 0x9a6a2c, 0, 1.12, 0, Math.PI / 2).geo(), cm = mat('tin', { roughness: 0.38 }), cups = [0, 1, 2].map((i) => { const m = new THREE.Mesh(cg, cm); m.castShadow = m.receiveShadow = true; m.position.set(X(i), Y, Z); m.rotation.y = i * 2; scene.add(m); return { m, s: i, up: 0, to: 0 }; });
    const pea = new THREE.Mesh(ball(0.36, 28, 20), new THREE.MeshStandardMaterial({ color: lin(0xe8452a), roughness: 0.5 })); pea.castShadow = true; scene.add(pea);
    const G = Figures.penguin({ body: 0x4a4038 }); Ura.dress(G, ['bandana', 'patch', 'jacket']); G.root.scale.setScalar(1.55); G.root.position.set(0, 0.55, -2.7); scene.add(G.root);
    const M = Stage.bin(), rnd = Craft.seeded(3); for (const [x, z, n] of [[-3.7, -0.5, 9], [-3.1, -0.7, 5], [3.6, -0.5, 7], [3.0, -0.75, 11]]) for (let i = 0; i < n; i++) M.add(Stage.medalGeo(0.24, 0.06, 18), 0xd9ad58, x + rnd() * 0.04, Y + 0.03 + i * 0.062, z); M.mesh(Stage.mat.metal(), scene);
    const coins = Stage.medalShower(scene, 0.24, 60, 1.35, 24); let mood = 'watch', side = [];
    const place = (c, x, z) => { c.m.position.x = x; c.m.position.z = z; }, at = (s) => cups.find((c) => c.s === s);
    V = {
      x: X, reset() { for (const c of cups) { c.to = 0; place(c, X(c.s), Z); } mood = 'watch'; },
      look(s) { mood = 'watch'; for (const c of cups) { c.to = c.s === s ? 1 : 0; place(c, X(c.s), Z); } }, cover() { for (const c of cups) c.to = 0; }, lift(s) { at(s).to = 1; }, happy() { mood = 'lose'; }, cheer(n) { mood = 'lose'; coins.emit(10 + n * 9, [0, 5, 1.6], { spread: [4, 0.3, 0.5], up: 6, out: 2, life: 2 }); },
      path(m) { side = cups.map((c) => { const d = m.map[c.s] - c.s; return d ? (m.map[m.map[c.s]] === c.s ? (d > 0 ? 1 : -1) : Math.abs(d) > 1 ? -1.25 : 0.55) : 0; }); },
      slide(m, k) { const e = m.fake ? Math.sin(k * Math.PI) * 0.46 : k * k * (3 - 2 * k); cups.forEach((c, i) => { const t = m.map[c.s], w = m.fake ? Math.sin(e * Math.PI) : Math.sin(e * Math.PI); place(c, X(c.s) + (X(t) - X(c.s)) * e, Z + side[i] * w * 1.05); }); },
      settle(m) { for (const c of cups) { c.s = m.map[c.s]; place(c, X(c.s), Z); } },
    };
    return {
      scene, camera, exposure: 1.0,
      update(dt, t) {
        step(dt);
        for (const c of cups) { c.up += (c.to - c.up) * Math.min(1, dt * 11); const sh = S.ph === 'drum' && c.s === S.pick ? 1 : 0; c.m.position.y = Y + c.up * 1.55 + sh * Math.abs(Math.sin(t * 40)) * 0.04; c.m.rotation.x = -c.up * 0.42; c.m.rotation.z = sh * Math.sin(t * 46) * 0.035; if (S.ph !== 'move') c.m.position.z = Z - c.up * 0.35; }
        const own = S.ph === 'move' ? at(S.ball) : null; pea.position.set(own ? own.m.position.x : X(S.ball), Y + 0.36, own ? own.m.position.z : Z); pea.visible = S.ph !== 'idle' && cups.some((c) => c.up > 0.04 && c.s === S.ball) && S.ph !== 'move';
        G.pose(S.ph === 'ask' ? 'idle' : S.ph === 'gone' || (S.ph === 'end' && !S.won) ? 'win' : mood, t, dt); if (S.ph === 'move') { G.tilt.rotation.x = 0.34; G.head.rotation.y = Math.sin(t * 11) * 0.12; G.L.rotation.x = -1.35 + Math.sin(t * 17) * 0.16; G.R.rotation.x = -1.35 - Math.sin(t * 17) * 0.16; }
        coins.tick(dt);
      },
    };
  }
  S.won = 0; mode('idle'); Games.cups.S = S; Games.cups.pick = pick; Games.cups.cupAt = () => V;
})();
