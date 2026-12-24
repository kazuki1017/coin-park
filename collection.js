'use strict';

/*
 * 図鑑とガチャ。氷山の海のなかまを集める。コインかガチャ券で引く。
 * ガチャ券は、毎日1枚の無料分と、ブリザードラッシュ・スロットの7揃い・共通ジャックポットでもらえる。
 * 期間限定イベントの間だけ、限定キャラが出る（引いたキャラは、イベントが終わっても、図鑑に残る）。
 */
const Collection = (() => {
  const KEY = 'coinpark.zukan';
  const PULL = 100;                  // 1回の値段
  const PULL_BULK = 90;              // 10回まとめて引くときの、1回あたり（10回目は、R以上が1つ以上確定）
  const MAX_N = 9999;

  const RARITY = {
    N: { label: 'N', w: 62, dupe: 15, bonus: 200 },
    R: { label: 'R', w: 25, dupe: 50, bonus: 500 },
    SR: { label: 'SR', w: 10, dupe: 150, bonus: 1200 },
    UR: { label: 'UR', w: 3, dupe: 500, bonus: 3000 },
  };
  const ORDER = ['N', 'R', 'SR', 'UR'];

  // season: そのイベントの間だけ出る限定キャラ
  const CHARS = [
    { id: 'sardine', m: '鰯', name: 'いわしのむれ', r: 'N', note: 'きらきら光って、氷のすきまを泳ぐ。' },
    { id: 'crab', m: '蟹', name: 'ベニズワイガニ', r: 'N', note: '氷の下を、横歩きで進む。' },
    { id: 'shell', m: '貝', name: 'ほらがい', r: 'N', note: '耳に当てると、波の音がする。' },
    { id: 'emperor', m: '帝', name: 'コウテイペンギン', r: 'N', note: '氷山の上で、一番えらそう。' },
    { id: 'seal', m: '海', name: 'ごまアザラシ', r: 'N', note: 'ごろんと寝て、動かない。' },
    { id: 'snowman', m: '雪', name: 'ゆきだるま', r: 'N', note: '氷山のふもとで、ずっと待っている。' },
    { id: 'polar', m: '熊', name: 'シロクマ', r: 'R', note: '氷の上の、王者。' },
    { id: 'otter', m: 'ラ', name: 'ラッコ', r: 'R', note: 'お気に入りの石を、いつも持っている。' },
    { id: 'whale', m: '鯨', name: 'クジラ', r: 'R', note: '氷山のまわりを、ゆっくり回る。' },
    { id: 'octo', m: '蛸', name: 'タコ', r: 'R', note: '8本の腕で、コインを集める。' },
    { id: 'shark', m: '鮫', name: 'サメ', r: 'R', note: '冷たい海でも、元気。' },
    { id: 'dolphin', m: 'イ', name: 'イルカ', r: 'R', note: 'ジャンプして、氷山をこえる。' },
    { id: 'mammoth', m: '象', name: 'マンモス', r: 'SR', note: '氷の中から、ふたたび現れた。' },
    { id: 'icedragon', m: '龍', name: 'ひょうざんりゅう', r: 'SR', note: '吹雪を起こす、氷山の主。' },
    { id: 'mermaid', m: '魚', name: 'にんぎょ', r: 'SR', note: 'ブリザードの夜に、歌う。' },
    { id: 'aurora', m: '王', name: 'オーロラのおうさま', r: 'UR', note: '空いっぱいのオーロラを、まとっている。' },
    // ウィンターフェス限定
    { id: 'reindeer', m: '鹿', name: 'トナカイ', r: 'R', note: '雪の夜に、そりを引く。', season: 'winter2026' },
    { id: 'xmastree', m: '樹', name: 'ツリーアザラシ', r: 'R', note: '頭に、小さなツリー。', season: 'winter2026' },
    { id: 'santa', m: '聖', name: 'サンタペンギン', r: 'SR', note: '氷山から、プレゼントを配る。', season: 'winter2026' },
    { id: 'present', m: '贈', name: 'プレゼントタコ', r: 'SR', note: '8本の腕に、8つのプレゼント。', season: 'winter2026' },
  ];
  const BASE = CHARS.filter((c) => !c.season);
  const byId = Object.fromEntries(CHARS.map((c) => [c.id, c]));

  const TICKET_EVENTS = { blizzard: 'ブリザードラッシュ', jackpot: 'スロット7揃い', pjpWin: '共通ジャックポット' };

  /* ───── 保存データ ───── */
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(MAX_N, Math.floor(Number(v)))) : 0);

  function load() {
    const raw = store.get(KEY, null);
    const s = { owned: {}, tickets: 0, lastFree: '', claimed: {}, pulls: 0 };
    if (!raw || typeof raw !== 'object') return s;
    for (const c of CHARS) { const n = num(raw.owned && raw.owned[c.id]); if (n > 0) s.owned[c.id] = n; }
    s.tickets = num(raw.tickets);
    s.pulls = num(raw.pulls);
    s.lastFree = typeof raw.lastFree === 'string' ? raw.lastFree.slice(0, 10) : '';
    for (const r of ORDER) if (raw.claimed && raw.claimed[r] === true) s.claimed[r] = true;
    return s;
  }

  const s = load();
  const save = () => store.set(KEY, s);

  const count = () => CHARS.filter((c) => s.owned[c.id]).length;
  const baseCount = () => BASE.filter((c) => s.owned[c.id]).length;
  const complete = () => baseCount() === BASE.length;

  /* ───── ガチャ ───── */
  function pool(rarity) {
    const sid = Season.id();
    return CHARS.filter((c) => c.r === rarity && (!c.season || c.season === sid));
  }

  function rollRarity(minR) {
    const rs = ORDER.filter((r) => ORDER.indexOf(r) >= ORDER.indexOf(minR));
    let x = Math.random() * rs.reduce((a, r) => a + RARITY[r].w, 0);
    for (const r of rs) { if ((x -= RARITY[r].w) < 0) return r; }
    return rs[0];
  }

  function rollChar(minR) {
    const p = pool(rollRarity(minR));
    const wt = (c) => (c.season ? 3 : 1);                 // イベント中は、限定キャラが3倍出やすい
    let x = Math.random() * p.reduce((a, c) => a + wt(c), 0);
    for (const c of p) { if ((x -= wt(c)) < 0) return c; }
    return p[0];
  }

  function checkSets() {
    for (const r of ORDER) {
      if (s.claimed[r]) continue;
      const set = BASE.filter((c) => c.r === r);
      if (!set.length || !set.every((c) => s.owned[c.id])) continue;
      s.claimed[r] = true;
      Wallet.add(RARITY[r].bonus, 'gift');
      Toast.show(`図鑑 ${r} 全種　+${RARITY[r].bonus.toLocaleString('ja-JP')}コイン`, 4600);
      Sfx.bigWin();
    }
  }

  const cost = (n) => {
    const useTickets = Math.min(s.tickets, n);
    return { useTickets, coins: (n - useTickets) * (n >= 10 ? PULL_BULK : PULL) };
  };

  function pull(n) {
    const { useTickets, coins } = cost(n);
    if (coins > 0 && Wallet.challenge) { setMsg('チャレンジ中は、チケットだけで引けます。', 'lose'); return; }
    if (coins > 0 && !Wallet.spend(coins, 'zukan')) { setMsg('コインが足りません。', 'lose'); return; }
    s.tickets -= useTickets;

    const results = [];
    let hasR = false, back = 0;
    for (let i = 0; i < n; i++) {
      const last = n >= 10 && i === n - 1 && !hasR;
      const c = rollChar(last ? 'R' : 'N');
      if (c.r !== 'N') hasR = true;
      const isNew = !s.owned[c.id];
      s.owned[c.id] = Math.min(MAX_N, (s.owned[c.id] || 0) + 1);
      if (!isNew) back += RARITY[c.r].dupe;
      results.push({ c, isNew });
    }
    s.pulls += n;
    save();
    if (Gacha3D.ok) {                                    // 機械を回して、開け終わってから、図鑑に載せる
      $('#zkReveal').replaceChildren();
      setMsg(n > 1 ? '画面を押すと早送り' : '');
      Gacha3D.play(results.map((x) => ({ id: x.c.id, r: x.c.r })), (i) => {
        const { c, isNew } = results[i];
        Sfx.gachaReveal([c.r]);
        if (n === 1) setMsg(`${c.name}　${c.r}${isNew ? '　初' : ''}`, isNew ? 'win' : '');
      }, () => { checkSets(); save(); showResults(results, true); render(); });
    } else { checkSets(); save(); showResults(results); }
    if (back) Wallet.add(back, 'gift');
    render();
    try { Progress.event('gachaPull', n); Progress.addXp(n); } catch { /* 進行状況が使えなくても遊べる */ }
  }

  /* ───── 表示 ───── */
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function setMsg(text, cls = '') {
    const m = $('#zkMsg');
    if (!m) return;
    m.textContent = text;
    m.className = 'msg ' + cls;
  }

  /* ───── フィギュアの写真。1枚ずつ、少しずつ撮る ───── */
  const photos = {};
  let shooting = false;
  function shoot() {
    if (shooting || !Stage.usable) return;
    const next = CHARS.map((c) => (s.owned[c.id] ? c.id : c.id + '?')).find((k) => !photos[k]);
    if (!next) return;
    shooting = true;
    setTimeout(() => {
      const locked = next.endsWith('?'), c = byId[locked ? next.slice(0, -1) : next], cv = document.createElement('canvas');
      photos[next] = Figures.portrait(c.id, c.r, cv, locked) ? cv : 'none';
      shooting = false;
      $$(`[data-photo="${next}"]`).forEach((t) => t.replaceWith(photo(c, locked)));
      if ($('#game-zukan').classList.contains('active')) shoot();
    }, 30);
  }
  function photo(c, locked) {
    const key = c.id + (locked ? '?' : ''), src = photos[key];
    if (src && src !== 'none') {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 200;
      cv.className = 'zk-photo';
      cv.getContext('2d').drawImage(src, 0, 0);
      return cv;
    }
    const e = h('span', 'zk-e', locked ? '？' : c.m);
    if (src !== 'none') e.dataset.photo = key;
    return e;
  }

  function tile(c, opts = {}) {
    const t = h('div', `zk-tile r-${c.r.toLowerCase()}`);
    if (opts.locked) t.classList.add('lock');
    t.append(photo(c, opts.locked), h('b', 'zk-n', opts.locked ? '？？？' : c.name), h('small', 'zk-r', c.r + (c.season ? '・限定' : '')));
    return t;
  }

  function showResults(list, quiet = false) {
    const box = $('#zkReveal');
    box.replaceChildren(...list.map(({ c, isNew }, i) => {
      const t = tile(c);
      t.classList.add('pop');
      t.dataset.i = String(i);
      if (isNew) t.append(h('i', 'zk-new', 'NEW'));
      else t.append(h('i', 'zk-dup', `+${RARITY[c.r].dupe}`));
      return t;
    }));
    const top = list.reduce((a, x) => (ORDER.indexOf(x.c.r) > ORDER.indexOf(a) ? x.c.r : a), 'N');
    if (!quiet) Sfx.gachaReveal(list.map((x) => x.c.r));
    if (top === 'UR' || top === 'SR') Haptics.buzz([40, 30, 40, 30, 90]);
    else if (top === 'R') Haptics.buzz(30);
    const fresh = list.filter((x) => x.isNew).length;
    const refund = list.reduce((a, x) => a + (x.isNew ? 0 : RARITY[x.c.r].dupe), 0);
    setMsg(`${list.length}回　新規 ${fresh}` + (refund ? `　かぶり分 +${refund}コイン` : ''), fresh ? 'win' : '');
  }

  function render() {
    const grid = $('#zkGrid');
    if (!grid) return;
    const sid = Season.id();
    $('#zkTickets').textContent = String(s.tickets);
    const p1 = cost(1), p10 = cost(10);
    $('#zkCost1').textContent = p1.useTickets ? 'ガチャ券 1枚' : `${p1.coins}コイン`;
    $('#zkCost10').textContent = `${p10.coins.toLocaleString('ja-JP')}コイン` + (p10.useTickets ? `（券${p10.useTickets}枚）` : '');
    const canCoin = !Wallet.challenge;                    // チャレンジ中は、コインで引けない（記録が減るため）
    $('#zkPull1').disabled = !(s.tickets >= 1 || (canCoin && Wallet.get() >= p1.coins));
    $('#zkPull10').disabled = !canCoin || Wallet.get() < p10.coins;

    if (Gacha3D.busy) { $('#zkPull1').disabled = $('#zkPull10').disabled = true; return; }
    if ($('#game-zukan').classList.contains('active')) setTimeout(shoot, 0);      // 3Dの準備は、図鑑を開くまで始めない

    grid.replaceChildren(...CHARS.map((c) => {
      const own = s.owned[c.id] || 0;
      const t = tile(c, { locked: !own });
      if (own) {                                         // 持っている人形は、押すと、台の前に置いて眺められる
        t.classList.add('own');
        t.addEventListener('click', () => {
          if (!Gacha3D.ok || Gacha3D.busy) return;
          Gacha3D.view(c.id, c.r);
          setMsg(`${c.name}　${c.note}`);
          $('#zkBox').scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
      }
      if (own > 1) t.append(h('i', 'zk-cnt', `×${own}`));
      if (!own && c.season) t.append(h('i', 'zk-lim', c.season === sid ? 'イベント中！' : '期間限定'));
      return t;
    }));

    const prog = $('#zkProg');
    const next = ORDER.find((r) => !s.claimed[r] && BASE.some((c) => c.r === r));
    const rows = ORDER.map((r) => {
      const set = BASE.filter((c) => c.r === r);
      return `${r} ${set.filter((c) => s.owned[c.id]).length}/${set.length}`;
    }).join('　');
    prog.textContent = `${count()}/${CHARS.length}種　（${rows}）` + (next ? `　${next}を全部集めると +${RARITY[next].bonus.toLocaleString('ja-JP')}コイン` : '　全種類そろえた！');
  }

  /* ───── ガチャ券 ───── */
  function grant(n, why) {
    s.tickets = Math.min(MAX_N, s.tickets + n);
    save();
    render();
    if (why) Toast.show(`ガチャ券 +${n}（${why}）`);
  }

  function dailyFree() {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (s.lastFree === today) return;
    s.lastFree = today;
    grant(1, '今日の無料分');
  }

  Progress.listen((type) => { if (TICKET_EVENTS[type]) grant(1, TICKET_EVENTS[type]); });

  $('#zkPull1').addEventListener('click', () => pull(1));
  $('#zkPull10').addEventListener('click', () => pull(10));
  Wallet.onChange(() => { if ($('#game-zukan').classList.contains('active')) render(); });

  Gacha3D.init(CHARS.length, () => { if (!$('#zkPull1').disabled) pull(1); });
  registerGame('zukan', { show() { Gacha3D.show(); dailyFree(); render(); }, hide() { Gacha3D.hide(); } });
  window.addEventListener('pagehide', save);
  render();

  return { count, complete, get tickets() { return s.tickets; }, grant };
})();
