'use strict';

/*
 * どの台にも共通の、使いやすさの部品。
 *   Thrill : 結果が決まる直前の、鼓動と画面のふちの陰り。Thrill.on(強さ 1〜2) / Thrill.off()
 *   Deck   : 操作パネルの共通の動き。スペースキーで大きいボタン、絵を押しても大きいボタン、足りないベットを薄く表示
 */
const Thrill = (() => {
  const el = document.createElement('div'); el.className = 'thrill';
  let lv = 0, next = 0, stop = 0;
  function beat() {
    if (!lv) return;
    Sfx.thud(0.3 + 0.18 * lv, 0.5);
    setTimeout(() => { if (lv) Sfx.thud(0.2 + 0.12 * lv, 0.44); }, 160);
    if (!Stage.calm) el.animate([{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.55 }], { duration: 420, easing: 'ease-out' });
    next = setTimeout(beat, lv > 1 ? 500 : 760);
  }
  return {
    on(n = 1, ms = 12000) {                                // ms: 止め忘れても、この時間で消える
      const box = $('.dock-box > *') || $('.game.active .canvas-box, .game.active .hy-stage'); if (!box) return;
      clearTimeout(stop); stop = setTimeout(() => this.off(), ms);
      const was = lv; lv = n; el.classList.toggle('hot', n > 1);
      if (el.parentElement !== box) box.append(el);
      el.classList.add('on');
      if (!was) { clearTimeout(next); beat(); }
    },
    off() { lv = 0; clearTimeout(next); clearTimeout(stop); el.classList.remove('on', 'hot'); },
    get level() { return lv; },
  };
})();

const Deck = (() => {
  const seen = (e) => !!e && !e.disabled && e.getClientRects().length > 0;
  const main = () => $$('.game.active [data-key]').find(seen);
  $$('.game').forEach((g) => { if ($('.canvas-box, .hy-stage', g) && g.id !== 'game-hall') g.classList.add('deck'); });

  // マウスで押したボタンに、選択を残さない（残ると、次のスペースキーが、そのボタンに取られる）
  document.addEventListener('click', (e) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea, summary, .modal')) return;
    const b = main(); if (!b) return;
    e.preventDefault(); b.click();
  });
  // data-tap の付いた絵は、押すと大きいボタンと同じ。なぞったとき（スクロールや視点の操作）は、働かない
  $$('[data-tap]').forEach((box) => {
    let at = null;
    box.addEventListener('pointerdown', (e) => { at = e.target.closest('button') ? null : [e.clientX, e.clientY, performance.now()]; });
    box.addEventListener('pointerup', (e) => {
      if (!at || Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 12 || performance.now() - at[2] > 500) { at = null; return; }
      at = null; const b = main(); if (b) b.click();
    });
  });
  // 持ち金で足りないベットは、薄く
  const chips = $$('.bets .chip').map((c) => [c, Number(c.textContent.replace(/,/g, ''))]).filter((q) => q[1] > 0);
  const poor = () => { const n = Wallet.get(); for (const [c, v] of chips) c.classList.toggle('poor', v > n); };
  Wallet.onChange(poor); poor();
  // 持ち金が足りなくなったら、払える賭け金まで下げる（booth.js の台は、自分で下げる）。いちばん安い賭け金も払えないときは、上の「+10,000枚」を出す
  const wide = $$('.game.deck').filter((g) => !$('.bt-box', g));
  setInterval(() => {
    const g = $('.game.deck.active'), n = Wallet.get(); document.body.classList.toggle('broke', !Wallet.challenge && n < 10); if (!g || document.hidden || !wide.includes(g)) return;
    for (const row of $$('.bets', g)) { const l = chips.filter((q) => q[0].parentElement === row && !q[0].disabled), now = l.find((q) => q[0].classList.contains('active') && q[1] > n), to = l.filter((q) => q[1] <= n).pop(); if (now && to) to[0].click(); }
  }, 700);
  // 成績（投入・獲得・収支）は、「遊び方」の中へ
  for (const g of wide) { const s = $('.stats', g), h = $('.howto', g); if (s && h) { $('summary', h).textContent = '遊び方と成績'; $('summary', h).after(s); } }
  return { main };
})();
