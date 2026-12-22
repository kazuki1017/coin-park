'use strict';

/*
 * ボール抽選（ビンゴ）。1〜30のボールから14個が出て、3×3のカードの数字がそろったライン数で配当が決まる。
 * 金ボール：最初に1つ決まり、それが当たりラインに入っていると、配当が2倍。
 * 配当（ベットの倍率）：1ライン×1 / 2ライン×2 / 3ライン×3 / 4ライン×6 / 5ライン×12 / 6ライン×25 / フルカード（8ライン）×120。
 * 還元率は、約94%（金ボール込み。シミュレーションで確認）。カードと抽選は、ベットの時点で決まる。
 */
(() => {
  const BALLS = 30, DRAWS = 14;
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const PAY = { 1: 1, 2: 2, 3: 3, 4: 6, 5: 12, 6: 25, 7: 60, 8: 120 };
  const BETS = [10, 50, 100, 500];
  const CARD_COUNTS = [1, 2, 3];
  const STEP_MS = 520, STEP_FAST_MS = 170;

  const el = {
    balls: $('#bnBalls'), now: $('#bnNow'), gold: $('#bnGold'), count: $('#bnCount'), cards: $('#bnCards'),
    go: $('#bnGo'), fast: $('#bnFast'), auto: $('#bnAuto'), skip: $('#bnSkip'), msg: $('#bnMsg'), cost: $('#bnCost'),
    in: $('#bnIn'), won: $('#bnWon'), net: $('#bnNet'), best: $('#bnBest'),
  };

  let bet = 10, nCards = 1;
  let fast = false;
  let auto = false;
  let autoT = 0;
  let round = null;                                 // 進行中のラウンド（なければ null）
  let timer = 0;
  const stats = { ins: 0, won: 0, best: 0 };

  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
  const total = () => bet * nCards;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function say(text, cls = '') {
    el.msg.textContent = text;
    el.msg.className = 'msg ' + cls;
  }

  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function renderStats() {
    const net = stats.won - stats.ins;
    el.in.textContent = fmt(stats.ins);
    el.won.textContent = fmt(stats.won);
    el.net.textContent = (net > 0 ? '+' : '') + fmt(net);
    el.net.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    el.best.textContent = String(stats.best);
  }

  function refresh() {
    el.cost.textContent = fmt(total());
    el.go.disabled = !!round || Wallet.get() < total();
    $$('.chip[data-bnbet]').forEach((b) => { b.classList.toggle('active', Number(b.dataset.bnbet) === bet); b.disabled = !!round; });
    $$('.chip[data-bncards]').forEach((b) => { b.classList.toggle('active', Number(b.dataset.bncards) === nCards); b.disabled = !!round; });
  }

  /* ───── カードの表示 ───── */
  function buildCards(cards, goldNo) {
    el.cards.replaceChildren(...cards.map((nums, ci) => {
      const card = h('div', 'bn-card');
      nums.forEach((n, i) => {
        const cell = h('div', 'bn-cell', n ? String(n) : '？');
        cell.dataset.i = String(i);
        if (n === goldNo) cell.classList.add('gold');
        card.append(cell);
      });
      card.append(h('div', 'bn-tag', `カード${ci + 1}`));
      return card;
    }));
  }

  function lineState(card, drawnSet) {
    const hit = card.map((n) => drawnSet.has(n));
    const done = LINES.filter((l) => l.every((i) => hit[i]));
    const reach = [];
    LINES.forEach((l) => {
      const miss = l.filter((i) => !hit[i]);
      if (miss.length === 1) reach.push(miss[0]);
    });
    return { hit, done, reach };
  }

  function paint(r) {
    let reachNow = 0, lines = 0;
    r.cards.forEach((card, ci) => {
      const { hit, done, reach } = lineState(card, r.drawnSet);
      const cells = el.cards.children[ci].querySelectorAll('.bn-cell');
      const inLine = new Set(done.flat());
      cells.forEach((cell, i) => {
        cell.classList.toggle('hit', hit[i]);
        cell.classList.toggle('line', inLine.has(i));
        cell.classList.toggle('reach', !hit[i] && reach.includes(i));
      });
      el.cards.children[ci].querySelector('.bn-tag').textContent = `カード${ci + 1}　${done.length}ライン`;
      reachNow += new Set(reach.filter((i) => !hit[i])).size;
      lines += done.length;
    });
    return { reachNow, lines };
  }

  /* ───── 抽選の進行 ───── */
  function start() {
    if (round || Wallet.get() < total()) return;
    if (!Wallet.spend(total(), 'bingo')) { say('コインが足りません。', 'lose'); return; }
    SharedJP.bet(total(), 'bingo');
    stats.ins += total();
    renderStats();

    const cards = Array.from({ length: nCards }, () => shuffle(Array.from({ length: BALLS }, (_, i) => i + 1)).slice(0, 9));
    const order = shuffle(Array.from({ length: BALLS }, (_, i) => i + 1)).slice(0, DRAWS);
    const goldNo = 1 + Math.floor(Math.random() * BALLS);
    round = { cards, order, goldNo, i: 0, drawnSet: new Set(), bet, reached: false, lastLines: 0 };

    buildCards(cards, goldNo);
    el.balls.replaceChildren();
    el.now.textContent = '–';
    el.now.className = 'bn-now-ball';
    el.gold.textContent = String(goldNo);
    el.count.textContent = `0 / ${DRAWS}`;
    el.skip.hidden = false;
    say(`金ボール ${goldNo}番　当たりラインに入ると配当2倍`);
    Sfx.tumble();
    try { Progress.event('bingoPlay'); Progress.addXp(2); } catch { /* 進行状況が使えなくても遊べる */ }
    refresh();
    schedule(true);
  }

  function schedule(first = false) {
    clearTimeout(timer);
    timer = setTimeout(step, first ? 700 : (fast ? STEP_FAST_MS : STEP_MS));
  }

  function step() {
    const r = round;
    if (!r) return;
    const n = r.order[r.i++];
    r.drawnSet.add(n);

    const b = h('span', 'bn-ball c' + Math.floor((n - 1) / 10), String(n));
    if (n === r.goldNo) b.classList.add('gold');
    el.balls.append(b);
    el.now.textContent = String(n);
    el.now.className = 'bn-now-ball c' + Math.floor((n - 1) / 10) + (n === r.goldNo ? ' gold' : '');
    el.count.textContent = `${r.i} / ${DRAWS}`;

    const onCard = r.cards.some((c) => c.includes(n));
    const { reachNow, lines } = paint(r);
    if (n === r.goldNo && onCard) { Sfx.gold(); say(`金ボール ${n}`, 'win'); }
    else if (lines > r.lastLines) { Sfx.line(); Haptics.buzz(25); say(`${lines}ライン`, 'win'); }
    else if (reachNow && !r.reached) { Sfx.reach(); say('リーチ'); }
    else if (onCard) { Sfx.mark(); }
    else { Sfx.ball(); }
    if (reachNow) r.reached = true;
    r.lastLines = Math.max(r.lastLines, lines);

    if (r.i >= DRAWS) finish();
    else schedule();
  }

  function finish() {
    const r = round;
    if (!r) return;
    clearTimeout(timer);
    let pay = 0, best = 0, gold = false;
    r.cards.forEach((card) => {
      const { hit, done } = lineState(card, r.drawnSet);
      if (!done.length) return;
      const goldLine = done.some((l) => l.some((i) => card[i] === r.goldNo && hit[i]));
      if (goldLine) gold = true;
      pay += Math.floor(r.bet * (PAY[done.length] || 0) * (goldLine ? 2 : 1));
      best = Math.max(best, done.length);
    });
    // 金ボールが、カードに無い／当たりラインに入らなかったときは、×2 にならない

    round = null;
    el.skip.hidden = true;
    stats.best = Math.max(stats.best, best);
    if (pay > 0) {
      Wallet.add(pay, 'bingo');
      Ranking.hit('bingo', pay - r.bet * r.cards.length, r.bet * r.cards.length);
      stats.won += pay;
      try {
        Progress.event('bingoWin');
        Progress.event('bingoLines', best);
        Progress.event('won', pay);
        Progress.addXp(8 + best * 4);
      } catch { /* 同上 */ }
      if (best >= 8) { Sfx.bigWin(); Haptics.buzz([60, 40, 60, 40, 140]); say(`全ライン成立　+${fmt(pay)}`, 'win'); }
      else { Sfx.win(); Haptics.buzz(30); say(`${best}ライン${gold ? '（金ボール2倍）' : ''}　+${fmt(pay)}`, 'win'); }
    } else {
      Sfx.lose();
      say('ライン成立なし', 'lose');
    }
    renderStats();
    refresh();
    if (auto) { clearTimeout(autoT); autoT = setTimeout(() => { if (auto) start(); }, 1100); }
  }

  // タブを離れる・ページを閉じるときは、残りを、すぐ最後まで進めて、配当を確定させる
  function settleNow() {
    if (!round) return;
    const r = round;
    while (r.i < DRAWS) { r.drawnSet.add(r.order[r.i++]); }
    paint(r);
    finish();
  }

  /* ───── 操作 ───── */
  const showBlank = () => buildCards(Array.from({ length: nCards }, () => Array(9).fill(0)), 0);

  $$('.chip[data-bnbet]').forEach((b) => b.addEventListener('click', () => { if (!round) { bet = Number(b.dataset.bnbet); refresh(); } }));
  $$('.chip[data-bncards]').forEach((b) => b.addEventListener('click', () => { if (!round) { nCards = Number(b.dataset.bncards); showBlank(); refresh(); } }));
  el.go.addEventListener('click', start);
  el.fast.addEventListener('click', () => { fast = !fast; el.fast.setAttribute('aria-pressed', String(fast)); });
  el.skip.addEventListener('click', settleNow);
  const setAuto = (on) => {
    auto = on;
    el.auto.setAttribute('aria-pressed', String(on));
    clearTimeout(autoT);
    if (on && !round) autoT = setTimeout(() => { if (auto) start(); }, 300);
  };
  el.auto.addEventListener('click', () => setAuto(!auto));
  Wallet.onChange(refresh);
  window.addEventListener('pagehide', settleNow);

  if (!BETS.includes(bet) || !CARD_COUNTS.includes(nCards)) { bet = 10; nCards = 1; }
  renderStats();
  refresh();
  showBlank();

  registerGame('bingo', { show: refresh, hide() { settleNow(); setAuto(false); } });
})();
