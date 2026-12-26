'use strict';

/*
 * お楽しみ会（4階）の台。25種目から1つ選ぶ「1種目」、つづけて5つ戦う「5番勝負」、8つの関門を抜ける「勝ち抜き」。
 * 進み方：種目の札 → よーい → 勝負 → そこまで → 4位から順に発表 → 払い戻し。
 * ルールと配当は party.js・party2.js、会場は ptstage.js、種目の絵は ptset1.js〜ptset4.js。
 */
(() => {
  const { mk, btn, row, num } = Booth, KEY = 'coinpark.party', { LIST, by, WHO, CSS, LV, FIVE, PTS, ROAD, MARK } = Party, N = [0, 1, 2, 3], KIN = [['体をうごかす', ['flag', 'maruta', 'tama', 'oni', 'spot', 'sori', 'buranko', 'obon']], ['ねらう・見ぬく', ['yasai', 'tokei', 'omori', 'shashin', 'fusen', 'aruki', 'koppu', 'kaidan', 'toro']], ['対戦・協力', ['demae', 'mado', 'kudamono', 'maneko', 'maki', 'kakure', 'nawa', 'boat']]], FORM = (g) => (g.pair ? 'ふたり' : g.form === 'duo' ? '1対1' : g.duel ? '1対3' : '');
  const keep = (() => { try { const v = JSON.parse(store.get(KEY, 'null')); if (v && typeof v === 'object') return { st: {}, best: {}, ...v }; } catch { /* こわれていたら、はじめから */ } return { st: {}, best: {}, lv: 1, id: 'flag', mode: 'one', run: null, cup: 0 }; })(), save = () => store.set(KEY, JSON.stringify(keep));
  if (!by[keep.id]) keep.id = 'flag'; if (!(keep.lv >= 0 && keep.lv < 3)) keep.lv = 1; if (keep.road && !(Array.isArray(keep.road.used) && keep.road.k >= 0 && keep.road.k <= ROAD.N && keep.road.hp >= 0 && keep.road.bet > 0)) keep.road = null; if (keep.road && keep.road.two && !(keep.road.two.length === 2 && keep.road.two.every((i) => by[i]))) keep.road.two = null; if (keep.run && !(Array.isArray(keep.run.ids) && keep.run.ids.every((i) => by[i]) && keep.run.n < 5)) keep.run = null;
  let S = null, R = null, ph = 'idle', pt = 0, seen = 0, hold = 0, rank = null, shown = 0, cur = by[keep.id], spin = null, final = false, tab = Math.max(0, KIN.findIndex((k) => k[1].includes(keep.id)));
  const I = Party.none(), held = new Set(); let pressA = 0, tA = 0, stick = null, wantPick = -1;

  const mid = () => keep.run || keep.road;      // 途中の「5番勝負」か「勝ち抜き」

  /* ───── 部品 ───── */
  const modeB = [['one', '1種目'], ['five', '5番勝負'], ['road', '勝ち抜き']].map(([id, t]) => { const e = btn('seg', t); e.dataset.mode = id; e.addEventListener('click', () => mode(id)); return e; }), modes = row('pt-modes', '遊び方', ...modeB);
  const tiles = LIST.map((g) => { const e = btn('pt-tile'), c = mk('canvas'); c.width = 240; c.height = 168; const x = c.getContext('2d'); x.scale(2, 2); PartyStage.SETS[g.id].icon(x); e.append(c, mk('b', '', g.tile || g.name), mk('i', 'pt-hanko', g.pair ? '花' : '1')); if (FORM(g)) e.append(mk('span', 'pt-form', FORM(g))); e.dataset.id = g.id; e.addEventListener('click', () => pick(g.id)); return e; }), grid = mk('div', 'pt-grid'), tabB = KIN.map(([t], i) => { const e = btn('seg', t); e.addEventListener('click', () => { if (b.busy) return; tab = i; info(); }); return e; }), tabs = row('pt-kind', '種目の種類', ...tabB); { const o = KIN.flatMap((k) => k[1]); grid.append(...tiles.slice().sort((p, q) => o.indexOf(p.dataset.id) - o.indexOf(q.dataset.id))); }
  const about = mk('div', 'pt-five'), lvB = LV.map((t, i) => { const e = btn('seg', t); e.addEventListener('click', () => level(i)); return e; }), lvRow = row('pt-lv', '相手の強さ', ...lvB), odds = mk('p', 'pt-odds');
  const keys = mk('div', 'pt-keys'), other = btn('seg pt-other', '種目をえらぶ'); other.hidden = true; other.addEventListener('click', () => { if (b.busy) return; clear(); info(); lead(); });
  const b = Booth.open('party', {
    lead: '25の小さな種目。1位になると、はんこがもらえる。', w: 400, h: 310, bets: [10, 50, 100, 500], go: 'はじめる', swap: keys, keys: [other], space: false, panel: [modes, tabs, grid, about, lvRow, odds],
    text: (q) => (keep.run ? `${keep.run.n + 1}種目めへ` : keep.road ? `${keep.road.k + 1}つ目の関門へ` : `${ph === 'done' ? 'もう一度　' : ''}${keep.mode === 'five' ? '5番勝負' : keep.mode === 'road' ? '勝ち抜き' : cur.tile || cur.name}（${num(q.bet)}）`), free: () => !!mid(), start, release: loose, onBet: info,
    rules: ['「1種目」は、好きな種目を1つ選んで勝負します。順位や出来に合わせてコインが戻ります。', '「5番勝負」は、5つの種目を続けて戦います。1位から順に5点・3点・2点・1点。合計点の順位でコインが戻ります。賭けるのは、最初の1回だけです。', '「勝ち抜き」は、8つの関門に順に挑みます。2つの札から種目を選び、3回失敗すると終わりです。抜けた関門の数に合わせてコインが戻ります。賭けるのは、最初の1回だけです。', '遊びの形は4つ。4羽で順位を争うもの、1対1、1対3、相棒と力を合わせるものがあります。1対3は、どちらの側になるかをくじで決めます。', '相手の強さは3つ。強いほど、もらえるコインが増えます。1・3・5かいだんとトロッコとかくれんぼ、相棒と力を合わせる種目は、強さを選べません。', '動かす種目は、絵をなぞるか、矢印キー（WASD）で動きます。ボタンはスペースキー、2つめのボタンはXキー、番号のボタンは数字キーです。', '1位（相棒と遊ぶ種目は花まる）になった種目には、はんこがつきます。25個そろえてみてください。', '遊びの形は、Wii Party のミニゲームを参考にしています。任天堂とは関係のない、非公式のものです。'],
    build,
  });
  const chips = N.map((i) => { const e = mk('div', 'pt-chip'), t = mk('b', '', WHO[i]), v = mk('span', '', ''); e.style.setProperty('--c', CSS[i]); e.append(t, v); e.v = v; return e; }), bar = mk('div', 'pt-bar'), clock = mk('div', 'pt-clock'), big = mk('div', 'pt-big'), card = mk('div', 'pt-card'), table = mk('div', 'pt-table'); bar.append(...chips); for (const e of [bar, clock, big, card, table]) { e.hidden = true; b.hud.append(e); }
  card.addEventListener('click', () => { if (ph === 'card' && pt > 0.4) pt = 99; });

  const stamps = () => LIST.filter((g) => keep.st[g.id]).length;
  const lamps = (hp) => { const o = mk('span', 'pt-lamps'); o.setAttribute('aria-label', `あと${hp}回`); for (let i = 0; i < ROAD.HP; i++) o.append(mk('i', i < hp ? 'on' : '')); return o; }, gates = (k) => { const o = mk('div', 'pt-gates'); for (let i = 0; i < ROAD.N; i++) o.append(mk('i', i < k ? 'on' : i === k ? 'now' : '', String(i + 1))); return o; };
  function info() {
    const run = keep.run, rd = keep.road, road = keep.mode === 'road' || rd, five = !road && (keep.mode === 'five' || run), one = !five && !road, p = five ? FIVE[run ? run.lv : keep.lv] : Party.pay(cur, keep.lv), bet = mid() ? mid().bet : b.bet;
    tiles.forEach((e) => { const g = by[e.dataset.id], on = one && g === cur; e.hidden = !KIN[tab][1].includes(g.id); e.classList.toggle('on', on); e.setAttribute('aria-pressed', String(on)); e.classList.toggle('got', !!keep.st[g.id]); });
    modeB.forEach((e) => { const on = e.dataset.mode === (run ? 'five' : rd ? 'road' : keep.mode); e.classList.toggle('active', on); e.setAttribute('aria-pressed', String(on)); }); lvB.forEach((e, i) => { const on = i === (run ? run.lv : keep.lv); e.classList.toggle('active', on); e.setAttribute('aria-pressed', String(on)); });
    tabB.forEach((e, i) => { e.classList.toggle('active', i === tab); e.setAttribute('aria-pressed', String(i === tab)); });
    grid.hidden = tabs.hidden = !one; about.hidden = one; lvRow.hidden = !!road || (one && (cur.kind === 'luck' || !!cur.pair)); odds.textContent = road ? [5, 6, 7, 8].map((k) => `${k}つ ${num(bet * ROAD.PAY[k])}枚`).join('　') : one && cur.duel ? `勝てば${num(bet * p[0])}枚` : p.map((m, i) => [m, i]).filter(([m]) => m).map(([m, i]) => `${one && cur.pair ? MARK[i] : `${i + 1}位`} ${num(bet * m)}枚`).join('　');
    if (road) about.replaceChildren(...(rd ? [mk('b', '', `つぎは、${rd.k + 1}つ目の関門`), lamps(rd.hp), gates(rd.k)] : [mk('b', '', '8つの関門を、順に抜ける'), mk('p', '', '2つの札から、挑む種目を選ぶ。相手は、だんだん強くなる。'), mk('p', '', '3回失敗すると、そこで終わり。'), mk('p', '', `いちばん遠く ${keep.far || 0}つ　突破 ${keep.clear || 0}回`)]));
    if (five) { const st = stamps(); about.replaceChildren(...(run ? [mk('b', '', `${run.n}種目おわり`), score(run)] : [mk('b', '', '5つの種目を、続けて戦う'), mk('p', '', '種目は、くじで決まる。1位5点、2位3点、3位2点、4位1点。'), mk('p', '', `優勝 ${keep.cup || 0}回　はんこ ${st}／${LIST.length}`)])); }
    b.sec.classList.toggle('pt-mid', !!mid()); if (S) b.refresh();
  }
  const score = (run) => { const o = mk('div', 'pt-sum'); [...N].sort((x, y) => run.pts[y] - run.pts[x]).forEach((i) => { const e = mk('span', i ? '' : 'me', `${WHO[i]} ${run.pts[i]}点`); e.style.setProperty('--c', CSS[i]); o.append(e); }); return o; };
  function mode(id) { if (b.busy || mid()) return; keep.mode = id; save(); clear(); info(); }
  function level(i) { if (b.busy || mid()) return; keep.lv = i; save(); info(); }
  function pick(id) { if (b.busy) return; cur = by[id]; keep.id = id; tab = Math.max(0, KIN.findIndex((k) => k[1].includes(id))); save(); clear(); info(); lead(); const g = cur; if (S) setTimeout(() => { if (cur === g && ph === 'idle' && !b.busy) stage(g); }, 30); }      // 札の色を先に変えてから、会場を組む
  // 発表のあとは、絵を大きく見せたまま、つぎを選べるようにする
  function after(on) { other.textContent = keep.mode !== 'one' ? 'えらびなおす' : '種目をえらぶ'; b.sec.classList.toggle('pt-after', on); other.hidden = !on; if (S) b.refresh(); }
  const lead = () => b.say(mid() ? '続きから遊べます。' : keep.mode === 'road' ? '8つの関門を、いくつ抜けられるか。' : keep.mode === 'five' ? 'くじで決まる5種目で、合計点を競う。' : PartyStage.SETS[cur.id].one + '。');
  function clear() { table.hidden = true; card.hidden = true; table.classList.remove('sum'); after(false); if (ph === 'done') { ph = 'idle'; bar.hidden = true; if (S && !mid() && keep.mode === 'one') stage(cur); } }
  function stage(g) { R = S.R = Party.fresh(g, keep.lv); S.live = false; S.use(g.id); S.cur.fresh(R); S.snap(); S.tag.visible = true; }

  /* ───── 操作 ───── */
  function loose() { held.clear(); stick = null; I.x = I.y = 0; I.hold = false; pressA = 0; I.b = 0; wantPick = -1; const k = keys.querySelector('.pt-knob'); if (k) k.style.transform = ''; }
  const live = () => ph === 'play' && hold <= 0;
  function tap(k) { if (!live()) return; if (k === 'a') { pressA++; tA = performance.now(); I.hold = true; } else I.b++; } const lift = () => { I.hold = false; };
  function choose(i) { if (live()) wantPick = i; }
  // 指の動き → スティック。はじめに触れた所が中心。離れすぎたら、中心がついてくる
  function drag(el, R0) {
    el.addEventListener('pointerdown', (e) => { if (!live() || !ctl().stick || stick || e.target.closest('button')) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ } stick = { id: e.pointerId, x: e.clientX, y: e.clientY, el }; });
    el.addEventListener('pointermove', (e) => { if (!stick || stick.id !== e.pointerId || stick.el !== el) return; let x = e.clientX - stick.x, y = e.clientY - stick.y; const d = Math.hypot(x, y); if (d > R0) { stick.x += (x / d) * (d - R0); stick.y += (y / d) * (d - R0); x *= R0 / d; y *= R0 / d; } stick.vx = d < 5 ? 0 : x / R0; stick.vy = d < 5 ? 0 : y / R0; const k = keys.querySelector('.pt-knob'); if (k) k.style.transform = `translate(${x * 0.8}px, ${y * 0.8}px)`; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => { if (stick && stick.id === e.pointerId) { stick = null; const k = keys.querySelector('.pt-knob'); if (k) k.style.transform = ''; } });
  }
  const ctl = () => { const c = PartyStage.SETS[cur.id].ctl; return typeof c === 'function' ? c(R) : c; };      // 役で変わる種目は、関数で書いてある
  function pad() {
    const c = ctl(), l = []; if (c.stick) { const p = mk('div', 'pt-pad'); p.setAttribute('aria-label', '動かす'); p.append(mk('i', 'pt-knob')); drag(p, 34); l.push(p); }
    for (const [k, t] of c.btn || []) { const e = btn('primary pt-btn', t); e.dataset.k = k; e.addEventListener('pointerdown', (v) => { v.preventDefault(); tap(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(n, lift); e.addEventListener('click', (v) => { if (v.detail === 0) { tap(k); lift(); } }); e.addEventListener('contextmenu', (v) => v.preventDefault()); l.push(e); }
    (c.pick || []).forEach((t, i) => { const e = btn('primary pt-num', t); e.dataset.i = i; if (t.length > 2) e.classList.add('txt'); e.addEventListener('pointerdown', (v) => { if (e.disabled) return; v.preventDefault(); choose(i); }); e.addEventListener('click', (v) => { if (v.detail === 0) choose(i); }); l.push(e); });
    keys.replaceChildren(...l); keys.dataset.n = l.length; keys.classList.toggle('stick', !!c.stick); keys.classList.toggle('pick', !!c.pick); able();
  }
  function able() { // 選べるときだけ、ボタンが効く
    const on = live(); let pk = on; if (on && cur.can) pk = cur.can(R); if (on && cur.id === 'kaidan') pk = R.ph === 'pick' && R.p[0].pick < 0; if (on && cur.id === 'toro') pk = R.ph === 'pick' && !R.p[0].out && R.p[0].pick < 0; if (on && cur.id === 'kakure') pk = (R.ph === 'hide' && R.seek > 0 && R.at[0] < 0) || (R.ph === 'seek' && !R.seek);
    for (const e of keys.children) if (e.tagName === 'BUTTON') { const d = !pk || (cur.id === 'kakure' && e.dataset.i && R.seen.includes(+e.dataset.i)); if (e.disabled !== d) e.disabled = d; const s = !!e.dataset.i && (cur.sel ? cur.sel(R) === +e.dataset.i : (cur.id === 'kaidan' || cur.id === 'toro') ? R.p[0].pick === +e.dataset.i && R.ph !== 'open' : cur.id === 'kakure' && R.seek > 0 && R.at[0] === +e.dataset.i); e.classList.toggle('sel', s); }
  }
  drag(b.box, 46); b.box.addEventListener('pointerdown', (e) => { if (!live() || e.target.closest('button')) return; const c = ctl(); if (c.btn && !c.stick && c.btn.length === 1) { e.preventDefault(); tap('a'); } else if (S.cur.spots) { const h = b.hit(e, S.cur.spots); if (h) { const o = h.object || h, i = S.cur.spots.indexOf(o); if (i >= 0) choose(i); } } }); window.addEventListener('pointerup', lift);
  b.key('Space', () => { if (ph === 'card') { pt = 99; return; } if (live()) { const c = ctl().btn; if (c) tap(c[0][0]); } else if (!b.go.disabled && !b.busy) start(); }, lift); b.key('KeyX', () => { const c = ctl().btn; if (c && c[1]) tap(c[1][0]); });
  for (const [k, d] of [['ArrowLeft', 'l'], ['KeyA', 'l'], ['ArrowRight', 'r'], ['KeyD', 'r'], ['ArrowUp', 'u'], ['KeyW', 'u'], ['ArrowDown', 'd'], ['KeyS', 'd']]) b.key(k, () => { held.add(d); if (ph === 'fork' && (d === 'l' || d === 'r')) take(d === 'l' ? 0 : 1); if (cur.id === 'toro' || cur.id === 'fusen') choose({ l: 0, u: 1, d: 1, r: 2 }[d]); if (cur.id === 'maneko') choose({ u: 0, d: 1, l: 2, r: 3 }[d]); if (cur.id === 'flag' && d === 'u') tap('b'); }, () => held.delete(d)); for (let i = 1; i <= 6; i++) b.key(`Digit${i}`, () => { if (ph === 'fork') { if (i < 3) take(i - 1); return; } const p = ctl().pick; if (p) choose(/\d/.test(p[0]) ? p.indexOf(String(i)) : i - 1 < p.length ? i - 1 : -1); });
  function input() { if (stick) { I.x = stick.vx || 0; I.y = stick.vy || 0; } else { I.x = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0); I.y = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0); } I.a = pressA; pressA = 0; I.lag = Math.min(0.1, Math.max(0, (performance.now() - tA) / 1000)); I.pick = wantPick; wantPick = -1; }

  /* ───── 進行 ───── */
  const to = (p) => { ph = p; pt = 0; };
  function start() {
    if (b.busy || !S) return; clear(); if (mid()) { b.cost = mid().bet; if (keep.run) next(); else fork(); return; }
    if (!b.stake()) return; if (keep.mode === 'road') { keep.road = { k: 0, hp: ROAD.HP, used: [], two: null, bet: b.bet }; save(); info(); fork(); } else if (keep.mode === 'five') { keep.run = { ids: Party.draw(), n: 0, pts: [0, 0, 0, 0], won: [0, 0, 0, 0], lv: keep.lv, bet: b.bet }; save(); info(); next(); } else { b.lock(true); intro(); }
  }
  // 5番勝負：つぎの種目を、くじで決める
  function next() { const run = keep.run; b.lock(true); cur = by[run.ids[run.n]]; const l = LIST.filter((g) => !g.duel && g !== cur && !run.ids.slice(0, run.n).includes(g.id)); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } spin = { l: [...l, cur], i: -1, at: 0 }; keys.replaceChildren(); card.className = 'pt-card spin'; card.replaceChildren(mk('span', '', run.n > 3 ? 'さいごの種目は' : `${run.n + 1}種目めは`), mk('b', '', ''), score(run)); card.hidden = false; to('spin'); Sfx.lever(); b.say('くじを引いています'); }
  // 勝ち抜き：2つの札から、挑む種目を選ぶ
  function fork() {
    const rd = keep.road; b.lock(true); if (!rd.two) { rd.two = Party.fork(rd.used.slice(-14)); save(); } const face = (id, i) => { const g = by[id], e = btn('pt-way'), c = mk('canvas'); c.width = 240; c.height = 168; const x = c.getContext('2d'); x.scale(2, 2); PartyStage.SETS[id].icon(x); e.append(c, mk('b', '', g.tile || g.name), mk('small', '', Party.rule(g))); e.addEventListener('click', () => take(i)); return e; }, w = mk('div', 'pt-ways'), hd = mk('div', 'pt-fork');
    hd.append(mk('b', '', `${rd.k + 1}つ目の関門`), lamps(rd.hp)); w.append(...rd.two.map(face)); card.className = 'pt-card fork'; card.replaceChildren(hd, w, gates(rd.k)); card.hidden = false; bar.hidden = true; keys.className = 'pt-keys'; keys.dataset.n = 2; keys.replaceChildren(...rd.two.map((id, i) => { const e = btn('primary pt-num txt', by[id].tile || by[id].name); e.addEventListener('click', () => take(i)); return e; })); to('fork'); Sfx.flip ? Sfx.flip() : Sfx.lever(); b.say('どちらに挑みますか', '');
  }
  function take(i) { if (ph !== 'fork' || pt < 0.25) return; cur = by[keep.road.two[i]]; card.querySelectorAll('.pt-way').forEach((e, j) => e.classList.add(j === i ? 'on' : 'off')); for (const e of keys.children) e.disabled = true; Sfx.wood(1, 0.8); Haptics.buzz(24); to('took'); }
  function climb() { const w = gates(0); w.querySelectorAll('i').forEach((e) => { e.className = ''; }); card.className = 'pt-card climb'; card.replaceChildren(mk('span', '', '抜けた関門'), w, mk('b', '', '')); card.hidden = false; bar.hidden = true; shown = 0; to('climb'); Thrill.on(1, 9000); }
  function intro() {
    stage(cur); const s = PartyStage.SETS[cur.id], lv = keep.run ? keep.run.lv : keep.road ? ROAD.LV[keep.road.k] : keep.lv, bst = keep.best[cur.id]; card.className = 'pt-card' + (cur.name.length > 6 ? ' long' : ''); const cv = mk('canvas'); cv.width = 240; cv.height = 168; const x = cv.getContext('2d'); x.scale(2, 2); s.icon(x); const ul = mk('ul'); ul.append(...s.how.map((t) => mk('li', '', t))); card.replaceChildren(cv, mk('b', '', cur.name), ul, mk('small', '', [keep.road ? Party.rule(cur) : '', cur.pair ? '相棒と力を合わせる' : cur.kind === 'luck' ? '運の種目' : `${cur.duel ? FORM(cur) + '　' : ''}相手：${LV[lv]}`, bst ? `自分の記録 ${bst.t}` : ''].filter(Boolean).join('　'))); card.hidden = false; R = S.R = Party.fresh(cur, lv); S.cur.fresh(R); pad(); chips.forEach((e, i) => { e.hidden = cur.who ? !cur.who(R).includes(i) : false; }); bar.classList.toggle('two', !!cur.who); to('card'); b.say(s.one); Sfx.gate();
  }
  function begin() { card.hidden = true; bar.hidden = false;  loose(); say('よーい'); Sfx.wood(0.8, 0.8); to('ready'); }
  const say = (t, c = '') => { big.textContent = t; big.className = 'pt-big ' + c; big.hidden = !t; if (t) { big.style.animation = 'none'; void big.offsetWidth; big.style.animation = ''; } };
  function record() { const p = R.p && R.p[0], v = { flag: p && p.at, yasai: p && p.at, maruta: p && p.at, tokei: p && p.at && Math.abs(p.at - R.goal) + 0.001, omori: p && p.sum, sori: p && p.at, demae: p && p.at, buranko: p && p.best && -p.best, obon: p && -(p.out || 99), fusen: p && p.n && -p.n, aruki: p && R.goal && Math.abs(p.x - R.goal) + 0.001, nawa: R.n && -R.n, boat: R.x && -R.x }[cur.id]; if (!v || (cur.id === 'maki')) return; const o = keep.best[cur.id]; if (!o || v < o.v) keep.best[cur.id] = { v, t: cur.id === 'tokei' ? `${(v - 0.001).toFixed(2)}秒ちがい` : cur.text(R, 0) }; }
  function over() { S.live = false; Thrill.off(); loose(); rank = cur.rank(R); shown = 0; say('そこまで！', 'end'); Sfx.fue(1960, 0.7, 0.5); Haptics.buzz(40); to('stop'); able(); b.say('そこまで', ''); }
  // 発表の紙。順位の下から、1つずつめくる
  function paper(rows, head) { table.replaceChildren(mk('strong', '', head), ...rows.map(([i, r, t, x]) => { const e = mk('div', 'pt-row' + (i ? '' : ' me')); e.style.setProperty('--c', CSS[i]); e.append(mk('em', '', String(r)), mk('b', '', WHO[i]), mk('span', '', t), mk('i', '', x || '')); return e; })); table.hidden = false; }
  function reveal() {
    say(''); clock.hidden = true; const g = keep.run; if (cur.pair && !final) { table.replaceChildren(mk('strong', '', `${cur.name}　${cur.text(R, 0)}`), ...MARK.map((m, i) => { const e = mk('div', 'pt-row mark'); e.style.setProperty('--c', '#c8402a'); e.append(mk('em', '', m), mk('span', '', cur.goal[i] ? `${cur.goal[i]}${cur.unit}から` : `${cur.goal[2]}${cur.unit}まで`)); return e; })); table.hidden = false; to('show'); Thrill.on(1, 9000); b.say('ふたりの出来は……', ''); Sfx.drumroll(0.8); return; } const l = [...N].sort((x, y) => rank[x] - rank[y] || x - y); if (cur.duel) paper(l.filter((i) => !cur.who || cur.who(R).includes(i)).map((i) => [i, rank[i] === 1 ? '勝' : '負', cur.text(R, i)]), 'けっか'); else paper(l.map((i) => [i, rank[i], cur.text(R, i), g ? `+${PTS[rank[i] - 1]}` : '']), final ? '5番勝負' : cur.name); to('show'); Thrill.on(1, 9000); b.say('順位の発表', ''); Sfx.drumroll(0.8);
  }
  function flip(dt) {
    if (cur.pair && !final) { const e = table.querySelectorAll('.pt-row'), n = 5 - rank[0], at = (i) => 0.75 + i * 0.62 + (i === n - 1 && i ? 0.35 : 0); if (shown < n && pt >= at(shown)) { const r = e[3 - shown]; r.classList.add('on'); shown++; if (shown === n) { r.classList.add('me'); Sfx.slam(0.9, 1.1); Thrill.off(); } else { Sfx.ka(0.8); if (shown === n - 1) { Sfx.drumroll(0.9); Thrill.on(2, 3000); } } } if (shown >= n && pt >= at(n - 1) + 0.9) settle(); return; }
    const e = table.querySelectorAll('.pt-row'), n = cur.duel && !final ? 1 : 4, at = n === 1 ? [1.0] : [0.75, 1.35, 2.1, 3.1]; if (shown < n && pt >= at[shown]) { const k = n === 1 ? -1 : 3 - shown; for (const r of k < 0 ? e : [e[k]]) r.classList.add('on'); shown++; if (shown === n) { Sfx.slam(0.9, 1.1); Thrill.off(); } else { Sfx.ka(0.8); if (shown === n - 2) Thrill.on(2, 4000); if (shown === n - 1) Sfx.drumroll(0.9); } }
    if (shown >= n && pt >= at[n - 1] + 0.75) settle();
  }
  function settle() {
    const me = rank[0], run = keep.run; to('done'); bar.hidden = true; if (!final) { record(); if (me === 1) { const first = !keep.st[cur.id]; keep.st[cur.id] = (keep.st[cur.id] || 0) + 1; if (first) { hanko(); } Progress.event('party1st'); if (stamps() >= 12) Progress.event('partyAll'); if (stamps() >= LIST.length) Progress.event('partyFull'); } }
    if (keep.road) {
      const rd = keep.road, ok = Party.pass(cur, rank); rd.used.push(cur.id); rd.two = null; if (ok) { rd.k++; cheer(); Sfx.win(); } else { rd.hp--; Sfx.lose(); } const end = over8(rd); save();
      if (end) { b.say(rd.k >= ROAD.N ? '8つ目を抜けた！' : '3回目の失敗。ここまで', rd.k >= ROAD.N ? 'win' : 'lose'); to('rsum'); return; } b.lock(false); info(); after(true); other.hidden = true; b.say(ok ? `${rd.k}つ目の関門を通過` : `通過できず。あと${rd.hp}回まで`, ok ? 'win' : 'lose'); return;
    }
    if (run && !final) { N.forEach((i) => { run.pts[i] += PTS[rank[i] - 1]; if (rank[i] === 1) run.won[i]++; }); run.n++; save(); if (me === 1) { cheer(); Sfx.win(); } else Sfx.coin(); if (run.n >= 5) { b.say('5種目おわり。合計点の発表です', ''); to('sum'); return; } b.lock(false); info(); after(true); other.hidden = true; b.say(`${me}位で${PTS[me - 1]}点。いま合計${run.pts[0]}点`, me === 1 ? 'win' : ''); return; }
    const m = final ? FIVE[run.lv][me - 1] : Party.pay(cur, keep.lv)[me - 1], bet = final ? run.bet : b.bet; if (final) { if (me === 1) { keep.cup = (keep.cup || 0) + 1; Progress.event('partyCup'); } keep.run = null; final = false; } save(); b.lock(false); info(); after(true); const got = b.pay(bet * m), w = m > 1; if (me === 1) cheer(); b.say(`${cur.pair && !run ? MARK[me - 1] : cur.duel && !run ? (me === 1 ? '勝ち' : '負け') : run && me === 1 ? '優勝' : me + '位'}。${got ? `${num(got)}枚もどり` : 'コインは戻りません'}`, w ? 'win' : got ? '' : 'lose');
  }
  const over8 = (rd) => rd.k >= ROAD.N || rd.hp <= 0;
  function prize() { const rd = keep.road, m = ROAD.PAY[rd.k]; keep.far = Math.max(keep.far || 0, rd.k); if (rd.k >= ROAD.N) { keep.clear = (keep.clear || 0) + 1; Progress.event('partyRoad'); } keep.road = null; save(); to('done'); b.lock(false); info(); after(true); const got = b.pay(rd.bet * m); if (m > 1) cheer(); b.say(`${rd.k}つ抜けた。${got ? `${num(got)}枚もどり` : 'コインは戻りません'}`, m > 1 ? 'win' : got ? '' : 'lose'); }
  function sum() { const run = keep.run; final = true; rank = Party.places(run.pts); shown = 0; const l = [...N].sort((x, y) => rank[x] - rank[y] || x - y); paper(l.map((i) => [i, rank[i], `1位 ${run.won[i]}回`, `${run.pts[i]}点`]), '5番勝負　合計点'); table.classList.add('sum'); to('show'); Thrill.on(1, 9000); Sfx.drumroll(0.8); }
  function hanko() { const e = mk('div', 'pt-got' + (cur.pair ? ' long' : ''), cur.pair ? '花まる' : '1位'); table.append(e); Sfx.wood(1, 0.5); setTimeout(() => e.remove(), 2600); }
  function cheer() { if (!S) return; const c = S.camera, v = new THREE.Vector3(0, 0, -6).applyQuaternion(c.quaternion).add(c.position); S.paper.emit(70, [v.x, v.y + 1.4, v.z], { spread: [7, 0.6, 2], up: 1.6, out: 1.2, every: 0.012, life: 3.4 }); }

  function hud() { chips.forEach((e, i) => { if (e.hidden) return; const t = cur.chip(R, i); if (e.v.textContent !== t) e.v.textContent = t; }); const s = cur.sec ? cur.sec(R) : 0, show = live() && s > 0; if (clock.hidden === show) clock.hidden = !show; if (show) { const t = String(Math.ceil(s)); if (clock.textContent !== t) { clock.textContent = t; if (s < 3.2) Sfx.tick(); } } }
  function build() {
    S = PartyStage.open(b); Object.assign(S, { live: false, R: null }); stage(keep.run ? by[keep.run.ids[Math.min(4, keep.run.n)]] : cur); lead(); info(); if (keep.road && over8(keep.road)) { b.lock(true); b.cost = keep.road.bet; to('rsum'); b.say('さいごの結果を出します', ''); }      // 結果の前に閉じていたら、続きから
    return {
      scene: S.scene, camera: S.camera, exposure: 1.0,
      update(dt0, t) {
        const now = performance.now(); if (seen && now - seen > 900 && ph === 'play') { hold = 1; loose(); b.say('再開します'); } seen = now; const dt = Math.min(dt0, 0.05); let run = 0;
        if (ph === 'spin') { pt += dt; const n = spin.l.length, k = Math.min(1, pt / 2.3), i = Math.min(n - 1, Math.floor(n * (1 - Math.pow(1 - k, 2.1)))); if (i !== spin.i) { spin.i = i; const e = card.querySelector('b'); e.textContent = spin.l[i].name; Sfx.wheelTick ? Sfx.wheelTick() : Sfx.tick(); if (i === n - 1) { card.classList.add('hit'); Sfx.reelStop(); Sfx.don(1); Thrill.off(); Haptics.buzz(40); } else if (i === n - 3) Thrill.on(2, 2000); } if (pt > 3.3) intro(); }
        else if (ph === 'fork') pt += dt; else if (ph === 'took') { pt += dt; if (pt > 0.75) intro(); } else if (ph === 'rsum') { pt += dt; if (pt > 1.7) { table.hidden = true; climb(); } }
        else if (ph === 'climb') { pt += dt; const k = keep.road.k, e = card.querySelectorAll('.pt-gates i'), g = (i) => 0.6 + i * 0.3 + (i === k - 1 && i ? 0.45 : 0), z = (k ? g(k - 1) : 0.6) + 0.85; if (shown < k && pt >= g(shown)) { e[shown].className = 'on'; Sfx.wood(0.9, 0.8 + shown * 0.09); shown++; if (shown === k - 1) Sfx.drumroll(0.7); } if (shown === k && pt >= z) { shown = 99; card.classList.add('hit'); card.querySelector('b').textContent = `${k}つ　×${ROAD.PAY[k]}`; Sfx.slam(1, 1); Thrill.off(); Haptics.buzz(40); } if (pt > z + 0.9) prize(); }
        else if (ph === 'card') { pt += dt; if (pt > 5) begin(); }
        else if (ph === 'ready') { pt += dt; if (pt > 1.0) { to('play'); S.live = true; hold = 0; loose(); if (cur.id !== 'flag') { say('はじめ！', 'go'); Sfx.fue(1760, 0.35, 0.4); Sfx.ka(1); } else say('よーい……', 'wait'); if (cur.id === 'kakure') b.say('役を決めています', ''); } }
        else if (ph === 'play') { if (hold > 0) hold -= dt; else { run = dt; input(); const n = Math.max(1, Math.ceil(dt / 0.0175)), a = I.a, b2 = I.b, p = I.pick; for (let i = 0; i < n && !R.over; i++) { const last = i === n - 1; I.a = last ? a : 0; I.b = last ? b2 : 0; I.pick = last ? p : -1; Party.step(cur, R, dt / n, I); } I.b = 0; pt += dt; if (pt > 0.8 && cur.id !== 'flag' && !big.hidden) say(''); for (const [k, ...v] of R.ev.splice(0)) { if (k === 'go') { say('どん！', 'go'); Sfx.don(1); Sfx.ka(1); Haptics.buzz(30); setTimeout(() => { if (big.textContent === 'どん！') say(''); }, 700); } S.cur.ev(k, ...v); } hud(); able(); if (R.over) over(); } }
        else if (ph === 'stop') { pt += dt; if (pt > 1.15) reveal(); } else if (ph === 'show') { pt += dt; flip(dt); } else if (ph === 'sum') { pt += dt; if (pt > 1.7) sum(); }
        S.tag.visible = ph === 'idle' || ph === 'ready' || (ph === 'play' && pt < 4); S.frame(dt, t, R); return run;
      },
    };
  }
  info(); lead(); pad(); Object.defineProperties(Games.party, Object.getOwnPropertyDescriptors({ b, keep, get ph() { return ph; }, get R() { return R; }, get cur() { return cur; }, get S() { return S; }, pick, mode, level, start, take, preset(m) { if (b.busy || mid()) return; if (m === 'five' || m === 'road') mode(m); else { mode('one'); pick(m); } }, I, tap, choose, held, skip() { pt = 99; } }));
})();
