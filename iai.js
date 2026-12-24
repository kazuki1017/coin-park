'use strict';

/*
 * 居合斬り：左・上・右から飛んでくるものを、間合いに入ったところで斬る。引きつけるほど点が高い。
 * ひと区切りごとに一騎打ち。「斬」の札が出たら、だれより早く抜く。3回やられたら終わり。
 */
const Iai = (() => {
  const D = 6.6, REACH = 2.6, JUST = 1.4, BODY = 0.4, LIFE = 3;          // 間合い（中心からの距離）：D 見えはじめ / REACH 届く / JUST ぴたり / BODY 当たる
  const speed = (n) => 6.0 + 6.4 * (1 - Math.exp(-n / 60)), gap = (n) => 0.4 + 0.6 * Math.exp(-n / 55);      // n: ここまでに飛んできた数
  const limit = (k) => 0.28 + 0.27 * Math.exp(-k / 2.8), count = (k) => Math.min(20, 9 + k * 2);             // k: 何人目か。limit: 抜くまでの、ゆるされる時間（秒）
  // o が、あと left 秒で中心に着くときの距離。笠は、手前でゆっくりになってから、急に来る
  const DASH = 0.3, dist = (o, left) => o.k !== 'kasa' ? o.v * left : left < DASH ? o.v * 1.25 * left : o.v * (1.25 * DASH + 0.5 * (left - DASH));
  const leftAt = (o, s) => o.k !== 'kasa' ? s / o.v : s < o.v * 1.25 * DASH ? s / (o.v * 1.25) : DASH + (s / o.v - 1.25 * DASH) / 0.5;

  function make(rnd = Math.random) { const r = { rnd, pt: 0, life: LIFE, run: 0, best: 0, n: 0, cuts: 0, k: 0, st: 'wave', t: 0, q: [], cool: 0, du: null, ev: [], over: '' }; wave(r); return r; }
  function wave(r) {
    r.st = 'wave'; r.t = 0; r.q = []; r.du = null; let at = 1.5, last = 9;
    for (let i = 0; i < count(r.k); i++) {
      const pair = i && r.k > 0 && r.q[i - 1].k !== 'suzume' && !r.q[i - 1].pair && r.rnd() < Math.min(0.34, 0.1 + r.k * 0.05);
      let d = Math.floor(r.rnd() * 3) - 1; if (pair && d === last) d = d === 1 ? -1 : d + 1;
      const u = r.rnd(), bird = r.k > 0 && !pair && u < 0.13, kasa = r.k > 0 && !pair && !bird && u < 0.3;
      const k = bird ? 'suzume' : d === 0 ? (kasa ? 'kasa' : u < 0.72 ? 'tsurara' : 'yuki') : kasa ? 'kasa' : u < 0.66 ? 'take' : 'yuki';
      if (i) at += pair ? 0.24 : gap(r.n) * (0.78 + r.rnd() * 0.5) + (k === 'kasa' ? 0.14 : 0);
      r.q.push({ k, d, at, v: speed(r.n), pair, done: '', id: r.n }); r.n++; last = d;
    }
  }
  const point = (r, just) => (just ? 10 : 5) + Math.min(10, Math.floor((r.run - 1) / 5) * 2);
  function hurt(r, why) { r.life--; r.run = 0; if (r.life < 1) r.over = why; }

  // d の向きへ斬る。frac: 前の計算から、押すまでの時間（秒）
  function press(r, d, frac = 0) {
    if (r.over) return '';
    if (r.st === 'duel') return draw(r, frac);
    if (r.cool > 0) return '';
    let o = null; for (const q of r.q) if (!q.done && q.d === d) { const s = dist(q, q.at - r.t); if (s > BODY * 0.5 && s <= REACH && (!o || q.at < o.at)) o = q; }
    if (!o) { r.cool = 0.3; r.run = 0; r.ev.push(['whiff', d]); return 'whiff'; }
    r.cool = 0.06; o.done = 'cut'; o.s = dist(o, o.at - r.t);
    if (o.k === 'suzume') { o.done = 'fled'; hurt(r, 'bird'); r.ev.push(['bird', o]); return 'bird'; }
    const just = o.s <= JUST; r.run++; r.cuts++; r.best = Math.max(r.best, r.run); const p = point(r, just); r.pt += p; r.ev.push(['cut', o, just, p]); return just ? 'just' : 'good';
  }
  // 一騎打ち。in 向かい合う → hold 待つ → sig 札が出た → cut すれ違う → end 結果
  function duel(r) {
    const du = r.du = { ph: 'in', t: 0, s: 0, ms: 0, win: false, lim: limit(r.k), sig: 0, fk: [] }; r.st = 'duel'; aim(r, du, 1.3);
    r.ev.push(['duel', r.k]);
  }
  function aim(r, du, from) {                                             // 札が出る時刻と、その前のまぎらわしい札
    du.sig = from + 1.0 + r.rnd() * 2.4; du.fk = [];
    if (r.k > 0) for (let i = 0, t = from + 0.5 + r.rnd() * 0.7; i < 2 && t < du.sig - 0.75; i++, t += 0.9 + r.rnd() * 0.6) if (r.rnd() < Math.min(0.85, 0.35 + r.k * 0.12)) du.fk.push(t);
  }
  function draw(r, frac) {
    const du = r.du;
    if (du.ph === 'hold') { hurt(r, 'early'); r.ev.push(['foul']); if (!r.over) aim(r, du, du.t + 0.7); return 'foul'; }
    if (du.ph !== 'sig') return '';
    du.ms = du.s + frac; du.win = du.ms <= du.lim; du.ph = 'cut'; du.t = 0; r.ev.push(['clash']); return 'draw';
  }
  const bonus = (ms) => 20 + Math.max(0, Math.round((0.45 - ms) * 200));
  function tick(r, dt) {
    if (r.over) return; r.cool = Math.max(0, r.cool - dt);
    if (r.st === 'wave') {
      r.t += dt; let rest = 0;
      for (const o of r.q) { if (o.done) continue; o.s = dist(o, o.at - r.t); if (o.k === 'suzume') { if (o.s < -D) o.done = 'gone'; else rest++; } else if (o.s <= BODY) { o.done = 'hit'; hurt(r, 'hit'); r.ev.push(['hit', o]); if (r.over) return; } else rest++; }
      if (!rest) { r.rest = (r.rest || 0) + dt; if (r.rest > 0.8) { r.rest = 0; duel(r); } }
      return;
    }
    const du = r.du; du.t += dt;
    if (du.ph === 'in') { if (du.t > 1.3) { du.ph = 'hold'; r.ev.push(['hold']); } }
    else if (du.ph === 'hold') { if (du.fk.length && du.t >= du.fk[0]) { du.fk.shift(); r.ev.push(['feint']); } if (du.t >= du.sig) { du.ph = 'sig'; du.s = 0; r.ev.push(['sig']); } }
    else if (du.ph === 'sig') { du.s += dt; if (du.s > du.lim) { du.ph = 'cut'; du.t = 0; du.ms = 0; du.win = false; r.ev.push(['clash']); } }
    else if (du.ph === 'cut') { if (du.t > 0.95) { du.ph = 'end'; du.t = 0; if (du.win) { du.p = bonus(du.ms); r.pt += du.p; du.heal = r.life < LIFE; if (du.heal) r.life++; } else hurt(r, 'duel'); r.ev.push(['result', du]); } }
    else if (du.t > 1.9) { r.k++; wave(r); r.ev.push(['wave', r.k]); }
  }
  // 画面を離れて戻ったとき、札が出ていたら、待つところからやり直す
  const back = (r) => { if (r.st === 'duel' && (r.du.ph === 'sig' || r.du.ph === 'hold')) { r.du.ph = 'hold'; aim(r, r.du, r.du.t); } };

  // 確認用：斬る時刻のずれ sd 秒、向きの間違い slip、札への反応 rt 秒（ばらつき rs）の人の、点数
  function sim(sd, slip, rt, rs, rnd = Math.random) {
    const r = make(rnd), g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283), dt = 1 / 100; let plan = null, w = null, seen = null;
    const lay = () => { w = r.q; plan = r.q.filter((o) => o.k !== 'suzume' || rnd() < slip * 2).map((o) => ({ t: o.at - leftAt(o, 1.25) + g() * sd, d: rnd() < slip ? ((o.d + 2) % 3) - 1 : o.d, o })); };
    for (let i = 0; !r.over && i < 60000; i++) {
      if (r.st === 'wave') { if (w !== r.q) lay(); for (const p of plan) if (!p.x && r.t >= p.t && r.cool <= 0) { p.x = 1; if (!p.o.done) press(r, p.d); } }
      else if (r.du.ph === 'hold') seen = null; else if (r.du.ph === 'sig') { if (seen === null) seen = Math.max(0.16, rt + g() * rs); if (r.du.s >= seen) press(r, 0); }
      for (const e of r.ev) if (e[0] === 'feint' && rnd() < slip * 1.5) press(r, 0); r.ev.length = 0; tick(r, dt);
    }
    return r.pt;
  }
  return { D, REACH, JUST, LIFE, make, press, tick, back, limit, dist, sim };
})();

