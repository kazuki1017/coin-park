'use strict';

(() => {
  const tabs = $$('.tab');
  const muteBtn = $('#mute');
  let current = null;

  function select(name) {
    if (!Games[name] || name === current) return;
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
    try { history.replaceState(null, '', `#${name}`); } catch { /* file:// などで失敗しても無視 */ }
  }

  // 全画面で台を開いている間は、台を画面いっぱいに映して、操作は上に重ねる（3Dが使えるときだけ）
  function dock() {
    const g = $('.game.active'), on = document.body.classList.contains('full') && current !== 'hall' && !!g && Stage.usable && !!$('.canvas-box, .hy-stage', g);
    document.body.classList.toggle('dock', on);
    if (g) g.scrollTop = 0;
  }
  const listBtn = $('#listBtn');
  function openList(on) { if (on) Decor.hang(); document.body.classList.toggle('list-open', on); listBtn.setAttribute('aria-expanded', String(on)); }
  listBtn.addEventListener('click', () => openList(!document.body.classList.contains('list-open')));
  $('#toHall').addEventListener('click', () => { select('hall'); window.scrollTo(0, 0); });
  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.game)));
  window.App = { select, get current() { return current; } };

  /* 全画面：フロアは画面いっぱい、台は画面の高さに合わせて大きくする。
   * 全画面にできないブラウザ（iPhone など）では、ブラウザの窓いっぱいに広げる。 */
  const root = document.documentElement, fullBtn = $('#fullBtn');
  const isFull = () => document.body.classList.contains('full');
  const realFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  function setFull(on) {
    document.body.classList.toggle('full', on);
    dock();
    fullBtn.setAttribute('aria-pressed', String(on));
    fullBtn.setAttribute('aria-label', on ? '全画面を終わる' : '全画面で表示');
    $('#fullLbl').textContent = on ? '元に戻す' : '全画面';
    window.dispatchEvent(new Event('resize'));
  }
  function toggleFull() {
    const on = !isFull();
    setFull(on);
    try {
      const p = on ? (root.requestFullscreen || root.webkitRequestFullscreen || (() => {})).call(root) : realFull() && (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      if (p && p.catch) p.catch(() => {});
    } catch { /* 窓いっぱいの表示のまま続ける */ }
  }
  fullBtn.addEventListener('click', () => { toggleFull(); fullBtn.blur(); });
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (!!realFull() !== isFull()) setFull(!!realFull()); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return;
    if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFull(); }
    else if (e.key === 'Escape' && isFull() && !realFull() && !document.pointerLockElement) toggleFull();
  });

  $('#addCoins').addEventListener('click', () => {                   // 自分で遊ぶためのコインを、すぐ増やせる（仮想コイン）
    if (Wallet.challenge) return;
    Wallet.add(10000, 'gift'); Sfx.win();
    Toast.show('コイン +10,000');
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
    else { const n = current; current = null; select(n); }
  });

  const initial = location.hash.slice(1);
  select(Object.hasOwn(Games, initial) ? initial : 'hall');
})();
