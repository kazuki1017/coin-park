'use strict';

/*
 * ペンギン寿司「流氷亭」。COIN PARK のオリジナル。
 * 海を回る14枚の流氷に、板前がシャリ玉を4つ投げる（15%で、おまけの5つ目）。玉は流氷を跳ねて回り、止まった氷のネタが、にぎりになる。
 *   注文票：お客3組の注文と、自分で書く注文（2〜4貫）。注文のネタが全部そろえば、ベット×オッズ。
 *   オッズ：その注文がそろう確率 p を数え上げて、0.82 ÷ p。
 *   競り　：当たった分を、競りに出せる。値が m 倍まで上がる確率は 0.5 ÷ (m − 0.5)、値崩れすると半額。どこで売っても、期待値は1倍。
 *   一本釣り：ベットの10%が、いけすに貯まる。シャリが氷の穴に落ちると、えさ1個。3個で釣り。釣れた魚の大きさぶん、いけすから払う。
 * 還元率は、約91%（注文は端数の切り捨てで約81% + 10%。Games.sushi.sim() で確認）。
 */
(() => {
  const NETA = [
    { id: 'egg', name: 'たまご', n: 4 }, { id: 'salmon', name: 'サーモン', n: 3 }, { id: 'shrimp', name: 'えび', n: 2 },
    { id: 'squid', name: 'いか', n: 2 }, { id: 'roe', name: 'いくら', n: 1 }, { id: 'urchin', name: 'うに', n: 1 },
  ];
  const NAME = Object.fromEntries(NETA.map((k) => [k.id, k.name]));
  const COUNT = Object.fromEntries(NETA.map((k) => [k.id, k.n]));
  const FLOES = ['egg', 'squid', 'salmon', 'roe', 'egg', 'shrimp', 'salmon', 'egg', 'hole', 'squid', 'urchin', 'egg', 'shrimp', 'salmon'];   // 流氷の並び
  const TOTAL = FLOES.length, THROWS = 4, EXTRA = 0.15, RETURN = 0.82, POOL = 0.1, BAIT = 3;
  const STEPS = [1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5, 3, 4, 5];
  const FISH = [{ k: 0.4, name: 'ワカサギ' }, { k: 0.7, name: 'カレイ' }, { k: 1, name: '大ダラ' }];
  const GUESTS = [['seal', 'アザラシ'], ['otter', 'ラッコ'], ['polar', 'シロクマ'], ['reindeer', 'トナカイ'], ['mammoth', 'マンモス'], ['emperor', 'コウテイ']];
  const BETS = [10, 50, 100];
  const KEY = 'coinpark.sushi';

  /* ───── 確率とオッズ ───── */
  const comb = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
  const tally = (list) => list.reduce((m, id) => { m[id] = (m[id] || 0) + 1; return m; }, {});
  // t 個投げて、必要な数が全部そろう組み合わせの割合
  function chanceOf(need, t) {
    const ids = Object.keys(need);
    const rest = TOTAL - ids.reduce((a, id) => a + COUNT[id], 0);
    const walk = (i, left) => {
      if (i === ids.length) return comb(rest, left);
      let s = 0;
      for (let k = need[ids[i]]; k <= Math.min(COUNT[ids[i]], left); k++) s += comb(COUNT[ids[i]], k) * walk(i + 1, left - k);
      return s;
    };
    return walk(0, t) / comb(TOTAL, t);
  }
  const chance = (order) => { const n = tally(order); return (1 - EXTRA) * chanceOf(n, THROWS) + EXTRA * chanceOf(n, THROWS + 1); };
  const oddsOf = (order) => Math.max(1.1, Math.floor((RETURN / chance(order)) * 10) / 10);
  const filled = (order, got) => { const n = tally(order), g = tally(got); return Object.keys(n).every((id) => (g[id] || 0) >= n[id]); };
  function draw() {
    const a = FLOES.map((_, i) => i);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, THROWS + (Math.random() < EXTRA ? 1 : 0));
  }

  /* ───── 状態 ───── */
  const el = {};
  for (const id of ['Cv', 'Slips', 'Own', 'Keys', 'Go', 'Cost', 'Msg', 'Take', 'Sell', 'Deal', 'Fish', 'Bait', 'Pool', 'In', 'Won', 'Net', 'Best']) el[id] = $('#ss' + id);
  const W = 360, H = 300;
  const ctx = setupCanvas(el.Cv, W, H);
  const raw = store.get(KEY, null);
  const okOrder = (o) => Array.isArray(o) && o.length <= 4 && o.every((id) => Object.hasOwn(COUNT, id)) && Object.entries(tally(o)).every(([id, n]) => n <= COUNT[id]);
  const save = {
    pool: Math.max(0, Math.min(1e7, Number(raw && raw.pool) || 0)),
    bait: Math.max(0, Math.min(BAIT, Math.floor(Number(raw && raw.bait) || 0))),
    own: raw && okOrder(raw.own) ? raw.own.slice() : ['egg', 'salmon', 'shrimp'],
  };
  const keep = () => store.set(KEY, save);
  let bet = 10, phase = 'idle';                         // idle / throw / deal / auction / fish / done
  let guests = [], picks = new Set([0]), got = [], plan = [], live = [];
  let win = 0, paid = 0, step = 0, top = 1, timer = 0, callT = 0;
  let aim = false, hurry = false, cur = -1, level = 0;     // 投げるのを待っている / 早送り / いま玉がいる流氷 / 0 ふつう 1 そろうかも 2 さいごの1貫
  const stats = { ins: 0, won: 0, best: 0 };
  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
  const callEl = document.createElement('div'); callEl.className = 'ss-call'; callEl.hidden = true; { const o = document.createElement('div'); o.className = 'over ss-over'; o.append(callEl); $('#ssBox').append(o); }
  const later = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  const say = (t, c = '') => { el.Msg.textContent = t; el.Msg.className = 'msg ' + c; };
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  /* ───── お客と注文 ───── */
  function makeOrder(lo, hi, len) {                       // そろう確率が lo〜hi の注文
    for (let i = 0; i < 400; i++) {
      const bag = NETA.flatMap((k) => Array(k.n).fill(k.id)), o = [];
      while (o.length < len) o.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
      const p = chance(o);
      if (p >= lo && p <= hi) return o.sort((a, b) => COUNT[b] - COUNT[a] || a.localeCompare(b));
    }
    return ['egg', 'salmon'];
  }
  function newGuests() {
    const who = GUESTS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    const orders = [makeOrder(0.2, 0.6, 2), makeOrder(0.05, 0.2, 3), makeOrder(0.002, 0.05, 3 + (Math.random() < 0.5 ? 1 : 0))];
    guests = who.map(([id, name], i) => ({ id, name, order: orders[i], odds: oddsOf(orders[i]) }));
    Sushi3D.guests(guests);
  }
  // 0〜2 お客 / 3 自分の注文
  const slip = (i) => (i < 3 ? guests[i] : { id: 'own', name: '自分の注文', order: save.own, odds: save.own.length >= 2 ? oddsOf(save.own) : 0 });
  const chosen = () => [...picks].filter((i) => i < 3 || save.own.length >= 2);
  const cost = () => chosen().length * bet;

  /* ───── 表示 ───── */
  function pieceEl(id, ok) {
    const c = h('canvas', 'ss-pc' + (ok ? ' ok' : ''));
    c.width = c.height = 84;
    c.title = NAME[id];
    Sushi3D.icon(c.getContext('2d'), id, 42, 42, 76);
    return c;
  }
  function slipEl(i) {
    const s = slip(i), on = picks.has(i), b = h('button', 'ss-slip' + (on ? ' on' : '') + (i === 3 ? ' own' : ''));
    const left = tally(phase === 'idle' ? [] : got), pcs = h('span', 'ss-pcs');
    let done = s.order.length > 0;
    s.order.forEach((id) => { const ok = left[id] > 0; if (ok) left[id]--; else done = false; pcs.append(pieceEl(id, ok)); });
    if (done) b.classList.add('done'); else if (on && phase === 'throw' && level && NETA.some((k) => filled(s.order, got.concat(k.id)))) b.classList.add('reach');
    b.disabled = phase !== 'idle' || (i === 3 && s.order.length < 2);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `${s.name}　${s.order.map((id) => NAME[id]).join('、')}　${s.odds}倍`);
    b.append(h('b', 'ss-who', s.name), pcs, h('span', 'ss-odds', s.odds ? `×${s.odds.toLocaleString('ja-JP')}` : '2貫から'));
    b.addEventListener('click', () => { if (phase !== 'idle') return; if (picks.has(i)) picks.delete(i); else picks.add(i); Sfx.clink(0.1, 1.2, 0, true); render(); });
    return b;
  }
  function render() {
    const idle = phase === 'idle';
    el.Slips.replaceChildren(...[0, 1, 2, 3].map(slipEl));
    $$('[data-ssneta]').forEach((b) => { const id = b.dataset.ssneta; b.disabled = !idle || save.own.length >= 4 || (tally(save.own)[id] || 0) >= COUNT[id]; });
    $('#ssErase').disabled = !idle || !save.own.length;
    $$('[data-ssbet]').forEach((b) => { b.classList.toggle('active', Number(b.dataset.ssbet) === bet); b.disabled = !idle; });
    el.Cost.textContent = fmt(cost());
    el.Go.disabled = !idle || !cost() || Wallet.get() < cost();
    el.Deal.hidden = phase !== 'deal' && phase !== 'auction';
    el.Take.hidden = phase !== 'deal';
    el.Sell.textContent = phase === 'auction' ? `売る（${fmt(win * STEPS[step])}）` : '競りに出す';
    el.Fish.hidden = phase !== 'fish';
    el.Go.hidden = aim; $('#ssThrow').hidden = !aim;
    $('#ssStart').hidden = !el.Deal.hidden || !el.Fish.hidden;                // 大きいボタンは、いつも1か所だけ
    el.Bait.textContent = `${Math.min(save.bait, BAIT)} / ${BAIT}`;
    el.Pool.textContent = fmt(save.pool);
    const net = stats.won - stats.ins;
    el.In.textContent = fmt(stats.ins); el.Won.textContent = fmt(stats.won); el.Best.textContent = fmt(stats.best);
    el.Net.textContent = (net > 0 ? '+' : '') + fmt(net);
    el.Net.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    draw2d();
  }
  function draw2d() {                                      // 3Dが使えないときの表示
    if (Sushi3D.ok) return;
    ctx.fillStyle = '#1d5a6c'; ctx.fillRect(0, 0, W, H);
    FLOES.forEach((id, i) => {
      const a = (i / TOTAL) * Math.PI * 2 - Math.PI / 2, x = W / 2 + Math.cos(a) * 138, y = H / 2 + Math.sin(a) * 112, on = live.includes(i) || i === cur;
      ctx.fillStyle = on ? '#f4c04a' : '#e6f0f0'; ctx.beginPath(); ctx.ellipse(x, y, 27, 23, 0, 0, Math.PI * 2); ctx.fill();
      Sushi3D.icon(ctx, id, x, y, 38);
    });
    ctx.fillStyle = '#f3e8cf'; ctx.font = '900 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('流氷亭', W / 2, H / 2 + 8);
  }

  /* ───── 進行 ───── */
  function start() {
    const c = cost();
    if (phase !== 'idle' || !c || Wallet.get() < c || !Wallet.spend(c, 'sushi')) return;
    SharedJP.bet(c, 'sushi');
    save.pool += c * POOL; keep();
    stats.ins += c; paid = c; win = 0; got = []; live = []; plan = draw();
    phase = 'throw';
    try { Progress.event('sushiPlay'); Progress.addXp(2); } catch { /* 進行状況が使えなくても遊べる */ }
    aim = false; level = 0; Sushi3D.begin();
    say('へい、おまち');
    render();
    later(500, toss);
  }
  // まだ足りないネタ／それが来れば、どれかの注文がそろうネタ
  const open = () => chosen().map((i) => slip(i).order).filter((o) => !filled(o, got));
  const lacking = () => { const g = tally(got); return [...new Set(open().flatMap((o) => { const n = tally(o); return Object.keys(n).filter((id) => (g[id] || 0) < n[id]); }))]; };
  const winners = () => NETA.map((k) => k.id).filter((id) => open().some((o) => filled(o, got.concat(id))));
  const floesOf = (ids) => FLOES.filter((id, i) => ids.includes(id) && !live.includes(i)).length;
  const call = (t, sub = '', cls = '') => { clearTimeout(callT); callEl.replaceChildren(h('b', '', t), h('span', '', sub)); callEl.className = 'ss-call ' + cls; callEl.hidden = !t; if (t) { void callEl.offsetWidth; callEl.classList.add('on'); } };
  /*
   * シャリ玉は、流氷の上を、ルーレットの玉のように、とん、とんと跳ねて回る。止まる流氷は、投げる前に draw() で決まっている。
   * あと1貫でそろう最後の玉は、遊ぶ人がボタンで投げる（4.5秒で、板前が自分で投げる）。
   * 止まりかける回数と長さは、当たりはずれに関係なく、毎回ちがう。止まり方から、結果は読めない。
   */
  function toss() {
    const n = live.length, hot = winners(), lv = !hot.length ? 0 : n >= plan.length - 1 || n === THROWS - 1 ? 2 : 1;
    level = lv; hurry = false; Sushi3D.want(lv ? hot : lacking(), lv); render();
    if (lv < 2) { if (lv) { say(`${hot.map((id) => NAME[id]).join('か')}で、そろう`); Thrill.on(1); } roll(lv); return; }
    aim = true; Sushi3D.aim(true); Sfx.reach(); Thrill.on(1); Haptics.buzz([30, 60, 30]);
    call('あと1貫！', `${hot.map((id) => NAME[id]).join('か')}　残り${TOTAL - n}枚のうち${floesOf(hot)}枚`, 'reach'); say('さいごの1貫。ボタンで投げる'); render();
    chosen().forEach((k) => { if (k < 3 && !filled(slip(k).order, got)) Sushi3D.happy(k); });
    later(4500, release);
  }
  function release() { if (phase !== 'throw' || !aim) return; clearTimeout(timer); aim = false; call(''); Sfx.lever(); Thrill.on(2, 20000); say('ころがれ！'); render(); roll(2); }
  function roll(lv) {
    const goal = plan[live.length], dir = Math.random() < 0.5 ? 1 : -1, n = [6, 9, 15][lv] + Math.floor(Math.random() * [4, 4, 7][lv]), path = [];
    for (let k = n; k >= 0; k--) { const f = (((goal - dir * k) % TOTAL) + TOTAL) % TOTAL; if (!live.includes(f)) path.push(f); }
    const m = path.length - 1, end = [0.2, 0.34, 0.5][lv], stops = lv === 2 ? 1 + Math.floor(Math.random() * 3) : 0, pace = () => (hurry ? (lv === 2 ? 0.5 : 0.3) : 1);
    const go = (k) => {
      const d = (k ? 0.085 + (end - 0.085) * Math.pow(k / m, lv === 2 ? 2.4 : 2) : 0.42) * pace(); cur = path[k]; Sushi3D.hop(cur, d, k === 0, lv === 2 ? k / m : 0);
      later(d * 1000, () => {
        const near = m - k, wait = lv === 2 && near <= stops ? 0.5 + Math.random() * 0.55 : near ? 0 : [0.14, 0.45, 0][lv];
        Sushi3D.touch(cur); Sfx.clink(0.1 + 0.1 * (k / m), 0.8 + (k / m) * 0.7, 0, true); if (lv === 2 && near < 6) { Sfx.thud(0.35, 1.5); Haptics.buzz(12); } if (!Sushi3D.ok) draw2d();
        if (wait && lv === 2) { say(near === stops ? 'とまるか……' : 'まだか……'); Sushi3D.wobble(wait); }
        const nx = () => (near ? go(k + 1) : landed(lv)); if (wait) later(wait * 1000 * (hurry ? 0.6 : 1), nx); else nx();
      });
    };
    go(0);
  }
  function landed(lv) {
    const hit = land(plan[live.length], lv); render();
    if (live.length === THROWS && plan.length > THROWS) {          // おまけ：いちど、あきらめさせてから
      const won = score() > 0; if (!won) { say('そろわず……', 'lose'); Sushi3D.want([], 0); later(1300, extra); } else later(900, extra);
    } else later(live.length < plan.length ? 420 : hit ? 1300 : lv === 2 ? 1100 : 700, live.length < plan.length ? toss : settle);
  }
  function extra() { call('おまけ！', 'もう1つ、投げる', 'extra'); say('おまけ、もう1つ'); Sfx.lamp(); Sfx.kane(1); Haptics.buzz([40, 40, 80]); Sushi3D.bonus(); later(1300, () => { call(''); toss(); }); }
  function land(i, lv = 0) {
    Thrill.off(); cur = -1;
    live.push(i);
    const id = FLOES[i];
    Sushi3D.land(i);
    if (id === 'hole') { save.bait = Math.min(BAIT, save.bait + 1); keep(); say('ぽちゃん　えさ +1'); if (lv === 2) call('ぽちゃん', '釣りのえさ +1', 'miss'); clearCall(); return false; }
    const before = chosen().filter((k) => filled(slip(k).order, got)).length;
    got.push(id);
    const now = chosen().filter((k) => filled(slip(k).order, got)), hit = now.length > before;
    if (hit) { Sfx.line(); Haptics.buzz([40, 30, 90]); now.forEach((k) => { if (k < 3) Sushi3D.happy(k); }); if (lv === 2) { Sfx.gold(); Sushi3D.flash(); } call(`${NAME[id]}、きた！`, `×${Math.max(...now.map((k) => slip(k).odds)).toLocaleString('ja-JP')}`, 'hit'); }
    else if (lv === 2) { Sfx.thud(0.7, 0.55); call(NAME[id], 'ちがった……', 'miss'); }
    clearCall(); say(`${NAME[id]}、一丁`); return hit;
  }
  const clearCall = () => { clearTimeout(callT); callT = setTimeout(() => call(''), 1250); };
  const score = () => chosen().reduce((a, i) => a + (filled(slip(i).order, got) ? Math.floor(bet * slip(i).odds) : 0), 0);
  function settle() {
    win = score();
    if (!win) { say('そろわず', 'lose'); Sfx.lose(); Sushi3D.sad(); finish(1300); Drama.settle('sushi', paid, 0); return; }
    try { Progress.event('sushiWin'); Progress.addXp(5); } catch { /* 同上 */ }
    phase = 'deal';
    say(`そろった　${fmt(win)}`, 'win');
    if (win >= paid * 10) { Sfx.bigWin(); Haptics.buzz([60, 40, 60, 40, 140]); } else Sfx.win();
    Sushi3D.win(win / paid);
    render();
  }
  function pay(n) {
    Wallet.add(n, 'sushi');
    stats.won += n; stats.best = Math.max(stats.best, n);
    Drama.settle('sushi', paid, n);
    if (n > paid) { Ranking.hit('sushi', n - paid, paid); try { Progress.event('won', n - paid); } catch { /* 同上 */ } }
  }
  function take() {
    if (phase !== 'deal') return;
    pay(win); Sfx.coin(); say(`受け取り　+${fmt(win)}`, 'win'); finish(900);
  }
  function auction() {
    phase = 'auction'; step = 0; top = 0.5 + 0.5 / (1 - Math.random());
    Sushi3D.bid(1, 0); say('競り　はじめ'); Sfx.handbell(0.4); render();
    later(900, bidUp);
  }
  function bidUp() {
    if (top < STEPS[step + 1]) {                            // だれも、手を挙げない
      Thrill.off(); const n = Math.ceil(win * 0.5);
      phase = 'done'; pay(n); Sfx.lose(); Sushi3D.bust(); say(`値崩れ　+${fmt(n)}`, 'lose'); finish(1400); return;
    }
    step++;
    Sfx.combo(Math.min(8, step)); Sushi3D.bid(STEPS[step], step); if (step >= 2) Thrill.on(step >= 5 ? 2 : 1); say(step >= 5 ? 'まだ上がるか……' : '競り　上がっています');
    if (step === STEPS.length - 1) { sell(); return; }
    render();
    later(560 + Math.random() * (step >= 4 ? 900 : 520), bidUp);   // 間の長さは、値崩れするかどうかに関係ない
  }
  function sell() {
    if (phase !== 'auction') return;
    clearTimeout(timer); Thrill.off();
    const n = Math.floor(win * STEPS[step]);
    phase = 'done'; pay(n); Sushi3D.sold(STEPS[step]);
    if (STEPS[step] >= 3) Sfx.bigWin(); else Sfx.win();
    say(`×${STEPS[step]} で落札　+${fmt(n)}`, 'win');
    finish(1500);
  }
  function finish(ms) {
    phase = 'done'; render();
    later(ms, () => {
      if (save.bait >= BAIT && save.pool >= 1) { phase = 'fish'; Sushi3D.fishing(true); say('一本釣り　穴を選ぶ'); Sfx.gold(); render(); return; }
      next();
    });
  }
  function next() { phase = 'idle'; level = 0; cur = -1; call(''); got = []; live = []; Sushi3D.reset(); newGuests(); render(); }
  function fish(hole) {
    if (phase !== 'fish') return;
    const f = FISH[Math.floor(Math.random() * FISH.length)], n = Math.max(1, Math.floor(save.pool * f.k));
    save.pool = Math.max(0, save.pool - n); save.bait = 0; keep();
    Wallet.add(n, 'sushi'); stats.won += n; stats.best = Math.max(stats.best, n);
    Ranking.hit('sushi', n, 0);
    phase = 'done';
    Sushi3D.hook(hole, f.k);
    Sfx.reach();
    later(1200, () => { if (f.k === 1) Sfx.bigWin(); else Sfx.win(); say(`${f.name}　+${fmt(n)}`, 'win'); Drama.settle('sushi', 0, n); render(); later(1700, () => { Sushi3D.fishing(false); next(); }); });
    Thrill.on(2, 1200); say('引いてる'); render();
  }
  // タブを離れる・閉じるときは、残りをすぐ投げて、結果を確定する
  function settleNow() {
    clearTimeout(timer); clearTimeout(callT); call(''); Thrill.off(); aim = false;
    if (phase === 'idle') return;
    if (phase === 'throw') {
      while (live.length < plan.length) { const i = plan[live.length]; live.push(i); if (FLOES[i] === 'hole') save.bait = Math.min(BAIT, save.bait + 1); else got.push(FLOES[i]); }
      keep(); win = score(); if (win) pay(win);
    } else if (phase === 'deal') pay(win);
    else if (phase === 'auction') pay(Math.floor(win * STEPS[step]));
    Sushi3D.fishing(false);
    say(win && phase !== 'done' && phase !== 'fish' ? `受け取り　+${fmt(win)}` : '注文を選んで、にぎる。');
    next();                                                // 釣りは、えさを残したまま、次の回のあとに
  }

  /* ───── 操作 ───── */
  NETA.forEach((k) => {
    const b = h('button', 'ss-key'); b.dataset.ssneta = k.id;
    b.append(pieceEl(k.id, false), h('span', '', k.name), h('small', '', `${k.n}枚`));
    b.addEventListener('click', () => { if (phase !== 'idle' || save.own.length >= 4) return; save.own.push(k.id); if (save.own.length >= 2) picks.add(3); keep(); render(); });
    el.Keys.append(b);
  });
  $('#ssErase').addEventListener('click', () => { if (phase !== 'idle') return; save.own = []; picks.delete(3); keep(); render(); });
  $$('[data-ssbet]').forEach((b) => b.addEventListener('click', () => { const n = Number(b.dataset.ssbet); if (phase === 'idle' && BETS.includes(n)) { bet = n; render(); } }));
  el.Go.addEventListener('click', start); $('#ssThrow').addEventListener('click', release);
  el.Take.addEventListener('click', take);
  el.Sell.addEventListener('click', () => { if (phase === 'deal') auction(); else sell(); });
  $$('[data-sshole]').forEach((b) => b.addEventListener('click', () => fish(Number(b.dataset.sshole))));
  $('#ssBox').addEventListener('pointerdown', (e) => {   // 釣りの穴は、絵の左・中・右を押しても選べる
    if (phase === 'throw') { if (aim) release(); else hurry = true; return; }   // 絵を押すと、投げる・早送り
    if (phase !== 'fish') return;
    const F = Stage.F, r = $('#ssBox').getBoundingClientRect(), x = F ? (e.clientX - F.x) / F.w : (e.clientX - r.left) / r.width;
    fish(x < 0.38 ? 0 : x > 0.62 ? 2 : 1);
  });
  window.addEventListener('keydown', (e) => {
    if (!el.Msg.offsetParent || e.repeat || e.target !== document.body || e.key !== ' ') return;
    e.preventDefault();
    if (phase === 'idle') start(); else if (phase === 'throw') { if (aim) release(); else hurry = true; } else if (phase === 'auction') sell(); else take();
  });
  Wallet.onChange(() => { if (phase === 'idle') el.Go.disabled = !cost() || Wallet.get() < cost(); });
  window.addEventListener('pagehide', settleNow);

  Sushi3D.init(FLOES);
  newGuests();
  render();
  registerGame('sushi', {
    show() { Sushi3D.show(); render(); },
    hide() { settleNow(); Sushi3D.hide(); },
    // 確認用：n 回ぶんの還元率（注文の払い戻しだけ。いけすの10%は含まない）と、競りの期待値
    sim(n = 200000) {
      let a = 0, b = 0, auc = 0;
      for (let i = 0; i < n; i++) {
        if (i % 50 === 0) newGuests();
        const g = draw().map((k) => FLOES[k]);
        for (const c of guests) { a += 10; if (filled(c.order, g)) b += Math.floor(10 * c.odds); }
        const stop = STEPS[1 + (i % (STEPS.length - 1))], t = 0.5 + 0.5 / (1 - Math.random());
        auc += t >= stop ? stop : 0.5;
      }
      render();
      return { orders: b / a, auction: auc / n };
    },
  });
})();