/* ───── 台 ───── */
(() => {
  const { REACH, JUST, D } = Iai, CY = 1.15, UP = 1.9;                    // 中心の高さ（横から来るもの・上から来るもの）
  const RIVAL = [['見習いの半助', 0x5a6b52, 0xd2a02f], ['茶屋の用心棒', 0x4a3428, 0x4d7a4a], ['峠の早足', 0x2f4a5a, 0xc8632c], ['竹やぶの主', 0x39503c, 0xe4d8ba], ['雪目の七', 0x7d8a90, 0x2f5f86], ['影ぼうし', 0x2b2830, 0x6a4a72], ['師匠', 0x3a2f2a, 0xe4d8ba]];
  const rival = (k) => RIVAL[Math.min(k, RIVAL.length - 1)], NUM = '一二三四五六七八九十';
  let V = null, r = Iai.make(), last = 0;
  const pad = Booth.mk('div', 'ar-three'), B3 = ['左', '上', '右'].map((t) => Booth.btn('primary bt-hold', t)); pad.append(...B3);
  const a = Arcade.open('iai', {
    lead: '左・上・右から飛んでくるものを、間合いに入ったところで斬る。区切りごとに、一騎打ちがある。',
    w: 400, h: 330, go: '構える', hello: 'ベットを決めて、刀を取る。', swap: pad, space: false, unit: '点', at: [0, 4.4, 1],
    table: [[60, 0.2], [130, 0.5], [220, 0.8], [330, 1], [470, 1.3], [650, 1.7], [880, 2.2], [1200, 3], [1700, 4], [2400, 5]], house: [1800, 1150, 700, 380, 150],
    rules: ['「左」「上」「右」で、その向きへ斬ります（←↑→キー、画面の左・まん中・右を押しても）。', '点線の内側に入ったら届きます。引きつけて斬ると「ぴたり」で10点（赤いひと振り）、早めだと5点。続けて斬ると、5回ごとに2点ずつ増えます（最大+10点）。', '何もない所へ振ると、体勢がくずれて、少しのあいだ振れません。', 'すずめは斬らずに見送ります。笠は、手前でゆっくりになってから急に来ます。', '一騎打ちは、赤い「斬」の札が出てから、どれかを押します。早いほど点が高く、勝つと、やられた分が1つ戻ります。青い「待」の札で押すと、お手つきです。', '当たる、すずめに振る、お手つき、一騎打ちに負ける。あわせて3回で終わりです。'],
    begin() { reset(); }, ready() { reset(); }, live() { Iai.back(r); sign(); }, build,
  }), b = a.b;
  const card = Booth.mk('strong', 'ar-sign'), bandT = Booth.mk('i', 'ar-band t'), bandB = Booth.mk('i', 'ar-band b'); card.hidden = true; b.box.append(bandT, bandB); b.hud.append(card);
  let off = 0;
  function sign(t, cls = '', sec = 9) { card.hidden = !t; if (!t) return; card.textContent = t; card.className = `ar-sign ${cls}`; off = sec; }
  const bands = (on) => { bandT.classList.toggle('on', on); bandB.classList.toggle('on', on); };
  function reset() { r = Iai.make(); sign(); bands(false); if (V) V.reset(); }
  const show = () => b.show(`${a.score}点`, `残り${r.life}　×${Arcade.x100(a.mult())}`);
  a.show = () => show();
  function slash(d) {
    if (!a.live() || r.over) return;
    const q = Iai.press(r, d, r.st === 'duel' ? Math.min(0.05, Math.max(0, (performance.now() - last) / 1000)) : 0);
    if (q && r.st === 'wave') { V.swing(d); Sfx.slash(q === 'whiff' ? 0.35 : 0.6); } drain();
  }
  // 起きたことを、音と絵にする
  function drain() {
    const ev = r.ev.splice(0);
    for (const [k, x, just, p] of ev) {
      if (k === 'cut') { V.cut(x, just); (x.k === 'take' ? Sfx.wood : Sfx.clink)(just ? 0.9 : 0.55, x.k === 'take' ? 1.1 : x.k === 'tsurara' ? 1.5 : 0.7, 0, true); if (just) Sfx.wood(0.5, 1.7); Haptics.buzz(just ? 22 : 10); a.set(r.pt); b.pop(`${p}`, x.d * 2.3, x.d ? 2.9 : 4.7, 1, just ? 'just' : ''); if (r.run && r.run % 10 === 0) { b.say(`${r.run}回つづけて斬った`); Sfx.lamp(); } }
      else if (k === 'whiff') b.say('空振り');
      else if (k === 'hit') { V.hurt(x); Sfx.thud(1, 0.8); Haptics.buzz([60, 40, 90]); b.pop('当たった', 0, 4.2, 1, 'bad'); lost('よけきれなかった'); }
      else if (k === 'bird') { V.fled(x); Sfx.hop(); Haptics.buzz([40, 30, 40]); b.pop('すずめ', x.d * 2, 3.4, 1, 'bad'); lost('すずめに振った'); }
      else if (k === 'duel') { V.duel(x); bands(true); Sfx.lever(); b.say(`${NUM[Math.min(9, x)]}人目　${rival(x)[0]}`); }
      else if (k === 'hold') { Thrill.on(1, 9000); Sfx.wood(0.5, 0.8); }
      else if (k === 'feint') { sign('待', 'wait', 0.42); Sfx.wood(0.6, 1.3); }
      else if (k === 'sig') { sign('斬', 'go'); Thrill.off(); Sfx.wood(1, 1.9); Sfx.thud(0.6, 1.5); }
      else if (k === 'foul') { sign('早い', 'bad', 0.8); Thrill.off(); Sfx.thud(0.6, 0.7); Haptics.buzz([60, 40, 60]); lost('お手つき'); if (!r.over) Thrill.on(1, 9000); }
      else if (k === 'clash') { sign(); Thrill.off(); V.clash(); Sfx.slash(1); Haptics.buzz(40); b.say('……'); }
      else if (k === 'result') result(x);
      else if (k === 'wave') { V.wave(); bands(false); b.say(`${r.k + 1}つ目の道　少し速くなる`); }
    }
  }
  function result(du) {
    V.result(du.win);
    if (du.win) { Progress.event('iaiDuel'); if (du.ms < 0.25) Progress.event('iaiQuick'); Sfx.slash(0.4); Sfx.gold(); if (du.ms < 0.25) Sfx.crowd(0.3); Haptics.buzz([20, 30, 60]); a.set(r.pt); b.pop(`${du.ms.toFixed(3)}秒　${du.p}点`, 0, 3.2, 1, 'big'); b.say(`勝ち　${du.ms.toFixed(3)}秒${du.heal ? '　残りが1つ戻った' : ''}`, 'win'); }
    else { Sfx.thud(0.9, 0.7); Haptics.buzz([80, 50, 120]); b.pop(du.ms ? `${du.ms.toFixed(3)}秒` : '抜けなかった', 0, 3.2, 1, 'bad'); lost(`負け　相手は${du.lim.toFixed(3)}秒`); }
  }
  function lost(text) { show(); if (!r.over) { b.say(`${text}　残り${r.life}`, 'lose'); return; } sign(); Thrill.off(); a.finish(text, 'lose', 1.5); }
  B3.forEach((e, i) => b.hold(e, () => slash(i - 1), () => {})); [['ArrowLeft', -1], ['ArrowUp', 0], ['ArrowRight', 1], ['Space', 0]].forEach(([k, d]) => a.keys(k, () => slash(d)));
  b.box.addEventListener('pointerdown', (e) => { const q = b.box.querySelector('.stage3d').getBoundingClientRect(), F = Stage.F, u = F ? (e.clientX - q.left - F.x) / F.w : (e.clientX - q.left) / q.width; slash(u < 0.36 ? -1 : u > 0.64 ? 1 : 0); });

  function grove(x, w, h) {                                 // 雪の竹林。日が落ちるころ
    const q = Craft.seeded(77), { cut, brush, wash, tooth } = Craft, G = h * 0.72;
    wash(x, 0, 0, w, h * 0.3, ['#8a7a78', '#94827c', '#7f7274'], q, 60); wash(x, 0, h * 0.24, w, h * 0.22, ['#c08a62', '#c9946a', '#b57f5a'], q, 54); wash(x, 0, h * 0.42, w, h * 0.32, ['#d9b383', '#e0bd8e', '#cfa677'], q, 54);
    x.fillStyle = '#e9d9b4'; x.beginPath(); for (let i = 0; i <= 60; i++) { const t = (i / 60) * 6.283, o = 92 + Math.sin(t * 3) * 1.6; x.lineTo(w * 0.335 + Math.cos(t) * o, h * 0.3 + Math.sin(t) * o); } x.fill(); for (let i = 0; i < 9; i++) brush(x, w * 0.335 - 70 + q() * 40, h * 0.25 + i * 12, w * 0.335 + 20 + q() * 50, h * 0.25 + i * 12, 7, 'rgba(200,170,120,.4)', q, 0.6);
    cut(x, [[0, h * 0.58], [w * 0.14, h * 0.46], [w * 0.3, h * 0.56], [w * 0.47, h * 0.44], [w * 0.62, h * 0.55], [w * 0.8, h * 0.45], [w, h * 0.57], [w, G + 10], [0, G + 10]], '#8b7468', q, 8);
    { const X = w * 0.655, Y = h * 0.66; for (const [k, s] of [[0, 1], [1, 0.8], [2, 0.62]]) { const y = Y - k * 74; x.fillStyle = '#4b3a34'; x.fillRect(X - 52 * s, y - 44, 104 * s, 48); cut(x, [[X - 104 * s, y - 34], [X - 58 * s, y - 72], [X + 58 * s, y - 72], [X + 104 * s, y - 34], [X + 80 * s, y - 40], [X - 80 * s, y - 40]], '#3a2f2e', q, 2); cut(x, [[X - 96 * s, y - 40], [X - 56 * s, y - 76], [X + 56 * s, y - 76], [X + 96 * s, y - 40], [X + 40 * s, y - 56], [X - 30 * s, y - 52]], '#e6dcc6', q, 3); } brush(x, X, Y - 214, X, Y - 280, 7, '#3a2f2e', q, 0); }      // 三重の塔
    const stalk = (u, o, wd, cs, sn) => { const X = u * w, lean = (q() - 0.5) * 60; let y = G + 30, i = 0; while (y > -40) { const l = 92 + q() * 26, x0 = X + (lean * (G - y)) / h, x1 = X + (lean * (G - y + l)) / h; brush(x, x0, y, x1, y - l + 5, wd, cs[i++ % cs.length], q, 0.05); brush(x, x0 - wd * 0.6, y - 1, x0 + wd * 0.6, y - 1, 5, o, q, 0); if (q() < 0.3) { const s = q() < 0.5 ? -1 : 1; for (let k = 0; k < 6; k++) { const a0 = y - 20 - q() * 50, L = 30 + q() * 46, t = s * (0.2 + q() * 0.9); cut(x, [[x0 + s * wd * 0.5, a0], [x0 + s * wd * 0.5 + Math.cos(t) * L * s, a0 + Math.abs(Math.sin(t)) * L - 6], [x0 + s * wd * 0.5 + Math.cos(t) * L * 0.5 * s, a0 + Math.abs(Math.sin(t)) * L * 0.5 + 6]], k % 3 ? cs[0] : sn, q, 1); } } y -= l; } };
    for (let i = 0; i < 24; i++) stalk(q(), '#6b6a50', 9 + q() * 5, ['#8b8a68', '#949270'], '#d9cfb4');
    for (const u of [0.02, 0.055, 0.1, 0.135, 0.175, 0.225, 0.785, 0.83, 0.865, 0.905, 0.95, 0.985]) stalk(u, '#2f3f2c', 20 + q() * 9, ['#4c6442', '#567049', '#465c3d'], '#e6dcc6');
    wash(x, 0, G, w, h - G, ['#cfc6b8', '#d6cdbf', '#c5bcb0'], q, 36); cut(x, [[0, G + 24], [w * 0.1, G - 22], [w * 0.24, G + 6], [w * 0.36, G - 6], [w * 0.5, G + 8], [w * 0.66, G - 8], [w * 0.8, G + 4], [w * 0.92, G - 20], [w, G + 10], [w, G + 60], [0, G + 60]], '#d9d1c3', q, 5); tooth(x, w, h, q, 1.2);
  }
  function build() {
    const { box, cyl, ball, lathe, plane, paint, lin } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 30, w: 400, h: 330, cam: [0, 3.5, 15.6], at: [0, 2.9, 0], r: 8, bg: 0x94827c, sun: [-7, 11, 8], k: 1.1, hemi: 0.95 });
    const back = plane(42, 21, new THREE.MeshBasicMaterial({ map: paint(2048, 1024, grove) }), scene, 0, 5.4, -9); back.receiveShadow = false;
    const G = Stage.bin().add(box(64, 0.4, 26), 0xc2b9ad, 0, -0.2, 2).mesh(mat('snow', { size: 2 }), scene); G.castShadow = false;
    const woodY = mat('wood', { axis: 'y' }), pt = mat('paint'), snow = mat('snow'), ice = mat('ice'), tin = mat('tin');
    // 石灯籠・竹・雪だまり
    const S1 = Stage.bin(), S2 = Stage.bin(), q0 = Craft.seeded(5);
    for (const [x, z, s] of [[-5.7, -2.6, 1], [5.9, -3.2, 0.92]]) { S1.add(cyl(0.62 * s, 0.24 * s, 6), 0x7d776d, x, 0.12 * s, z); S1.add(cyl(0.22 * s, 1.1 * s, 12, 0.18 * s), 0x877f74, x, 0.75 * s, z); S1.add(cyl(0.42 * s, 0.16 * s, 6, 0.52 * s), 0x7d776d, x, 1.36 * s, z); S1.add(box(0.5 * s, 0.46 * s, 0.5 * s), 0x877f74, x, 1.66 * s, z); S1.add(box(0.26 * s, 0.26 * s, 0.52 * s), 0xe0a850, x, 1.66 * s, z); S1.add(cyl(0.74 * s, 0.3 * s, 6, 0.2 * s), 0x716b62, x, 2.02 * s, z); S1.add(ball(0.13 * s, 12, 8), 0x7d776d, x, 2.26 * s, z); S2.add(cyl(0.66 * s, 0.14 * s, 6, 0.2 * s), 0xe4ddd0, x, 2.14 * s, z); }
    for (let i = 0; i < 18; i++) S2.add(ball(1, 14, 10), i % 3 ? 0xd6cec2 : 0xc4bcb2, (i % 2 ? 1 : -1) * (5 + q0() * 5), -0.16, -5 + q0() * 5, 0, q0() * 3, 0, [1 + q0(), 0.34 + q0() * 0.3, 0.9]); S1.mesh(pt, scene); S2.mesh(snow, scene);
    const T = Stage.bin(); for (const [x, z] of [[-7.2, -1.2], [-6.6, -4.4], [7.1, -1.6], [7.6, -4], [6.7, -5.2]]) { const c = q0() < 0.5 ? 0x5d7a4c : 0x536e45; for (let i = 0; i < 7; i++) { T.add(cyl(0.16, 1.24, 14), c, x + i * 0.03, 0.62 + i * 1.28, z); T.add(cyl(0.18, 0.06, 14), 0x3d5234, x + i * 0.03, 1.26 + i * 1.28, z); } } T.mesh(pt, scene);
    // 間合い：点線の内側なら届く。赤い線の内側で「ぴたり」
    const guide = plane(6, 4, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(1024, 683, (x, w, h) => { const z = Craft.seeded(3), k = w / 6, ox = w / 2, oy = h - 0.2 * k, arc = (rx, ry, c, wd, n) => { for (let i = 0; i < n; i++) { const t0 = Math.PI + ((i + 0.18) / n) * Math.PI, t1 = Math.PI + ((i + 0.78) / n) * Math.PI; Craft.brush(x, ox + Math.cos(t0) * rx * k, oy + Math.sin(t0) * ry * k, ox + Math.cos(t1) * rx * k, oy + Math.sin(t1) * ry * k, wd, c, z, 0.25); } }; arc(REACH, REACH + UP - CY, '#f3ecdc', 11, 22); arc(JUST, JUST + UP - CY, '#a83a26', 9, 14); }) }), scene, 0, CY - 0.2 + 2, -0.6); guide.receiveShadow = false; guide.material.opacity = 0.75;
    const sword = () => { const g = new THREE.Group(), h = Stage.bin(), bl = Stage.bin(); h.add(cyl(0.05, 0.46, 10), 0x2b2320, 0, 0, 0); for (let i = 0; i < 4; i++) h.add(cyl(0.054, 0.03, 10), 0xb9a87c, 0, -0.16 + i * 0.1, 0); h.add(cyl(0.13, 0.035, 16), 0x8a6a34, 0, 0.25, 0); h.mesh(pt, g); bl.add(box(0.07, 1.35, 0.025), 0xc9cbc6, 0, 0.94, 0); bl.add(box(0.03, 1.3, 0.03), 0x8d918f, -0.03, 0.92, 0); bl.mesh(tin, g); scene.add(g); return g; };
    const hatPts = [[0.001, 0.4], [0.14, 0.36], [0.78, 0.02], [0.8, -0.03], [0.74, -0.02], [0.12, 0.29], [0.001, 0.32]].map((p) => new THREE.Vector2(...p)), hatHalf = (s) => Stage.bin().add(new THREE.LatheGeometry(hatPts, 18, s, Math.PI), 0xc2a05a).geo(), straw = mat('wood', { axis: 'y', side: THREE.DoubleSide });
    const pen = (o, s) => { const p = Figures.penguin(o); Craft.hariko(p.root); p.root.scale.setScalar(s); scene.add(p.root); p.sh = Craft.blob(scene, s * 1.4); return p; };
    const me = pen({ body: 0x2a3550, band: true, color: 0xb23a26 }, 0.86), mySword = sword(), foes = RIVAL.map(([, body, color]) => { const p = pen({ body, color }, 0.86); p.root.visible = p.sh.visible = false; return p; }), foeSword = sword(); foeSword.visible = false;
    const hat = new THREE.Group(), hA = new THREE.Mesh(hatHalf(0), straw), hB = new THREE.Mesh(hatHalf(Math.PI), straw); hA.castShadow = hB.castShadow = true; hat.add(hA, hB); hat.visible = false; scene.add(hat);

    // 飛んでくるもの。どれも、斬ると分かれる2つの形でできている
    const two = (f, gf, m, mf = m) => ({ g: [f, gf].map((k) => { const n = Stage.bin(); k(n); return n.geo(); }), m: [m, mf] });
    const KINDS = {
      tsurara: two((g) => { g.add(cyl(0.18, 0.6, 9, 0.3), 0x9cc6cb, 0, 0.3, 0); g.add(ball(0.31, 10, 6), 0xe4ddd0, 0, 0.6, 0, 0, 0, 0, [1, 0.4, 1]); }, (g) => { g.add(cyl(0.012, 0.85, 9, 0.18), 0x9cc6cb, 0, -0.425, 0); }, ice),
      yuki: two(...[1, -1].map((s) => (g) => { g.add(lathe([[0.001, 0], [0.4, 0], [0.38, 0.17], [0.25, 0.32], [0.001, 0.4]], 22), 0xe9e4d8, 0, 0, 0, s > 0 ? 0 : Math.PI); }), snow),
      take: two(...[1, -1].map((s) => (g) => { g.add(cyl(0.17, 0.72, 16), 0x6f8f55, s * 0.36, 0, 0, 0, 0, Math.PI / 2); g.add(cyl(0.19, 0.06, 16), 0x4a6239, s * 0.3, 0, 0, 0, 0, Math.PI / 2); g.add(cyl(0.12, 0.02, 14), 0xd9d3a2, s * 0.725, 0, 0, 0, 0, Math.PI / 2); g.add(cyl(0.155, 0.012, 14), 0xd9d3a2, s * 0.002, 0, 0, 0, 0, Math.PI / 2); }), pt),
      kasa: { g: [hatHalf(0), hatHalf(Math.PI)], m: [straw, straw] },
      suzume: two((g) => { g.add(ball(1, 18, 12), 0x9a6a42, 0, 0, 0, 0, 0, 0, [0.34, 0.25, 0.25]); g.add(ball(1, 16, 10), 0xe9dcc0, 0.05, -0.07, 0, 0, 0, 0, [0.27, 0.2, 0.22]); g.add(ball(0.19, 16, 12), 0x84502c, 0.31, 0.13, 0); for (const s of [-1, 1]) { g.add(ball(1, 10, 8), 0xf0e6d0, 0.36, 0.08, s * 0.12, 0, 0, 0, [0.09, 0.08, 0.06]); g.add(ball(0.035, 8, 6), 0x1c1512, 0.42, 0.17, s * 0.11); g.add(ball(0.04, 8, 6), 0x3a2a20, 0.35, 0.06, s * 0.17); } g.add(cyl(0.01, 0.13, 8, 0.05), 0x3a2a20, 0.53, 0.12, 0, 0, 0, Math.PI / 2 + Math.PI); g.add(box(0.32, 0.04, 0.16), 0x6b4428, -0.42, 0.06, 0, 0, 0, -0.2); }, (g) => { for (const s of [-1, 1]) g.add(ball(1, 14, 8), 0x7a4a2a, -0.05, 0.1, s * 0.34, s * 0.25, 0, 0, [0.2, 0.05, 0.3]); }, pt),
    };
    const pool = []; for (const [k, n] of [['tsurara', 5], ['yuki', 5], ['take', 5], ['kasa', 4], ['suzume', 3]]) for (let i = 0; i < n; i++) { const g = new THREE.Group(), K = KINDS[k], P = K.g.map((e, j) => { const m = new THREE.Mesh(e, K.m[j]); m.castShadow = true; g.add(m); return m; }); g.visible = false; scene.add(g); pool.push({ k, g, P, o: null, cut: 0 }); }
    const take = (o) => { const e = pool.find((v) => v.k === o.k && !v.o) || pool.find((v) => v.k === o.k && v.cut); if (!e) return null; e.o = o; e.cut = 0; e.fled = 0; e.g.visible = true; e.P.forEach((m) => { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); }); o.view = e; return e; };
    const free = (e) => { if (e.o) e.o.view = null; e.o = null; e.cut = 0; e.g.visible = false; };
    const place = (e) => {
      const { o, g } = e, s = o.s, u = Math.max(0, s / D); if (o.d) g.position.set(o.d * s, CY + (o.k === 'yuki' ? Math.sin(Math.min(1, u) * Math.PI) * 0.7 : o.k === 'suzume' ? 0.45 + Math.sin(s * 1.6) * 0.16 : 0), 0.25); else g.position.set(o.k === 'suzume' ? s * 0.25 : 0, o.k === 'suzume' ? UP + 0.7 + Math.abs(s) : UP + s, 0.25);
      if (o.k === 'take') g.rotation.set(0, 0, -o.d * s * 1.5); else if (o.k === 'yuki') g.rotation.set(s * 1.3, 0, 0.5); else if (o.k === 'kasa') g.rotation.set(0.35, s * 3.2, o.d * 0.2); else if (o.k === 'suzume') { g.rotation.set(0.2, o.d > 0 ? Math.PI : 0, 0); e.P[1].scale.y = 1; e.P[1].rotation.x = 0; } else g.rotation.set(0, s * 0.8, 0);
    };
    // 筆のひと払い
    const arcT = paint(512, 512, (x, w) => { const z = Craft.seeded(8); for (let i = 0; i < 46; i++) { const k = i / 45, rr = w * (0.26 + k * 0.2), s = -1.25 + z() * 0.35 + Math.abs(k - 0.65) * 0.7, e = 1.2 - z() * 0.5 - Math.abs(k - 0.65) * 0.8; x.strokeStyle = k > 0.9 ? '#2b2320' : '#f6efdf'; x.globalAlpha = 0.6 + z() * 0.4; x.lineWidth = 2 + z() * 4; x.beginPath(); x.arc(w * 0.36, w / 2, rr, s, e); x.stroke(); } });
    const arc = plane(4.6, 4.6, new THREE.MeshBasicMaterial({ map: arcT, transparent: true, depthWrite: false, depthTest: false }), scene, 0, 0, 1.2); arc.renderOrder = 8; arc.visible = false; arc.receiveShadow = false;
    const line = plane(13, 1.1, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, map: paint(1024, 96, (x, w, h) => { const z = Craft.seeded(12); Craft.brush(x, 0, h * 0.62, w, h * 0.4, 46, '#1f1916', z, 0.5); Craft.brush(x, w * 0.1, h * 0.44, w * 0.96, h * 0.3, 14, '#a83a26', z, 0.7); }) }), scene, 0, 1.5, 1.6); line.renderOrder = 8; line.visible = false; line.receiveShadow = false;
    const sheet = plane(44, 24, new THREE.MeshBasicMaterial({ map: paint(512, 256, (x, w, h) => { const z = Craft.seeded(2); Craft.wash(x, 0, 0, w, h, ['#e6dcc6', '#ece3cf', '#ddd2bb'], z, 40); Craft.tooth(x, w, h, z, 1.4); }) }), scene, 0, 4, -1.6); sheet.visible = false; sheet.receiveShadow = false;      // すれ違うあいだの、紙の地
    const chip = new THREE.DodecahedronGeometry(0.07, 0), powder = Craft.bits(scene, chip, new THREE.MeshStandardMaterial({ color: lin(0xeee8dc), roughness: 1 }), 80), leaf = Craft.bits(scene, box(0.2, 0.02, 0.07), new THREE.MeshStandardMaterial({ color: lin(0x6f8f55), roughness: 1 }), 50, 9);

    let sw = 1, sd = 1, face = 1, arcA = 0, ow = 0, mode = 'wave', foe = null, cross = 0, res = 0, won = false, hatT = 0, cz = 0, fall = 0;
    const setFoe = (k) => { foes.forEach((p, i) => { p.root.visible = p.sh.visible = i === k; }); foe = k < 0 ? null : foes[k]; foeSword.visible = hat.visible = k >= 0; hatT = 0; hA.position.set(0, 0, 0); hB.position.set(0, 0, 0); hA.rotation.set(0, 0, 0); hB.rotation.set(0, 0, 0); };
    V = {
      reset() { pool.forEach(free); mode = 'wave'; setFoe(-1); cross = res = fall = ow = 0; sheet.visible = line.visible = false; },
      swing(d) { sw = 0; sd = d; if (d) face = d; arcA = 1; arc.material.color.set(0xffffff); arc.position.set(d * 0.95, d ? CY + 0.35 : UP + 1.05, 1.2); arc.rotation.z = d > 0 ? 0 : d < 0 ? Math.PI : Math.PI / 2; },
      cut(o, just) { if (just) arc.material.color.set(0xe08a6a); const e = o.view; if (e) { e.cut = 0.0001; e.p = e.g.position.clone(); e.hard = just ? 1.4 : 1; } const x = o.d * o.s, y = o.d ? CY : UP + o.s; (o.k === 'take' ? leaf : powder).emit(just ? 14 : 7, x, y, 0.5, 3, 3.5, o.d * 1.5); },
      fled(o) { if (o.view) o.view.fled = 0.0001; leaf.emit(3, o.d * 1.5, 2, 0.5, 1, 1); },
      hurt(o) { ow = 1; if (o.view) free(o.view); powder.emit(16, 0, 1.6, 0.6, 3, 3); },
      duel(k) { mode = 'duel'; cross = res = 0; won = false; face = 1; pool.forEach(free); setFoe(Math.min(k, foes.length - 1)); },
      clash() { cross = 0.0001; sheet.visible = line.visible = true; },
      result(w) { res = 0.0001; won = w; sheet.visible = line.visible = false; if (w) { hatT = 0.0001; leaf.emit(6, hat.position.x, hat.position.y, 0.4, 2, 2); } else { fall = 0.0001; powder.emit(16, 2.4, 0.4, 0.4, 2, 2.4); } },
      wave() { mode = 'wave'; setFoe(-1); fall = 0; face = 1; }, live: () => ({ mode, cross, res }),
    };
    V.reset();
    const deg = Math.PI / 180, ang = (g, x, y, z, t) => { g.position.set(x, y, z); g.rotation.z = -t * deg; };
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0), duel = mode === 'duel'; last = performance.now();
        if (dt && !r.over) { Iai.tick(r, dt); drain(); }
        if (!card.hidden && off < 9 && (off -= dt0) <= 0) sign();
        // 飛んでくるもの
        if (a.ph !== 'idle' && r.st === 'wave') for (const o of r.q) if (!o.done && o.s !== undefined && o.s <= D && !o.view) take(o);
        for (const e of pool) {
          if (!e.o) continue;
          if (e.cut) { e.cut += dt0; const k = e.cut, d = e.o.d, H = e.hard; e.P.forEach((m, i) => { const s = i ? -1 : 1; m.position.x += (e.o.k === 'take' ? s * 1.6 : s * 0.9) * H * dt0; m.position.y += s * 0.9 * H * dt0; m.rotation.z += s * 4 * H * dt0; }); e.g.position.set(e.p.x + d * k * 1.4, e.p.y + k * 2.2 - k * k * 8, 0.6 + k * 1.2); if (k > 0.95) free(e); }
          else if (e.fled) { e.fled += dt0; e.g.position.y += dt0 * 7; e.g.position.x += (e.o.d || 1) * dt0 * 4; e.P[1].rotation.x = Math.sin(t * 40) * 0.5; if (e.fled > 0.9) free(e); }
          else if (e.o.done) free(e);
          else { place(e); if (e.k === 'suzume') e.P[1].position.y = Math.sin(t * 38) * 0.07; }
        }
        // 主人公
        ow = Math.max(0, ow - dt0 * 1.8); sw = Math.min(1, sw + dt0 / 0.34); arcA = Math.max(0, arcA - dt0 * 5.5); arc.visible = arcA > 0 && !duel; arc.material.opacity = Math.min(1, arcA * 1.6);
        if (cross) cross += dt0; if (res) res += dt0; if (fall) fall += dt0; if (hatT) hatT += dt0;
        const X = 2.5, c = cross ? Stage.ease.out(Math.min(1, cross / 0.11)) : 0, end = a.ph === 'end', lose = end || fall > 0;
        const mx = duel ? -X + c * X * 2 : 0, tilt = fall ? Math.min(1, fall * 3.2) : 0; me.root.position.x += (mx - me.root.position.x) * (cross ? 1 : Math.min(1, dt0 * 10)); me.root.position.y = sw < 0.3 && !duel ? 0.1 : 0;
        me.pose(end ? (a.lv > 3 ? 'win' : 'lose') : 'idle', t, dt0); const yaw = duel ? 1.25 : face * 0.55; me.root.rotation.y += (yaw - me.root.rotation.y) * Math.min(1, dt0 * 18); me.root.rotation.x = tilt * 1.2; me.root.rotation.z = Math.sin(t * 40) * ow * 0.12;
        if (!end) { me.tilt.rotation.x = duel ? 0.16 : 0.08; me.R.rotation.x = me.L.rotation.x = duel && !cross ? -0.7 : -1.1; } me.sh.position.set(me.root.position.x, 0.012, 0);
        const px = me.root.position.x; mySword.visible = !end && !(fall > 0.15);
        if (duel) { if (cross) ang(mySword, px + 0.75, 1.15, 0.6, 96); else ang(mySword, px + 0.05, 0.95, 0.72, -122); }
        else { const k = Math.min(1, sw / 0.26), h = Math.max(0, (sw - 0.45) / 0.55), A0 = sd > 0 ? -20 : sd < 0 ? 20 : 95, A1 = sd > 0 ? 142 : sd < 0 ? -142 : -70, sA = A0 + (A1 - A0) * Stage.ease.out(k), rest = face * 38, v = sw >= 1 ? rest : sA + (rest - sA) * h; ang(mySword, px + face * 0.62, 1.05 + (sd ? 0 : (1 - h) * 0.3), 0.75, v); }
        if (foe) {
          const fx = X - c * X * 2, go = r.du && r.du.ph === 'in' ? Math.max(0, 1 - r.du.t / 0.7) : 0; foe.root.position.set(fx + go * 4, Math.abs(Math.sin(go * 14)) * 0.08, 0); foe.root.rotation.y = -1.25; foe.root.rotation.z = 0; foe.pose(res ? (won ? 'lose' : 'win') : 'idle', t + 1, dt0); foe.root.rotation.x = 0; foe.sh.position.set(foe.root.position.x, 0.012, 0); const x = foe.root.position.x;
          if (cross) ang(foeSword, x - 0.75, 1.15, 0.6, -96); else ang(foeSword, x - 0.05, 0.95, 0.72, 122);
          if (!hatT) { hat.position.set(x, 2.02 + foe.root.position.y, 0.05); hat.rotation.set(0.06, 0, 0.08); } else { const k = hatT; [hA, hB].forEach((m, i) => { const s = i ? -1 : 1; m.position.set(0, Math.max(-1.95, 0.9 * k - 4.4 * k * k), s * k * 0.9); m.rotation.x = s * Math.min(1.5, k * 2.6); }); }
        }
        line.material.opacity = cross ? Math.max(0, 1 - Math.max(0, cross - 0.25) * 1.5) : 0;
        guide.visible = !duel; guide.material.opacity += ((a.ph === 'play' ? 0.85 : 0.35) - guide.material.opacity) * Math.min(1, dt0 * 4);
        cz += ((duel ? 1 : 0) - cz) * Math.min(1, dt0 * 4.5); const push = duel && r.du && (r.du.ph === 'hold') ? Math.min(1, r.du.t / 4) : 0, sk = ow * 0.12 * Math.sin(t * 60); camera.position.set(sk, 3.5 - cz * 1.35, 15.6 - cz * (1.9 + push * 0.8)); camera.lookAt(sk, 2.9 - cz * 0.95, 0);
        powder.tick(dt0, 0.05); leaf.tick(dt0, 0.03);
      },
    };
  }
  Games.iai.a = a; Games.iai.run = () => r; Games.iai.slash = slash; Games.iai.sim = Iai.sim; Games.iai.V = () => V;
})();
