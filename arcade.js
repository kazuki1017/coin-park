'use strict';

/*
 * スコアを競う台の、共通の進み方。
 * はじめる → 「よーい」 → 遊ぶ → 終わり → 間 → 鼓動の中でスコアを数える → 配当と順位、までを受け持つ。
 * スコアは Ranking.score に残り、店の常連の記録（はじめから入っている目標）と並べて、絵の上の帳面と、ランキングに出す。
 */
const Arcade = (() => {
  const HOUSE = ['てんちょう', 'しろくま', 'アザラシ', 'かかりのペン', 'みならい'];
  const x100 = (n) => (Math.round(n * 100) / 100).toString();
  // 配当の表 [[スコア, 倍率], …]。スコアに届いた、いちばん上の段
  const step = (table, v) => { let k = -1; table.forEach(([n], i) => { if (v >= n) k = i; }); return k; };

  // 絵の上の帳面（上位5人）
  // id: 台の名前。コースのように途中で変わるときは、名前を返す関数
  function board(b, id) {
    const key = typeof id === 'function' ? id : () => id;
    const box = Booth.mk('div', 'ar-board'), ol = Booth.mk('ol'); box.append(Booth.mk('b', '', '記録'), ol); b.hud.append(box);
    const draw = () => ol.replaceChildren(...Ranking.top(key(), 5).map((e) => { const li = Booth.mk('li', e.mine ? 'me' : ''); li.append(Booth.mk('span', '', e.n), Booth.mk('i', '', Ranking.text(key(), e.v))); return li; }));
    draw(); return { draw, set hidden(v) { if (!v) draw(); box.hidden = v; } };
  }

  /* o: Booth.open と同じ項目に加えて
     unit: 単位 / table: 配当 / house: 常連の記録（多い順に5つ） / begin(): はじめる / ready(): 待っている間の絵に戻す / live(): 「よーい」のあと、動き出すとき */
  function open(id, o) {
    const { unit, table } = o, a = { ph: 'idle', wait: 0, end: 0, score: 0, lv: -1, tick: 0, seen: 0, note: '', gap: 1.1 };
    Ranking.house(id, unit, o.house.map((v, i) => ({ n: HOUSE[i], v })));
    const b = Booth.open(id, {
      bets: [10, 50, 100, 500], ...o, start,
      rules: [...o.rules, `もらえる枚数は ${table.map(([n, m]) => `${n}${unit}で${m}倍`).join('、')}。`, '記録はこの端末に残ります。最初から載っている5つは、店の常連の記録です。'],
    });
    const bd = board(b, id); a.b = b; a.board = bd;
    a.mult = () => (a.lv < 0 ? 0 : table[a.lv][1]);
    function start() {
      if (b.busy || !b.stake()) return;
      Object.assign(a, { ph: 'play', wait: 1.1, end: 0, score: 0, lv: -1, note: '' });
      o.begin(); b.lock(true, '', true); bd.hidden = true; a.show(); b.say('よーい'); Sfx.lever();
    }
    a.start = start;
    a.show = () => b.show(`${a.score}${unit}`, `×${x100(a.mult())}`);
    // スコアが変わった。配当の段が上がったら知らせる
    a.set = (v) => {
      a.score = v; const k = step(table, v), up = k > a.lv; a.lv = k; a.show();
      if (up) { Sfx.combo(k + 1); Haptics.buzz(12); const n = table[k + 1]; b.say(`いま ×${table[k][1]}${n ? `　つぎは ${n[0]}${unit}で ×${n[1]}` : ''}`); }
      return up;
    };
    // 終わり。text: 何が起きたか / gap: 数えはじめるまでの間（秒）
    a.finish = (text, cls = 'lose', gap = 1.1) => { if (a.ph !== 'play') return; a.ph = 'end'; a.end = 0; a.tick = 0; a.gap = gap; if (o.swap) $$('button', o.swap).concat(o.swap).forEach((e) => { e.disabled = true; }); Thrill.off(); b.say(text, cls); };
    // 絵の更新のはじめに呼ぶ。遊びを進めてよい時間（秒）を返す
    a.step = (dt) => {
      const now = performance.now();
      if (a.seen && now - a.seen > 900 && a.ph === 'play' && a.wait <= 0) { a.wait = 1; b.say('再開します'); if (o.release) o.release(); }      // 画面を離れて戻ったときは、間を置いて再開
      a.seen = now;
      if (a.ph === 'play') {
        if (a.wait <= 0) return dt;
        a.wait -= dt; if (a.wait <= 0) { b.say('はじめ'); Sfx.lamp(); if (o.live) o.live(); }
        return 0;
      }
      if (a.ph === 'end') count(dt);
      return 0;
    };
    function count(dt) {
      const was = a.end; a.end += dt; const G = a.gap, at = (t) => was < G + t && a.end >= G + t, m = a.mult(), v = a.score;
      if (at(0)) { Thrill.on(a.lv >= 5 ? 2 : 1); b.say('スコアを数える'); }
      if (a.end > G && a.end < G + 1.2) { const k = (a.end - G) / 1.2; b.show(`${Math.floor(v * k)}${unit}`, `×${x100(m * k)}`); if ((a.tick -= dt) <= 0) { a.tick = 0.06 + k * 0.08; Sfx.ball(); } }
      if (at(1.2)) { a.show(); Sfx.reelStop(); }
      if (at(1.95)) {
        Thrill.off(); const got = b.pay(b.cost * m), r = Ranking.score(id, v);
        Progress.event('scorePlay'); if (r.rank === 1) Progress.event('scoreTop');
        b.say(`${v}${unit} ×${x100(m)}　${Booth.num(got)}枚${r.rank ? `　${r.rank}位` : ''}${r.best && v ? '　自己ベスト' : ''}`, got > b.cost ? 'win' : got ? '' : 'lose');
        if (o.after) o.after(got > b.cost, r);
        if (r.rank && r.rank <= 3) { Sfx.gold(); if (r.rank === 1) Sfx.crowd(); b.pop(`${r.rank}位`, ...(o.at || [0, 2, 0]), 'big'); }
        b.after(1.7, () => { a.ph = 'idle'; b.show(); if (o.swap) $$('button', o.swap).concat(o.swap).forEach((e) => { e.disabled = false; }); o.ready(); bd.hidden = false; b.lock(false); });      // 連打していても、すぐには次が始まらない
      }
    }
    // キーと、絵を押したとき：待っている間は「はじめる」、遊んでいる間は、その台の操作
    a.keys = (code, down, up) => b.key(code, (e) => { if (a.ph === 'play') { if (a.wait <= 0) down(e); } else if (code === 'Space' && a.ph === 'idle' && !b.go.disabled) b.go.click(); }, up);
    a.live = () => a.ph === 'play' && a.wait <= 0;
    b.box.classList.add('play');
    return a;
  }
  return { open, board, step, x100 };
})();
