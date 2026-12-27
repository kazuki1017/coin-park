'use strict';

/*
 * パーク・ジャックポット：全ゲーム共通のポット。
 * どのゲームでも、ベットの一部が貯まり、ベットするたびに、ごくわずかな確率で当たる（ベットが大きいほど当たりやすい）。
 * 当選するとポット全額がもらえて、ガチャ券が1枚付く。ポットは、仮想コインだけで、外部とは通信しない。
 */
const SharedJP = (() => {
  const KEY = 'coinpark.pjp';
  const BASE = 150;                 // 当選後に戻る額
  const RATE = 0.02;                // ベットの2%がポットに貯まる
  const P0 = 1 / 6000;              // 1コインあたりの当選確率（ベット額 × P0。上限 MAX_P）。全ゲームの還元率を、約5%押し上げる
  const MAX_P = 0.2;
  const MAX_POT = 99999999;

  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const raw = store.get(KEY, null);
  const s = {
    pot: Math.min(MAX_POT, Math.max(BASE, num(raw && raw.pot, BASE))),
    wins: Math.max(0, Math.floor(num(raw && raw.wins))),
    best: Math.max(0, Math.floor(num(raw && raw.best))),
    lastGame: typeof (raw && raw.lastGame) === 'string' ? raw.lastGame.slice(0, 20) : '',
    lastAmt: Math.max(0, Math.floor(num(raw && raw.lastAmt))),
  };

  const NAMES = { pusher: 'コインプッシャー', hyozan: '氷山クルーン', toss: 'コイントス', bingo: 'ボール抽選', horse: 'ペンギンダービー', slot: 'ペンギンスロット', dice: 'チンチロ', party: 'お楽しみ会', sushi: '流氷亭', seal: 'アザラシたたき', crane: '氷上クレーン', roulette: 'オーロラルーレット', poker: 'ペンギンポーカー', smart: 'スマートボール', fish: '氷穴つり', hockey: 'エアホッケー', cave: '氷の洞くつ', jump: '流氷ジャンプ走', stack: 'つみ氷', daruma: 'だるま落とし', shoot: '射的', curl: 'やかんカーリング', mochi: 'もちつき', iai: '居合斬り', yuki: '雪合戦', fuse: '導火線', cups: 'カップ当て', arm: '腕ずもう', baccarat: 'バカラ', janken: 'じゃんけん', hajiki: 'メダルはじき', taiko: '太鼓', kingyo: '金魚すくい', hata: '旗あげ', korobu: 'だるまさんがころんだ', kanran: '観覧車くじ', shinju: '真珠とり', takkyu: '温泉卓球', hitodama: 'ひとだま数え', rkori: '氷くずし', rkurage: 'くらげ来襲', rmoon: '月面着陸', rmaze: 'さかな迷路', rcross: 'ペンギン横断', rroad: '夜の国道', denko: '電光サーカス', rtrio: '海のならべっこ', rcloud: '雲のぼり', rhina: 'つらら屋根', beigoma: 'ベーゴマ', menko: 'めんこ', gp: 'ペンギンGP' };

  const amtEl = () => $('#pjpAmt');
  const noteEl = () => $('#pjpNote');
  let saveT = 0, renderT = 0, hideT = 0;

  function save() { clearTimeout(saveT); saveT = 0; store.set(KEY, s); }
  function lazySave() { if (!saveT) saveT = setTimeout(save, 1500); }

  function render() {
    renderT = 0;
    const a = amtEl();
    if (a) a.textContent = Math.floor(s.pot).toLocaleString('ja-JP');
    const n = noteEl();
    if (n) {
      const boost = Season.pjpBoost();
      n.textContent = s.wins
        ? `当選 ${s.wins}回 ／ 最高 ${s.best.toLocaleString('ja-JP')}`
        : '全ゲームのベットから貯まる' + (boost > 1 ? `（今は当選率${boost}倍）` : '');
    }
  }
  const lazyRender = () => { if (!renderT) renderT = setTimeout(render, 160); };

  function celebrate(amount, game) {
    const box = $('#pjpWin');
    if (box) {
      $('#pjpWinAmt').textContent = `+${amount.toLocaleString('ja-JP')} コイン`;
      $('#pjpWinGame').textContent = NAMES[game] ? `${NAMES[game]}でヒット！` : '';
      box.hidden = false;
      box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
      clearTimeout(hideT);
      hideT = setTimeout(() => { box.hidden = true; }, 4200);
    }
    Sfx.megaJackpot();
    Haptics.buzz([60, 40, 60, 40, 140]);
    Toast.show(`ジャックポット　+${amount.toLocaleString('ja-JP')}　ガチャ券付き`, 4600);
  }

  function win(game) {
    const amount = Math.floor(s.pot);
    s.pot = BASE;
    s.wins++;
    s.best = Math.max(s.best, amount);
    s.lastGame = game; s.lastAmt = amount;
    save();
    render();
    setTimeout(() => {                       // 画面の演出を先に見せてから、コインを入れる
      Wallet.add(amount, 'pjp');
      celebrate(amount, game);
      try { Progress.event('pjpWin'); Progress.addXp(30); } catch { /* 進行状況が使えなくても遊べる */ }
    }, 400);
  }

  /* 各ゲームが、ベットに成功したあとに呼ぶ（n: ベットしたコイン数） */
  function bet(n, game = '', top = MAX_P) {               // top: 1回の当選確率の上限（高い賭け金の台は、低くする）
    if (!(n > 0)) return;
    s.pot = Math.min(MAX_POT, s.pot + n * RATE);
    lazyRender();
    lazySave();
    const p = Math.min(top, n * P0 * Season.pjpBoost());
    if (Math.random() < p) win(game);
  }

  window.addEventListener('pagehide', save);
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', render);
  else render();

  return {
    bet,
    get pot() { return Math.floor(s.pot); },
    get wins() { return s.wins; },
    get best() { return s.best; },
    render,
  };
})();
