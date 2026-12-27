'use strict';

(() => {
  const tabs = $$('.tab');
  const muteBtn = $('#mute');
  let current = null;

  function select(name, fromBack, again) {
    if (!Games[name] || name === current) return;
    if (Games[name].vip && !again && !Booth.vip.ok()) {               // VIPルームの台は、持ち金が足りないと開けない
      Toast.show(`${Ranking.labels[name]}は、${Booth.vip.need.toLocaleString('ja-JP')}枚から遊べます`); openList(false);
      if (current) { if (fromBack) try { history.replaceState(history.state, '', `#${current}`); } catch { /* 無視 */ } return; }
      name = 'hall';
    }
    const before = current;
    if (current) Games[current].hide();
    if (name === 'hall' && current) Games.hall.from(current);         // 遊んでいた台の前に戻る
    current = name;
    document.body.classList.toggle('in-hall', name === 'hall');
    openList(false); Thrill.off();
    const tab = tabs.find((t) => t.dataset.game === name);
    $('#floorName').textContent = tab ? tab.getAttribute('aria-label') || tab.textContent : 'フロア';
    Ranking.enter(name);
    tabs.forEach((t) => {
      const on = t.dataset.game === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    $$('.game').forEach((g) => g.classList.toggle('active', g.id === `game-${name}`));
    dock();
    Games[name].show();
    remember(name);
    if (!fromBack) trail(name, before);
  }

  /* ブラウザの「戻る」（スマホの戻る操作も）で、台からフロアへ戻る。
   * フロアから台へ入ったときだけ履歴を1つ足し、フロアへ戻るときに1つ減らす。台から台へ移っても、増えない。 */
  let backing = false;
  const deep = () => !!(history.state && history.state.deep);
  function trail(name, before) {
    try {
      if (backing) return;                                     // 戻っている途中。着いてから、合わせる
      if (name === 'hall' && deep()) { backing = true; history.back(); }
      else if (before === 'hall' && name !== 'hall' && !document.body.classList.contains('no-hall')) history.pushState({ deep: true }, '', `#${name}`);
      else history.replaceState(history.state, '', `#${name}`);
    } catch { /* file:// などで失敗しても無視 */ }
  }
  window.addEventListener('popstate', () => {
    if (backing) { backing = false; if (current !== 'hall') trail(current, 'hall'); return; }
    if (document.body.classList.contains('list-open')) openList(false);
    const n = location.hash.slice(1);
    if (Object.hasOwn(Games, n)) select(n, true);
  });

  // さっき遊んだ台（一覧のいちばん上に、新しい順で3つ）
  const recent = (Array.isArray(store.get('coinpark.recent', [])) ? store.get('coinpark.recent', []) : []).filter((g) => tabs.some((t) => t.dataset.game === g));
  const NOT_PLAY = new Set(['hall', 'zukan', 'rank', 'quest']);
  function remember(name) {
    if (NOT_PLAY.has(name) || recent[0] === name) return;
    if (recent.includes(name)) recent.splice(recent.indexOf(name), 1);
    recent.unshift(name); recent.length = Math.min(recent.length, 4);
    store.set('coinpark.recent', recent);
  }
  function drawRecent() {
    const box = $('#recent'), list = recent.filter((g) => g !== current).slice(0, 3);
    box.hidden = !list.length;
    const h = document.createElement('p'); h.className = 'tab-h'; h.textContent = 'さっき遊んだ台';
    box.replaceChildren(h, ...list.map((g) => {
      const t = tabs.find((q) => q.dataset.game === g), b = document.createElement('button');
      b.className = 'tab sign'; b.dataset.again = g; b.textContent = t.textContent; b.setAttribute('aria-label', t.textContent.trim()); b.style.backgroundImage = t.style.backgroundImage;
      b.addEventListener('click', () => select(g));
      return b;
    }));
  }
  // 行き先と、音・振動・コイン・全画面
  function drawSet() {
    $('#tabSet').replaceChildren(...['#mute', '#vib', '#fullBtn', '#addCoins'].map((q) => $(q)).filter((o) => !o.hidden && !(o.id === 'addCoins' && Wallet.challenge)).map((o) => {
      const b = document.createElement('button');
      b.className = 'ghost'; b.dataset.of = o.id; b.textContent = o.textContent; b.setAttribute('aria-label', o.getAttribute('aria-label'));
      b.addEventListener('click', () => { o.click(); b.textContent = o.textContent; });
      return b;
    }));
    if (Hall3D.ok) $('#tabGo').replaceChildren(...[['hall', 'お店'], ['circuit', 'レース場'], ['kodomo', '子ども部屋'], ['gesen', 'ゲームセンター'], ['kissa', 'ゲーム喫茶'], ['yokocho', '駄菓子屋横丁'], ['okai', 'お楽しみ会'], ['okujo', '屋上'], ['suizoku', '水族館'], ['onsen', '温泉'], ['ennichi', '縁日'], ['obake', 'おばけ屋敷'], ['under', '地下']].map(([id, t]) => { const b = document.createElement('button'); b.className = 'seg'; b.dataset.to = id; b.textContent = t; b.addEventListener('click', () => { openList(false); select('hall'); Games.hall.visit(id); }); return b; }));
  }
  // つぎの台：一覧の順に、1つ進む
  function next() { const l = tabs.map((t) => t.dataset.game).filter((g) => !NOT_PLAY.has(g) && !(Games[g].vip && !Booth.vip.ok())); select(l[(l.indexOf(current) + 1) % l.length]); }
  $('#nextGame').addEventListener('click', next);

  // 全画面で台を開いている間は、台を画面いっぱいに映して、操作は上に重ねる（3Dが使えるときだけ）
  // 3Dの枠は、その間だけ、操作パネル（section）の外へ出す。
  // iPhone の Safari は、パネルの中身があふれてスクロールになると、中にある固定の枠まで、パネルの形に切り抜いてしまう
  const outer = document.createElement('div'), mark = document.createComment(''); outer.className = 'dock-box'; document.body.prepend(outer);
  function outside(box) {
    const was = outer.firstElementChild; if (was) mark.replaceWith(was);
    if (box) { box.replaceWith(mark); outer.append(box); }
  }
  function dock() {
    if (outer.firstElementChild) outside(null);
    const g = $('.game.active'), on = document.body.classList.contains('full') && current !== 'hall' && !!g && Stage.usable && !!$('.canvas-box, .hy-stage', g);
    document.body.classList.toggle('dock', on);
    outside(on ? $('.canvas-box, .hy-stage', g) : null);
    if (g) g.scrollTop = 0;
  }
  const listBtn = $('#listBtn');
  function openList(on) { if (on) { Decor.hang(); drawRecent(); drawSet(); if (document.pointerLockElement) document.exitPointerLock(); } document.body.classList.toggle('list-open', on); listBtn.setAttribute('aria-expanded', String(on)); if (on) $('#gameTabs').scrollTop = 0; }
  listBtn.addEventListener('click', () => openList(!document.body.classList.contains('list-open')));
  $('#listBack').addEventListener('click', () => openList(false));   // 一覧の外を押すと、閉じる（後ろの台には、伝えない）
  $('#toHall').addEventListener('click', () => { select('hall'); window.scrollTo(0, 0); });
  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.game)));
  window.App = { select, get current() { return current; } };

  /* 3Dが使えるときは、いつもブラウザの窓いっぱいに出す（body.full）。全画面ボタンは、ブラウザの枠も消す。
   * 全画面にできないブラウザ（iPhone など）では、ボタンを出さない。 */
  const root = document.documentElement, fullBtn = $('#fullBtn');
  const isFull = () => !!realFull();
  const realFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  function setFull(on) {
    fullBtn.setAttribute('aria-pressed', String(on));
    fullBtn.setAttribute('aria-label', on ? '全画面を終わる' : '全画面で表示');
    $('#fullLbl').textContent = on ? '元に戻す' : '全画面';
    window.dispatchEvent(new Event('resize'));
  }
  function toggleFull() {
    if (fullBtn.hidden) return; const on = !isFull();
    try {
      const p = on ? (root.requestFullscreen || root.webkitRequestFullscreen).call(root) : realFull() && (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      if (p && p.catch) p.catch(() => {});
    } catch { /* 窓いっぱいの表示のまま続ける */ }
  }
  fullBtn.addEventListener('click', () => { toggleFull(); fullBtn.blur(); });
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => setFull(isFull()));
  fullBtn.hidden = !(root.requestFullscreen || root.webkitRequestFullscreen);
  if (Stage.usable) { document.body.classList.add('full'); $('#gameTabs').append(...$$('.prefs')); }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return;
    if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFull(); }
    else if (e.key === 'Escape' && document.body.classList.contains('list-open')) { openList(false); listBtn.focus(); }
  });

  $('#addCoins').addEventListener('click', () => {                   // 自分で遊ぶためのコインを、すぐ増やせる（仮想コイン）
    if (Wallet.challenge) return;
    Wallet.add(10000, 'gift'); Sfx.win();
    Toast.show('コインを10,000枚もらった');
  });

  const vibBtn = $('#vib');
  if (Haptics.supported) {
    const renderVib = () => { vibBtn.textContent = Haptics.on ? '振動 ON' : '振動 OFF'; vibBtn.setAttribute('aria-pressed', String(!Haptics.on)); };
    vibBtn.hidden = false;
    vibBtn.addEventListener('click', () => { Haptics.toggle(); renderVib(); });
    renderVib();
  }

  const renderMute = () => {
    muteBtn.textContent = Sfx.on ? '音 ON' : '音 OFF';
    muteBtn.setAttribute('aria-pressed', String(!Sfx.on));
  };
  muteBtn.addEventListener('click', () => { Sfx.toggle(); renderMute(); });
  renderMute();

  const lvlBtns = $$('.chip[data-sfxlvl]');
  const renderLvl = () => lvlBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.sfxlvl) === Sfx.level));
  lvlBtns.forEach((b) => b.addEventListener('click', () => { Sfx.setLevel(Number(b.dataset.sfxlvl)); renderLvl(); Sfx.coin(); }));
  renderLvl();

  const gfx = $$('.chip[data-gfx]');
  const renderGfx = () => gfx.forEach((b) => { const on = b.dataset.gfx === Finish3D.mode; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  gfx.forEach((b) => b.addEventListener('click', () => { Finish3D.mode = b.dataset.gfx; renderGfx(); }));
  renderGfx();

  // ページ非表示中はゲームループを止める
  document.addEventListener('visibilitychange', () => {
    if (!current) return;
    if (document.hidden) Games[current].hide();
    else { const n = current; current = null; select(n, false, true); }
  });

  const initial = location.hash.slice(1);
  Type.ready.then(() => { if (!current) select(Object.hasOwn(Games, initial) ? initial : 'hall'); });   // 看板の字を画像に焼くので、書体が届いてから始める
})();
