'use strict';

(() => {
  const tabs = $$('.tab');
  const muteBtn = $('#mute');
  let current = null;

  function select(name) {
    if (!Games[name] || name === current) return;
    if (current) Games[current].hide();
    current = name;
    tabs.forEach((t) => {
      const on = t.dataset.game === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    $$('.game').forEach((g) => g.classList.toggle('active', g.id === `game-${name}`));
    Games[name].show();
    try { history.replaceState(null, '', `#${name}`); } catch { /* file:// などで失敗しても無視 */ }
  }

  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.game)));
  window.App = { select, get current() { return current; } };

  $('#addCoins').addEventListener('click', () => {                   // 自分で遊ぶためのコインを、すぐ増やせる（仮想コイン）
    Wallet.add(10000, 'gift'); Sfx.win();
    Toast.show('コインを10,000枚 増やしました');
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

  // ページ非表示中はゲームループを止める
  document.addEventListener('visibilitychange', () => {
    if (!current) return;
    if (document.hidden) Games[current].hide();
    else { const n = current; current = null; select(n); }
  });

  const initial = location.hash.slice(1);
  select(Object.hasOwn(Games, initial) ? initial : 'pusher');
})();
