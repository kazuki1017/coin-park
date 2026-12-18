'use strict';

/*
 * ダブルアップ：アーケードのメダルゲームでおなじみの、勝ったあとの賭け。
 * 表か裏かを当てれば獲得が2倍（最大3回まで）。外れれば0。「獲得する」で、賭けずに受け取れる。
 * 当たりの確率は 1/2（期待値は変わらない）。
 */
const DoubleUp = (() => {
  const modal = $('#duModal');
  const amountEl = $('#duAmount');
  const roundEl = $('#duRound');
  const msgEl = $('#duMsg');
  const pickBtns = $$('[data-du-pick]');
  const takeBtn = $('#duTake');
  const MAX_ROUNDS = 3, AUTO_TAKE_MS = 14000;

  let amount = 0, round = 0, busy = false, done = null, timer = 0;

  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');

  function render() {
    amountEl.textContent = fmt(amount);
    roundEl.textContent = round >= MAX_ROUNDS ? '最大まで成功！' : `ダブルアップ ${round + 1} / ${MAX_ROUNDS} 回目`;
    pickBtns.forEach((b) => { b.disabled = busy || round >= MAX_ROUNDS; });
    takeBtn.disabled = busy;
  }

  function finish(finalAmount, text) {
    clearTimeout(timer);
    modal.hidden = true;
    const cb = done;
    done = null;
    busy = false;
    if (finalAmount > 0) Sfx.win();
    if (text) Toast.show(text);
    if (cb) cb(finalAmount);
  }

  function armTimer() {
    clearTimeout(timer);
    timer = setTimeout(() => { if (done && !busy) finish(amount, `時間切れ：${fmt(amount)} コインを獲得`); }, AUTO_TAKE_MS);
  }

  function gamble(pick) {
    if (busy || !done) return;
    busy = true;
    msgEl.textContent = 'コインを投げた…';
    render();
    Sfx.flip();
    setTimeout(() => {
      const result = Math.random() < 0.5 ? 'front' : 'back';
      const label = result === 'front' ? '表' : '裏';
      busy = false;
      if (result === pick) {
        amount *= 2;
        round++;
        Sfx.win();
        Haptics.buzz(30);
        msgEl.textContent = `${label}！ 当たり！ 2倍になった`;
        if (round >= MAX_ROUNDS) { render(); setTimeout(() => finish(amount, `ダブルアップ成功！ ${fmt(amount)} コイン`), 900); return; }
        render();
        armTimer();
      } else {
        msgEl.textContent = `${label}… ハズレ`;
        Sfx.lose();
        render();
        setTimeout(() => finish(0, 'ダブルアップ失敗… 獲得は 0'), 900);
      }
    }, 900);
  }

  pickBtns.forEach((b) => b.addEventListener('click', () => gamble(b.dataset.duPick)));
  takeBtn.addEventListener('click', () => { if (done && !busy) finish(amount, `${fmt(amount)} コインを獲得`); });

  return {
    // 獲得枚数を、賭けるか受け取るかを選んでもらう。決まったら cb(最終的な獲得枚数) を呼ぶ。
    offer(prize, cb) {
      if (done || !modal) { cb(prize); return; }          // すでに開いているときは、そのまま受け取る
      amount = prize; round = 0; busy = false; done = cb;
      msgEl.textContent = '表か裏を当てれば 2 倍！ 「獲得する」で、そのまま受け取れます。';
      modal.hidden = false;
      render();
      armTimer();
      takeBtn.focus();
    },
    get open() { return !!done; },
  };
})();
