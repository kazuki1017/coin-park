'use strict';

/* 期間限定イベント。日付（この端末の日付）だけで切り替わる。外部通信なし。 */
const Season = (() => {
  const EVENTS = [
    { id: 'winter2026', name: 'ウィンターフェス', start: '2026-12-18', end: '2027-01-07', cls: 'season-winter' },
  ];
  const BOOST = 1.5;                                  // イベント中の、共通ジャックポットの当選率の倍率

  const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const current = () => { const t = ymd(); return EVENTS.find((e) => t >= e.start && t <= e.end) || null; };

  function daysLeft(e) {
    const [y, m, d] = e.end.split('-').map(Number);
    const end = new Date(y, m - 1, d, 23, 59, 59);
    return Math.max(0, Math.ceil((end - new Date()) / 86400000));
  }

  function render() {
    const e = current();
    EVENTS.forEach((x) => document.body.classList.toggle(x.cls, !!e && e.id === x.id));
    const bar = $('#seasonBar');
    if (!bar) return;
    bar.hidden = !e;
    if (!e) return;
    const [, m, d] = e.end.split('-').map(Number);
    bar.replaceChildren();
    const b = document.createElement('b');
    b.textContent = `❄ ${e.name} 開催中`;
    const s = document.createElement('span');
    s.textContent = `${m}/${d}まで（あと${daysLeft(e)}日）　イベントミッション・限定キャラ・共通ジャックポット当選率${BOOST}倍`;
    bar.append(b, s);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();

  return {
    current,
    active: () => !!current(),
    id: () => (current() ? current().id : ''),
    pjpBoost: () => (current() ? BOOST : 1),
    render,
  };
})();
