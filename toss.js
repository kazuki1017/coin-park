'use strict';

(() => {
  const coin = $('#coin3d');
  const wrap = $('#coinWrap');
  const flipBtn = $('#flipBtn');
  const msg = $('#tossMsg');
  const streakEl = $('#streak');
  const bonusEl = $('#streakBonus');
  const betLabel = $('#betLabel');
  const historyEl = $('#history');

  const MAX_STREAK_BONUS = 5; // 連勝ボーナスは +10% × 最大5連勝分

  let bet = 10;            // 数値 or 'all'
  let pick = 'front';
  let busy = false;
  let streak = 0;
  let angle = 0;
  const history = [];

  const stake = () => (bet === 'all' ? Wallet.get() : Math.min(bet, Wallet.get()));

  function say(text, cls = '') {
    msg.textContent = text;
    msg.className = 'msg ' + cls;
  }

  function refresh() {
    const s = stake();
    betLabel.textContent = s.toLocaleString('ja-JP');
    flipBtn.disabled = busy || s < 1;
    const pct = Math.min(streak, MAX_STREAK_BONUS) * 10;
    streakEl.textContent = streak;
    bonusEl.textContent = pct ? `次の勝利に +${pct}% ボーナス` : '';
  }

  function renderHistory() {
    historyEl.replaceChildren();
    history.slice(-10).forEach((h) => {
      const i = document.createElement('i');
      i.className = h.win ? 'w' : 'l';
      i.textContent = h.result === 'front' ? '表' : '裏';
      historyEl.appendChild(i);
    });
  }

  function flip() {
    if (busy) return;
    const s = stake();
    if (s < 1 || !Wallet.spend(s)) { say('コインが足りません。', 'lose'); return; }
    SharedJP.bet(s, 'toss');

    busy = true;
    refresh();
    say('投げた'); Thrill.on(streak > 2 ? 2 : 1);
    Progress.addXp(2);
    const result = Math.random() < 0.5 ? 'front' : 'back';
    const wait = Toss3D.ok ? Toss3D.flip(result === 'back', streak) * 1000 + 60 : 1350;
    Sfx.flip(!Toss3D.ok);
    angle += 1080;
    const faceNow = (angle / 180) % 2 === 0 ? 'front' : 'back';
    if (faceNow !== result) angle += 180;
    coin.style.transform = `rotateX(${angle}deg)`;
    wrap.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-70px)', offset: 0.45 }, { transform: 'translateY(0)' }],
      { duration: 1300, easing: 'ease-out' }
    );

    setTimeout(() => {
      const win = result === pick; Thrill.off();
      Toss3D.settle(result === 'back');
      const label = result === 'front' ? '表' : '裏';
      if (win) {
        const bonus = Math.round(s * 0.1 * Math.min(streak, MAX_STREAK_BONUS));
        const payout = s * 2 + bonus;
        Wallet.add(payout);
        Ranking.hit('toss', payout - s, s);
        streak += 1;
        Sfx.win();
        Haptics.buzz(30);
        Progress.event('tossWin');
        Progress.event('streak', streak);
        Progress.addXp(5);
        say(`${label}　当たり　+${(payout - s).toLocaleString('ja-JP')}` + (bonus ? `（ボーナス ${bonus} 込み）` : ''), 'win');
      } else {
        streak = 0;
        Sfx.lose();
        say(`${label}　ハズレ　−${s.toLocaleString('ja-JP')}`, 'lose');
      }
      Toss3D.result(win, streak);
      Drama.settle('toss', s, win ? s * 2 + Math.round(s * 0.1 * Math.min(streak - 1, MAX_STREAK_BONUS)) : 0);
      history.push({ result, win });
      renderHistory();
      busy = false;
      refresh();
    }, wait);
  }

  function choose(p) {
    if (busy) return;
    pick = p;
    $$('.seg[data-pick]').forEach((x) => { x.classList.toggle('active', x.dataset.pick === p); x.setAttribute('aria-pressed', String(x.dataset.pick === p)); });
  }
  $$('.seg[data-pick]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.pick)));
  window.addEventListener('keydown', (e) => { if (flipBtn.offsetParent && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); choose(e.key === 'ArrowLeft' ? 'front' : 'back'); } });

  $$('.chip[data-bet]').forEach((b) => b.addEventListener('click', () => {
    if (busy) return;
    bet = b.dataset.bet === 'all' ? 'all' : Number(b.dataset.bet);
    $$('.chip[data-bet]').forEach((x) => x.classList.toggle('active', x === b));
    refresh();
  }));

  flipBtn.addEventListener('click', flip);
  Wallet.onChange(refresh);
  refresh();

  Toss3D.init();
  registerGame('toss', { show() { Toss3D.show(); refresh(); }, hide() { Toss3D.hide(); } });
})();
