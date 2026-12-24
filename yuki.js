'use strict';

/*
 * 雪合戦：押しているあいだ、雪の壁から顔を出して投げる。離すと隠れて、雪玉を作りなおす。
 * もう1つ投げるか、もう隠れるか。赤い帽子は「！」のあと、かならず当ててくる。60秒で、3回当たったら終わり。
 */
const Yuki = (() => {
  const SEC = 60, EXTRA = 15, BALLS = 6, EVERY = 0.25, LOAD = 0.4, LIFE = 3, HEAL = 25, KEEP = 150;      // 雪玉の数 / 投げる間隔 / 隠れて作りなおす時間 / 続けて当てると1つ戻る数 / 時間まで残した1つぶんの点
  const FLY = 0.2, COME = 0.32, LOB = 0.55, LATE = 0.04;                                      // 雪玉が届くまで：こちらから / ねらった玉 / 山なりの玉。LATE: 離すのが遅れても、ゆるす時間
  const POINT = { ao: 10, aka: 30, ki: 20, oya: 10 }, OYA = 12, BEAT = 100;                    // 大将：12回当てると倒れる
  // 赤が腕を上げてから、玉が届くまで（秒）。e: はじまってからの秒
  const warn = (e, last) => (last ? 0.72 : e < 12 ? 1.2 : e < 30 ? 1.0 : 0.86);

  function make(rnd = Math.random) {
    return { rnd, e: 0, left: SEC, ext: 0, pt: 0, life: LIFE, run: 0, hits: 0, ball: BALLS, load: 0, want: -1, out: false, lane: 1, cd: 0, stun: 0, safe: 0, last: false, calm: 2.6, kiAt: 0, n: 0,
      foes: [null, null, null], wait: [0.3, 0.9, 1.7], shots: [], come: [], oya: null, met: false, ev: [], over: '' };
  }
  const gap = (r) => (r.last ? 0.3 : 0.95 - Math.min(0.5, r.e / 80)) * (r.oya ? 1.7 : 1);
  function spawn(r, l) {
    const u = r.rnd(), many = r.foes.filter((f) => f && f.k === 'aka').length, red = r.e < 5 ? 0 : r.last ? 0.5 : Math.min(0.42, 0.22 + r.e / 200);
    let k = 'ao'; if (r.e - r.kiAt > 7 && r.ext < EXTRA && r.left > 1.5 && u < 0.3) { k = 'ki'; r.kiAt = r.e; } else if (many < 2 && u > 1 - red) k = 'aka';
    r.foes[l] = { id: ++r.n, k, l, ph: 'up', t: 0, stay: k === 'ki' ? 1.5 : 0.35 + r.rnd() * 0.75, thr: 0, max: k === 'aka' ? 2 : 1 };
  }
  // 顔を出している・当てられる
  const open = (f) => f && !(f.ph === 'up' && f.t < 0.12) && !(f.ph === 'down' && f.t > 0.08);

  function shot(r, l) {                                                    // こちらの雪玉が、l の列に届いた
    const f = r.foes[l], o = r.oya;
    if (open(f)) { r.foes[l] = null; r.wait[l] = gap(r) * (0.7 + r.rnd() * 0.6); score(r, POINT[f.k], ['hit', f]); if (f.k === 'ki') { const s = Math.min(3, EXTRA - r.ext); r.ext += s; r.left += s; } return; }
    if (o && o.ph !== 'in' && o.l === l && o.move <= 0) { o.hp--; const dead = o.hp < 1; score(r, POINT.oya + (dead ? BEAT : 0), ['oya', o, dead]); if (dead) r.oya = null; return; }
    r.ev.push(['miss', l]);
  }
  function score(r, p, ev) {
    r.run++; r.hits++; p += Math.min(10, Math.floor(r.run / 10) * 2); if (r.last) p *= 2; r.pt += p; ev.push(p); r.ev.push(ev);
    if (r.run % HEAL === 0 && r.life < LIFE) { r.life++; r.ev.push(['heal']); }
  }
  function toss(r, l, sure, by, big = false) { const ok = sure || r.rnd() < 0.4; r.come.push({ l, ok, big, by, t: 0, d: sure ? COME : LOB, side: r.rnd() < 0.5 ? -1 : 1 }); r.ev.push(['toss', l, ok, big]); }

  function tick(r, dt) {
    if (r.over) return;
    r.e += dt; r.left -= dt; r.calm -= dt; r.safe = Math.max(0, r.safe - dt);
    if (!r.last && r.left <= 15) { r.last = true; r.ev.push(['last']); }
    // 顔を出す・隠れる
    const was = r.out; r.stun = Math.max(0, r.stun - dt); r.out = r.want >= 0 && r.stun <= 0;
    if (r.out) {
      if (!was) { r.cd = 0.1; r.load = 0; } if (r.lane !== r.want) { r.lane = r.want; r.cd = Math.max(r.cd, 0.1); }
      r.cd -= dt;
      if (r.cd <= 0) { if (r.ball > 0) { r.ball--; r.cd += EVERY; r.shots.push({ l: r.lane, t: 0 }); r.ev.push(['throw', r.lane]); } else { r.cd = 0.5; r.ev.push(['empty']); } }
    } else if (r.ball < BALLS && (r.load += dt) >= LOAD) { r.ball = BALLS; r.load = 0; r.ev.push(['load']); }
    for (const s of r.shots) s.t += dt; while (r.shots.length && r.shots[0].t >= FLY) shot(r, r.shots.shift().l);
    // 相手
    const busy = r.foes.filter((f) => f && f.ph === 'aim' && f.k === 'aka').length + (r.oya && r.oya.ph === 'aim' ? 1 : 0), w = warn(r.e, r.last);
    r.foes.forEach((f, l) => {
      if (!f) { if ((r.wait[l] -= dt) <= 0) spawn(r, l); return; }
      f.t += dt; const go = (ph) => { f.ph = ph; f.t = 0; };
      if (f.ph === 'up') { if (f.t > 0.2) go('stay'); }
      else if (f.ph === 'stay') { if (f.t > f.stay) { if (f.k === 'ki' || f.thr >= f.max) go('down'); else if (r.calm <= 0 && (f.k !== 'aka' || busy < (r.last ? 2 : 1))) { go('aim'); f.w = f.k === 'aka' ? w - COME : 0.55; r.calm = r.last ? 0.55 : Math.max(0.75, 1.5 - r.e / 60); r.ev.push(['aim', f, f.k === 'aka']); } else if (f.t > f.stay + 1.6) go('down'); } }
      else if (f.ph === 'aim') { if (f.t >= f.w) { f.thr++; toss(r, l, f.k === 'aka', `${f.id}a${f.thr - 1}`); go('after'); } }
      else if (f.ph === 'after') { if (f.t > 0.4) { f.stay = 0.3 + r.rnd() * 0.5; go('stay'); } }
      else if (f.t > 0.2) { r.foes[l] = null; r.wait[l] = gap(r) * (0.7 + r.rnd() * 0.6); if (f.k === 'ki') r.ev.push(['fled', l]); }
    });
    // 大将
    if (!r.met && r.e >= 32) { r.met = true; r.oya = { hp: OYA, l: 1, ph: 'in', t: 0, move: 0 }; r.ev.push(['boss']); }
    const o = r.oya; if (o) {
      o.t += dt; o.move = Math.max(0, o.move - dt);
      if (o.ph === 'in') { if (o.t > 1.2) { o.ph = 'stay'; o.t = 0; } }
      else if (o.ph === 'stay') { if (o.t > 1.1 && !busy) { o.ph = 'aim'; o.t = 0; r.ev.push(['aim', o, true]); } }
      else if (o.t >= 1.1 - COME) { toss(r, o.l, true, `o${o.l}`, true); o.ph = 'stay'; o.t = 0; o.l = (o.l + 1 + Math.floor(r.rnd() * 2)) % 3; o.move = 0.4; }
    }
    // こちらへ来る玉。顔を出していたら当たる
    for (const c of r.come) { c.t += dt; if (!c.done && c.t >= c.d + (r.out ? LATE : 0)) { c.done = true; const hit = c.ok && r.out && r.safe <= 0; r.ev.push([hit ? 'ow' : 'splat', c]); if (hit) { r.life--; r.run = 0; r.stun = 0.5; r.safe = 1.2; r.out = false; r.load = 0; if (r.life < 1) { r.over = '3回当たった'; return; } } } }
    r.come = r.come.filter((c) => !c.done);
    if (r.left <= 0) { r.left = 0; r.pt += r.life * KEEP; r.ev.push(['keep', r.life * KEEP]); r.over = '時間切れ'; }
  }
  // 画面を離れて戻ったとき：飛んでいる玉と、ねらっている相手は、やりなおす
  function back(r) { r.come = []; r.want = -1; r.calm = Math.max(r.calm, 0.8); for (const f of [...r.foes, r.oya]) if (f && f.ph === 'aim') { f.ph = 'stay'; f.t = 0; } }

  // 確認用：反応 rt 秒（ばらつき rs）、見落とし slip、欲ばり greed 秒（当たる何秒前まで投げつづけるか）の人の、点数
  function sim(rt, rs, slip, greed, rnd = Math.random) {
    const r = make(rnd), g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283), dt = 1 / 60, seen = new Map(), lag = (o) => { if (!seen.has(o)) seen.set(o, r.e + Math.max(0.17, rt + g() * rs) + (rnd() < slip ? 1.5 : 0)); return r.e >= seen.get(o); };
    let next = 0, re = 0;
    while (!r.over && r.e < 90) {
      const w = warn(r.e, r.last), dang = []; if (r.oya && r.oya.ph === 'stay' && r.oya.move > 0) seen.delete(`o${r.oya.l}`);
      for (const f of r.foes) if (f && f.k === 'aka' && f.ph === 'aim') { const k = `${f.id}a${f.thr}`; if (lag(k)) dang.push([f.l, w - f.t]); }
      if (r.oya && r.oya.ph === 'aim' && lag(`o${r.oya.l}`)) dang.push([r.oya.l, 1.1 - r.oya.t]);
      for (const c of r.come) if (c.ok && lag(c.d === COME ? c.by : c)) dang.push([-1, c.d - c.t]);
      const hide = dang.some(([l, s]) => s < greed || (l !== r.lane && s < greed + 0.35));
      if (r.ball < 1 && lag(`b${r.shots.length}${Math.floor(r.e * 2)}`)) re = 1; if (r.ball === BALLS) re = 0;
      if (hide || re) r.want = -1;
      else if (r.e >= next) { const c = r.foes.filter((f) => f && f.ph !== 'down' && lag(f.id)).sort((a, b) => ((b.ph === 'aim') - (a.ph === 'aim')) || POINT[b.k] - POINT[a.k]); r.want = c.length ? c[0].l : r.oya && r.oya.ph !== 'in' ? r.oya.l : r.ball < BALLS ? -1 : r.want; next = r.e + 0.12; }
      r.ev.length = 0; tick(r, dt);
    }
    return { pt: r.pt, sec: r.e, life: r.life, hits: r.hits, boss: r.met && !r.oya };
  }
  return { SEC, BALLS, LIFE, HEAL, KEEP, FLY, OYA, make, tick, back, open, sim };
})();

