'use strict';

/*
 * 自己ベスト表（この端末の中だけ）。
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
    slot: 'ペンギンスロット', dice: 'チンチロ', sushi: '流氷亭', toss: 'コイントス', catch: 'コインキャッチ',
    seal: 'アザラシたたき', crane: '氷上クレーン', roulette: 'オーロラルーレット', poker: 'ペンギンポーカー', smart: 'スマートボール', fish: '氷穴つり', hockey: 'エアホッケー', cave: '氷の洞くつ',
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

  const clearBtn = $('#rkClear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (!confirm('一撃と1プレイの記録を、すべて消します。')) return;
      s.hit = []; s.play = []; fresh.clear();
      save(); render();
    });
  }

  // コインプッシャーの大当たり（ジャックポットなど）：Progress の 'payout' を、一撃として記録する
  Progress.listen((type, n) => { if (type === 'payout' && window.App && App.current === 'pusher') hit('pusher', n, 0); });

  buildFilters();
  render();
  window.addEventListener('pagehide', () => { leave(); save(); });
  registerGame('rank', { show: render, hide() {} });

  return { hit, enter, leave, labels: LABEL };
})();
