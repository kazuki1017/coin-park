'use strict';

/*
 * フロアのペンギンとの、おしゃべり。
 *   GUESTS: 歩きまわるお客（Hall3D の順番と同じ） / STAFF: 台にいるペンギン（台の id）
 *   Talk.open(だれ, { play, going, moved, end }): ふきだしを出す。言葉は、時間・日付・記録・前に話した回数で変わる
 */
const Talk = (() => {
  const KEY = 'coinpark.talk', pick = (l) => l[Math.floor(Math.random() * l.length)];
  // hi: はじめて / re: 2回目から / chat: おしゃべり / tip: [台, こつ] / bye: おわかれ / v: 声の高さ
  const GUESTS = [
    { id: 'mame', name: 'マメ', v: 880, hi: ['わあ、はじめまして！　マメだよ。ここ、とってもたのしいんだよ！'], re: ['あっ、また来てくれた！　うれしいなあ。', 'やっほー！　マメ、ずっと待ってたんだよ。', 'ねえねえ、きょうはなにしてあそぶの？'],
      chat: ['マメね、走るのはやいんだよ。すべるのは、もっとはやいの！', 'この赤いマフラー、おばあちゃんが編んでくれたんだよ。', 'さっきね、てんじょうの電球をぜんぶ数えたの。とちゅうで、わかんなくなっちゃった。', '大きくなったら、氷山クルーンのボールになりたいんだ！'],
      tip: [['yuki', '雪合戦はね、赤いぼうしに「！」が出たら、すぐかくれるんだよ！　ぎゅって、ちっちゃくなるの！'], ['daruma', 'だるま落としはね、棒の出てるほうの、はんたいがわから叩くんだよ！'], ['jump', '流氷ジャンプ走はね、ちょん、だと小さく、ぎゅーっ、だと高くとべるんだよ！'], ['seal', 'アザラシたたき、すっごくいそがしいの！　でも、たのしいよ！']], bye: ['またね！　ぜったいだよ！', 'ばいばーい！'] },
    { id: 'yuzu', name: 'ユズ', v: 620, hi: ['はじめましてぇ。ユズっていうの。ゆっくりしていってねぇ。'], re: ['あらぁ、また会えたねぇ。', 'ふわぁ……。あ、ごめんねぇ、ちょっとねむくって。', 'おかえりなさぁい。'],
      chat: ['ユズねぇ、メダルの落ちる音をきいてると、ねむくなっちゃうの。', 'いそがなくても、メダルはにげないよぉ。', 'きょうは、ベンチでおひるねしたんだぁ。', 'あったかいお茶があったら、もう、なんにもいらないねぇ。'],
      tip: [['mochi', 'もちつきはねぇ、おててが引っこんだら、ぺったん、だよぉ。'], ['curl', 'やかんはねぇ、目もりの赤いところではなすと、まんなかまで行くよぉ。'], ['pusher', 'コインプッシャーはねぇ、端っこがぎゅうぎゅうになったころが、ねらいめかなぁ。']], bye: ['またねぇ。', '気をつけてねぇ。'] },
    { id: 'sora', name: 'ソラ', v: 740, hi: ['こんにちは。ぼく、ソラ。この店のことなら、なんでもきいてね。えへん。'], re: ['やあ、また会ったね。', 'ふふん、またぼくの話がききたいんだね？', 'こんにちは。きょうもメモ帳、持ってきたんだ。'],
      chat: ['ねえ知ってる？　全部の台のベットから2パーセントが、共通ジャックポットに貯まるんだよ。', 'コイントスで3回つづけて勝つとね、メダルが立つことがあるんだって。ぼく、まだ見たことないんだ。', '図鑑のなかま、20種類いるんだよ。ぼく、名前ぜんぶ言えるもん。', 'フロアのまんなかから台まで、ぼくの足で43歩。……ちょっと、まちがってるかも。'],
      tip: [['curl', 'やかんカーリングは、矢印がまんなかを通るときに押すんだ。しゅうちゅう、しゅうちゅう。'], ['shoot', '射的は、景品のちょっと先をねらうんだよ。コルクが飛ぶあいだに、動いちゃうからね。'], ['sushi', '流氷亭は、海を回る14枚の流氷にシャリを投げるんだ。大将の作戦を、よく見てね。']], bye: ['またね。メモしておくよ。', 'うん、また話そうね。'] },
    { id: 'monaka', name: 'モナカ', v: 560, hi: ['もぐもぐ……はっ。は、はじめまして。モナカです。食べてないよ？'], re: ['もぐ……あっ、また来てくれたの？　えへへ。', 'いいにおいしない？　気のせいかなあ。', 'おなかすいたねえ。きみも？'],
      chat: ['流氷亭のたまご、ふわふわなんだよ。モナカ、10個は食べられちゃう。', 'もちつきのおもち、ひとつくらい、もらえないかなあ。', '射的のキャラメルってね、食べちゃだめなんだって。……しってた？', 'おなかがぽよぽよなのはね、しあわせがつまってるからだよ。'],
      tip: [['sushi', '流氷亭がおすすめ！　注文のネタがぜんぶにぎれたら、あたりだよ。おなかすくよ。'], ['mochi', 'もちつき、いっしょに見にいこう？　においだけでも、しあわせだよ。'], ['shoot', '射的の招き猫、50点だって。まんじゅうだったら、もっといいのになあ。']], bye: ['またね。おやつ、わけてあげるね。', 'ばいばい。もぐもぐ。'] },
    { id: 'pon', name: 'ポン', v: 700, hi: ['おっ、しんがお？　ポンだよ！　この店でいちばん強いのは、ポンだもん！'], re: ['また来たな！　しょうぶ、しょうぶ！', 'さっきは、たまたま負けただけだもん！', 'ふふーん、きょうのポンは、ひとあじちがうよ！'],
      chat: ['さっきのは、れんしゅう！　つぎがほんばんなの！', 'ポンね、毎日100回すぶりしてるんだよ。……10回かも。', 'くやしいときはね、ジャンプすると、元気になるんだよ！', 'ライバルがいると、つよくなれるんだって。きみ、なってくれる？'],
      tip: [['iai', '居合斬りはね、ぎりぎりまで引きつけるの！　こわいけど、がまんだよ！'], ['iai', '一騎打ちは、赤い「斬」だけ！　青い「待」で動いたら、まけだよ。ポン、3回やっちゃった……。'], ['hockey', 'エアホッケーで勝負だ！　さきに5点とったほうの勝ちだよ！'], ['stack', 'つみ氷は、3回つづけて「ぴったり」だと、氷がちょっと太くなるんだよ！']], bye: ['つぎは、しょうぶだからね！', 'またね！　まけないもん！'] },
    { id: 'sumire', name: 'スミレ', v: 820, hi: ['あ……えっと、スミレ、です。話しかけてくれて……うれしい、です。'], re: ['あ……また、来てくれたんですね。えへへ。', 'えっと……こ、こんにちは。', 'きょうは、ちょっとだけ、じょうずに話せそう、です。'],
      chat: ['あの……雪の音って、きいたこと、ありますか？　とっても、しずかなんです。', 'スミレ、すみっこが好きなんです。おちつくから。', 'オーロラルーレットの色、きれいで……ずっと見ちゃいます。', 'おともだち、できたかも……。あ、きみのこと、です。'],
      tip: [['yuki', '雪合戦は……かくれてるあいだに、雪玉が6個もどるんです。スミレ、かくれるの、得意です。'], ['cave', '氷の洞くつは……こわくなったら、かえっていいんです。持ちかえれば、勝ち、ですから。'], ['roulette', 'オーロラルーレット、きれいですよ。えっと、色に賭けるのが、わかりやすい、です。'], ['fish', '氷穴つりは……うきがしずむまで、じっと待つんです。スミレ、得意です。']], bye: ['また……来てくださいね。', 'えっと……ばいばい、です。'] },
  ];
  const STAFF = {
    quest: { name: 'コロ', v: 760, hi: ['いらっしゃいませ！　ミッションうけつけの、コロです。えへへ、はじめまして！'], re: ['いらっしゃいませ！　きょうも、がんばりましょうね。', 'おかえりなさい！　ハンコ、ぽんぽん押しちゃいますよ。'], chat: ['ミッションは、まいにち3つ、あたらしくなるんですよ。', 'コロのおしごとは、ハンコを押すことです。ぽん、って音が、すきなんです。', 'ペンギンさんとお話しするのも、ミッションになる日があるんですよ。'], tip: [['quest', 'きょうのミッション、見ていきますか？　おわったら、ごほうびをわすれずに！']], bye: ['いってらっしゃい！', 'またのおこしを、おまちしてます！'] },
    sushi: { name: 'たいしょう', v: 480, hi: ['へい、らっしゃい！　はじめてさんだね？　ちっちゃいけど、たいしょうだよ！'], re: ['へい、まいど！', 'おっ、おなかすかせてきたかい？'], chat: ['にぎるときはね、こころのなかで「ぎゅっ」って言うんだよ。', 'いけすのおさかな、名前つけちゃったから、にぎれなくってねえ……。', 'はちまき、にあってる？　えへへ、ありがとよ！'], tip: [['sushi', '注文を見て、ベットをきめたら、あとはまかせな！　にぎっちゃうよ！']], bye: ['まいどありぃ！', 'またきておくれよ！'] },
    poker: { name: 'リン', v: 660, hi: ['ようこそ。ディーラーのリンです。……ふふ、ちょっときんちょうしてます。'], re: ['おまちしてました。カード、よーくきっておきましたよ。', 'こんにちは。きょうの手は、いい手かな？'], chat: ['カードをきるの、100回れんしゅうしたんです。98回、ばらまきました。', 'お顔に出ちゃうと、まけちゃうんですよ。リンは……すぐ出ちゃいます。', 'ハートのエースが、いちばんのおきにいりです。'], tip: [['poker', 'まよったら、ペアをのこしましょうね。Jよりつよいペアなら、もう、あたりですよ。']], bye: ['ごきげんよう。', 'またあそんでくださいね。'] },
    dice: { name: 'ツボじい', v: 420, hi: ['ほっほっ、はじめてかの。わし、ツボじいじゃ。こわくないぞい。'], re: ['ほっほっ、よう来たの。', 'おお、きみか。すわって、すわって。'], chat: ['サイコロはの、コロコロころがるから、かわいいんじゃよ。', 'わしのはらまき、あったかいんじゃぞ。さわるかの？', 'むかしは、わしもやんちゃでの。氷のうえを、おなかですべっとった。'], tip: [['dice', 'おんなじ目が2つそろったら、のこりの目が点になるんじゃ。大きいほうの勝ちじゃよ。']], bye: ['ほっほっ、またの。', 'かぜ、ひくでないぞ。'] },
    hockey: { name: 'ギュン', v: 780, hi: ['よっ、はじめまして！　ギュンだよ。パックみたいに、ギュンってすべるんだ！'], re: ['よっ！　もうひと勝負、する？', '待ってたよ！　うで、なまってない？'], chat: ['はやいパックを見るとね、しっぽがピンってなっちゃうんだ。', 'まけても、あくしゅ！　それがギュンのきまりだよ。', '見て見て、このマレット。みがきすぎて、ちっちゃくなっちゃった。'], tip: [['hockey', 'さきに5点とるか、60秒で多いほうの勝ち！　まもるときは、おうちの前にいてね。']], bye: ['またすべろうね！', 'ギュンッ！　ばいばい！'] },
    fish: { name: 'うきまる', v: 590, hi: ['しーっ……。あ、ごめんね。うきまるだよ。おさかなが、にげちゃうからね。'], re: ['しーっ……きみか。となり、どうぞ。', 'いま、ちょっとだけ、うきが動いたんだよ。ほんとだよ。'], chat: ['きのうは、ながぐつが釣れたんだ。右だけ。', '待ってるあいだはね、雲のかたちを考えるの。ここ、天井だけどね。', 'おさかなさんとも、おともだちになれたらいいのになあ。'], tip: [['fish', 'うきがしずんだら、合わせてね。糸がピンピンになったら、ちょっとゆるめるんだよ。']], bye: ['しーっ……またね。', 'こんど、ながぐつ見せてあげるね。'] },
    mochi: { name: 'もちすけ', v: 640, hi: ['よいしょー！　あ、はじめまして！　もちすけだよ。おもち、できたてだよ！'], re: ['よいしょー！　また来てくれたの？　うれしいな！', 'いま、いいとこなんだ。ぺったん、ぺったん！'], chat: ['あいかたの手をね、ついちゃったこと、あるんだ……。いまは、なかよしだよ！', 'おもちって、のびるでしょ？　もちすけの身長も、のびないかなあ。', 'お正月まで、ずーっと大いそがしなんだ。よいしょー！'], tip: [['mochi', '「はい」のすぐあとに、ぺったん！　だんだんはやくなるから、気をつけてね。']], bye: ['またねー！　よいしょー！', 'おもち、とっておくね！'] },
  };
  const GOAL = { quest: 'ミッションを見る' };
  let met = {}; try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === 'object') for (const [k, n] of Object.entries(o)) if (/^[a-z]{2,12}$/.test(k) && Number.isInteger(n) && n > 0) met[k] = Math.min(n, 9999); } catch { met = {}; }

  // 季節と時間のあいさつ。ないときは ''
  function season(d = new Date()) {
    const m = d.getMonth() + 1, n = d.getDate(), h = d.getHours();
    if (m === 12 && n >= 20 && n <= 25) return pick(['もうすぐ、クリスマスだね！', 'サンタさん、氷の上もすべってこられるかなあ。'].slice(n > 24 ? 1 : 0)); if (m === 12 && n > 25) return 'もうすぐ、おしょうがつだね。'; if (m === 1 && n <= 7) return 'あけまして、おめでとう！　ことしもよろしくね。';
    if (h >= 22 || h < 4) return 'もう夜おそいよ。ねむくない？'; if (h < 10) return 'おはよう！　はやおきだねえ。'; return '';
  }
  // 記録とコインの話。本当の数字だけを言う
  function news(who, at) {
    const l = [], G = ['stack', 'daruma', 'shoot', 'curl', 'mochi', 'iai', 'yuki'], g = pick(G), [a] = Ranking.top(g, 1), n = Wallet.get(), u = Ranking.unit(g), name = Ranking.labels[g];
    if (a) l.push(a.mine ? `${name}の1位、${a.v}${u}って、きみでしょ！　すごーい！` : `${name}の1位は、${a.n}の${a.v}${u}なんだって。きみなら、ぬけるかも！`);
    l.push(n >= 10000 ? `わあ、${n.toLocaleString('ja-JP')}枚も持ってるの！？　おかねもちさんだ……！` : n < 100 ? `コイン、${n}枚なんだね。だいじょうぶ、ゆっくりふやそう？` : `いま${n.toLocaleString('ja-JP')}枚なんだね。いいちょうし、いいちょうし！`);
    if (at.play) l.push(at.going ? `これから、${at.play}に行くところなんだ。` : `いまね、${at.play}を見てたの。`); return pick(l);
  }

  /* ───── ふきだし ───── */
  const box = $('#hallBox'), el = (t, c, s = '') => { const e = document.createElement(t); if (c) e.className = c; e.textContent = s; return e; };
  const say = el('div', 'hall-say'), tag = el('b'), line = el('p'), row = el('div', 'hall-ans'); say.hidden = true; say.setAttribute('role', 'dialog'); say.setAttribute('aria-label', 'おしゃべり'); line.setAttribute('aria-live', 'polite'); say.append(tag, line, row); box.append(say);
  let now = null, text = '', shown = 0, timer = 0, ans = [], after = null; const used = new Map();
  function speak(t, answers, then) {
    text = t; shown = 0; ans = answers; after = then || null; line.textContent = ''; row.replaceChildren(); clearInterval(timer);
    timer = setInterval(() => { shown++; line.textContent = text.slice(0, shown); if (shown % 3 === 1 && /[^、。！？…　]/.test(text[shown - 1] || '')) Sfx.chirp(now.who.v * (0.94 + Math.random() * 0.16)); if (shown >= text.length) full(); }, 34);
  }
  function full() {
    clearInterval(timer); timer = 0; line.textContent = text; if (row.childElementCount) return;
    row.append(...ans.map(([t, f], i) => { const e = el('button', 'ghost', t); e.type = 'button'; e.dataset.n = String(i + 1); e.addEventListener('click', () => { Sfx.ball(); f(); }); return e; }));
    if (after) { const f = after; after = null; timer = setTimeout(f, 900); }
  }
  // 同じ話が、つづけて出ないように
  const fresh = (k, list) => { const id = `${now.id}-${k}`, was = used.get(id), l = list.length > 1 ? list.filter((v) => v !== was) : list, v = pick(l); used.set(id, v); return v; };
  const menu = () => [['おすすめは？', tip], ['おしゃべり', chat], ['またね', bye]];
  function chat() { now.at.mood('win'); now.n = (now.n || 0) + 1; speak(now.n % 3 === 0 ? news(now.who, now.at) : fresh('chat', now.who.chat), menu()); }
  function tip() { now.at.mood('idle'); const [id, t] = fresh('tip', now.who.tip); speak(t, [[now.id === id ? GOAL[id] || '遊んでみる' : 'そこへ行く', () => { const go = now.at.go; close(); go(id); }], ['おしゃべり', chat], ['またね', bye]]); }
  function bye() { now.at.mood('win'); speak(pick(now.who.bye), [], close); }
  // at: { play: 遊んでいる台の名前, going: 歩いているところか, mood(しぐさ), go(台), end() }
  function open(id, at) {
    if (now) close(); const who = GUESTS.find((g) => g.id === id) || STAFF[id]; if (!who) return; now = { id, who, at }; const n = met[id] || 0; met[id] = n + 1; try { localStorage.setItem(KEY, JSON.stringify(met)); } catch { /* 保存できなくても話せる */ }
    tag.textContent = who.name; say.hidden = false; box.classList.add('talking'); at.mood(n ? 'idle' : 'win'); const s = n && Math.random() < 0.4 ? season() : ''; speak((n ? pick(who.re) : who.hi[0]) + s, menu()); Progress.event('guestTalk');
  }
  function close() { if (!now) return; const { at } = now; now = null; clearInterval(timer); timer = 0; say.hidden = true; row.replaceChildren(); box.classList.remove('talking'); at.end(); }
  function next() { if (now && shown < text.length) { shown = text.length; full(); } }
  const answer = (i) => { const e = row.children[i]; if (e) e.click(); else next(); };
  say.addEventListener('click', (e) => { if (!e.target.closest('button')) next(); });
  return { open, close, next, answer, get on() { return !!now; }, guest: (i) => GUESTS[i], staff: (id) => STAFF[id] };
})();
