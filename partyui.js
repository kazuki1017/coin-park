'use strict';

/*
 * お楽しみ会（4階）の台。12種目から1つ選ぶ「1種目」と、つづけて5つ戦う「5番勝負」。
 * 進み方：種目の札 → よーい → 勝負 → そこまで → 4位から順に発表 → 払い戻し。
 * ルールと配当は party.js、会場は ptstage.js、種目の絵は ptset1.js・ptset2.js。
 */
(() => {
  const { mk, btn, row, num } = Booth, KEY = 'coinpark.party', { LIST, by, WHO, CSS, LV, FIVE, PTS } = Party, N = [0, 1, 2, 3], P1 = ['いちばん', '2位', '3位', '4位'];
  const keep = (() => { try { const v = JSON.parse(store.get(KEY, 'null')); if (v && typeof v === 'object') return { st: {}, best: {}, ...v }; } catch { /* こわれていたら、はじめから */ } return { st: {}, best: {}, lv: 1, id: 'flag', mode: 'one', run: null, cup: 0 }; })(), save = () => store.set(KEY, JSON.stringify(keep));
  if (!by[keep.id]) keep.id = 'flag'; if (!(keep.lv >= 0 && keep.lv < 3)) keep.lv = 1; if (keep.run && !(Array.isArray(keep.run.ids) && keep.run.ids.every((i) => by[i]) && keep.run.n < 5)) keep.run = null;
  let S = null, R = null, ph = 'idle', pt = 0, seen = 0, hold = 0, rank = null, shown = 0, cur = by[keep.id], spin = null, final = false, cardN = 0;
  const I = Party.none(), held = new Set(); let pressA = 0, tA = 0, stick = null, wantPick = -1;

  /* ───── 部品 ───── */
  const modeB = [['one', '1種目'], ['five', '5番勝負']].map(([id, t]) => { const e = btn('seg', t); e.dataset.mode = id; e.addEventListener('click', () => mode(id)); return e; }), modes = row('pt-modes', '遊び方', ...modeB);
  const tiles = LIST.map((g) => { const e = btn('pt-tile'), c = mk('canvas'); c.width = 240; c.height = 168; const x = c.getContext('2d'); x.scale(2, 2); PartyStage.SETS[g.id].icon(x); e.append(c, mk('b', '', g.tile || g.name), mk('i', 'pt-hanko', '1')); e.dataset.id = g.id; e.addEventListener('click', () => pick(g.id)); return e; }), grid = mk('div', 'pt-grid'); grid.append(...tiles);
  const about = mk('div', 'pt-five'), lvB = LV.map((t, i) => { const e = btn('seg', t); e.addEventListener('click', () => level(i)); return e; }), lvRow = row('pt-lv', '相手の強さ', ...lvB), odds = mk('p', 'pt-odds');
  const keys = mk('div', 'pt-keys'), other = btn('seg pt-other', '種目をえらぶ'); other.hidden = true; other.addEventListener('click', () => { if (b.busy) return; clear(); info(); lead(); });
  const b = Booth.open('party', {
    lead: '4羽で競う、12の種目。1位になると、はんこがもらえる。', w: 400, h: 310, bets: [10, 50, 100, 500], go: 'はじめる', swap: keys, keys: [other], space: false, panel: [modes, grid, about, lvRow, odds],
    text: (q) => (keep.run ? `${keep.run.n + 1}種目めへ` : `${ph === 'done' ? 'もう一度　' : ''}${keep.mode === 'five' ? '5番勝負' : cur.tile || cur.name}（${num(q.bet)}）`), free: () => !!keep.run, start, release: loose, onBet: info,
    rules: ['「1種目」は、好きな種目を1つ選んで、4羽で勝負します。順位に合わせてコインが戻ります。', '「5番勝負」は、5つの種目を続けて戦います。1位から順に5点・3点・2点・1点。合計点の順位でコインが戻ります。賭けるのは、最初の1回だけです。', '相手の強さは3つ。強いほど、もらえるコインが増えます。1・3・5かいだんとトロッコとかくれんぼは運の勝負なので、強さは関係ありません。', '動かす種目は、絵をなぞるか、矢印キー（WASD）で動きます。ボタンはスペースキー、2つめのボタンはXキーです。', '1位になった種目には、はんこがつきます。12個そろえてみてください。', '遊びの形は、Wii Party のミニゲームを参考にしています。任天堂とは関係のない、非公式のものです。'],
    build,
  });
  const chips = N.map((i) => { const e = mk('div', 'pt-chip'), t = mk('b', '', WHO[i]), v = mk('span', '', ''); e.style.setProperty('--c', CSS[i]); e.append(t, v); e.v = v; return e; }), bar = mk('div', 'pt-bar'), clock = mk('div', 'pt-clock'), big = mk('div', 'pt-big'), card = mk('div', 'pt-card'), table = mk('div', 'pt-table'); bar.append(...chips); for (const e of [bar, clock, big, card, table]) { e.hidden = true; b.hud.append(e); }
  card.addEventListener('click', () => { if (ph === 'card' && pt > 0.4) pt = 99; });

  function info() {
    const run = keep.run, five = keep.mode === 'five' || run, p = five ? FIVE[run ? run.lv : keep.lv] : Party.pay(cur, keep.lv), bet = run ? run.bet : b.bet;
    tiles.forEach((e) => { const g = by[e.dataset.id], on = !five && g === cur; e.classList.toggle('on', on); e.setAttribute('aria-pressed', String(on)); e.classList.toggle('got', !!keep.st[g.id]); });
    modeB.forEach((e) => { const on = e.dataset.mode === (run ? 'five' : keep.mode); e.classList.toggle('active', on); e.setAttribute('aria-pressed', String(on)); }); lvB.forEach((e, i) => { const on = i === (run ? run.lv : keep.lv); e.classList.toggle('active', on); e.setAttribute('aria-pressed', String(on)); });
    grid.hidden = !!five; about.hidden = !five; lvRow.hidden = !five && cur.kind === 'luck'; odds.textContent = !five && cur.duel ? `勝てば${num(bet * p[0])}枚` : p.map((m, i) => [m, i]).filter(([m]) => m).map(([m, i]) => `${i + 1}位 ${num(bet * m)}枚`).join('　');
    if (five) { const st = Object.keys(keep.st).length; about.replaceChildren(...(run ? [mk('b', '', `${run.n}種目おわり`), score(run)] : [mk('b', '', '5つの種目を、続けて戦う'), mk('p', '', '種目は、くじで決まる。1位5点、2位3点、3位2点、4位1点。'), mk('p', '', `優勝 ${keep.cup || 0}回　はんこ ${st}／12`)])); }
    b.sec.classList.toggle('pt-mid', !!run); if (S) b.refresh();
  }
  const score = (run) => { const o = mk('div', 'pt-sum'); [...N].sort((x, y) => run.pts[y] - run.pts[x]).forEach((i) => { const e = mk('span', i ? '' : 'me', `${WHO[i]} ${run.pts[i]}点`); e.style.setProperty('--c', CSS[i]); o.append(e); }); return o; };
  function mode(id) { if (b.busy || keep.run) return; keep.mode = id; save(); clear(); info(); }
  function level(i) { if (b.busy || keep.run) return; keep.lv = i; save(); info(); }
  function pick(id) { if (b.busy) return; cur = by[id]; keep.id = id; save(); clear(); info(); lead(); const g = cur; if (S) setTimeout(() => { if (cur === g && ph === 'idle' && !b.busy) stage(g); }, 30); }      // 札の色を先に変えてから、会場を組む
  // 発表のあとは、絵を大きく見せたまま、つぎを選べるようにする
  function after(on) { other.textContent = keep.mode === 'five' ? 'えらびなおす' : '種目をえらぶ'; b.sec.classList.toggle('pt-after', on); other.hidden = !on; if (S) b.refresh(); }
  const lead = () => b.say(keep.run ? '続きから遊べます。' : keep.mode === 'five' ? 'くじで決まる5種目で、合計点を競う。' : PartyStage.SETS[cur.id].one + '。');
  function clear() { table.hidden = true; card.hidden = true; table.classList.remove('sum'); after(false); if (ph === 'done') { ph = 'idle'; bar.hidden = true; if (S && !keep.run && keep.mode === 'one') stage(cur); } }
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
  const ctl = () => PartyStage.SETS[cur.id].ctl;
  function pad() {
    const c = ctl(), l = []; if (c.stick) { const p = mk('div', 'pt-pad'); p.setAttribute('aria-label', '動かす'); p.append(mk('i', 'pt-knob')); drag(p, 34); l.push(p); }
    for (const [k, t] of c.btn || []) { const e = btn('primary pt-btn', t); e.dataset.k = k; e.addEventListener('pointerdown', (v) => { v.preventDefault(); tap(k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(n, lift); e.addEventListener('click', (v) => { if (v.detail === 0) { tap(k); lift(); } }); e.addEventListener('contextmenu', (v) => v.preventDefault()); l.push(e); }
    (c.pick || []).forEach((t, i) => { const e = btn('primary pt-num', t); e.dataset.i = i; e.addEventListener('click', () => choose(i)); l.push(e); });
    keys.replaceChildren(...l); keys.dataset.n = l.length; keys.classList.toggle('stick', !!c.stick); keys.classList.toggle('pick', !!c.pick); able();
  }
  function able() { // 選べるときだけ、ボタンが効く
    const on = live(); let pk = on; if (on && cur.id === 'kaidan') pk = R.ph === 'pick' && R.p[0].pick < 0; if (on && cur.id === 'toro') pk = R.ph === 'pick' && !R.p[0].out && R.p[0].pick < 0; if (on && cur.id === 'kakure') pk = (R.ph === 'hide' && R.seek > 0 && R.at[0] < 0) || (R.ph === 'seek' && !R.seek);
    for (const e of keys.children) if (e.tagName === 'BUTTON') { const d = !pk || (cur.id === 'kakure' && e.dataset.i && R.seen.includes(+e.dataset.i)); if (e.disabled !== d) e.disabled = d; const s = !!e.dataset.i && ((cur.id === 'kaidan' || cur.id === 'toro') ? R.p[0].pick === +e.dataset.i && R.ph !== 'open' : cur.id === 'kakure' && R.seek > 0 && R.at[0] === +e.dataset.i); e.classList.toggle('sel', s); }
  }
  drag(b.box, 46); b.box.addEventListener('pointerdown', (e) => { if (!live() || e.target.closest('button')) return; const c = ctl(); if (c.btn && !c.stick && c.btn.length === 1) { e.preventDefault(); tap('a'); } else if (cur.id === 'kakure') { const h = b.hit(e, S.cur.spots); if (h) { const o = h.object || h, i = S.cur.spots.indexOf(o); if (i >= 0) choose(i); } } }); window.addEventListener('pointerup', lift);
  b.key('Space', () => { if (ph === 'card') { pt = 99; return; } if (live()) { const c = ctl().btn; if (c) tap(c[0][0]); } else if (!b.go.disabled && !b.busy) start(); }, lift); b.key('KeyX', () => { const c = ctl().btn; if (c && c[1]) tap(c[1][0]); });
  for (const [k, d] of [['ArrowLeft', 'l'], ['KeyA', 'l'], ['ArrowRight', 'r'], ['KeyD', 'r'], ['ArrowUp', 'u'], ['KeyW', 'u'], ['ArrowDown', 'd'], ['KeyS', 'd']]) b.key(k, () => { held.add(d); if (cur.id === 'toro') choose({ l: 0, u: 1, d: 1, r: 2 }[d]); if (cur.id === 'flag' && d === 'u') tap('b'); }, () => held.delete(d)); for (let i = 1; i <= 6; i++) b.key(`Digit${i}`, () => { const p = ctl().pick; if (p) choose(cur.id === 'toro' ? i - 1 : p.indexOf(String(i))); });
  function input() { if (stick) { I.x = stick.vx || 0; I.y = stick.vy || 0; } else { I.x = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0); I.y = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0); } I.a = pressA; pressA = 0; I.lag = Math.min(0.1, Math.max(0, (performance.now() - tA) / 1000)); I.pick = wantPick; wantPick = -1; }

  /* ───── 進行 ───── */
  const to = (p) => { ph = p; pt = 0; };
  function start() {
    if (b.busy || !S) return; clear(); if (keep.run) { b.cost = keep.run.bet; next(); return; }
    if (!b.stake()) return; if (keep.mode === 'five') { keep.run = { ids: Party.draw(), n: 0, pts: [0, 0, 0, 0], won: [0, 0, 0, 0], lv: keep.lv, bet: b.bet }; save(); info(); next(); } else { b.lock(true); intro(); }
  }
  // 5番勝負：つぎの種目を、くじで決める
  function next() { const run = keep.run; b.lock(true); cur = by[run.ids[run.n]]; const l = LIST.filter((g) => !g.duel && g !== cur && !run.ids.slice(0, run.n).includes(g.id)); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } spin = { l: [...l, cur], i: -1, at: 0 }; keys.replaceChildren(); card.className = 'pt-card spin'; card.replaceChildren(mk('span', '', run.n > 3 ? 'さいごの種目は' : `${run.n + 1}種目めは`), mk('b', '', ''), score(run)); card.hidden = false; to('spin'); Sfx.lever(); b.say('くじを引いています'); }
  function intro() {
    pad(); stage(cur); const s = PartyStage.SETS[cur.id], lv = keep.run ? keep.run.lv : keep.lv, bst = keep.best[cur.id]; card.className = 'pt-card' + (cur.name.length > 6 ? ' long' : ''); const cv = mk('canvas'); cv.width = 240; cv.height = 168; const x = cv.getContext('2d'); x.scale(2, 2); s.icon(x); const ul = mk('ul'); ul.append(...s.how.map((t) => mk('li', '', t))); card.replaceChildren(cv, mk('b', '', cur.name), ul, mk('small', '', [cur.kind === 'luck' ? '運の種目' : `相手：${LV[lv]}`, bst ? `自分の記録 ${bst.t}` : ''].filter(Boolean).join('　'))); card.hidden = false; R = S.R = Party.fresh(cur, lv); S.cur.fresh(R); to('card'); b.say(s.one); Sfx.gate();
  }
  function begin() { card.hidden = true; bar.hidden = false; chips.forEach((e) => { e.className = 'pt-chip'; }); loose(); say('よーい'); Sfx.wood(0.8, 0.8); to('ready'); }
  const say = (t, c = '') => { big.textContent = t; big.className = 'pt-big ' + c; big.hidden = !t; if (t) { big.style.animation = 'none'; void big.offsetWidth; big.style.animation = ''; } };
  function record() { const p = R.p && R.p[0], v = { flag: p && p.at, yasai: p && p.at, maruta: p && p.at, tokei: p && p.at && Math.abs(p.at - R.goal) + 0.001, omori: p && p.sum }[cur.id]; if (!v) return; const o = keep.best[cur.id]; if (!o || v < o.v) keep.best[cur.id] = { v, t: cur.id === 'tokei' ? `${(v - 0.001).toFixed(2)}秒ちがい` : cur.text(R, 0) }; }
  function over() { S.live = false; Thrill.off(); loose(); rank = cur.rank(R); shown = 0; able(); say('そこまで！', 'end'); Sfx.fue(1960, 0.7, 0.5); Haptics.buzz(40); to('stop'); b.say('そこまで', ''); }
  // 発表の紙。順位の下から、1つずつめくる
  function paper(rows, head) { table.replaceChildren(mk('strong', '', head), ...rows.map(([i, r, t, x]) => { const e = mk('div', 'pt-row' + (i ? '' : ' me')); e.style.setProperty('--c', CSS[i]); e.append(mk('em', '', String(r)), mk('b', '', WHO[i]), mk('span', '', t), mk('i', '', x || '')); return e; })); table.hidden = false; }
  function reveal() {
    say(''); clock.hidden = true; const g = keep.run; const l = [...N].sort((x, y) => rank[x] - rank[y] || x - y); if (cur.duel) paper(l.map((i) => [i, rank[i] === 1 ? '勝' : '負', cur.text(R, i)]), 'けっか'); else paper(l.map((i) => [i, rank[i], cur.text(R, i), g ? `+${PTS[rank[i] - 1]}` : '']), final ? '5番勝負' : cur.name); to('show'); Thrill.on(1, 9000); b.say('順位の発表', ''); Sfx.drumroll(0.8);
  }
  function flip(dt) {
    const e = table.querySelectorAll('.pt-row'), n = cur.duel && !final ? 1 : 4, at = n === 1 ? [1.0] : [0.75, 1.35, 2.1, 3.1]; if (shown < n && pt >= at[shown]) { const k = n === 1 ? -1 : 3 - shown; for (const r of k < 0 ? e : [e[k]]) r.classList.add('on'); shown++; if (shown === n) { Sfx.slam(0.9, 1.1); Thrill.off(); } else { Sfx.ka(0.8); if (shown === n - 2) Thrill.on(2, 4000); if (shown === n - 1) Sfx.drumroll(0.9); } }
    if (shown >= n && pt >= at[n - 1] + 0.75) settle();
  }
  function settle() {
    const me = rank[0], run = keep.run; to('done'); bar.hidden = true; if (!final) { record(); if (me === 1) { const first = !keep.st[cur.id]; keep.st[cur.id] = (keep.st[cur.id] || 0) + 1; if (first) { hanko(); } Progress.event('party1st'); if (Object.keys(keep.st).length >= 12) Progress.event('partyAll'); } }
    if (run && !final) { N.forEach((i) => { run.pts[i] += PTS[rank[i] - 1]; if (rank[i] === 1) run.won[i]++; }); run.n++; save(); if (me === 1) { cheer(); Sfx.win(); } else Sfx.coin(); if (run.n >= 5) { b.say('5種目おわり。合計点の発表です', ''); to('sum'); return; } b.lock(false); info(); after(true); other.hidden = true; b.say(`${me}位で${PTS[me - 1]}点。いま合計${run.pts[0]}点`, me === 1 ? 'win' : ''); return; }
    const m = final ? FIVE[run.lv][me - 1] : Party.pay(cur, keep.lv)[me - 1], bet = final ? run.bet : b.bet; if (final) { if (me === 1) { keep.cup = (keep.cup || 0) + 1; Progress.event('partyCup'); } keep.run = null; final = false; } save(); b.lock(false); info(); after(true); const got = b.pay(bet * m), w = m > 1; if (me === 1) cheer(); b.say(`${cur.duel && !run ? (me === 1 ? '勝ち' : '負け') : run && me === 1 ? '優勝' : me + '位'}。${got ? `${num(got)}枚もどり` : 'コインは戻りません'}`, w ? 'win' : got ? '' : 'lose');
  }
  function sum() { const run = keep.run; final = true; rank = Party.places(run.pts); shown = 0; const l = [...N].sort((x, y) => rank[x] - rank[y] || x - y); paper(l.map((i) => [i, rank[i], `1位 ${run.won[i]}回`, `${run.pts[i]}点`]), '5番勝負　合計点'); table.classList.add('sum'); to('show'); Thrill.on(1, 9000); Sfx.drumroll(0.8); }
  function hanko() { const e = mk('div', 'pt-got', '1位'); table.append(e); Sfx.wood(1, 0.5); setTimeout(() => e.remove(), 2600); }
  function cheer() { if (!S) return; const c = S.camera, v = new THREE.Vector3(0, 0, -6).applyQuaternion(c.quaternion).add(c.position); S.paper.emit(70, [v.x, v.y + 1.4, v.z], { spread: [7, 0.6, 2], up: 1.6, out: 1.2, every: 0.012, life: 3.4 }); }

  function hud() { chips.forEach((e, i) => { const t = cur.chip(R, i); if (e.v.textContent !== t) e.v.textContent = t; }); const s = cur.sec ? cur.sec(R) : 0, show = live() && s > 0; if (clock.hidden === show) clock.hidden = !show; if (show) { const t = String(Math.ceil(s)); if (clock.textContent !== t) { clock.textContent = t; if (s < 3.2) Sfx.tick(); } } }
  function build() {
    S = PartyStage.open(b); Object.assign(S, { live: false, R: null }); stage(keep.run ? by[keep.run.ids[Math.min(4, keep.run.n)]] : cur); lead(); info();
    return {
      scene: S.scene, camera: S.camera, exposure: 1.0,
      update(dt0, t) {
        const now = performance.now(); if (seen && now - seen > 900 && ph === 'play') { hold = 1; loose(); b.say('再開します'); } seen = now; const dt = Math.min(dt0, 0.05); let run = 0;
        if (ph === 'spin') { pt += dt; const n = spin.l.length, k = Math.min(1, pt / 2.3), i = Math.min(n - 1, Math.floor(n * (1 - Math.pow(1 - k, 2.1)))); if (i !== spin.i) { spin.i = i; const e = card.querySelector('b'); e.textContent = spin.l[i].name; Sfx.wheelTick ? Sfx.wheelTick() : Sfx.tick(); if (i === n - 1) { card.classList.add('hit'); Sfx.reelStop(); Sfx.don(1); Thrill.off(); Haptics.buzz(40); } else if (i === n - 3) Thrill.on(2, 2000); } if (pt > 3.3) intro(); }
        else if (ph === 'card') { pt += dt; if (pt > 5) begin(); }
        else if (ph === 'ready') { pt += dt; if (pt > 1.0) { to('play'); S.live = true; hold = 0; loose(); if (cur.id !== 'flag') { say('はじめ！', 'go'); Sfx.fue(1760, 0.35, 0.4); Sfx.ka(1); } else say('よーい……', 'wait'); if (cur.id === 'kakure') b.say('役を決めています', ''); } }
        else if (ph === 'play') { if (hold > 0) hold -= dt; else { run = dt; input(); const n = Math.max(1, Math.ceil(dt / 0.0175)), a = I.a, b2 = I.b, p = I.pick; for (let i = 0; i < n && !R.over; i++) { const last = i === n - 1; I.a = last ? a : 0; I.b = last ? b2 : 0; I.pick = last ? p : -1; Party.step(cur, R, dt / n, I); } I.b = 0; pt += dt; if (pt > 0.8 && cur.id !== 'flag' && !big.hidden) say(''); for (const [k, ...v] of R.ev.splice(0)) { if (k === 'go') { say('どん！', 'go'); Sfx.don(1); Sfx.ka(1); Haptics.buzz(30); setTimeout(() => { if (big.textContent === 'どん！') say(''); }, 700); } S.cur.ev(k, ...v); } hud(); able(); if (R.over) over(); } }
        else if (ph === 'stop') { pt += dt; if (pt > 1.15) reveal(); } else if (ph === 'show') { pt += dt; flip(dt); } else if (ph === 'sum') { pt += dt; if (pt > 1.7) sum(); }
        S.tag.visible = ph === 'idle' || ph === 'ready' || (ph === 'play' && pt < 4); S.frame(dt, t, R); return run;
      },
    };
  }
  info(); lead(); pad(); Object.defineProperties(Games.party, Object.getOwnPropertyDescriptors({ b, keep, get ph() { return ph; }, get R() { return R; }, get cur() { return cur; }, get S() { return S; }, pick, mode, level, start, preset(m) { if (b.busy || keep.run) return; if (m === 'five') mode('five'); else { mode('one'); pick(m); } }, I, tap, choose, held, skip() { pt = 99; } }));
})();
