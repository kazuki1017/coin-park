'use strict';

/* レベル・ミッション・実績・記録。各ゲームは Progress.event / Progress.addXp を呼ぶだけ。 */
const Progress = (() => {
  const KEY = 'coinpark.progress';
  const MISSIONS_PER_DAY = 3;
  const LEVEL_UP_COINS = 40;
  const UNLOCKS = { 2: 'ロングストローク', 3: 'コインシャワー', 4: 'コインタワー', 5: 'ラッキータイム' };

  // mode: sum = 累計 / max = 最大値
  const POOL = [
    { id: 'drop50', ev: 'drop', mode: 'sum', target: 50, reward: 40, text: 'コインを50枚投入する' },
    { id: 'won80', ev: 'won', mode: 'sum', target: 80, reward: 50, text: 'コインを80枚獲得する' },
    { id: 'jp4', ev: 'jpEntry', mode: 'sum', target: 4, reward: 60, text: 'JACKPOTポケットに4回入れる' },
    { id: 'fever1', ev: 'fever', mode: 'sum', target: 1, reward: 80, text: 'FEVERを1回発動する' },
    { id: 'big2', ev: 'bigCoin', mode: 'sum', target: 2, reward: 60, text: '赤い大コインを2枚落とす' },
    { id: 'combo6', ev: 'combo', mode: 'max', target: 6, reward: 60, text: '6コンボを達成する' },
    { id: 'toss5', ev: 'tossWin', mode: 'sum', target: 5, reward: 50, text: 'コイントスで5回勝つ' },
    { id: 'catch60', ev: 'catchPts', mode: 'sum', target: 60, reward: 60, text: 'コインキャッチで合計60点を稼ぐ' },
    { id: 'blizzard1', ev: 'blizzard', mode: 'sum', target: 1, reward: 80, text: '氷山クルーンでブリザードラッシュに突入する' },
    { id: 'hyo15', ev: 'hyoPlay', mode: 'sum', target: 15, reward: 50, text: '氷山クルーンでボールを15球遊ぶ' },
  ];

  const ACH = [
    { id: 'first', icon: '🪙', text: 'はじめの一枚', desc: 'コインを投入する', test: (s) => s.total.drop >= 1 },
    { id: 'drop500', icon: '🎰', text: 'ベテラン', desc: 'コインを累計500枚投入', test: (s) => s.total.drop >= 500 },
    { id: 'jp', icon: '7️⃣', text: 'ジャックポット！', desc: '7️⃣7️⃣7️⃣を揃える', test: (s) => s.total.jackpot >= 1 },
    { id: 'fever5', icon: '🔥', text: 'FEVER常連', desc: 'FEVERを累計5回発動', test: (s) => s.total.fever >= 5 },
    { id: 'combo10', icon: '⚡', text: 'コンボマスター', desc: '10コンボを達成', test: (s) => s.rec.combo >= 10 },
    { id: 'rich', icon: '💰', text: '大富豪', desc: '所持コインが1,000枚', test: () => Wallet.get() >= 1000 },
    { id: 'streak5', icon: '🎯', text: '5連勝', desc: 'コイントスで5連勝', test: (s) => s.rec.streak >= 5 },
    { id: 'catch100', icon: '🧺', text: 'キャッチ名人', desc: 'コインキャッチで100点', test: (s) => s.rec.catch >= 100 },
    { id: 'blizzard', icon: '❄️', text: 'ブリザード！', desc: '氷山クルーンでブリザードラッシュに突入', test: (s) => s.total.blizzard >= 1 },
    { id: 'rush10', icon: '🧊', text: '10連荘', desc: 'ブリザードラッシュで10連荘', test: (s) => s.rec.rush >= 10 },
    { id: 'lv10', icon: '🏅', text: 'レベル10', desc: 'レベル10に到達', test: (s) => s.level >= 10 },
  ];
  const ACH_REWARD = 50;

  const TOTAL_KEYS = ['drop', 'won', 'fever', 'jpEntry', 'jackpot', 'bigCoin', 'tossWin', 'catchPlay', 'catchPts', 'blizzard', 'hyoPlay'];
  const REC_KEYS = ['combo', 'streak', 'catch', 'payout', 'rush'];

  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const xpNeed = (level) => 40 + 25 * (level - 1);

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function hash(str) {
    let h = 2166136261;
    for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function pickMissions(day) {
    const ids = POOL.map((m) => m.id);
    let seed = hash(day);
    const out = [];
    while (out.length < MISSIONS_PER_DAY) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      out.push(ids.splice(seed % ids.length, 1)[0]);
    }
    return out;
  }

  function blank() {
    return {
      xp: 0, level: 1, tickets: 1, day: '', mIds: [], missions: {}, ach: {},
      total: Object.fromEntries(TOTAL_KEYS.map((k) => [k, 0])),
      rec: Object.fromEntries(REC_KEYS.map((k) => [k, 0])),
    };
  }

  function load() {
    const raw = store.get(KEY, null);
    const b = blank();
    if (!raw || typeof raw !== 'object') return b;
    b.xp = Math.max(0, num(raw.xp));
    b.level = Math.max(1, Math.floor(num(raw.level, 1)));
    b.tickets = Math.max(0, Math.floor(num(raw.tickets)));
    b.day = typeof raw.day === 'string' ? raw.day : '';
    if (Array.isArray(raw.mIds)) b.mIds = raw.mIds.filter((id) => POOL.some((m) => m.id === id)).slice(0, MISSIONS_PER_DAY);
    for (const id of b.mIds) {
      const m = raw.missions && raw.missions[id];
      b.missions[id] = { p: Math.max(0, num(m && m.p)), claimed: !!(m && m.claimed) };
    }
    for (const a of ACH) if (raw.ach && raw.ach[a.id]) b.ach[a.id] = true;
    for (const k of TOTAL_KEYS) b.total[k] = Math.max(0, num(raw.total && raw.total[k]));
    for (const k of REC_KEYS) b.rec[k] = Math.max(0, num(raw.rec && raw.rec[k]));
    return b;
  }

  let s = load();
  const subs = [];
  let dirty = false;

  function ensureDay() {
    const day = todayKey();
    if (s.day === day && s.mIds.length === MISSIONS_PER_DAY) return;
    s.day = day;
    s.mIds = pickMissions(day);
    s.missions = Object.fromEntries(s.mIds.map((id) => [id, { p: 0, claimed: false }]));
  }

  const todays = () => s.mIds.map((id) => POOL.find((m) => m.id === id));

  /* ───── 保存・再描画（まとめて遅延） ───── */
  function persist() { store.set(KEY, s); }

  function touch() {
    if (dirty) return;
    dirty = true;
    setTimeout(() => { dirty = false; render(); persist(); subs.forEach((f) => f()); }, 400);
  }

  /* ───── 付与系 ───── */
  function addXp(n) {
    s.xp += n;
    let up = false;
    while (s.xp >= xpNeed(s.level)) {
      s.xp -= xpNeed(s.level);
      s.level++;
      up = true;
      s.tickets++;
      Wallet.add(LEVEL_UP_COINS);
      const unlock = UNLOCKS[s.level];
      Toast.show(`レベル${s.level}！ +${LEVEL_UP_COINS}コイン＆ホイールチケット` + (unlock ? `　「${unlock}」解放！` : ''), 4200);
    }
    if (up) { Sfx.levelUp(); Haptics.buzz([30, 40, 30]); checkAch(); }
    touch();
  }

  function checkAch() {
    for (const a of ACH) {
      if (s.ach[a.id] || !a.test(s)) continue;
      s.ach[a.id] = true;
      Wallet.add(ACH_REWARD);
      Toast.show(`実績解除「${a.text}」 +${ACH_REWARD}コイン`, 4200);
      Sfx.win();
    }
  }

  function event(type, n = 1) {
    ensureDay();
    if (TOTAL_KEYS.includes(type)) s.total[type] += n;
    else if (type === 'catchBest') s.rec.catch = Math.max(s.rec.catch, n);
    else if (REC_KEYS.includes(type)) s.rec[type] = Math.max(s.rec[type], n);

    for (const m of todays()) {
      if (m.ev !== type) continue;
      const st = s.missions[m.id];
      const before = st.p;
      st.p = m.mode === 'max' ? Math.max(st.p, n) : st.p + n;
      if (before < m.target && st.p >= m.target) { Toast.show(`ミッション達成「${m.text}」`); Sfx.levelUp(); claim(m.id); }      // 達成したら、自動で受け取る
    }
    checkAch();
    touch();
  }

  function claim(id) {
    const m = POOL.find((x) => x.id === id);
    const st = s.missions[id];
    if (!m || !st || st.claimed || st.p < m.target) return;
    st.claimed = true;
    Wallet.add(m.reward);
    Sfx.win();
    Haptics.buzz(30);
    Toast.show(`ミッション報酬 +${m.reward}コイン`);
    addXp(10);
    touch();
  }

  /* ───── 表示 ───── */
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');

  function render() {
    const need = xpNeed(s.level);
    const pct = Math.min(100, (s.xp / need) * 100);

    const lvNum = $('#lvNum'), xpBar = $('#xpBar');
    if (lvNum) lvNum.textContent = `Lv ${s.level}`;
    if (xpBar) xpBar.style.width = `${pct}%`;

    const qLv = $('#questLv');
    if (!qLv) return;
    qLv.textContent = `Lv ${s.level}`;
    $('#questXp').style.width = `${pct}%`;
    $('#questXpText').textContent = `${fmt(s.xp)} / ${fmt(need)} XP`;
    $('#ticketCount').textContent = s.tickets;

    const nextUnlock = Object.keys(UNLOCKS).map(Number).find((lv) => lv > s.level);
    $('#nextUnlock').textContent = nextUnlock ? `次の解放: Lv${nextUnlock}「${UNLOCKS[nextUnlock]}」` : 'パワーアップはすべて解放済み！';

    const list = $('#missionList');
    list.replaceChildren(...todays().map((m) => {
      const st = s.missions[m.id];
      const done = st.p >= m.target;
      const li = h('li', 'mission' + (st.claimed ? ' claimed' : done ? ' done' : ''));
      const top = h('div', 'm-top');
      top.append(h('span', 'm-text', m.text), h('span', 'm-reward', `+${m.reward}`));
      const bar = h('span', 'bar');
      const fill = h('i');
      fill.style.width = `${Math.min(100, (st.p / m.target) * 100)}%`;
      bar.append(fill);
      const bottom = h('div', 'm-bottom');
      bottom.append(h('span', 'm-prog', `${fmt(Math.min(st.p, m.target))} / ${fmt(m.target)}`));
      const btn = h('button', 'ghost', st.claimed ? '受け取り済み' : '受け取る');
      btn.disabled = !done || st.claimed;
      btn.addEventListener('click', () => claim(m.id));
      bottom.append(btn);
      li.append(top, bar, bottom);
      return li;
    }));

    $('#achList').replaceChildren(...ACH.map((a) => {
      const on = !!s.ach[a.id];
      const li = h('li', 'ach' + (on ? ' on' : ''));
      li.title = a.desc;
      li.append(h('span', 'ach-ico', on ? a.icon : '🔒'), h('b', '', a.text), h('small', '', a.desc));
      return li;
    }));

    const rec = [
      ['最大コンボ', `${s.rec.combo}`],
      ['最大払い出し', `${fmt(s.rec.payout)} 枚`],
      ['トス最高連勝', `${s.rec.streak}`],
      ['キャッチ最高点', `${s.rec.catch}`],
      ['累計投入', `${fmt(s.total.drop)} 枚`],
      ['累計獲得', `${fmt(s.total.won)} 枚`],
      ['FEVER回数', `${s.total.fever}`],
      ['JP獲得回数', `${s.total.jackpot}`],
    ];
    $('#recList').replaceChildren(...rec.map(([k, v]) => {
      const d = h('div', 'rec');
      d.append(h('span', '', k), h('b', '', v));
      return d;
    }));
  }

  ensureDay();
  for (const m of todays()) { const st = s.missions[m.id]; if (st && !st.claimed && st.p >= m.target) claim(m.id); }      // 達成ずみで、まだ受け取っていないものは、自動で受け取る
  registerGame('quest', { show: render, hide() {} });
  Wallet.onChange(() => { checkAch(); });
  window.addEventListener('pagehide', persist);
  document.addEventListener('DOMContentLoaded', () => { render(); });
  if (document.readyState !== 'loading') render();

  return {
    get level() { return s.level; },
    get tickets() { return s.tickets; },
    event, addXp, claim,
    useTicket() {
      if (s.tickets < 1) return false;
      s.tickets--;
      touch();
      return true;
    },
    addTicket(n = 1) { s.tickets += n; touch(); },
    onChange: (f) => subs.push(f),
    render,
  };
})();
