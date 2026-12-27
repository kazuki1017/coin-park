'use strict';

/*
 * 自己ベスト表（この端末の中だけ）。
 *   スコア: 腕前の台の、点や段の記録。店の常連の記録（はじめから入っている目標）と並べる
 *   一撃  : 1回の勝負で、ベットを引いた純増がどれだけ大きかったか（ビンゴ1抽選、競馬1レース、氷山クルーン1球、チンチロ1勝負など）
 *   1プレイ: そのゲームのタブを開いてから、離れるまでの、収支の増え方（プッシャーのように、1回の区切りがないゲーム向け）
 * 外部には送らない。ほかの人との比較はできない。
 */
const Ranking = (() => {
  const KEY = 'coinpark.rank';
  const KEEP = 100;                                     // 保存する件数（一撃・1プレイそれぞれ）
  const SHOW = 10;
  const MIN_PLAY = 20;                                  // 1プレイの記録に入れる最小の純増
  const LABEL = {
    pusher: 'コインプッシャー', hyozan: '氷山クルーン', bingo: 'ボール抽選', horse: 'ペンギンダービー',
    slot: 'ペンギンスロット', dice: 'チンチロ', party: 'お楽しみ会', sushi: '流氷亭', toss: 'コイントス', catch: 'コインキャッチ',
    seal: 'アザラシたたき', crane: '氷上クレーン', roulette: 'オーロラルーレット', poker: 'ペンギンポーカー', smart: 'スマートボール', fish: '氷穴つり', hockey: 'エアホッケー', cave: '氷の洞くつ', jump: '流氷ジャンプ走', stack: 'つみ氷', daruma: 'だるま落とし', shoot: '射的', curl: 'やかんカーリング', mochi: 'もちつき', iai: '居合斬り', yuki: '雪合戦', fuse: '導火線', cups: 'カップ当て', arm: '腕ずもう', baccarat: 'バカラ', janken: 'じゃんけん', hajiki: 'メダルはじき', taiko: '太鼓', kingyo: '金魚すくい', hata: '旗あげ', korobu: 'だるまさんがころんだ', kanran: '観覧車くじ', shinju: '真珠とり', takkyu: '温泉卓球', hitodama: 'ひとだま数え', rkori: '氷くずし', rkurage: 'くらげ来襲', rmoon: '月面着陸', rmaze: 'さかな迷路', rcross: 'ペンギン横断', rroad: '夜の国道', denko: '電光サーカス', rtrio: '海のならべっこ', rcloud: '雲のぼり', rhina: 'つらら屋根', beigoma: 'ベーゴマ', menko: 'めんこ', gp: 'ペンギンGP',
  };

  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const clean = (list) => (Array.isArray(list) ? list : [])
    .filter((e) => e && LABEL[e.g] && num(e.amt) > 0)
    .map((e) => ({ g: e.g, amt: num(e.amt), bet: num(e.bet), ts: num(e.ts) }))
    .sort((a, b) => b.amt - a.amt)
    .slice(0, KEEP);

  const raw = store.get(KEY, null);
  const s = { hit: clean(raw && raw.hit), play: clean(raw && raw.play) };
  const fresh = new Set();                              // このページを開いてから入った記録（強調表示）
  let filter = '';
  let saveT = 0;

  const save = () => { clearTimeout(saveT); saveT = 0; store.set(KEY, s); };
  const lazySave = () => { if (!saveT) saveT = setTimeout(save, 1200); };

  function insert(kind, g, amt, bet) {
    const e = { g, amt: Math.floor(amt), bet: Math.floor(bet || 0), ts: Date.now() };
    const list = s[kind];
    list.push(e);
    list.sort((a, b) => b.amt - a.amt || b.ts - a.ts);
    if (list.length > KEEP) list.length = KEEP;
    const at = list.indexOf(e);
    if (at < 0) return 0;
    fresh.add(e);
    lazySave();
    render();
    return at + 1;                                       // 全体での順位
  }

  /* 一撃：各ゲームが、勝負の結果が出たときに呼ぶ（gain: 純増） */
  function hit(game, gain, bet = 0) {
    if (!LABEL[game] || !(gain > 0)) return;
    const best = s.hit.reduce((m, x) => (x.g === game && x.amt > m ? x.amt : m), 0);
    const rank = insert('hit', game, gain, bet);
    const amt = Math.floor(gain).toLocaleString('ja-JP');
    if (rank && gain > best && best > 0) Toast.show(`${LABEL[game]}　一撃の自己ベスト　+${amt}`, 3600);
    else if (rank && rank <= 3) Toast.show(`一撃ランキング ${rank}位　+${amt}`, 3200);
  }

  /* 1プレイ：タブを開いてから離れるまでの収支 */
  let visit = null;
  function enter(game) {
    if (!LABEL[game]) { leave(); return; }
    if (visit && visit.game === game) return;           // 画面を隠して戻っただけなら、続ける
    leave();
    visit = { game, net: 0, bet: 0 };
  }
  function leave() {
    if (!visit) return;
    const v = visit;
    visit = null;
    if (v.net >= MIN_PLAY) {
      insert('play', v.game, v.net, v.bet);
      Toast.show(`${LABEL[v.game]}　今回の収支 +${v.net.toLocaleString('ja-JP')}`, 2800);
    }
  }
  Wallet.onChange((coins, delta, tag) => {
    if (!visit || !delta || tag === 'gift') return;
    const key = LABEL[tag] ? tag : visit.game;
    if (key !== visit.game) return;
    visit.net += delta;
    if (delta < 0) visit.bet += -delta;
  });

  /* ───── スコア：腕前を競う台。名前をつけて残すので、同じ端末を回して遊ぶ人どうしでも比べられる ───── */
  const SKEY = 'coinpark.scores', SKEEP = 10, HOME = {};                 // HOME: 台ごとの、単位と常連の記録
  const nameOf = (v) => [...String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, 8).join('');
  const sraw = store.get(SKEY, null) || {};
  const scores = {};
  const loadScores = (g) => { const l = sraw.list && Array.isArray(sraw.list[g]) ? sraw.list[g] : []; scores[g] = l.filter((e) => e && num(e.v) > 0).map((e) => ({ n: nameOf(e.n) || 'あなた', v: num(e.v), ts: num(e.ts), mine: true })).sort((a, b) => b.v - a.v).slice(0, SKEEP); };
  for (const g of Object.keys(LABEL)) loadScores(g);
  const nameOfGame = (g) => (HOME[g] && HOME[g].name) || LABEL[g];
  let who = nameOf(sraw.name) || 'あなた', shown = '';
  const saveScores = () => store.set(SKEY, { name: who, list: { ...Object.fromEntries(Object.entries(sraw.list && typeof sraw.list === 'object' ? sraw.list : {}).filter((e) => !scores[e[0]])), ...Object.fromEntries(Object.entries(scores).filter((e) => e[1].length).map(([g, l]) => [g, l.map(({ n, v, ts }) => ({ n, v, ts }))])) } });
  // o: { low: 小さいほど上（時間など）, text: 書き方, name: 1つの台に記録がいくつもあるときの名前 }
  function house(g, unit, list, o = {}) { if (!scores[g]) loadScores(g); HOME[g] = { unit, list, ...o }; shown = shown || g; buildScores(); }
  const by = (g) => (HOME[g].low ? (a, b) => a.v - b.v : (a, b) => b.v - a.v), text = (g, v) => (HOME[g].text ? HOME[g].text(v) : `${v.toLocaleString('ja-JP')}${HOME[g].unit}`);
  const top = (g, n = SKEEP) => [...scores[g], ...HOME[g].list].sort((a, b) => by(g)(a, b) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0)).slice(0, n);
  // 記録する。{ rank: 表の中の順位（10位より下なら 0）, best: 自己ベストか }
  function score(g, v) {
    v = num(v); if (!v || !HOME[g]) return { rank: 0, best: false };
    const e = { n: who, v, ts: Date.now(), mine: true }, best = !scores[g].some((q) => (HOME[g].low ? q.v <= v : q.v >= v));
    scores[g].push(e); scores[g].sort((a, b) => by(g)(a, b) || b.ts - a.ts); scores[g].length = Math.min(SKEEP, scores[g].length);
    if (scores[g].includes(e)) { fresh.add(e); saveScores(); }
    shown = g; renderScores();
    return { rank: top(g).indexOf(e) + 1, best };
  }
  function renderScores() {
    const ol = $('#rkScore'); if (!ol || !HOME[shown]) return;
    $$('.chip[data-rkscore]').forEach((b) => b.classList.toggle('active', b.dataset.rkscore === shown));
    ol.replaceChildren(...top(shown).map((e, i) => {
      const li = h('li', 'rk-row' + (fresh.has(e) ? ' fresh' : '') + (i < 3 ? ` top${i + 1}` : ''));
      li.append(h('span', 'rk-no', String(i + 1)), h('b', 'rk-amt', text(shown, e.v)), h('span', 'rk-game', e.n), h('small', 'rk-sub', e.mine ? fmtDate(e.ts) : '店の常連'));
      return li;
    }));
  }
  function buildScores() {
    const box = $('#rkScoreTabs'); if (!box) return;
    box.replaceChildren(...Object.keys(HOME).map((g) => { const b = h('button', 'chip', nameOfGame(g)); b.type = 'button'; b.dataset.rkscore = g; b.addEventListener('click', () => { shown = g; renderScores(); }); return b; }));
    renderScores();
  }
  const nameBox = $('#rkName');
  if (nameBox) { nameBox.value = who; nameBox.addEventListener('change', () => { who = nameOf(nameBox.value) || 'あなた'; nameBox.value = who; saveScores(); }); }

  /* ───── 表示 ───── */
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const fmtDate = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  function fill(ol, list) {
    const rows = list.filter((e) => !filter || e.g === filter).slice(0, SHOW);
    if (!rows.length) { ol.replaceChildren(h('li', 'rk-empty', '記録なし')); return; }
    ol.replaceChildren(...rows.map((e, i) => {
      const li = h('li', 'rk-row' + (fresh.has(e) ? ' fresh' : '') + (i < 3 ? ` top${i + 1}` : ''));
      li.append(h('span', 'rk-no', String(i + 1)), h('b', 'rk-amt', `+${e.amt.toLocaleString('ja-JP')}`), h('span', 'rk-game', LABEL[e.g]));
      const sub = h('small', 'rk-sub', (e.bet ? `ベット ${e.bet.toLocaleString('ja-JP')}　` : '') + fmtDate(e.ts));
      li.append(sub);
      return li;
    }));
  }

  function render() {
    const a = $('#rkHit');
    if (!a) return;
    renderChal();
    renderScores();
    fill(a, s.hit);
    fill($('#rkPlay'), s.play);
    $$('.chip[data-rkgame]').forEach((b) => b.classList.toggle('active', (b.dataset.rkgame || '') === filter));
  }

  function buildFilters() {
    const box = $('#rkFilter');
    if (!box) return;
    const all = h('button', 'chip active', '全体');
    all.dataset.rkgame = '';
    box.append(all, ...Object.keys(LABEL).map((g) => {
      const b = h('button', 'chip', LABEL[g]);
      b.dataset.rkgame = g;
      return b;
    }));
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.chip[data-rkgame]');
      if (!b) return;
      filter = b.dataset.rkgame;
      render();
    });
  }

  /* ───── チャレンジ：決まった持ち金から、どれだけ増やせたか ───── */
  const CKEY = 'coinpark.rankchal';
  const CKEEP = 50;
  const cnum = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const craw = store.get(CKEY, null);
  const runs = (Array.isArray(craw && craw.runs) ? craw.runs : [])
    .filter((r) => r && cnum(r.start) > 0)
    .map((r) => ({ start: cnum(r.start), final: cnum(r.final), ms: cnum(r.ms), ts: cnum(r.ts) }))
    .sort((a, b) => b.final - a.final || b.ts - a.ts)
    .slice(0, CKEEP);
  let lastRun = craw && craw.last && cnum(craw.last.start) > 0
    ? { start: cnum(craw.last.start), final: cnum(craw.last.final), ms: cnum(craw.last.ms), ts: cnum(craw.last.ts), rank: cnum(craw.last.rank) } : null;
  let showLast = !!(lastRun && store.get('coinpark.chalshow', false));   // 終了した直後の読み込みだけ、結果を見せる
  if (showLast) store.set('coinpark.chalshow', false);
  const saveRuns = () => store.set(CKEY, { runs, last: lastRun });
  const gainText = (g) => (g >= 0 ? '+' : '−') + Math.abs(g).toLocaleString('ja-JP');
  const mmss = (ms) => { const t = Math.round(ms / 1000); return `${Math.floor(t / 60)}分${String(t % 60).padStart(2, '0')}秒`; };
  const total = () => runs.length;

  function renderChal() {
    const ol = $('#rkChal');
    if (!ol) return;
    const c = Wallet.challenge;
    const rows = runs.slice(0, SHOW);
    if (!rows.length) ol.replaceChildren(h('li', 'rk-empty', '記録なし'));
    else ol.replaceChildren(...rows.map((r, i) => {
      const li = h('li', 'rk-row' + (i < 3 ? ` top${i + 1}` : '') + (lastRun && r.ts === lastRun.ts ? ' fresh' : ''));
      li.append(h('span', 'rk-no', String(i + 1)), h('b', 'rk-amt', gainText(r.final - r.start)), h('span', 'rk-game', `${r.start.toLocaleString('ja-JP')}枚から　残高 ${r.final.toLocaleString('ja-JP')}`));
      li.append(h('small', 'rk-sub', `${mmss(r.ms)}　${fmtDate(r.ts)}`));
      return li;
    }));
    const go = $('#rkChalGo'), now = $('#rkChalNow'), last = $('#rkChalLast'), rules = $('#rkChalRules');
    go.textContent = c ? '記録して終える' : '300枚で始める';
    now.hidden = !c;
    rules.hidden = !!c;
    if (c) now.textContent = `挑戦中　残高 ${Wallet.get().toLocaleString('ja-JP')}　（${gainText(Wallet.get() - c.start)}）`;
    last.hidden = !(showLast && lastRun && !c);
    if (!last.hidden) {
      const g = lastRun.final - lastRun.start;
      last.replaceChildren(h('b', '', `結果　${gainText(g)}`), h('span', '', `残高 ${lastRun.final.toLocaleString('ja-JP')}　${mmss(lastRun.ms)}`),
        h('span', '', lastRun.rank ? `チャレンジ ${lastRun.rank}位（${total()}回中）` : ''));
    }
  }

  function updateHud() {
    const c = Wallet.challenge;
    const hud = $('#chalHud');
    if (!hud) return;
    hud.hidden = !c;
    if (c) $('#chalGain').textContent = gainText(Wallet.get() - c.start);
    renderChal();
  }

  function finish() {
    const r = Wallet.finishChallenge();
    if (!r) return;
    leave();                                            // 1プレイの記録は、通常の台の状態と別に、ここで締める
    const run = { start: r.start, final: r.final, ms: r.ms, ts: Date.now() };
    runs.push(run);
    runs.sort((a, b) => b.final - a.final || b.ts - a.ts);
    if (runs.length > CKEEP) runs.length = CKEEP;
    lastRun = { ...run, rank: runs.indexOf(run) + 1 };
    saveRuns();
    store.set('coinpark.chalshow', true);
    try { location.hash = '#rank'; } catch { /* ハッシュを変えられなくても、読み込み直しで戻る */ }
    location.reload();
  }

  function startChal() {
    if (Wallet.challenge) {
      if (confirm(`チャレンジを終えて、記録します（${gainText(Wallet.get() - Wallet.challenge.start)}）。勝負の途中の賭け金と、盤面のコインは入りません。`)) finish();
      return;
    }
    if (!confirm('持ち金300枚のチャレンジを始めます。ページを読み込み直します（通常の持ち金と台の状態は、そのまま残ります）。')) return;
    Wallet.beginChallenge(300);
  }

  const goBtn = $('#rkChalGo'), endBtn = $('#chalEnd');
  if (goBtn) goBtn.addEventListener('click', startChal);
  if (endBtn) endBtn.addEventListener('click', startChal);
  Wallet.onChange((coins, delta, tag) => {
    if (!Wallet.challenge) return;
    updateHud();
    // 0枚でも、自動では終わらせない。レースや抽選の途中、盤面に残ったコインから、払い出しが来ることがある
    if (coins === 0 && delta < 0) Toast.show('残高0枚。払い出しがなければ「記録して終える」で終了', 4200);
  });

  const clearBtn = $('#rkClear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (!confirm('スコア・一撃・1プレイの記録を、すべて消します。')) return;
      for (const g of Object.keys(scores)) scores[g] = [];
      saveScores();
      s.hit = []; s.play = []; fresh.clear();
      save(); render();
    });
  }

  // コインプッシャーの大当たり（ジャックポットなど）：Progress の 'payout' を、一撃として記録する
  Progress.listen((type, n) => { if (type === 'payout' && window.App && App.current === 'pusher') hit('pusher', n, 0); });

  buildFilters();
  render();
  updateHud();
  window.addEventListener('pagehide', () => { leave(); save(); });
  registerGame('rank', { show: render, hide() {} });

  return { hit, enter, leave, labels: LABEL, name: nameOfGame, house, score, top, text, unit: (g) => HOME[g].unit };
})();