/* ───── 台 ───── */
(() => {
  const { BALLS, LIFE, FLY, OYA } = Yuki, LX = [-3.3, 0, 3.3], ME = [-0.95, 0, 0.95], FZ = -3.2, PZ = 6.4, NAME = ['左', 'まん中', '右'];
  let V = null, r = Yuki.make(), lane = 1; const held = [];                     // held: 押している列（あとから押したほうが先）
  const pad = Booth.mk('div', 'ar-three'), B3 = ['左', '中', '右'].map((t) => Booth.btn('primary bt-hold', t)); pad.append(...B3);
  const a = Arcade.open('yuki', {
    lead: '押しているあいだ、雪の壁から顔を出して投げる。離すと隠れて、雪玉を作りなおす。',
    w: 400, h: 330, go: '始める', hello: 'ベットを決めて、壁のうしろに入る。', swap: pad, space: false, unit: '点', at: [0, 3.6, 0],
    table: [[500, 0.2], [1000, 0.4], [1600, 0.7], [2300, 1], [2900, 1.2], [3400, 1.5], [3800, 2], [4200, 2.5], [4700, 3.5], [5200, 5]], house: [4500, 3200, 2100, 1300, 600],
    rules: ['「左」「中」「右」を押しているあいだ、その列へ投げつづけます（←↑→キー、画面の左・まん中・右を押しても）。押したまま指をすべらせると、列が変わります。', `雪玉は${BALLS}個。離して隠れると、すぐに作りなおせます。隠れているあいだは当たりません。`, '青い帽子は10点。山なりの玉を投げますが、よく外します。', '赤い帽子は30点。「！」が出たら、かならず当ててきます。投げる前に当てるか、隠れます。', '黄色い帽子は20点で、残り時間が3秒増えます（全部で15秒まで）。すぐに逃げます。', `途中で大将が出ます。${OYA}回当てると100点のおまけ。残り15秒からは、点が2倍です。`, `${LIFE}回当たると終わり。続けて${Yuki.HEAL}回当てると、1つ戻ります。時間まで残ると、残り1つにつき${Yuki.KEEP}点。`],
    begin() { reset(); }, ready() { reset(); }, live() { if (r.e > 0) Yuki.back(r); want(); }, release() { held.length = 0; want(); }, build,
  }), b = a.b;
  function reset() { r = Yuki.make(); held.length = 0; lane = 1; if (V) V.reset(); }
  // 残りの回数は、壁の右の小旗で見せる
  const show = () => b.show(`${a.score}点`, a.ph === 'play' ? `${Math.ceil(r.left)}秒　×${Arcade.x100(a.mult())}` : `×${Arcade.x100(a.mult())}`);
  a.show = () => show();
  function want() { r.want = held.length ? held[held.length - 1].l : -1; if (r.want >= 0) lane = r.want; B3.forEach((e, i) => e.classList.toggle('on', i === r.want)); }
  const drop = (k) => { const i = held.findIndex((h) => h.k === k); if (i >= 0) held.splice(i, 1); want(); };
  const press = (k, l) => { if (a.ph !== 'play') return; const h = held.find((q) => q.k === k); if (h) { if (h.l === l) return; h.l = l; } else held.push({ k, l }); want(); };

  // 起きたことを、音と絵にする
  function drain() {
    for (const [k, x, y, z] of r.ev.splice(0)) {
      if (k === 'throw') { V.toss(x); Sfx.slash(0.22); }
      else if (k === 'hit') { V.hit(x); Sfx.thud(0.5, x.k === 'aka' ? 1.3 : 1.7); Sfx.wood(0.35, 1 + Math.min(10, r.run % 25) * 0.05); Haptics.buzz(x.k === 'aka' ? 20 : 10); a.set(r.pt); b.pop(x.k === 'ki' ? `${y}　+3秒` : `${y}`, LX[x.l], 2.75, FZ, x.k === 'aka' ? 'just' : ''); if (x.k === 'ki') Sfx.lamp(); }
      else if (k === 'oya') { V.boss(y); Sfx.thud(0.8, 0.9); Haptics.buzz(y ? [30, 30, 90] : 18); a.set(r.pt); b.pop(`${z}`, LX[x.l], 4.6, -5.4, y ? 'big' : 'just'); if (y) { Sfx.gold(); Sfx.crowd(0.3); b.say('大将を倒した', 'win'); Progress.event('yukiOya'); } }
      else if (k === 'miss') { V.miss(x); Sfx.thud(0.12, 2); }
      else if (k === 'aim') { if (y) { Sfx.wood(0.7, 1.75); Sfx.wood(0.5, 2.1); } }
      else if (k === 'toss') { V.come(x, y, z); Sfx.slash(z ? 0.6 : 0.35); }
      else if (k === 'splat') { V.splat(x); Sfx.thud(x.big ? 0.8 : 0.4, x.big ? 0.9 : 1.4); }
      else if (k === 'ow') { V.ow(); Sfx.thud(1, 0.8); Haptics.buzz([60, 40, 90]); if (r.life > 0) b.say(`当たった　残り${r.life}`, 'lose'); }
      else if (k === 'load') { Sfx.pettan(0.35); if (r.e < 12 && r.stun <= 0) b.say('雪玉ができた'); }
      else if (k === 'empty') { b.say('雪玉がない　離して隠れる'); Sfx.tick(); }
      else if (k === 'heal') { b.say('続けて当てた　残りが1つ戻った', 'win'); Sfx.lamp(); }
      else if (k === 'boss') { b.say('大将が出た　12回当てる'); Sfx.lever(); Sfx.crowd(0.2); Thrill.on(1, 2200); }
      else if (k === 'last') { b.say('最後の15秒　点が2倍'); Sfx.lever(); Sfx.gold(); }
      else if (k === 'keep') { a.set(r.pt); if (x) b.pop(`残り${r.life}　+${x}`, 0, 3.4, 0, 'big'); }
    }
    if (r.over) { held.length = 0; want(); a.finish(r.life > 0 ? `時間まで残った　+${r.life * Yuki.KEEP}点` : r.over, r.life > 0 ? 'win' : 'lose', r.life > 0 ? 1.5 : 1.3); }
  }

  // 押す所：3つのボタン（すべらせてもよい）・絵の左、まん中、右・キー
  function touch(el, at) {
    el.addEventListener('pointerdown', (e) => { if (a.ph !== 'play') return; try { el.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ } press(`p${e.pointerId}`, at(e)); });
    el.addEventListener('pointermove', (e) => { if (held.some((h) => h.k === `p${e.pointerId}`)) press(`p${e.pointerId}`, at(e)); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => drop(`p${e.pointerId}`)); el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const third = (u) => (u < 0.36 ? 0 : u > 0.64 ? 2 : 1);
  touch(pad, (e) => { const q = pad.getBoundingClientRect(); return Math.max(0, Math.min(2, Math.floor(((e.clientX - q.left) / q.width) * 3))); });
  touch(b.box, (e) => { const q = b.box.querySelector('.stage3d').getBoundingClientRect(), F = Stage.F; return third(F ? (e.clientX - q.left - F.x) / F.w : (e.clientX - q.left) / q.width); });
  ['ArrowLeft', 'ArrowUp', 'ArrowRight'].forEach((k, l) => b.key(k, () => press(k, l), () => drop(k)));
  b.key('Space', () => { if (a.ph === 'idle' && !b.go.disabled) a.start(); else press('Space', lane); }, () => drop('Space'));

  function mura(x, w, h) {                                  // 雪の村。よく晴れた朝
    const q = Craft.seeded(41), { cut, brush, wash, tooth, kanban } = Craft, G = h * 0.66;
    wash(x, 0, 0, w, h * 0.36, ['#9dbcc6', '#a8c4cb', '#93b3bf'], q, 60); wash(x, 0, h * 0.3, w, h * 0.4, ['#c9d6d3', '#d5ddd6', '#bfcfcf'], q, 56);
    for (const [u, v, s] of [[0.12, 0.13, 1], [0.44, 0.07, 0.8], [0.8, 0.16, 1.1]]) for (let i = 0; i < 6; i++) brush(x, u * w - 150 * s + q() * 60, v * h + i * 13, u * w + 90 * s + q() * 90, v * h + i * 13 + 4, 17, '#ece8dc', q, 0.7);
    const M = [[0, 0.44], [0.1, 0.3], [0.2, 0.4], [0.31, 0.24], [0.44, 0.41], [0.55, 0.31], [0.66, 0.42], [0.8, 0.26], [0.92, 0.39], [1, 0.32]].map(([u, v]) => [u * w, v * h]); cut(x, [...M, [w, G], [0, G]], '#7f9aa4', q, 7);
    for (const i of [1, 3, 5, 7]) { const [X, Y] = M[i]; cut(x, [[X, Y - 3], [X + 88, Y + 62], [X + 40, Y + 52], [X + 14, Y + 84], [X - 22, Y + 54], [X - 92, Y + 70]], '#eee9dd', q, 4); }
    cut(x, [[0, G - 60], [w * 0.14, G - 100], [w * 0.3, G - 54], [w * 0.5, G - 92], [w * 0.7, G - 50], [w * 0.86, G - 96], [w, G - 58], [w, G + 30], [0, G + 30]], '#5f7a70', q, 9); for (let i = 0; i < 60; i++) { const X = q() * w, Y = G - 34 - q() * 40, s = 14 + q() * 14; cut(x, [[X, Y - s * 2.3], [X + s, Y + s * 0.6], [X - s, Y + s * 0.6]], q() < 0.5 ? '#4e685f' : '#587267', q, 2); cut(x, [[X, Y - s * 2.3], [X + s * 0.42, Y - s], [X - s * 0.5, Y - s * 0.8]], '#e6e3d8', q, 1); }
    for (const [u, s] of [[0.09, 1.15], [0.3, 0.8], [0.66, 0.86], [0.9, 1.2]]) {              // かやぶきの家
      const X = u * w, Y = G + 14, W = 118 * s, H = 60 * s; x.fillStyle = '#6a4f3a'; x.fillRect(X - W * 0.8, Y - H, W * 1.6, H + 8); for (let i = 0; i < 7; i++) { x.fillStyle = '#4a3527'; x.fillRect(X - W * 0.8 + (i * W * 1.6) / 6 - 3, Y - H, 6, H + 8); } x.fillStyle = '#e8d6a6'; x.fillRect(X - W * 0.42, Y - H * 0.8, W * 0.34, H * 0.55); x.fillRect(X + W * 0.14, Y - H * 0.8, W * 0.34, H * 0.55); for (const k of [-0.42, 0.14]) { x.fillStyle = '#4a3527'; x.fillRect(X + W * (k + 0.16), Y - H * 0.8, 4, H * 0.55); x.fillRect(X + W * k, Y - H * 0.55, W * 0.34, 4); }
      cut(x, [[X - W * 1.12, Y - H * 0.82], [X - W * 0.5, Y - H * 2.7], [X + W * 0.5, Y - H * 2.7], [X + W * 1.12, Y - H * 0.82]], '#8a6e4a', q, 4); cut(x, [[X - W * 0.98, Y - H * 1.12], [X - W * 0.5, Y - H * 2.84], [X + W * 0.5, Y - H * 2.84], [X + W * 0.98, Y - H * 1.12], [X + W * 0.6, Y - H * 1.3], [X + W * 0.2, Y - H * 1.12], [X - W * 0.3, Y - H * 1.32], [X - W * 0.7, Y - H * 1.1]], '#efeadd', q, 5); for (let i = 0; i < 9; i++) brush(x, X - W * 0.5 + (i / 8) * W, Y - H * 2.6, X - W * 0.8 + (i / 8) * W * 1.6, Y - H * 1.4, 4, 'rgba(120,140,146,.35)', q, 0.6);
    }
    for (const [u, v, s, c, t] of [[0.42, 0.34, 0.9, '#b23a26', '雪'], [0.585, 0.29, 0.7, '#2f5f86', '氷']]) { const X = u * w, Y = v * h, k = 46 * s; x.save(); x.translate(X, Y); x.rotate(0.14); x.fillStyle = '#efe4c8'; x.fillRect(-k, -k * 1.2, k * 2, k * 2.4); x.strokeStyle = c; x.lineWidth = 7; x.strokeRect(-k, -k * 1.2, k * 2, k * 2.4); kanban(x, t, 0, 0, 68 * s, c, '#efe4c8', q); x.restore(); x.strokeStyle = 'rgba(60,50,40,.55)'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(X, Y + k * 1.2); x.quadraticCurveTo(X + 30, G - 130, X + 90, G); x.stroke(); for (const d of [-1, 1]) brush(x, X + d * k * 0.6 - 8, Y + k * 1.2, X + d * k * 0.6 + 26, Y + k * 3, 7, '#efe4c8', q, 0.3); }
    wash(x, 0, G + 12, w, h - G, ['#dfe0d8', '#e8e6dc', '#d3d8d4'], q, 40); cut(x, [[0, G + 30], [w * 0.14, G + 2], [w * 0.3, G + 22], [w * 0.52, G + 6], [w * 0.72, G + 24], [w * 0.88, G + 4], [w, G + 24], [w, G + 70], [0, G + 70]], '#e9e6db', q, 5); tooth(x, w, h, q, 1.2);
  }
  function build() {
    const { box, cyl, ball, lathe, slab, plane, paint, lin } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 30, w: 400, h: 330, cam: [0, 4.7, 14.8], at: [0, 1.75, 0], r: 9, bg: 0xb9cdd0, sun: [-7, 12, 9], k: 1.05, hemi: 1.0 });
    plane(46, 23, new THREE.MeshBasicMaterial({ map: paint(2048, 1024, mura) }), scene, 0, 4.1, -12).receiveShadow = false;
    Stage.bin().add(box(64, 0.4, 34), 0xdad9d0, 0, -0.2, 0).mesh(mat('snow', { size: 2 }), scene).castShadow = false;
    const snow = mat('snow'), pt = mat('paint'), wood = mat('wood'), woodY = mat('wood', { axis: 'y' }), q0 = Craft.seeded(9), S = Stage.bin(), W = Stage.bin(), P = Stage.bin(), WY = Stage.bin();
    // 雪の壁：積んだ雪のかたまり。手前がこちら、奥の3つが相手
    const wall = (cx, z, n, rows, bw, bh, c1, c2) => { for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) S.add(slab(bw * 0.97, bh * 0.96, 0.7, 0.1, 0.06), q0() < 0.5 ? c1 : c2, cx + (i - (n - 1 - (j % 2)) / 2) * bw, bh * (j + 0.5), z + (q0() - 0.5) * 0.08, 0, (q0() - 0.5) * 0.05, (q0() - 0.5) * 0.03); };
    wall(0, 5.3, 9, 2, 0.86, 0.5, 0xe6e4da, 0xd4d9d7); for (const [i, z] of [[0, FZ + 0.75], [1, FZ + 0.75], [2, FZ + 0.75]]) wall(LX[i], z, 3, 2, 0.8, 0.46, 0xe9e6dc, 0xccd5d5);
    for (let i = 0; i < 26; i++) S.add(ball(1, 14, 10), i % 3 ? 0xe4e2d8 : 0xcdd4d3, (i % 2 ? 1 : -1) * (4.9 + q0() * 7), -0.14, -9 + q0() * 11, 0, q0() * 3, 0, [0.9 + q0() * 1.1, 0.3 + q0() * 0.4, 0.9]);
    // 雪だるま・かまくら・木・のぼり
    S.add(ball(0.62, 22, 16), 0xe9e6dc, -5.5, 0.5, -1.5); S.add(ball(0.44, 20, 14), 0xeeebe0, -5.5, 1.34, -1.46); for (const s of [-1, 1]) P.add(ball(0.05, 8, 6), 0x2b2320, -5.5 + s * 0.15, 1.42, -1.05); P.add(cyl(0.01, 0.34, 8, 0.05), 0xc8632c, -5.5, 1.32, -0.9, Math.PI / 2); P.add(cyl(0.3, 0.34, 16, 0.24), 0xa83a26, -5.5, 1.86, -1.48, 0.1); W.add(cyl(0.025, 1, 6), 0x5b3f2c, -5.02, 0.86, -1.4, 0, 0, -0.9);
    S.add(ball(1.7, 28, 18), 0xe6e4da, 6.6, 0, -5.4, 0, 0, 0, [1, 1.05, 1]); P.add(ball(0.72, 18, 12), 0x54616a, 6.15, 0.32, -4.15, 0, -0.3, 0, [1, 1.15, 0.6]); P.add(cyl(0.16, 0.34, 12), 0xe2b96a, 6.05, 0.3, -3.62);
    for (const [x, z, s] of [[-7.4, -5.6, 1.2], [-6.6, -7.4, 0.95], [8.2, -7.2, 1.15]]) { WY.add(cyl(0.16 * s, 1.2 * s, 8), 0x5b3f2c, x, 0.5 * s, z); for (let i = 0; i < 3; i++) { P.add(new THREE.ConeGeometry((1.15 - i * 0.28) * s, 1.3 * s, 9), 0x4e6e5c, x, (1.5 + i * 0.8) * s, z); S.add(new THREE.ConeGeometry((0.86 - i * 0.22) * s, 0.72 * s, 9), 0xe9e6dc, x, (1.86 + i * 0.8) * s, z); } }
    for (const s of [-1, 1]) WY.add(cyl(0.05, 4.4, 8), 0x6b4a30, s * 5.0, 2.2, -4.6); S.mesh(snow, scene); W.mesh(wood, scene); P.mesh(pt, scene); WY.mesh(woodY, scene);
    ['雪合戦', '三本勝負'].forEach((s, i) => { const m = plane(0.86, 3.0, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2, map: paint(172, 600, (x, w, h) => { const q = Craft.seeded(4 + i), c = i ? '#2f5f86' : '#a83a26'; Craft.wash(x, 0, 0, w, h, [c, c], q, 30); x.fillStyle = '#efe4c8'; x.fillRect(12, 0, 8, h); const l = [...s]; l.forEach((t, k) => Craft.kanban(x, t, w * 0.56, (h * (k + 0.6)) / (l.length + 0.2), l.length > 3 ? 112 : 128, '#efe4c8', c, q)); Craft.tooth(x, w, h, q); }) }), scene, i ? 5.48 : -4.52, 2.75, -4.6); m.castShadow = true; });

    // 人：毛糸の帽子をかぶったペンギン
    const cap = (c, c2) => { const g = new THREE.Group(), n = Stage.bin(); n.add(lathe([[0.7, 0.1], [0.72, 0.24], [0.6, 0.5], [0.38, 0.68], [0.001, 0.76]], 26), c); n.add(cyl(0.735, 0.2, 26), c2, 0, 0.16, 0); for (let i = 0; i < 26; i++) { const t = (i / 26) * 6.283; n.add(box(0.05, 0.19, 0.03), c, Math.sin(t) * 0.735, 0.16, Math.cos(t) * 0.735, 0, t, 0); } n.add(ball(0.17, 14, 10), c2, 0, 0.84, 0); n.mesh(mat('cloth', { size: 1 }), g); g.rotation.x = -0.12; return g; };
    const pen = (o, s, hat) => { const p = Figures.penguin(o); Craft.hariko(p.root); p.root.scale.setScalar(s); if (hat) p.head.add(hat); scene.add(p.root); return p; };
    const me = pen({ body: 0x2a3550, color: 0xd2a02f }, 0.9, cap(0xe8ddc2, 0xa83a26)), sh = Craft.blob(scene, 1.2);
    const CAPS = { ao: [0x3d6f96, 0xe8ddc2], aka: [0xb23a26, 0xe8ddc2], ki: [0xdca52c, 0x7a4a2c] }, BODY = [0x4a5a52, 0x5a4a44, 0x46566a];
    const cast = LX.map((x, l) => Object.fromEntries(Object.entries(CAPS).map(([k, c]) => { const p = pen({ body: BODY[(l + (k === 'aka' ? 1 : k === 'ki' ? 2 : 0)) % 3], color: c[0] }, 0.86, cap(...c)); p.root.visible = false; p.root.position.set(x, 0, FZ); return [k, { p, id: 0, y: 0, down: 0 }]; })));
    const oya = pen({ body: 0x3a2f2a, color: 0xb23a26 }, 1.45), kasa = Stage.bin().add(lathe([[1.0, 0.06], [0.98, 0.12], [0.16, 0.66], [0.001, 0.7]], 26), 0xc2a05a).mesh(mat('wood', { axis: 'y', side: THREE.DoubleSide }), oya.head); kasa.position.y = 0.16; const mino = Stage.bin(); for (let i = 0; i < 26; i++) { const t = (i / 26) * 6.283; mino.add(cyl(0.035, 0.8, 5, 0.12), i % 2 ? 0xb08d50 : 0xc2a05a, Math.sin(t) * 0.74, 1.32, Math.cos(t) * 0.7, Math.cos(t) * -0.3, 0, Math.sin(t) * 0.3); } mino.mesh(woodY, oya.tilt); oya.root.visible = false;
    // 予告の札・時間の札
    const plate = (s, t, c) => { const m = plane(s * (t.length > 1 ? 1.7 : 1), s, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, map: paint(t.length > 1 ? 256 : 160, t.length > 1 ? 150 : 160, (x, w, h) => { const q = Craft.seeded(3); Craft.cut(x, [[6, 8], [w - 8, 5], [w - 5, h - 9], [9, h - 5]], c, q, 3); Craft.cut(x, [[16, 18], [w - 18, 15], [w - 16, h - 18], [18, h - 16]], '#f2e8d0', q, 3); Craft.kanban(x, t, w / 2, h / 2, t.length > 1 ? 74 : 128, c, '#f2e8d0', q, t.length > 1 ? -0.2 : 0); }) }), scene, 0, 0, 0); m.renderOrder = 9; m.receiveShadow = false; m.visible = false; return m; };
    const bang = LX.map(() => plate(0.95, '！', '#b0321f')), plus = LX.map(() => plate(0.6, '+3秒', '#9a6a14')), bangO = plate(1.3, '！', '#b0321f');
    // 雪玉：壁の上の6個・投げる玉・来る玉。小旗は残り
    const sb = new THREE.IcosahedronGeometry(0.17, 2), sm = mat('snow', { vertexColors: false, color: lin(0xf2f0e8) }), one = (g = sb) => { const m = new THREE.Mesh(g, sm); m.castShadow = true; m.visible = false; scene.add(m); return m; };
    const stock = Array.from({ length: BALLS }, (_, i) => { const m = one(); m.visible = true; m.position.set(-2.75 + (i % 3) * 0.36 + (i > 2 ? 0.02 : 0), 1.14 + (i > 2 ? 0 : 0), 5.28 + (i > 2 ? 0.32 : 0)); return m; });
    const flags = Array.from({ length: LIFE }, (_, i) => { const g = new THREE.Group(), n = Stage.bin(); n.add(cyl(0.022, 0.8, 6), 0x6b4a30, 0, 0.4, 0); n.mesh(woodY, g); const f = Stage.bin(); f.add(box(0.25, 0.22, 0.02), 0xb23a26, 0.135, 0.67, 0); f.mesh(mat('cloth', { size: 1 }), g); g.position.set(1.95 + i * 0.36, 0.95, 5.35); scene.add(g); return g; });
    const fly = Array.from({ length: 6 }, () => ({ m: one(), t: -1 })), inc = Array.from({ length: 6 }, () => ({ m: one(), c: null }));
    const splatM = plane(3.4, 3.4, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, map: paint(512, 512, (x, w) => { const q = Craft.seeded(15); for (let i = 0; i < 90; i++) { const t = q() * 6.283, d = q() * q() * w * 0.44, s = 8 + (1 - d / (w * 0.44)) * 54 * q(); x.fillStyle = q() < 0.7 ? '#f3f0e6' : '#cfd9da'; x.beginPath(); x.ellipse(w / 2 + Math.cos(t) * d, w / 2 + Math.sin(t) * d, s, s * (0.6 + q() * 0.4), t, 0, 7); x.fill(); } }) }), camera, 0, 0, -6); scene.add(camera); splatM.renderOrder = 10; splatM.visible = false; splatM.receiveShadow = false;
    const powder = Craft.bits(scene, new THREE.DodecahedronGeometry(0.08, 0), new THREE.MeshStandardMaterial({ color: lin(0xf0ede4), roughness: 1 }), 140, 11);

    let thr = 1, shake = 0, splat = 0, px = 0, py = 1, seenOya = 0, oh = 0, ob = 0, fallO = 0, last = 0; const E = Stage.ease;
    const put = (e, y, tilt = 0) => { e.p.root.visible = y > -1.95; e.p.root.position.y = y; e.p.root.rotation.x = tilt; };
    V = {
      reset() { cast.forEach((c) => Object.values(c).forEach((e) => { e.down = 0; e.id = 0; put(e, -2); })); bang.concat(plus, bangO).forEach((m) => { m.visible = false; }); for (const f of fly) { f.t = -1; f.m.visible = false; } for (const f of inc) { f.c = null; f.m.visible = false; } oya.root.visible = false; fallO = oh = splat = shake = 0; thr = 1; },
      toss(l) { const f = fly.find((v) => v.t < 0) || fly[0]; f.t = 0; f.l = l; f.a = [ME[l] + 0.5, 2.2, PZ - 0.3]; const o = r.oya && !Yuki.open(r.foes[l]) && r.oya.l === l; f.b = o ? [LX[l], 2.7, -5.2] : [LX[l], 1.75, FZ + 0.2]; f.m.visible = true; thr = 0; },
      hit(f) { const e = cast[f.l][f.k]; e.down = 0.0001; e.y0 = e.p.root.position.y; powder.emit(16, LX[f.l], 1.8, FZ + 0.5, 3, 3.6); },
      boss(dead) { oh = 1; powder.emit(dead ? 40 : 18, oya.root.position.x, 2.8, -4.7, 4, 4.5); if (dead) { fallO = 0.0001; shake = 0.6; } },
      miss(l) { powder.emit(4, LX[l], 1.5, FZ - 0.4, 1.4, 2); },
      come() { const c = r.come[r.come.length - 1], f = inc.find((v) => !v.c) || inc[0]; f.c = c; f.big = c.big; f.l = c.l; f.m.visible = true; f.m.scale.setScalar(c.big ? 2.3 : 1.15); const z = c.big ? -5 : FZ + 0.3; f.a = [LX[c.l] - 0.4, c.big ? 4 : 2.3, z]; f.b = c.ok ? null : [c.side * (2.3 + (c.id || 0)), 1.6, 6.2]; },
      splat(c) { const p = c.ok ? [px, 1.1, 5.0] : [c.side * 2.3, 0.9, 5.2]; powder.emit(c.big ? 26 : 10, ...p, 2.4, 3.2); if (c.big) shake = 0.5; },
      ow() { splat = 1; shake = 1; powder.emit(26, px, 2, PZ - 0.4, 3, 3.5); }, view: () => ({ px, py }), cast,
    };
    V.reset();
    return {
      scene, camera, exposure: 1.02,
      update(dt0, t) {
        const dt = a.step(dt0); if (dt && !r.over) { Yuki.tick(r, dt); drain(); }
        const play = a.ph === 'play', end = a.ph === 'end'; if (play) { show(); const s = Math.ceil(r.left); if (s !== last) { last = s; if (s <= 5 && s > 0 && r.e > 1) Sfx.tick(); } }
        // 相手
        cast.forEach((c, l) => {
          const f = r.foes[l]; let mark = 0, tag = false;
          for (const [k, e] of Object.entries(c)) {
            const p = e.p;
            if (f && f.k === k) {
              e.down = 0; const y = f.ph === 'up' ? -1.9 * (1 - E.out(Math.min(1, f.t / 0.2))) : f.ph === 'down' ? -1.9 * Math.min(1, f.t / 0.2) : 0, aim = f.ph === 'aim', after = f.ph === 'after';
              put(e, y); p.pose(k === 'ki' ? 'watch' : 'idle', t + l, dt0); p.root.rotation.z = 0; p.root.position.x = LX[l] + (k === 'ki' ? Math.sin(f.t * 9) * 0.22 : 0); p.root.rotation.y = -LX[l] * 0.05;
              if (aim) { const u = Math.min(1, f.t / 0.16); p.R.rotation.x = -2.8 * u; p.R.rotation.z = 0.25; p.tilt.rotation.x = -0.16 * u; if (k === 'aka') { mark = u; p.root.position.x += Math.sin(t * 46) * 0.03; } } else if (after) { p.R.rotation.x = -0.9 * (1 - f.t / 0.4); p.tilt.rotation.x = 0.3 * (1 - f.t / 0.4); }
              tag = k === 'ki' && f.ph !== 'down';
            } else if (e.down) { e.down += dt0; const d = e.down; p.pose('lose', t, dt0); p.root.rotation.z = d * 2.2 * (l === 0 ? 1 : -1); put(e, (e.y0 || 0) + d * 3.4 - d * d * 15, -d * 1.6); if (d > 0.6) { e.down = 0; put(e, -2); } } else if (p.root.visible) put(e, Math.max(-2, p.root.position.y - dt0 * 10));
          }
          bang[l].visible = mark > 0; if (mark) { bang[l].position.set(LX[l], 3.05, FZ + 0.6); bang[l].scale.setScalar(1.5 - 0.5 * mark); bang[l].rotation.z = -0.06; }
          plus[l].visible = tag; if (tag) plus[l].position.set(LX[l], 2.9, FZ + 0.6);
        });
        // 大将
        const o = r.oya; oh = Math.max(0, oh - dt0 * 5);
        if (o) { oya.root.visible = true; seenOya = o.l; const rise = o.ph === 'in' ? E.out(Math.min(1, o.t / 0.9)) : 1; if (o.ph === 'in') ob = LX[o.l]; ob += (LX[o.l] - ob) * Math.min(1, dt0 * 9); oya.pose('idle', t, dt0); oya.root.position.set(ob, -3.4 * (1 - rise) + Math.abs(Math.sin(o.move * 8)) * 0.4, -5.6); oya.root.rotation.set(-oh * 0.18, 0, Math.sin(t * 50) * oh * 0.05); const u = o.ph === 'aim' ? Math.min(1, o.t / 0.25) : 0; oya.R.rotation.x = -2.8 * u; bangO.visible = u > 0; bangO.position.set(ob + (ob > 1 ? -1.5 : 1.5), 4.0, -4.4); bangO.scale.setScalar(1.5 - 0.5 * u); }
        else { bangO.visible = false; if (fallO) { fallO += dt0; oya.pose('lose', t, dt0); oya.root.rotation.x = -Math.min(1.5, fallO * 2.4); oya.root.position.y = -fallO * fallO * 1.6; if (fallO > 1.4) { fallO = 0; oya.root.visible = false; } } else if (oya.root.visible) oya.root.position.y -= dt0 * 5; if (oya.root.position.y < -4) oya.root.visible = false; }
        // こちら
        const out = play && r.out, tx = ME[out ? r.lane : lane]; px += (tx - px) * Math.min(1, dt0 * 20); py += ((out || !play ? 1 : 0) - py) * Math.min(1, dt0 * 22); thr = Math.min(1, thr + dt0 / 0.22);
        me.pose(end ? (r.life > 0 ? 'win' : 'lose') : 'idle', t, dt0); me.root.position.set(px, -1.05 * (1 - py), PZ); me.root.scale.set(0.9 + (1 - py) * 0.05, 0.9 - (1 - py) * 0.12, 0.9); me.root.rotation.set(0, end ? 0.4 : Math.PI - (out ? (LX[r.lane] / 9.6) : 0), Math.sin(t * 44) * shake * 0.07); sh.position.set(px, 0.012, PZ);
        if (out) { me.R.rotation.x = -2.6 + E.out(thr) * 2.0; me.R.rotation.z = 0.35; me.tilt.rotation.x = 0.22 * (1 - thr) + 0.05; } else if (play) me.tilt.rotation.x = 0.4;
        stock.forEach((m, i) => { const on = i < r.ball, k = r.load > 0 && !on ? r.load / 0.4 : on ? 1 : 0; m.visible = k > 0.05; m.scale.setScalar(k); }); flags.forEach((g, i) => { const on = i < r.life; g.rotation.x += ((on ? 0 : -1.7) - g.rotation.x) * Math.min(1, dt0 * 9); g.rotation.z = on ? Math.sin(t * 2 + i) * 0.03 : 0; });
        // 玉
        for (const f of fly) if (f.t >= 0) { f.t += dt || (play ? 0 : dt0); const k = Math.min(1, f.t / FLY); f.m.position.set(f.a[0] + (f.b[0] - f.a[0]) * k, f.a[1] + (f.b[1] - f.a[1]) * k + Math.sin(k * Math.PI) * 0.5, f.a[2] + (f.b[2] - f.a[2]) * k); f.m.rotation.x = -k * 7; if (k >= 1) { f.t = -1; f.m.visible = false; } }
        for (const f of inc) if (f.c) { const c = f.c, k = Math.min(1, c.t / c.d), B = f.b || [px, r.out ? 2.1 : 1.15, r.out ? PZ - 0.5 : 5.2]; f.m.position.set(f.a[0] + (B[0] - f.a[0]) * k, f.a[1] + (B[1] - f.a[1]) * k + Math.sin(k * Math.PI) * (c.d > 0.4 ? 1.5 : 0.35), f.a[2] + (B[2] - f.a[2]) * k); f.m.rotation.x = k * 9; if (c.done || !r.come.includes(c)) { f.c = null; f.m.visible = false; } }
        shake = Math.max(0, shake - dt0 * 2.6); splat = Math.max(0, splat - dt0 * 1.3); splatM.visible = splat > 0; splatM.material.opacity = Math.min(1, splat * 1.6); splatM.position.y = 0.1 - (1 - splat) * 0.35;
        const sk = Stage.calm ? 0 : shake * 0.13, u = px * 0.22; camera.position.set(u + Math.sin(t * 57) * sk, 4.7 - (1 - py) * 0.35 + Math.cos(t * 49) * sk, 14.8); camera.lookAt(u * 0.5, 1.75, 0);
        powder.tick(dt0, 0.05);
      },
    };
  }
  Games.yuki.a = a; Games.yuki.run = () => r; Games.yuki.press = press; Games.yuki.drop = drop; Games.yuki.V = () => V;
})();
