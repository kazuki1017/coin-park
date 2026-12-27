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
    { id: 'bingo5', ev: 'bingoPlay', mode: 'sum', target: 5, reward: 50, text: 'ボール抽選を5回遊ぶ' },
    { id: 'horse3', ev: 'racePlay', mode: 'sum', target: 3, reward: 60, text: 'ペンギンダービーで3レースに賭ける' },
    { id: 'gacha3', ev: 'gachaPull', mode: 'sum', target: 3, reward: 50, text: '図鑑のガチャを3回引く' },
    { id: 'slot20', ev: 'slotPlay', mode: 'sum', target: 20, reward: 60, text: 'ペンギンスロットを20回転する' },
    { id: 'dice3', ev: 'diceWin', mode: 'sum', target: 3, reward: 60, text: 'チンチロで3回勝つ' },
    { id: 'sushi3', ev: 'sushiWin', mode: 'sum', target: 3, reward: 60, text: '流氷亭で注文を3回そろえる' },
    { id: 'seal2', ev: 'sealPlay', mode: 'sum', target: 2, reward: 50, text: 'アザラシたたきを2回遊ぶ' },
    { id: 'crane5', ev: 'cranePlay', mode: 'sum', target: 5, reward: 60, text: '氷上クレーンに5回挑戦する' },
    { id: 'roulette5', ev: 'roulettePlay', mode: 'sum', target: 5, reward: 50, text: 'オーロラルーレットを5回まわす' },
    { id: 'poker5', ev: 'pokerPlay', mode: 'sum', target: 5, reward: 50, text: 'ペンギンポーカーを5回遊ぶ' },
    { id: 'smart2', ev: 'smartPlay', mode: 'sum', target: 2, reward: 50, text: 'スマートボールを2回遊ぶ' },
    { id: 'fish5', ev: 'fishPlay', mode: 'sum', target: 5, reward: 60, text: '氷穴つりで5回糸をおろす' },
    { id: 'hockey1', ev: 'hockeyWin', mode: 'sum', target: 1, reward: 60, text: 'エアホッケーで1回勝つ' },
    { id: 'cave3', ev: 'caveWin', mode: 'sum', target: 3, reward: 60, text: '氷の洞くつから3回持ち帰る' },
    { id: 'jump3', ev: 'jumpPlay', mode: 'sum', target: 3, reward: 60, text: '流氷ジャンプ走を3回走る' },
    { id: 'score5', ev: 'scorePlay', mode: 'sum', target: 5, reward: 60, text: '腕前の台（つみ氷・だるま・射的・やかん・もち・居合・雪合戦・腕ずもう）で5回遊ぶ' },
    { id: 'mochi2', ev: 'mochiPlay', mode: 'sum', target: 2, reward: 50, text: 'もちつきを2回遊ぶ' },
    { id: 'curl2', ev: 'curlPlay', mode: 'sum', target: 2, reward: 50, text: 'やかんカーリングを2回遊ぶ' },
    { id: 'iaiduel3', ev: 'iaiDuel', mode: 'sum', target: 3, reward: 70, text: '居合斬りの一騎打ちに3回勝つ' },
    { id: 'yukioya1', ev: 'yukiOya', mode: 'sum', target: 1, reward: 80, text: '雪合戦で大将を1回倒す' },
    { id: 'fuse5', ev: 'fusePlay', mode: 'sum', target: 5, reward: 60, text: '地下の導火線に5回火をつける' },
    { id: 'cups2', ev: 'cupsWin', mode: 'sum', target: 2, reward: 70, text: '地下のカップ当てで2回勝つ' },
    { id: 'arm2', ev: 'armPlay', mode: 'sum', target: 2, reward: 60, text: '地下の腕ずもうを2回遊ぶ' },
    { id: 'janken3', ev: 'jankenWin', mode: 'sum', target: 3, reward: 50, text: '縁日のじゃんけんに3回勝つ' },
    { id: 'kingyo2', ev: 'kingyoPlay', mode: 'sum', target: 2, reward: 50, text: '縁日で金魚すくいを2回' },
    { id: 'taiko1', ev: 'taikoPlay', mode: 'sum', target: 1, reward: 50, text: '縁日で太鼓を1曲たたく' },
    { id: 'hata2', ev: 'hataPlay', mode: 'sum', target: 2, reward: 50, text: '縁日で旗あげを2回' },
    { id: 'korobu2', ev: 'korobuPlay', mode: 'sum', target: 2, reward: 50, text: '「だるまさんがころんだ」を2回' },
    { id: 'hajiki2', ev: 'hajikiPlay', mode: 'sum', target: 2, reward: 50, text: '縁日でメダルはじきを2回' },
    { id: 'kanran5', ev: 'kanranPlay', mode: 'sum', target: 5, reward: 50, text: '屋上の観覧車くじを5回まわす' },
    { id: 'shinju2', ev: 'shinjuPlay', mode: 'sum', target: 2, reward: 50, text: '水族館で真珠とりを2回' },
    { id: 'takkyu2', ev: 'takkyuPlay', mode: 'sum', target: 2, reward: 50, text: '温泉で卓球を2回' },
    { id: 'gp2', ev: 'gpPlay', mode: 'sum', target: 2, reward: 60, text: 'ペンギンGPを2回走る' },
    { id: 'party2', ev: 'partyPlay', mode: 'sum', target: 2, reward: 60, text: 'お楽しみ会で2回勝負する' },
    { id: 'party1', ev: 'party1st', mode: 'sum', target: 1, reward: 80, text: 'お楽しみ会の種目で1位になる' },
    { id: 'retro3', ev: 'retroPlay', mode: 'sum', target: 3, reward: 60, text: '6〜8階のテレビゲームを3回遊ぶ' },
    { id: 'beigoma3', ev: 'beigomaWin', mode: 'sum', target: 3, reward: 60, text: '5階のベーゴマで3人に勝つ' },
    { id: 'menko10', ev: 'menkoFlip', mode: 'sum', target: 10, reward: 60, text: '5階のめんこを10枚もらう' },
    { id: 'denko5', ev: 'denkoPlay', mode: 'sum', target: 5, reward: 50, text: '7階の電光サーカスを5回まわす' },
    { id: 'gpcut3', ev: 'gpCut', mode: 'sum', target: 3, reward: 60, text: 'ペンギンGPで近道を3回通る' },
    { id: 'hitodama2', ev: 'hitodamaPlay', mode: 'sum', target: 2, reward: 50, text: 'おばけ屋敷で、ひとだまを数える（2回）' },
    { id: 'ride2', ev: 'rideSee', mode: 'sum', target: 2, reward: 40, text: '観覧車・大水槽・お風呂・井戸のどれかに2回よる' },
    { id: 'talk3', ev: 'guestTalk', mode: 'sum', target: 3, reward: 40, text: 'フロアのペンギンと3回話す' },
    { id: 'jump300', ev: 'jumpDist', mode: 'max', target: 300, reward: 60, text: '流氷ジャンプ走で300m進む' },
  ];

  // 期間限定イベント中だけ、毎日1つ増える（報酬は、ふつうの約2〜3倍）
  const SEASON_POOL = [
    { id: 'sn_hyo', ev: 'hyoPlay', mode: 'sum', target: 30, reward: 150, text: '【イベント】氷山クルーンでボールを30球遊ぶ' },
    { id: 'sn_bingo', ev: 'bingoWin', mode: 'sum', target: 3, reward: 150, text: '【イベント】ボール抽選で3回そろえる' },
    { id: 'sn_horse', ev: 'raceWin', mode: 'sum', target: 2, reward: 150, text: '【イベント】ペンギンダービーで2回的中させる' },
    { id: 'sn_pull', ev: 'gachaPull', mode: 'sum', target: 10, reward: 200, text: '【イベント】図鑑のガチャを10回引く' },
  ];
  const ALL_MISSIONS = POOL.concat(SEASON_POOL);
  // ミッションを進められる場所（ev → 台）。台を足したら、ここにも足す
  const WHERE = { retroPlay: 'rkurage', beigomaWin: 'beigoma', menkoFlip: 'menko', denkoPlay: 'denko', partyPlay: 'party', party1st: 'party', gpPlay: 'gp', gpTop: 'gp', gpCut: 'gp', kanranPlay: 'kanran', shinjuPlay: 'shinju', takkyuPlay: 'takkyu', hitodamaPlay: 'hitodama', rideSee: 'hall', drop: 'pusher', won: 'pusher', jpEntry: 'pusher', fever: 'pusher', bigCoin: 'pusher', combo: 'pusher', tossWin: 'toss', catchPts: 'catch', blizzard: 'hyozan', hyoPlay: 'hyozan', bingoPlay: 'bingo', bingoWin: 'bingo', racePlay: 'horse', raceWin: 'horse', gachaPull: 'zukan', slotPlay: 'slot', diceWin: 'dice', sushiWin: 'sushi', sealPlay: 'seal', cranePlay: 'crane', roulettePlay: 'roulette', pokerPlay: 'poker', smartPlay: 'smart', fishPlay: 'fish', hockeyWin: 'hockey', caveWin: 'cave', jumpPlay: 'jump', jumpDist: 'jump', scorePlay: 'stack', mochiPlay: 'mochi', curlPlay: 'curl', iaiDuel: 'iai', yukiOya: 'yuki', guestTalk: 'hall', fusePlay: 'fuse', cupsWin: 'cups', armPlay: 'arm', jankenWin: 'janken', kingyoPlay: 'kingyo', taikoPlay: 'taiko', hataPlay: 'hata', korobuPlay: 'korobu', hajikiPlay: 'hajiki' };

  const ACH = [
    { id: 'first', text: '初投入', desc: 'コインを1枚入れる', test: (s) => s.total.drop >= 1 },
    { id: 'drop500', text: '500枚投入', desc: '累計500枚', test: (s) => s.total.drop >= 500 },
    { id: 'jp', text: 'スロット7揃い', desc: 'プッシャーのスロットで7を3つ', test: (s) => s.total.jackpot >= 1 },
    { id: 'fever5', text: 'FEVER 5回', desc: 'FEVERを累計5回', test: (s) => s.total.fever >= 5 },
    { id: 'combo10', text: '10コンボ', desc: '1回の連続で10コンボ', test: (s) => s.rec.combo >= 10 },
    { id: 'rich', text: '1,000枚', desc: '所持コインが1,000枚', test: () => Wallet.get() >= 1000 },
    { id: 'streak5', text: '5連勝', desc: 'コイントス', test: (s) => s.rec.streak >= 5 },
    { id: 'catch100', text: '100点', desc: 'コインキャッチ', test: (s) => s.rec.catch >= 100 },
    { id: 'blizzard', text: 'ブリザード突入', desc: '氷山クルーン', test: (s) => s.total.blizzard >= 1 },
    { id: 'rush10', text: '10連荘', desc: 'ブリザードラッシュ', test: (s) => s.rec.rush >= 10 },
    { id: 'lv10', text: 'Lv10', desc: 'レベル10に到達', test: (s) => s.level >= 10 },
    { id: 'bingo', text: '初ビンゴ', desc: 'ボール抽選でライン成立', test: (s) => s.total.bingoWin >= 1 },
    { id: 'bingo6', text: '6ライン', desc: 'ボール抽選・1枚のカード', test: (s) => s.rec.bingoLines >= 6 },
    { id: 'bingofull', text: '全ライン', desc: 'ボール抽選・1枚のカード', test: (s) => s.rec.bingoLines >= 8 },
    { id: 'horse', text: '初的中', desc: 'ペンギンダービー', test: (s) => s.total.raceWin >= 1 },
    { id: 'longshot', text: '大穴', desc: 'オッズ20倍以上で的中', test: (s) => s.rec.longshot >= 20 },
    { id: 'pjp', text: '共通JP', desc: '共通ジャックポットに当選', test: (s) => s.total.pjpWin >= 1 },
    { id: 'zukan10', text: '図鑑10種', desc: '10種類を集める', test: () => typeof Collection !== 'undefined' && Collection.count() >= 10 },
    { id: 'zukanall', text: '図鑑全種', desc: 'すべて集める', test: () => typeof Collection !== 'undefined' && Collection.complete() },
    { id: 'slotwin', text: 'スロット初揃い', desc: 'ペンギンスロット', test: (s) => s.total.slotWin >= 1 },
    { id: 'slot100', text: '100回転', desc: 'ペンギンスロット', test: (s) => s.total.slotPlay >= 100 },
    { id: 'dice10', text: 'チンチロ10勝', desc: '親に10回勝つ', test: (s) => s.total.diceWin >= 10 },
    { id: 'sushi10', text: '一人前', desc: '流氷亭で10回そろえる', test: (s) => s.total.sushiWin >= 10 },
    { id: 'crane1', text: '初景品', desc: '氷上クレーンで1回とる', test: (s) => s.total.craneWin >= 1 },
    { id: 'hockey3', text: 'ホッケー3勝', desc: 'エアホッケーで3回勝つ', test: (s) => s.total.hockeyWin >= 3 },
    { id: 'jumpgoal', text: '流氷完走', desc: '流氷ジャンプ走で500mを走りきる', test: (s) => s.total.jumpGoal >= 1 },
    { id: 'iaiquick', text: '目にもとまらぬ', desc: '居合斬りの一騎打ちで、0.25秒より早く抜く', test: (s) => s.total.iaiQuick >= 1 },
    { id: 'yukioya5', text: '大将たおし', desc: '雪合戦で大将を5回倒す', test: (s) => s.total.yukiOya >= 5 },
    { id: 'under', text: '地下デビュー', desc: '地下メダル場の3台を、ひととおり遊ぶ', test: (s) => ['fuse', 'cups', 'arm'].every((g) => s.total[g + 'Play'] >= 1) },
    { id: 'ennichi', text: '縁日めぐり', desc: '縁日の6台を、ひととおり遊ぶ', test: (s) => ['janken', 'hajiki', 'taiko', 'kingyo', 'hata', 'korobu'].every((g) => s.total[g + 'Play'] >= 1) },
    { id: 'floors', text: 'フロアめぐり', desc: '屋上・水族館・温泉・おばけ屋敷の、ぜんぶに行く', test: (s) => ['okujo', 'suizoku', 'onsen', 'obake'].every((g) => s.total['fl_' + g] >= 1) },
    { id: 'party1st', text: 'はじめのはんこ', desc: 'お楽しみ会の種目で1位になる', test: (s) => s.total.party1st >= 1 },
    { id: 'partycup', text: '金色の牛乳びん', desc: 'お楽しみ会の5番勝負で優勝する', test: (s) => s.total.partyCup >= 1 },
    { id: 'partyall', text: 'はんこ12個', desc: 'お楽しみ会のはんこを、12個集める', test: (s) => s.total.partyAll >= 1 },
    { id: 'partyfull', text: '全種目制覇', desc: 'お楽しみ会の25種目で、はんこを全部そろえる', test: (s) => s.total.partyFull >= 1 },
    { id: 'partyroad', text: '八つ抜け', desc: 'お楽しみ会の勝ち抜きで、8つの関門を全部抜ける', test: (s) => s.total.partyRoad >= 1 },
    { id: 'floors8', text: '年代めぐり', desc: '駄菓子屋横丁・ゲーム喫茶・ゲームセンター・子ども部屋の、ぜんぶに行く', test: (s) => ['yokocho', 'kissa', 'gesen', 'kodomo'].every((g) => s.total['fl_' + g] >= 1) },
    { id: 'retro9', text: 'ゲーム少年', desc: '6〜8階のテレビゲーム9種類を、ひととおり遊ぶ', test: (s) => ['rkori', 'rkurage', 'rmoon', 'rmaze', 'rcross', 'rroad', 'rtrio', 'rcloud', 'rhina'].every((g) => s.total[g + 'Play'] >= 1) },
    { id: 'beigoma5', text: '横丁の親分', desc: 'ベーゴマで、1回に5人続けて勝つ', test: (s) => s.total.beigoma5 >= 1 },
    { id: 'gpwin', text: 'チェッカーフラッグ', desc: 'ペンギンGPで1位になる', test: (s) => s.total.gpTop >= 1 },
    { id: 'gpcup', text: '優勝カップ', desc: 'ペンギンGPのグランプリで優勝する', test: (s) => s.total.gpCup >= 1 },
    { id: 'gpgold', text: '一番時計', desc: 'ペンギンGPのタイムアタックで金メダルを取る', test: (s) => s.total.gpGold >= 1 },
    { id: 'floor4', text: 'よりみち上手', desc: '観覧車くじ・真珠とり・温泉卓球・ひとだま数えを、ひととおり遊ぶ', test: (s) => ['kanran', 'shinju', 'takkyu', 'hitodama'].every((g) => s.total[g + 'Play'] >= 1) },
    { id: 'vip', text: '上客', desc: 'VIPルームに入る', test: (s) => s.total.vipIn >= 1 },
    { id: 'scoretop', text: '店の一番', desc: '腕前の台のどれかで、記録の1位になる', test: (s) => s.total.scoreTop >= 1 },
    { id: 'tour', text: 'フロア一周', desc: '新しい台を8種類とも遊ぶ', test: (s) => ['seal', 'crane', 'roulette', 'poker', 'smart', 'fish', 'hockey', 'cave'].every((g) => s.total[g + 'Play'] >= 1) },
  ];
  const ACH_REWARD = 50;

  const TOTAL_KEYS = ['retroPlay', 'beigomaPlay', 'beigomaWin', 'beigoma5', 'menkoPlay', 'menkoFlip', 'denkoPlay', 'rkoriPlay', 'rkuragePlay', 'rmoonPlay', 'rmazePlay', 'rcrossPlay', 'rroadPlay', 'rtrioPlay', 'rcloudPlay', 'rhinaPlay', 'fl_yokocho', 'fl_kissa', 'fl_gesen', 'fl_kodomo', 'partyPlay', 'party1st', 'partyCup', 'partyAll', 'partyFull', 'partyRoad', 'gpPlay', 'gpTop', 'gpCup', 'gpGold', 'gpCut', 'drop', 'won', 'fever', 'jpEntry', 'jackpot', 'bigCoin', 'tossWin', 'catchPlay', 'catchPts', 'blizzard', 'hyoPlay', 'bingoPlay', 'bingoWin', 'racePlay', 'raceWin', 'pjpWin', 'gachaPull', 'slotPlay', 'slotWin', 'dicePlay', 'diceWin', 'sushiPlay', 'sushiWin', 'sealPlay', 'sealWin', 'cranePlay', 'craneWin', 'roulettePlay', 'rouletteWin', 'pokerPlay', 'pokerWin', 'smartPlay', 'smartWin', 'fishPlay', 'fishWin', 'hockeyPlay', 'hockeyWin', 'cavePlay', 'caveWin', 'jumpPlay', 'jumpWin', 'jumpGoal', 'scoreTop', 'iaiQuick', 'yukiOya', 'fusePlay', 'cupsPlay', 'cupsWin', 'armPlay', 'vipIn', 'jankenPlay', 'hajikiPlay', 'taikoPlay', 'kingyoPlay', 'hataPlay', 'korobuPlay', 'kanranPlay', 'shinjuPlay', 'takkyuPlay', 'hitodamaPlay', 'fl_okujo', 'fl_suizoku', 'fl_onsen', 'fl_obake', 'jankenWin'];
  const REC_KEYS = ['combo', 'streak', 'catch', 'payout', 'rush', 'bingoLines', 'longshot'];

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
    if (Array.isArray(raw.mIds)) b.mIds = raw.mIds.filter((id) => ALL_MISSIONS.some((m) => m.id === id)).slice(0, MISSIONS_PER_DAY + 1);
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
  const listeners = [];
  let dirty = false;

  const isSeasonMission = (id) => SEASON_POOL.some((m) => m.id === id);

  function addSeasonMission(day) {
    const m = SEASON_POOL[hash(day + 's') % SEASON_POOL.length];
    s.mIds.push(m.id);
    s.missions[m.id] = { p: 0, claimed: false };
  }

  function ensureDay() {
    const day = todayKey();
    if (s.day === day && s.mIds.length >= MISSIONS_PER_DAY) {
      // イベントが始まった日に、すでに遊んでいても、進み具合を消さずに、イベントのミッションだけ足す
      if (Season.active() && !s.mIds.some(isSeasonMission)) addSeasonMission(day);
      return;
    }
    s.day = day;
    s.mIds = pickMissions(day);
    s.missions = Object.fromEntries(s.mIds.map((id) => [id, { p: 0, claimed: false }]));
    if (Season.active()) addSeasonMission(day);
  }

  const todays = () => s.mIds.map((id) => ALL_MISSIONS.find((m) => m.id === id));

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
      Wallet.add(LEVEL_UP_COINS, 'gift');
      const unlock = UNLOCKS[s.level];
      Toast.show(`Lv${s.level}　+${LEVEL_UP_COINS}コイン、ホイールチケット1枚` + (unlock ? `　「${unlock}」解放` : ''), 4200);
    }
    if (up) { Sfx.levelUp(); Haptics.buzz([30, 40, 30]); checkAch(); }
    touch();
  }

  function checkAch() {
    for (const a of ACH) {
      if (s.ach[a.id] || !a.test(s)) continue;
      s.ach[a.id] = true;
      Wallet.add(ACH_REWARD, 'gift');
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
    listeners.forEach((f) => { try { f(type, n); } catch { /* 聞き手のエラーで、進行を止めない */ } });
  }

  function claim(id) {
    const m = ALL_MISSIONS.find((x) => x.id === id);
    const st = s.missions[id];
    if (!m || !st || st.claimed || st.p < m.target) return;
    st.claimed = true;
    Wallet.add(m.reward, 'gift');
    Sfx.win();
    Haptics.buzz(30);
    Toast.show(`ミッション報酬 +${m.reward}コイン`);
    addXp(10);
    touch();
  }

  /* ───── 収支の履歴（ゲーム別の累計と、日ごとの収支） ───── */
  const HKEY = 'coinpark.hist';
  const GAME_LABEL = {
    pusher: 'コインプッシャー', hyozan: '氷山クルーン', bingo: 'ボール抽選', horse: 'ペンギンダービー',
    slot: 'ペンギンスロット', dice: 'チンチロ', party: 'お楽しみ会', sushi: '流氷亭', toss: 'コイントス', catch: 'コインキャッチ', pjp: '共通ジャックポット',
    seal: 'アザラシたたき', crane: '氷上クレーン', roulette: 'オーロラルーレット', poker: 'ペンギンポーカー', smart: 'スマートボール', fish: '氷穴つり', hockey: 'エアホッケー', cave: '氷の洞くつ', jump: '流氷ジャンプ走', stack: 'つみ氷', daruma: 'だるま落とし', shoot: '射的', curl: 'やかんカーリング', mochi: 'もちつき', iai: '居合斬り', yuki: '雪合戦', fuse: '導火線', cups: 'カップ当て', arm: '腕ずもう', baccarat: 'バカラ', janken: 'じゃんけん', hajiki: 'メダルはじき', taiko: '太鼓', kingyo: '金魚すくい', hata: '旗あげ', korobu: 'だるまさんがころんだ', kanran: '観覧車くじ', shinju: '真珠とり', takkyu: '温泉卓球', hitodama: 'ひとだま数え', rkori: '氷くずし', rkurage: 'くらげ来襲', rmoon: '月面着陸', rmaze: 'さかな迷路', rcross: 'ペンギン横断', rroad: '夜の国道', denko: '電光サーカス', rtrio: '海のならべっこ', rcloud: '雲のぼり', rhina: 'つらら屋根', beigoma: 'ベーゴマ', menko: 'めんこ', gp: 'ペンギンGP',
  };
  const DAYS_SHOWN = 14;
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const money = (v) => Math.max(0, Math.floor(num(v)));

  function loadHist() {
    const r = store.get(HKEY, null);
    const hh = { days: {}, games: {} };
    for (const g of Object.keys(GAME_LABEL)) {
      const v = r && r.games && r.games[g];
      hh.games[g] = { bet: money(v && v.bet), won: money(v && v.won) };
    }
    if (r && r.days && typeof r.days === 'object') {
      for (const [k, v] of Object.entries(r.days).slice(-40)) {
        if (DAY_RE.test(k) && v && typeof v === 'object') hh.days[k] = { bet: money(v.bet), won: money(v.won) };
      }
    }
    return hh;
  }

  const hist = loadHist();
  let histT = 0;

  function histSave() { clearTimeout(histT); histT = 0; store.set(HKEY, hist); }

  function recordCoin(delta, tag) {
    if (tag === 'gift' || !delta) return;                       // ゲームの外から入ったコイン（報酬・ホイール・もらうボタン）は、集計しない
    const key = GAME_LABEL[tag] ? tag : (window.App && App.current);
    if (!GAME_LABEL[key]) return;
    const day = todayKey();
    const d = hist.days[day] || (hist.days[day] = { bet: 0, won: 0 });
    const g = hist.games[key];
    if (delta < 0) { g.bet += -delta; d.bet += -delta; } else { g.won += delta; d.won += delta; }
    const keys = Object.keys(hist.days);
    if (keys.length > 40) keys.sort().slice(0, keys.length - 40).forEach((k) => { delete hist.days[k]; });
    if (!histT) histT = setTimeout(histSave, 2000);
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
      const li = h('li', 'mission' + (isSeasonMission(m.id) ? ' sn-mission' : '') + (st.claimed ? ' claimed' : done ? ' done' : ''));
      const top = h('div', 'm-top');
      top.append(h('span', 'm-text', m.text), h('span', 'm-reward', `+${m.reward}`));
      const bar = h('span', 'bar');
      const fill = h('i');
      fill.style.width = `${Math.min(100, (st.p / m.target) * 100)}%`;
      bar.append(fill);
      const bottom = h('div', 'm-bottom');
      bottom.append(h('span', 'm-prog', `${fmt(Math.min(st.p, m.target))} / ${fmt(m.target)}`));
      const to = WHERE[m.ev];                                    // まだなら、その台へ行けるボタンにする
      const btn = h('button', 'ghost', st.claimed ? '受け取り済み' : done ? '受け取る' : to === 'hall' ? 'フロアへ' : to === 'zukan' ? '図鑑へ' : '遊ぶ');
      btn.disabled = st.claimed;
      btn.addEventListener('click', () => { if (done) claim(m.id); else { App.select(to); window.scrollTo(0, 0); } });
      bottom.append(btn);
      li.append(top, bar, bottom);
      return li;
    }));

    $('#achList').replaceChildren(...ACH.map((a) => {
      const on = !!s.ach[a.id];
      const li = h('li', 'ach' + (on ? ' on' : ''));
      li.title = a.desc;
      li.append(h('b', '', on ? a.text : '？？？'), h('small', '', a.desc));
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
      ['ボール抽選の最大ライン', `${s.rec.bingoLines}`],
      ['競馬の的中', `${s.total.raceWin} / ${s.total.racePlay}`],
      ['共通JPの当選', `${s.total.pjpWin}`],
    ];
    $('#recList').replaceChildren(...rec.map(([k, v]) => {
      const d = h('div', 'rec');
      d.append(h('span', '', k), h('b', '', v));
      return d;
    }));

    renderGameStats();
    drawHist();
  }

  const signed = (n) => (n > 0 ? '+' : '') + fmt(n);

  function renderGameStats() {
    const box = $('#gameStats');
    if (!box) return;
    const rows = Object.keys(GAME_LABEL).filter((g) => hist.games[g].bet || hist.games[g].won).map((g) => {
      const { bet, won } = hist.games[g];
      const net = won - bet;
      const d = h('div', 'rec');
      d.title = `投入 ${fmt(bet)} ／ 獲得 ${fmt(won)}`;
      const b = h('b', net > 0 ? 'up' : net < 0 ? 'down' : '', `${signed(net)} 枚`);
      d.append(h('span', '', GAME_LABEL[g]), b);
      return d;
    });
    box.replaceChildren(...(rows.length ? rows : [h('p', 'lead', 'ゲームを遊ぶと、ここに、ゲームごとの収支が出ます。')]));
  }

  let hctx = null;
  function drawHist() {
    const cv = $('#histCv');
    if (!cv) return;
    const W = 320, H = 150;
    if (!hctx) hctx = setupCanvas(cv, W, H);
    const c = hctx;
    c.clearRect(0, 0, W, H);

    const days = [];
    const now = new Date();
    for (let i = DAYS_SHOWN - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const r = hist.days[k];
      days.push({ date: d.getDate(), net: r ? r.won - r.bet : 0, has: !!r });
    }
    const maxAbs = Math.max(50, ...days.map((d) => Math.abs(d.net)));
    const top = 22, bottom = H - 22, mid = (top + bottom) / 2, half = (bottom - top) / 2 - 2;
    const slot = (W - 16) / DAYS_SHOWN;

    c.strokeStyle = 'rgba(244,236,218,.3)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(8, mid); c.lineTo(W - 8, mid); c.stroke();

    c.textAlign = 'center';
    days.forEach((d, i) => {
      const x = 8 + slot * i + slot / 2;
      const len = Math.max(d.has ? 1 : 0, (Math.abs(d.net) / maxAbs) * half);
      c.fillStyle = d.net >= 0 ? '#3cb7a4' : '#e24a2c';
      c.fillRect(x - slot * 0.33, d.net >= 0 ? mid - len : mid, slot * 0.66, len);
      c.fillStyle = i === DAYS_SHOWN - 1 ? '#f0b93a' : '#b9aa8f';
      c.font = `10px ${Type.pop}`;
      c.textBaseline = 'alphabetic';
      c.fillText(String(d.date), x, H - 7);
    });

    const last = days[DAYS_SHOWN - 1];
    c.textAlign = 'left';
    c.fillStyle = '#f4ecda';
    c.font = `700 12px ${Type.pop}`;
    c.fillText(`今日の収支 ${signed(last.net)}`, 8, 15);
    c.textAlign = 'right';
    c.fillStyle = '#b9aa8f';
    c.font = `10px ${Type.pop}`;
    c.fillText(`±${fmt(maxAbs)}`, W - 8, 15);
  }

  ensureDay();
  for (const m of todays()) { const st = s.missions[m.id]; if (st && !st.claimed && st.p >= m.target) claim(m.id); }      // 達成ずみで、まだ受け取っていないものは、自動で受け取る
  registerGame('quest', { show: render, hide() {} });
  Wallet.onChange((coins, delta, tag) => { checkAch(); recordCoin(delta, tag); });
  window.addEventListener('pagehide', () => { persist(); histSave(); });
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', () => { render(); });
  else render();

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
    listen: (f) => listeners.push(f),
    render,
  };
})();
