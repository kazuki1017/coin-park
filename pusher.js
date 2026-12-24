'use strict';

(() => {
  const W = 360, H = 500, TRAY = 44, R = 14;
  // 表示用：物理は真上から見た W×H の世界で計算し、描画のときだけ遠近をつける
  const SW = 360, T0 = 96, D = 225, SH = T0 + D + TRAY;   // 画面サイズ / 台の奥の位置 / 台の奥行き(画面上)
  const ZD = 26;                                          // デッキの高さ
  const RATIO = D / (0.75 * H);                           // コインの楕円の縦横比
  const GUTTER_Y = H;                // 左右は、手前まで壁がある（OUTポケットは、なし。コインは、横から落ちない）
  const FRONT_MIN = 130, FRONT_BASE = 236, PUSH_SPEED = 78; // px/s
  const MAX_COINS = 520;
  let coinCap = MAX_COINS;           // 動作が重い環境では、台に載せるコインの上限を自動で下げる
  let costAvg = 0;
  // 物理の定数（長さの単位は 0.1cm。コインの直径は 28 = 2.8cm、重力は 981cm/s²）
  const G = 9810;                    // 重力
  const MU_FLOOR = 0.30;             // コインと台の摩擦
  const MU_PLATE = 0.38;             // コインと板の摩擦
  const MU_COIN = 0.25;              // コイン同士の摩擦
  const E_COIN = 0.2;                // コイン同士の反発
  const LV_STEP = 5, MAX_LV = 12;    // 積み重なりの1段の高さ（コインの厚み）と、最大の段数（タワーの高さ）
  const JAM_LV = 8;                  // 押し合いで乗り上げてできる山の、最大の段数
  const PUSH_PERIOD = 2.7;           // 板が1往復する秒数
  // ジャックポットは3つ（青・緑・赤）。投入のたびに、それぞれ貯まる。赤がいちばん大きく育つ
  const POT_START = { blue: 50, green: 100, red: 200 };
  const POT_RATE = { blue: 0.01, green: 0.015, red: 0.025 };
  const KEY = 'coinpark.pusher';
  const COMBO_WINDOW = 1.2;          // 秒。この間隔以内に落ち続けるとコンボ

  // パワーアップ：cost=必要コイン / dur=効果秒数 / unlock=解放レベル
  const POWERS = {
    stroke: { cost: 25, dur: 20, unlock: 2 },
    shower: { cost: 12, dur: 0, unlock: 3 },
    lucky: { cost: 30, dur: 25, unlock: 5 },
    tower: { cost: 54, dur: 0, unlock: 4 },
  };

  const cv = $('#pusherCv');
  const layer = Stage.overlay(cv, SW, SH, true), ctx = layer.ctx;      // 光・紙ふぶきは、全画面では、画面いっぱいに描く
  const glCv = $('#pusherGl');
  const dropBtn = $('#dropBtn');
  const autoBtn = $('#autoBtn');
  const resetBtn = $('#resetBtn');
  const msg = $('#pusherMsg');
  const potEls = { blue: $('#jpPotBlue'), green: $('#jpPotGreen'), red: $('#jpPotRed') };
  const jpMsg = $('#jpMsg');
  const banner = $('#feverBanner');
  const bigWinEl = $('#bigWin');
  const bigWinTitle = $('#bigWinTitle');
  const bigWinSub = $('#bigWinSub');
  const reels = $$('.reel');
  const stIn = $('#stIn'), stWon = $('#stWon'), stNet = $('#stNet'), stJp = $('#stJp');
  const powerBtns = $$('.power[data-power]');
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SYMS = ['チェ', 'ベル', '★', '7', 'BAR'];
  const setReel = (r, v) => { r.textContent = v; r.dataset.s = v; };
  // ジャックポットポケットに入るたびに1回抽選
  const OUTCOMES = [
    { id: 'none', w: 91.7 },
    { id: 'cherry', w: 5, sym: 'チェ', name: 'チェリー', prize: 2 },
    { id: 'bell', w: 2, sym: 'ベル', name: 'ベル', prize: 6 },
    { id: 'star', w: 0.8, sym: '★', name: '★', prize: 15, fever: 6 },
    { id: 'seven', w: 0.5, sym: '7', name: '7', prize: 'pot', fever: 15 },
  ];

  let front = FRONT_MIN, dir = 1, phase = 0, fmCur = FRONT_BASE, clock = 0;
  // 手ごたえ：当たった強さ・板に押されているコインの数・台の振動
  let imp = [], pushN = 0, pushSpd = 0, rumble = 0, kick = 0, landN = 0;
  let coins = [], incoming = [], popups = [], particles = [];
  let dropX = W / 2;
  let auto = false, autoT = 0, autoK = 0;
  let feverT = 0, feverSpawn = 0, feverNote = 0, shake = 0, flash = 0, saveT = 0, pwT = 0;
  let pots = { ...POT_START };
  let stats = { ins: 0, won: 0, jp: 0 };
  let power = { stroke: 0, lucky: 0 };
  let combo = 0, comboT = 0, comboPop = 0, slotGlow = 0;
  let jpQueue = 0, spinning = false, simulating = false;
  let jpc = null, jpcPending = false;                      // ジャックポットチャレンジ（挑戦中の状態／ボール抽選中）
  let raf = 0, last = 0, holdTimer = 0, lastDrop = 0, bigTimer = 0;
  const dbg = { slot: 0, entries: 0, outs: 0, fever: 0, combo: 0, climbs: 0, jpcStart: 0, jpcWin: 0, jpcPaid: 0 };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const AUTO_GAP = 0.2;                     // オートで、コインを入れる間隔（秒）
  const HOLD_GAP = 140;                     // 押しっぱなしで、コインを入れる間隔（ミリ秒）
  const COIN_GAIN = 2;                      // 獲得コインの倍率（集めるのに、時間がかからないように）
  const INTIME = 0.5;                       // 投入されたコインが、シュートを転がって台に落ちるまで（秒）
  const sAt = (y) => 0.6 + 0.3 * (y / H);                 // 横方向の拡大率（奥0.6 → 手前0.9）
  const syAt = (y) => { const t = y / H; return T0 + D * (0.6 * t + 0.15 * t * t) / 0.75; };
  const projFlat = (x, y, z = 0) => {
    const k = sAt(y);
    return { x: SW / 2 + (x - W / 2) * k, y: syAt(y) - z * k, s: k };
  };
  let view3d = null;                 // 3D 表示（Three.js）。使えないときは null のままで、擬似3Dで描く
  const proj = (x, y, z = 0) => (view3d ? view3d.project(x, y, z) : projFlat(x, y, z));
  function dropView3d() {            // 3D が使えなくなったら、擬似3Dの表示に戻す
    view3d = null;
    const bar = $('#viewBar');
    if (bar) bar.hidden = true;
    if (glCv) glCv.hidden = true;
    cv.classList.remove('overlay');
  }
  // 3D の台は、はじめて開いたときに作る（ページを開くときの待ち時間を減らす）
  let made = false;
  function make3d() {
    if (made) return;
    made = true;
    if (glCv && typeof Pusher3D !== 'undefined') {
      try {
        view3d = Pusher3D.create({ canvas: glCv, W, H, R, ZD, GUTTER_Y, SW, SH, onLost: dropView3d });
      } catch (err) {
        view3d = null;
      }
    }
    if (view3d) { glCv.hidden = false; cv.classList.add('overlay'); } else if (glCv) { glCv.hidden = true; }
    if (viewBar) viewBar.hidden = !view3d;
    if (view3d) {
      const saved = store.get('coinpark.view', 'angle');
      setView(view3d.views.some((v) => v.id === saved) ? saved : 'angle');
    }
  }

  // 視点の切り替え（3D のときだけ）
  const viewBar = $('#viewBar');
  const viewBtns = $$('#viewBar [data-view]');
  function setView(name) {
    if (!view3d || !view3d.setView(name)) return;
    viewBtns.forEach((b) => {
      const on = b.dataset.view === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    store.set('coinpark.view', name);
  }
  viewBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  let coinSeq = 0;
  const newCoin = (x, y, v) => ({
    id: ++coinSeq, x, y, vx: 0, vy: 0, v, pop: 0, fall: 0, kind: '', dx: 0, deck: false, z: 0,
    lv: 0, hz: 0, vz: 0, sp: Math.random() * 6.283, w: 0, cd: 0,       // 積み重なりの段・高さ・向き・回転の速さ
    jt: 0, jf: 0, soft: 0, pullTo: null, pullT: 0, air: false,        // 詰まりの時間・押し返しをやわらげる時間・乗り上げ中の相手・縁から落下中
  });
  const sfx = (name, ...args) => { if (!simulating) Sfx[name](...args); };
  const buzz = (p) => { if (!simulating) Haptics.buzz(p); };
  const gain = (n) => { if (!simulating) Wallet.add(n); };              // 試運転では、持ち金を動かさない
  const prog = (ev, n = 1) => { if (!simulating) Progress.event(ev, n); };
  const xp = (n) => { if (!simulating) Progress.addXp(n); };

  const frontMax = () => FRONT_BASE + (power.stroke > 0 ? 45 : 0);
  const jpX0 = () => (power.lucky > 0 ? 95 : 135);
  const jpX1 = () => (power.lucky > 0 ? 265 : 225);

  function say(text) { if (!simulating) msg.textContent = text; }

  /* ───── 台の初期化・保存 ───── */
  function randomValue() {
    const r = Math.random();
    return r < 0.04 ? 10 : r < 0.16 ? 3 : 1;
  }

  function initTable() {
    coins = []; incoming = [];
    // 手前の台：払い出し口の側から、コインを詰めて並べる（板に押されたらすぐ流れ出す）
    const pitch = R * 2 + 1, rowH = pitch * 0.87;
    for (let row = 0, y = H - R - 6; y > FRONT_BASE + 24; row++, y -= rowH) {
      for (let x = R + (row % 2 ? pitch / 2 : 0); x <= W - R; x += pitch) {
        coins.push(newCoin(x + (Math.random() - 0.5) * 2, y + (Math.random() - 0.5) * 2, randomValue()));
      }
    }
    // デッキの上：奥の壁ぎわにコインタワーを3本、そのまわりにコインを置く
    const deck = [];
    for (const x of [W * 0.16, W * 0.5, W * 0.84]) {
      const b = newCoin(x, R + 14, 1);
      b.deck = true;
      deck.push(b);
    }
    let tries = 0;
    while (deck.length < 46 && tries++ < 4000) {
      const x = R + Math.random() * (W - R * 2);
      const y = R + Math.random() * (FRONT_MIN - R);
      if (deck.every((c) => Math.hypot(c.x - x, c.y - y) > R * 2 + 1)) {
        const c = newCoin(x, y, Math.random() < 0.15 ? 3 : 1);
        c.deck = true;
        deck.push(c);
      }
    }
    coins = coins.concat(deck);

    // 小さな山：コインの上に、1〜3枚を重ねる
    const extra = [];
    for (const [pool, n] of [[coins.filter((c) => !c.deck), 60], [deck.slice(3), 20]]) {
      for (let k = 0; k < n; k++) {
        const base = pool[Math.floor(Math.random() * pool.length)];
        const hgt = 1 + Math.floor(Math.random() * 3);
        for (let i = 1; i <= hgt; i++) {
          const c = newCoin(base.x + (Math.random() - 0.5) * R * 0.8, base.y + (Math.random() - 0.5) * R * 0.8, Math.random() < 0.1 ? 3 : 1);
          c.deck = base.deck;
          c.lv = i; c.hz = i * LV_STEP;
          extra.push(c);
        }
      }
    }
    coins = coins.concat(extra);
    warmUp(8);          // 山を落ち着かせてから、タワーを立てる（タワーは崩れていない状態で始まる）
    addTowers();
  }

  // らせんタワー：1段ごとに40°ずつ回りながら積む。1段に 1・2・3 枚を並べると、太いらせんになる。
  const TURN = 0.7;
  function strandSpots(x, y, per, a) {               // 1段ぶんのコインの位置（per 枚を、円周上に等間隔で）
    const r = per === 1 ? R * 1.28 : per === 2 ? R + 0.6 : R * 1.16 + 0.6;
    return Array.from({ length: per }, (_, j) => {
      const t = a + (Math.PI * 2 * j) / per;
      return [x + Math.cos(t) * r, y + Math.sin(t) * r];
    });
  }

  // 最初の台に、コインタワーを立てる（垂直のタワーと、1〜3枚幅のらせんタワー）
  function addTowers() {
    const used = new Set();
    const nearest = (isDeck, x, y) => {
      let best = null, bd = 1e9;
      for (const c of coins) {
        if (c.fall || c.deck !== isDeck || c.lv !== 0 || used.has(c)) continue;
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    };
    const plan = [];                                    // [台, 中心x, 中心y, 段数, らせんか, 1段の枚数]
    plan.push([true, W * 0.5, R + R * 1.28 + 4, 9, true, 2]);                              // 上の台：2枚幅のらせん
    plan.push([true, W * 0.16, R + 14, 9, false, 1], [true, W * 0.84, R + 14, 9, false, 1]);
    plan.push([false, W * 0.5, FRONT_BASE + 110, 11, true, 3]);                            // 下の台：3枚幅（中央）
    plan.push([false, W * 0.2, FRONT_BASE + 150, 10, true, 2], [false, W * 0.8, FRONT_BASE + 150, 10, true, 2]);
    const straight = [];                                // 下の台：垂直のタワー 6 本（らせんから離して、左右に散らす）
    for (let tries = 0; tries < 400 && straight.length < 6; tries++) {
      const x = R + Math.random() * (W - R * 2), y = FRONT_BASE + 70 + Math.random() * (H - 140 - FRONT_BASE - 70);
      const far = plan.concat(straight).every((q) => q[0] === true || Math.hypot(q[1] - x, q[2] - y) > R * 5.5);
      if (far) straight.push([false, x, y, 8 + Math.floor(Math.random() * 5), false, 1]);
    }
    const all = plan.concat(straight);

    // 先に場所を決めて、そこに積まれている山（2段目以上）は取り除く。太いらせんの土台の場所も空ける
    const spots = all.map(([isDeck, x, y, , spiral]) => ({ deck: isDeck, x, y, r: spiral ? R * 3.4 : R * 1.8 }));
    coins = coins.filter((c) => c.lv === 0 || !spots.some((q) => q.deck === c.deck && Math.hypot(c.x - q.x, c.y - q.y) < q.r));
    for (const [isDeck, x, y, , spiral, per] of all) {
      if (spiral && per > 1) coins = coins.filter((c) => !(c.lv === 0 && c.deck === isDeck && Math.hypot(c.x - x, c.y - y) < R * 3.2));
    }

    const extra = [];
    for (const [isDeck, x, y, k, spiral, per] of all) {
      const a0 = Math.random() * Math.PI * 2;
      if (spiral && per > 1) {                          // 太いらせん：1段ごとに per 枚（土台の段も）
        for (let i = 0; i <= k; i++) {
          for (const [px, py] of strandSpots(x, y, per, a0 + i * TURN)) {
            const c = newCoin(px, py, [10, 3, 1][i % 3]);
            c.deck = isDeck; c.lv = i; c.hz = i * LV_STEP;
            extra.push(c);
          }
        }
        continue;
      }
      const base = nearest(isDeck, x, y);
      if (!base) continue;
      used.add(base);
      if (spiral) { const [bx, by] = strandSpots(x, y, 1, a0)[0]; base.x = bx; base.y = by; }
      else { base.x = x; base.y = y; }
      base.vx = 0; base.vy = 0;
      for (let i = 1; i <= k; i++) {
        const [px, py] = spiral ? strandSpots(x, y, 1, a0 + i * TURN)[0] : [base.x + (Math.random() - 0.5) * 3, base.y + (Math.random() - 0.5) * 3];
        // らせんは、ピンク・緑・銀を順に並べて、縞が上へ巻き付くように見せる
        const c = newCoin(px, py, spiral ? [10, 3, 1][i % 3] : i % 4 === 0 ? 10 : i % 2 === 0 ? 3 : 1);
        c.deck = isDeck;
        c.lv = i; c.hz = i * LV_STEP;
        extra.push(c);
      }
    }
    coins = coins.concat(extra);
  }

  // 台を、少し遊んだ後の状態にしておく（見えないところで先に動かす。残高・成績・演出は元に戻す）
  function warmUp(seconds) {
    simulating = true;
    const dt = 1 / 60;
    let acc = 0;
    for (let t = 0; t < seconds; t += dt) {
      acc += dt * 2;
      while (acc >= 1) { acc -= 1; dropX = R + Math.random() * (W - R * 2); drop(true); }
      update(dt);
    }
    simulating = false;
    stats = { ins: 0, won: 0, jp: 0 };
    pots = { ...POT_START };
    feverT = 0; combo = 0; comboT = 0; jpQueue = 0; jpc = null;
    power = { stroke: 0, lucky: 0 };
    popups = []; particles = [];
    dropX = W / 2;
  }

  function load() {
    const s = store.get(KEY, null);
    if (!s || !Array.isArray(s.coins)) return false;
    const list = s.coins
      .filter((a) => Array.isArray(a) && a.length >= 3 && a.length <= 5 && a.slice(0, 3).every(Number.isFinite))
      .slice(0, MAX_COINS)
      .map(([x, y, v, d, l]) => {
        const c = newCoin(clamp(x, R, W - R), d === 1 ? clamp(y, R, H - R) : clamp(y, FRONT_MIN + R, H - R), [1, 3, 10].includes(v) ? v : 1);
        c.deck = d === 1;
        c.lv = Math.max(0, Math.min(MAX_LV, (l | 0) || 0));
        c.hz = c.lv * LV_STEP;
        return c;
      });
    if (list.length < 10) return false;
    coins = list;
    // 押し板を、保存したときの位置から始める（いちばん奥から始めると、板の上のコインが、まとめて下へ落ちる）
    if (Array.isArray(s.plate) && s.plate.length === 2 && s.plate.every(Number.isFinite)) {
      phase = ((s.plate[0] % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      fmCur = clamp(s.plate[1], FRONT_BASE, H - R);
    } else {                                             // 板の位置がない、前の保存データ：板の上のいちばん手前のコインから決める
      const y = coins.reduce((m, c) => (c.deck ? Math.max(m, c.y) : m), FRONT_MIN);
      phase = Math.acos(clamp(1 - (2 * (y + 1 - FRONT_MIN)) / (fmCur - FRONT_MIN), -1, 1));
    }
    front = FRONT_MIN + (fmCur - FRONT_MIN) * 0.5 * (1 - Math.cos(phase));
    dir = phase < Math.PI ? 1 : -1;
    if (s.pots) for (const k of Object.keys(POT_START)) if (Number.isFinite(s.pots[k])) pots[k] = Math.max(POT_START[k], s.pots[k]);
    if (s.stats) stats = { ins: +s.stats.ins || 0, won: +s.stats.won || 0, jp: +s.stats.jp || 0 };
    return true;
  }

  function save() {
    if (simulating || fresh) return;
    const r1 = (n) => Math.round(n * 10) / 10;
    const onTable = coins.filter((c) => !c.fall).map((c) => [r1(c.x), r1(c.y), c.v, c.deck ? 1 : 0, c.lv | 0]);
    const pending = incoming.map((g) => [r1(g.x), R + 8, g.v, 1]);
    store.set(KEY, { coins: onTable.concat(pending), pots: { blue: r1(pots.blue), green: r1(pots.green), red: r1(pots.red) }, stats, plate: [phase % (2 * Math.PI), fmCur] });
  }

  /* ───── 表示の更新 ───── */
  const renderPot = () => { for (const k of Object.keys(potEls)) if (potEls[k]) potEls[k].textContent = Math.floor(pots[k]).toLocaleString('ja-JP'); };

  function renderStats() {
    if (simulating) return;
    const net = stats.won - stats.ins;
    stIn.textContent = stats.ins.toLocaleString('ja-JP');
    stWon.textContent = stats.won.toLocaleString('ja-JP');
    stNet.textContent = (net > 0 ? '+' : '') + net.toLocaleString('ja-JP');
    stNet.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    stJp.textContent = stats.jp;
  }

  function setJp(text, cls = '') {
    jpMsg.textContent = text;
    jpMsg.className = 'jp-msg ' + cls;
  }

  function renderPowers() {
    if (simulating) return;
    for (const b of powerBtns) {
      const name = b.dataset.power;
      const p = POWERS[name];
      const locked = Progress.level < p.unlock;
      const remain = power[name] || 0;
      b.classList.toggle('locked', locked);
      b.classList.toggle('active', remain > 0);
      b.setAttribute('aria-disabled', String(locked));
      $('.pw-cost', b).textContent = locked ? `Lv${p.unlock}` : `${p.cost}`;
      $('.pw-bar i', b).style.width = remain > 0 ? `${Math.min(100, (remain / p.dur) * 100)}%` : '0%';
    }
  }

  function bigWin(title, sub) {
    if (simulating) return;
    bigWinTitle.textContent = title;
    bigWinSub.textContent = sub;
    bigWinEl.hidden = false;
    bigWinEl.classList.remove('show');
    void bigWinEl.offsetWidth; // アニメーションを再始動
    bigWinEl.classList.add('show');
    clearTimeout(bigTimer);
    bigTimer = setTimeout(() => { bigWinEl.hidden = true; }, 2200);
  }

  /* ───── パーティクル ───── */
  function burst(x, y, n, colors, speed = 120, life = 0.7, g = 260) {
    if (simulating || particles.length > 260) return;
    const o = proj(x, y);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      particles.push({
        x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, g,
        life: life * (0.6 + Math.random() * 0.6), max: life, size: 2 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)], rot: 0, vr: 0, shape: 'c',
      });
    }
  }

  function confetti(n = 60) {
    if (simulating || reduceMotion) return;
    const colors = ['#ffd45a', '#ff5fc4', '#7ff3ff', '#7c9cff', '#ffffff'], V = layer.view, wide = (V.x1 - V.x0) / SW;
    for (let i = 0; i < n * wide && particles.length < 300; i++) {
      particles.push({
        x: V.x0 + Math.random() * (V.x1 - V.x0), y: V.y0 - 10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 120, g: 160,
        life: 2.4, max: 2.4, size: 4 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, shape: 'r',
      });
    }
  }

  /* ───── コイン投入・パワーアップ ───── */
  function drop(free = false) {
    const now = performance.now();
    if (!simulating && now - lastDrop < 110) return;
    if (coins.length + incoming.length >= coinCap) { say('台がいっぱいです。'); return; }
    if (!free && !Wallet.spend(1)) {
      say('コインが足りません。');
      setAuto(false);
      return;
    }
    lastDrop = now;
    if (!free && !simulating) SharedJP.bet(1, 'pusher');
    stats.ins++;
    for (const k of Object.keys(POT_RATE)) pots[k] += POT_RATE[k];
    renderPot();
    incoming.push({ x: dropX, t: 0, v: 1 });
    slotGlow = 0.25;
    sfx('slot');
    prog('drop');
    xp(1);
    renderStats();
  }

  function shower(n = 10) {
    for (let i = 0; i < n; i++) {
      if (coins.length + incoming.length >= coinCap) break;
      // 投入口から出て、上の台の上へ散らばる
      incoming.push({ x: clamp(dropX + (Math.random() - 0.5) * 140, R, W - R), sx: dropX, t: -i * 0.18, v: 1 });
    }
  }

  // コインタワー：下の台に、らせんタワーを5本、順に降らせて積み上げる。
  // 1段に 1・2・3 枚を並べた、太さの違うらせんが、ランダムな順に並ぶ。そこにコインの山があれば、その上に積む。
  const TOWER_PLAN = [1, 2, 3, 2, 1], TOWER_LEVELS = 6;
  const TOWER_TOTAL = TOWER_PLAN.reduce((a, b) => a + b, 0) * TOWER_LEVELS;      // 54 枚
  function dropTower(x, y, levels, per, delay) {
    let top = -1;
    for (const o of coins) {
      if (o.deck || o.fall) continue;
      const ox = o.x - x, oy = o.y - y;
      if (ox * ox + oy * oy < R * R * 1.44 && o.lv > top) top = o.lv;
    }
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < levels; i++) {
      const lv = top + 1 + i;
      if (lv > MAX_LV) break;
      const ramp = per === 1 ? Math.min(1, i / 3) : 1;           // 1枚幅のらせんは、はじめは中心から（下の山に支えられるように）
      for (const [sx, sy] of strandSpots(x, y, per, a0 + i * TURN)) {
        if (coins.length >= coinCap) break;
        const c = newCoin(x + (sx - x) * ramp, y + (sy - y) * ramp, [10, 3, 1][i % 3]);
        c.deck = false;
        c.lv = lv;
        c.hz = lv * LV_STEP + 16 + i * 14 + delay * 30;          // 下から順に、上から降ってくる（本ごとに少しずつ遅らせる）
        coins.push(c);
      }
    }
    burst(x, y, 10, ['#ffffff', '#7ff3ff', '#ff9ad8'], 110, 0.6);
  }

  function tower() {
    const per = TOWER_PLAN.slice().sort(() => Math.random() - 0.5);
    const y = FRONT_BASE + 70;
    per.forEach((p, k) => {
      const x = 40 + k * ((W - 80) / (per.length - 1));          // 左右いっぱいに、5本を並べる
      dropTower(x, y + (k % 2) * 40, TOWER_LEVELS, p, k);        // 1本おきに少し手前にずらして、ぶつからないように
    });
  }

  function usePower(name) {
    const p = POWERS[name];
    if (Progress.level < p.unlock) { Toast.show(`レベル${p.unlock}で解放されます`); return; }
    if ((name === 'shower' && coins.length + incoming.length + 10 > coinCap) || (name === 'tower' && coins.length + TOWER_TOTAL > coinCap)) { say('台がいっぱいです。'); return; }
    if (!Wallet.spend(p.cost)) { say('コインが足りません。'); return; }
    Sfx.power();
    buzz(20);
    if (name === 'shower') {
      shower(10);
      say('コインシャワー');
    } else if (name === 'tower') {
      tower();
      say('コインタワー　下の台に5本');
    } else {
      power[name] = Math.min(60, power[name] + p.dur);
      say(name === 'stroke' ? 'ロングストローク　20秒' : 'ラッキータイム　JPポケット拡大、抽選アップ　25秒');
    }
    renderPowers();
  }

  function startFever(sec) {
    feverT += sec;
    feverSpawn = 0;
    dbg.fever++;
    if (!simulating) {
      banner.hidden = false;
      flash = 0.8;
    }
    prog('fever');
    xp(10);
  }

  /* ───── ジャックポット抽選（スロット） ───── */
  function rollOutcome() {
    const boost = power.lucky > 0 ? 3 : 1;
    const ws = OUTCOMES.map((o) => (o.id === 'none' ? o.w : o.w * boost));
    let r = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < OUTCOMES.length; i++) { if ((r -= ws[i]) < 0) return OUTCOMES[i]; }
    return OUTCOMES[0];
  }

  function enqueueJp() {
    if (simulating) { applyOutcome(rollOutcome()); return; }
    jpQueue++;
    if (!spinning) nextSpin();
  }

  function nextSpin() {
    if (jpQueue <= 0) { spinning = false; return; }
    spinning = true;
    jpQueue--;
    const o = rollOutcome();
    if (jpQueue > 4) { // 溜まりすぎたら演出を省いて結果だけ反映
      applyOutcome(o);
      setTimeout(nextSpin, 250);
      return;
    }
    runSlot(o, () => { applyOutcome(o); setTimeout(nextSpin, 800); });
  }

  function missSymbols() {
    const pick = () => SYMS[Math.floor(Math.random() * SYMS.length)];
    let a = pick(), b = pick(), c = pick();
    if (Math.random() < 0.25) b = a;              // リーチ目風
    while (a === b && b === c) c = pick();
    return [a, b, c];
  }

  function runSlot(outcome, done) {
    const final = outcome.id === 'none' ? missSymbols() : [outcome.sym, outcome.sym, outcome.sym];
    const stopped = [false, false, false];
    setJp('JP抽選', 'hit');
    reels.forEach((r) => r.classList.add('spin'));
    const iv = setInterval(() => {
      reels.forEach((r, i) => { if (!stopped[i]) setReel(r, SYMS[Math.floor(Math.random() * SYMS.length)]); });
    }, 70);
    [900, 1350, 1800].forEach((ms, i) => setTimeout(() => {
      stopped[i] = true;
      setReel(reels[i], final[i]);
      reels[i].classList.remove('spin');
      Sfx.tick();
      if (i === 2) { clearInterval(iv); done(); }
    }, ms));
  }

  /* ───── ジャックポットチャレンジ ─────
   * 7 が3つ揃うと、ボール抽選で JPチャンスの色が決まる（青・緑・赤）。
   * 40秒以内に、広がった JP ポケットへコインを入れると、ポットが払い出される。
   *   ポットは、青（小）・緑（中）・赤（大）の3つ。投入のたびに、それぞれ貯まる。決まった色のポットが対象
   *   青：1回入れば、青ポット全額　／　緑：3回入れると、緑ポット全額
   *   赤：最初の1枚で決まる。中央に入れば赤ポット全額、左右に入れば半分（残りは持ち越し）
   * 入れるたびに、下の台に小さなメダルタワーが降ってくる。
   */
  const JPC_COLORS = [{ id: 'blue', label: '青', w: 50 }, { id: 'green', label: '緑', w: 35 }, { id: 'red', label: '赤', w: 15 }];
  const JPC_TIME = 40;
  const jpcLabel = (id) => JPC_COLORS.find((c) => c.id === id).label;
  function rollColor() {
    let r = Math.random() * JPC_COLORS.reduce((a, c) => a + c.w, 0);
    for (const c of JPC_COLORS) { if ((r -= c.w) < 0) return c.id; }
    return 'blue';
  }

  function beginChallenge(color) {
    jpcPending = false;
    jpc = { color, need: color === 'green' ? 3 : 1, got: 0, t: JPC_TIME, shown: -1 };
    dbg.jpcStart++;
    power.lucky = Math.max(power.lucky, 1);
    slotGlow = 1;
    if (simulating) return;
    showChallenge();
    say(`${jpcLabel(color)}ポット　${JPC_TIME}秒以内に、光るポケットへ`);
  }

  function startChallenge(o) {
    startFever(o.fever);
    if (simulating) { beginChallenge(rollColor()); return; }       // 計測中は、抽選の演出なしで、そのまま挑戦へ
    jpcPending = true;
    Sfx.jackpot();
    confetti(60);
    buzz([60, 40, 60]);
    setJp('7 7 7　ジャックポットチャレンジ', 'hit');
    JPChallenge.lottery(rollColor(), beginChallenge);
  }

  function showChallenge() {
    if (simulating) return;
    const s = Math.ceil(jpc.t);
    if (s === jpc.shown && jpc.got === jpc.gotShown) return;
    jpc.shown = s; jpc.gotShown = jpc.got;
    const need = jpc.color === 'green' ? `あと${jpc.need - jpc.got}回` : jpc.color === 'red' ? '中央で全額' : 'あと1回';
    setJp(`${jpcLabel(jpc.color)}ポット ${Math.floor(pots[jpc.color])}　${need}　残り${s}秒`, 'hit');
  }

  function challengeEntry(c) {
    jpc.got++;
    if (coins.length + 4 <= coinCap) {                         // 入るたびに、小さなメダルタワー
      dropTower(100 + Math.random() * 160, FRONT_BASE + 70, 4, 1, 0);
    }
    sfx('win');
    if (jpc.color === 'red') {
      const rel = (c.x - jpX0()) / (jpX1() - jpX0());
      endChallenge(true, rel > 1 / 3 && rel < 2 / 3 ? 1 : 0.5);
    } else if (jpc.got >= jpc.need) {
      endChallenge(true, 1);
    } else {
      jpc.gotShown = -1;
      showChallenge();
    }
  }

  function endChallenge(win, frac) {
    const color = jpc.color;
    jpc = null;
    if (!win) {
      if (!simulating) {
        setJp('JPチャレンジ終了');
        say('時間切れ');
      }
      return;
    }
    const pay = Math.floor(pots[color] * frac);              // その色のポットを払う（残りは次へ持ち越し）
    pots[color] = Math.max(POT_START[color], pots[color] - pay);
    stats.jp++;
    dbg.jpcWin++; dbg.jpcPaid += pay; dbg.slot += pay;
    stats.won += pay;
    if (simulating) { return; }
    renderPot();
    prog('jackpot'); prog('won', pay); prog('payout', pay); xp(30);
    DoubleUp.offer(pay, (amt) => {
      if (amt > 0) { gain(amt); if (amt >= 100) Drama.settle('pusher', 1, amt); }
      stats.won += amt - pay;
      renderStats();
    });
    Sfx.jackpot();
    bigWin('JACKPOT!', `${jpcLabel(color)}  +${pay.toLocaleString('ja-JP')} コイン`);
    confetti(90);
    buzz([60, 40, 60, 40, 140]);
    shake = 0.6; flash = 1;
    setJp(`ジャックポット　+${pay.toLocaleString('ja-JP')}`, 'hit');
    renderStats();
  }

  function applyOutcome(o) {
    // 7 が3つ：実際の遊びではチャレンジへ。すでに挑戦中・抽選中、または計測中は、ポットの一部をそのまま払う
    if (o.id === 'seven' && !jpc && !jpcPending && (simulating || (typeof JPChallenge !== 'undefined' && typeof DoubleUp !== 'undefined'))) {
      startChallenge(o);
      renderStats();
      return;
    }
    const potFrac = 0.5;
    const potColor = o.prize === 'pot' ? rollColor() : null;
    const prize = potColor ? Math.floor(pots[potColor] * potFrac) : (o.prize || 0);
    if (prize) {
      if (!simulating && prize >= 15) {
        // 大きな当たりは、ダブルアップ（賭けるか、そのまま受け取るか）を選べる
        DoubleUp.offer(prize, (amt) => {
          if (amt > 0) { gain(amt); if (amt >= 100) Drama.settle('pusher', 1, amt); }
          stats.won += amt - prize;
          renderStats();
        });
      } else {
        gain(prize);
      }
      stats.won += prize;
      dbg.slot += prize;
      prog('won', prize);
      prog('payout', prize);
      xp(5);
      if (potColor) { pots[potColor] = Math.max(POT_START[potColor], pots[potColor] - prize); stats.jp++; renderPot(); prog('jackpot'); xp(30); }
    }
    if (o.fever) startFever(o.fever);
    if (!simulating) {
      if (o.id === 'none') {
        setJp('ハズレ');
      } else {
        setJp(`${o.name} ×3　+${prize.toLocaleString('ja-JP')}` + (o.fever ? `　FEVER ${o.fever}秒（獲得2倍）` : ''), 'hit');
        if (o.id === 'seven') {
          Sfx.jackpot();
          bigWin('JACKPOT!', `+${prize.toLocaleString('ja-JP')} コイン`);
          confetti(90);
          buzz([60, 40, 60, 40, 140]);
        } else if (o.id === 'star') {
          Sfx.jackpot();
          bigWin('BIG WIN!', `+${prize} コイン ＆ FEVER`);
          confetti(50);
          buzz([40, 30, 80]);
        } else {
          Sfx.win();
          buzz(30);
        }
        shake = o.fever ? 0.6 : 0.25;
        flash = Math.max(flash, o.fever ? 0.9 : 0.4);
      }
    }
    renderStats();
  }

  /* ───── 物理（実際のコインに近づけた 2D＋高さの計算） ─────
   * ・滑り摩擦（クーロン摩擦）：滑っているコインは一定の力で減速して止まる。粘りのような減速ではない。
   * ・コイン同士：反発は小さく、接点の摩擦でコインが回転する。
   * ・板（プッシャー）：クランクのように滑らかに往復。板の上のコインは、摩擦で運ばれる。
   * ・積み重なり：押し合いで逃げ場がなくなると、コインが隣のコインに乗り上げる。
   *   支えを失った（中心が下のコインから外れた）コインは、滑り落ちる。
   */
  function collide(list, jam) {
    list.sort((p, q) => p.x - q.x);            // x 順に並べて、近いものだけを調べる（コインが多くても軽い）
    const minD = 2 * R;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x;
        if (dx > minD + 2) break;
        if (dx < -minD) continue;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d, ny = dy / d;
        const pen = minD - d;
        const soft = a.soft > 0 || b.soft > 0;              // 落ちた直後のコインは、ゆっくり押し出す（一瞬で飛ばさない）
        if (jam && !soft && pen > 0.4) jam.push(a, b, nx, ny);      // 何度解いても離れられない＝押し合いで詰まっている
        const pe = soft ? Math.min(pen * 0.25, 0.6) : pen;          // 1回に動かす量にも上限をつける
        // 押す力は前（手前の台の側）へ伝わりやすい：後ろのコインは動かされにくく、前のコインが押し出される
        const fa = ny > 0.35 ? 0.25 : ny < -0.35 ? 0.75 : 0.5;
        a.x -= nx * pe * fa; a.y -= ny * pe * fa;
        b.x += nx * pe * (1 - fa); b.y += ny * pe * (1 - fa);

        const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rvn < 0) {
          if (rvn < -16 && imp.length < 8) imp.push(-rvn);
          const jn = -(1 + E_COIN) * rvn / 2;                 // 法線方向の力積（反発つき）
          a.vx -= jn * nx; a.vy -= jn * ny;
          b.vx += jn * nx; b.vy += jn * ny;
          const tx = -ny, ty = nx;                             // 接線方向：摩擦と回転
          const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty - R * (a.w + b.w);
          const lim = MU_COIN * jn;
          const jt = clamp(-vt / 6, -lim, lim);
          a.vx -= jt * tx; a.vy -= jt * ty;
          b.vx += jt * tx; b.vy += jt * ty;
          a.w -= 2 * jt / R; b.w -= 2 * jt / R;
        }
      }
    }
  }

  // 滑っているコインを、面との相対速度が 0 になるまで一定の力で減速させる
  function friction(c, svx, svy, mu, h) {
    const rx = c.vx - svx, ry = c.vy - svy;
    const sp = Math.hypot(rx, ry);
    if (sp < 1e-6) return;
    const d = Math.min(sp, mu * G * h);
    c.vx -= (rx / sp) * d;
    c.vy -= (ry / sp) * d;
  }

  // 積み重なり：支えのあるコインは下のコインの速度に引かれ、支えを失ったコインは1段落ちる
  function updateSupport(layer, h, sway) {
    const lows = Array.from({ length: MAX_LV + 1 }, () => []);
    for (const c of layer) lows[c.lv].push(c);
    for (let lv = 1; lv <= MAX_LV; lv++) {
      for (const c of lows[lv]) {
        if (c.pullTo !== null) continue;                      // 乗り上げている最中は、段を保つ
        let n = 0, sx = 0, sy = 0, vx = 0, vy = 0;
        for (const j of lows[lv - 1]) {
          const dx = j.x - c.x;
          if (dx > R * 1.25 || dx < -R * 1.25) continue;
          const dy = j.y - c.y;
          if (dx * dx + dy * dy > R * R * 1.5625) continue;      // 中心が下のコインの上に乗っている
          n++; sx += dx; sy += dy; vx += j.vx; vy += j.vy;
        }
        if (n === 0) { c.lv--; c.cd = 0.3; c.soft = 0.35; c.hasSup = false; continue; }      // 支えを失って落ちる
        c.hasSup = true;
        c.supVx = vx / n; c.supVy = vy / n;
        const dist = Math.hypot(sx / n, sy / n);
        if (dist > R * 0.9) {                                     // 端に乗っていると、外へ滑り落ちる
          const a = G * 0.05 * (dist / R - 0.9);
          c.vx -= (sx / n / dist) * a * h;
          c.vy -= (sy / n / dist) * a * h;
        }
        if (lv >= 4 && sway > 0) {                                // 高いタワーは、機械の揺れでぐらつく（上のコインほど大きく）
          const wob = G * 0.03 * (lv - 3) * sway * h;
          c.vx += (Math.random() - 0.5) * 2 * wob;
          c.vy += (Math.random() - 0.5) * 2 * wob;
        }
      }
    }
  }

  function step(h) {
    // 板：クランクのようになめらかに往復（端で急に反転しない）
    const fm = frontMax();
    fmCur += clamp(fm - fmCur, -90 * h, 90 * h);
    phase += (2 * Math.PI / PUSH_PERIOD) * h;
    const front0 = front;
    front = FRONT_MIN + (fmCur - FRONT_MIN) * 0.5 * (1 - Math.cos(phase));
    const plateV = (front - front0) / h;
    const ndir = plateV >= 0 ? 1 : -1;
    if (ndir !== dir && !simulating) {                // 板が端で折り返す：ゴトッという手ごたえ
      const load = Math.min(1, pushN / 14);
      sfx('clunk', ndir < 0 ? 0.3 + 0.7 * load : 0.25);
      if (ndir < 0) { kick = Math.max(kick, 0.35 + 0.65 * load); if (load > 0.6) buzz(12); }
    }
    dir = ndir;
    const pushV = Math.max(0, plateV);
    pushSpd = Math.abs(plateV);
    pushN = 0;

    const deck = [], plat = [];
    for (const c of coins) {
      if (c.fall) continue;
      (c.deck ? deck : plat).push(c);
      if (c.cd > 0) c.cd -= h;
    }
    // 乗り上げ中のコインは、相手の上へ、少しずつ体を寄せる（一瞬では動かさない）
    const byId = new Map();
    for (const c of coins) byId.set(c.id, c);
    for (const c of coins) {
      if (c.fall) continue;
      if (c.soft > 0) c.soft -= h;
      c.jf = 0;
      if (c.pullTo === null) continue;
      const o = byId.get(c.pullTo);
      c.pullT += h;
      if (!o || o.fall || o.lv !== c.lv - 1 || c.pullT > 0.6) { c.pullTo = null; continue; }
      const px = o.x - c.x, py = o.y - c.y, pd = Math.hypot(px, py) || 0.001;
      if (pd <= R * 0.6) { c.pullTo = null; continue; }
      const mv = Math.min(pd - R * 0.45, 110 * h);
      c.x += (px / pd) * mv; c.y += (py / pd) * mv;
    }

    const sway = Math.min(1, Math.abs(plateV) / 40);
    updateSupport(deck, h, sway);
    updateSupport(plat, h, sway * 0.3);

    // 摩擦（面に対する滑りを減らす）→ 移動 → 回転
    const wDecay = (MU_FLOOR * G * h * (2 / 3)) / R;
    for (const c of deck.concat(plat)) {
      const onCoin = c.lv > 0 && c.hasSup;
      let svx = 0, svy = 0, mu = MU_FLOOR;
      if (onCoin) { svx = c.supVx; svy = c.supVy; mu = MU_COIN; }
      else if (c.deck) { svy = plateV; mu = MU_PLATE; }          // 板の上：板の速さに引かれる
      if (!c.air) friction(c, svx, svy, mu, h);                  // 縁から落ちている最中は、床の摩擦を受けない
      c.x += c.vx * h; c.y += c.vy * h;
      if (c.w !== 0) { c.w -= Math.sign(c.w) * Math.min(Math.abs(c.w), wDecay); c.sp += c.w * h; }
      if (c.vx > 420) c.vx = 420; else if (c.vx < -420) c.vx = -420;
      if (c.vy > 420) c.vy = 420; else if (c.vy < -420) c.vy = -420;
    }

    const jam = [];
    for (let it = 0; it < 4; it++) {
      for (const layer of [deck, plat]) {
        const groups = Array.from({ length: MAX_LV + 1 }, () => []);   // 同じ段のコイン同士だけがぶつかる
        for (const c of layer) groups[c.lv].push(c);
        for (const g of groups) if (g.length > 1) collide(g, it === 3 ? jam : null);
      }
      for (const c of deck) {                          // デッキの上：左右と奥は壁
        if (c.x < R) { c.x = R; c.vx = Math.abs(c.vx) * 0.3; }
        else if (c.x > W - R) { c.x = W - R; c.vx = -Math.abs(c.vx) * 0.3; }
        if (c.y < R) { c.y = R; c.vy = Math.abs(c.vy) * 0.3; }
      }
      for (const c of plat) {
        if (c.y < GUTTER_Y) {
          if (c.x < R) { c.x = R; c.vx = Math.abs(c.vx) * 0.3; }
          else if (c.x > W - R) { c.x = W - R; c.vx = -Math.abs(c.vx) * 0.3; }
        }
        if (c.y - R < front) {
          if (c.air && c.z > 4) { if (c.vy < 70) c.vy = 70; }       // 縁から落ちている途中：板に押し込まず、前へ倒れ込ませる
          else {                                                     // 板に押される：深くめり込んでいても、一瞬では動かさない
            c.y = Math.min(front + R, c.y + 300 * h);
            if (c.vy < pushV) c.vy = pushV;
            if (pushV > 8) pushN++;
            if (c.y - R >= front - 0.01) c.air = false;
          }
        }
      }
    }

    // 詰まって逃げ場のないコインは、少し（0.04秒）押され続けたら、隣のコインに乗り上げる
    for (let k = 0; k < jam.length; k += 4) { jam[k].jf = 1; jam[k + 1].jf = 1; }
    for (const c of coins) { if (!c.fall) c.jt = c.jf ? c.jt + h : Math.max(0, c.jt - 2 * h); }
    for (let k = 0; k < jam.length; k += 4) {
      const a = jam[k], b = jam[k + 1], nx = jam[k + 2], ny = jam[k + 3];
      if (a.lv !== b.lv) continue;
      const sa = a.vx * nx + a.vy * ny, sb = -(b.vx * nx + b.vy * ny);   // 相手に向かう勢い
      const climber = sa > sb || (sa === sb && a.id > b.id) ? a : b;
      if (climber.lv < JAM_LV && climber.cd <= 0 && climber.jt >= 0.04 && climber.pullTo === null) {
        const other = climber === a ? b : a;
        climber.lv++; climber.cd = 0.25; climber.jt = 0;
        climber.pullTo = other.id; climber.pullT = 0;        // 相手の上へ、少しずつ体を寄せていく
        dbg.climbs++;
      }
    }

    // デッキの前縁を越えたコインは、下の台へ落ちる
    for (const c of deck) {
      if (c.y > front) {                               // 縁を越えたら、瞬間移動はさせず、前へ倒れ込みながら落ちる
        c.deck = false; c.z = ZD + c.hz; c.vz = 0; c.hz = 0; c.lv = 0;
        c.air = true; c.soft = 0.4; c.pullTo = null; c.vy = Math.max(c.vy, 40);
      }
    }
    for (const c of plat) {
      if (c.air && c.z <= 4) c.air = false;
      if (c.y > H) settle(c);
      else if (c.y >= GUTTER_Y && (c.x < 3 || c.x > W - 3)) lose(c);
    }
  }

  function settle(c) {
    const inJp = c.x >= jpX0() && c.x <= jpX1();
    c.fall = 0.001;
    c.kind = inJp ? 'jp' : 'pay';
    const val = (feverT > 0 ? c.v * 2 : c.v) * COIN_GAIN;      // FEVER 中は、さらに2倍
    gain(val);
    stats.won += val;
    popups.push({ x: c.x, y: H + 22, text: `+${val}`, t: 0, color: feverT > 0 ? '#ff9ad8' : '#f5c242' });
    burst(c.x, H - 4, c.v >= 3 ? 10 : 4, c.v >= 10 ? ['#ff5a6e', '#ffd3d8'] : ['#f5c242', '#fff1b0'], 90, 0.5);
    sfx('tray', c.v);
    prog('won', val);
    xp(c.v);

    // コンボ：短い間隔で続けて落ちるほど加算。6コンボごとにボーナス
    combo = comboT > 0 ? combo + 1 : 1;
    comboT = COMBO_WINDOW;
    comboPop = 1;
    if (combo >= 2) sfx('combo', combo);
    if (combo > dbg.combo) dbg.combo = combo;
    prog('combo', combo);
    if (combo >= 6 && combo % 6 === 0) {
      const bonus = 1;
      gain(bonus);
      stats.won += bonus;
      prog('won', bonus);
      popups.push({ x: W / 2, y: H - 40, text: `COMBO BONUS +${bonus}`, t: 0, color: '#3ddc97' });
      buzz(25);
    }

    if (c.v >= 10) {
      shake = 0.35;
      flash = Math.max(flash, 0.5);
      say('赤コイン　+10');
      prog('bigCoin');
      prog('payout', 10);
      buzz([30, 30, 60]);
    } else if (c.v >= 3) {
      buzz(15);
    }
    if (inJp) {
      dbg.entries++; prog('jpEntry'); xp(3);
      if (jpc) challengeEntry(c);
      else if (!jpcPending) enqueueJp();                   // ボール抽選の間は、スロットを回さない
    }
    renderStats();
  }

  function lose(c) {
    c.fall = 0.001;
    c.kind = 'out';
    c.dx = c.x < W / 2 ? -1 : 1;
    dbg.outs++;
    sfx('gutter');
    popups.push({ x: clamp(c.x, 20, W - 20), y: H - 6, text: 'OUT', t: 0, color: '#ff8a9a' });
  }

  // 手ごたえ：当たった強さに合わせた「カチッ」、板の駆動音、押されるコインの擦れる音、台の揺れ
  function feel(dt) {
    if (simulating) { imp.length = 0; return; }
    imp.sort((a, b) => b - a);
    for (let i = 0; i < Math.min(3, imp.length); i++) sfx('clink', clamp(imp[i] / 110, 0.1, 1), 0.85 + Math.random() * 0.35, i * 0.012);
    imp.length = 0;
    const load = Math.min(1, pushN / 14);
    const moving = clamp(pushSpd / 70, 0, 1);
    sfx('ambient', 0.5 + 0.5 * moving, load * moving, pushSpd);
    const rt = reduceMotion ? 0 : load * moving;
    rumble += (rt - rumble) * Math.min(1, dt * 12);
    kick = Math.max(0, kick - dt * 5);
  }

  function update(dt) {
    clock += dt;
    landN = 0;
    step(dt / 2);
    step(dt / 2);
    feel(dt);

    for (const g of incoming) {
      g.t += dt;
      if (g.t >= INTIME) {
        const c = newCoin(g.x, R + 8, g.v);
        c.deck = true;
        let top = -1;                                         // 落ちた先にコインの山があれば、その上に乗る
        for (const o of coins) {
          if (!o.deck || o.fall) continue;
          const ox = o.x - c.x, oy = o.y - c.y;
          if (ox * ox + oy * oy < R * R * 1.44 && o.lv > top) top = o.lv;
        }
        if (top >= 0) { c.lv = Math.min(MAX_LV, top + 1); c.hz = c.lv * LV_STEP + 9; }
        sfx('thud', 0.45, 1.15);
        coins.push(c);
        g.done = true;
      }
    }
    incoming = incoming.filter((g) => !g.done);

    for (const c of coins) {
      if (c.pop > 0) c.pop = Math.max(0, c.pop - dt);
      const tgtHz = c.lv * LV_STEP;                                   // 乗り上げは上へ、落ちるときは重力で下へ
      if (c.hz < tgtHz) c.hz = Math.min(tgtHz, c.hz + 150 * dt);
      else if (c.hz > tgtHz) {
        c.vz = (c.vz || 0) + 700 * dt;
        c.hz = Math.max(tgtHz, c.hz - c.vz * dt);
        if (c.hz === tgtHz) c.vz = 0;
      }
      if (c.z > 0) {
        c.vz = (c.vz || 0) + 700 * dt;
        c.z = Math.max(0, c.z - c.vz * dt);
        if (c.z === 0) {
          const vi = c.vz;
          c.vz = 0;
          burst(c.x, c.y, 3, ['#d8fbff', '#ffffff'], 40, 0.3, 120);
          if (landN++ < 3) sfx('thud', clamp(vi / 330, 0.15, 1), 0.9 + Math.random() * 0.25);      // 台に落ちた音
        }
      }
      if (c.fall) {
        c.fall += dt;
        if (c.kind === 'out') { c.x += c.dx * 140 * dt; c.y += 110 * dt; }
        else c.y += 170 * dt;
      }
    }
    coins = coins.filter((c) => c.fall < 0.45);

    popups.forEach((p) => { p.t += dt; });
    popups = popups.filter((p) => p.t < 0.9);
    shake = Math.max(0, shake - dt);
    slotGlow = Math.max(0, slotGlow - dt);
    flash = Math.max(0, flash - dt * 2);
    comboPop = Math.max(0, comboPop - dt * 4);
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) { comboT = 0; combo = 0; } }

    if (particles.length) {
      for (const p of particles) {
        p.vy += p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.life -= dt;
      }
      particles = particles.filter((p) => p.life > 0 && p.y < layer.view.y1 + 20);
    }

    if (feverT > 0) {
      feverT -= dt;
      feverSpawn -= dt;
      if (feverSpawn <= 0) {
        feverSpawn = 0.5;
        sfx('feverTick', feverNote++);
      }
      if (feverT <= 0) { feverT = 0; if (!simulating) { banner.hidden = true; setJp(''); } }
    }

    for (const k of ['stroke', 'lucky']) {
      if (power[k] > 0) { power[k] -= dt; if (power[k] <= 0) { power[k] = 0; renderPowers(); } }
    }
    if (jpc) {                                              // チャレンジ中は、JPポケットが広がったまま
      power.lucky = Math.max(power.lucky, 1);
      jpc.t -= dt;
      if (jpc.t <= 0) endChallenge(false, 0);
      else showChallenge();
    }
    pwT += dt;
    if (pwT > 0.25) { pwT = 0; renderPowers(); }

    // オート：板が出ているあいだだけ、1枚ずつ（約0.36秒おき＝1回の前進で4枚）。場所は、台の幅いっぱいに、まんべんなくずらす
    if (auto) {
      autoT = Math.max(0, autoT - dt);
      if (autoT <= 0 && dir === 1) {
        autoT = AUTO_GAP;
        if (Wallet.get() < 1) setAuto(false);
        else {
          autoK++;
          dropX = R + ((autoK * 0.6180339887) % 1) * (W - R * 2);      // 黄金比の刻み：続けて出るコインが、必ず離れた場所になる
          drop();
        }
      }
    }

    saveT += dt;
    if (saveT > 4) { saveT = 0; save(); }
  }

  /* ───── 描画（擬似3D） ───── */
  const PAL = {
    1: { t0: '#f2fffb', t1: '#a8e0d4', t2: '#5aa39a', edge: '#2b6b66', label: '' },
    3: { t0: '#d4ffdb', t1: '#4fd36b', t2: '#1f8a3a', edge: '#0f5a24', label: '3' },
    10: { t0: '#ffd6f0', t1: '#ff5fc4', t2: '#b0207f', edge: '#6a0f4c', label: '10' },
  };

  // 台の上のコイン：銀緑の市松模様。3・10 は厚みのあるチップ
  function pileCoin(x, y, k, v, scale = 1, alpha = 1) {
    const p = PAL[v] || PAL[1];
    const rx = R * k * scale, ry = rx * RATIO;
    const th = (v >= 3 ? 5 : 3.4) * k * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(x + 1.5, y + th + 1.5, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.edge;
    ctx.beginPath(); ctx.ellipse(x, y + th, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - rx, y, rx * 2, th);
    const g = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.3, rx * 0.1, x, y, rx);
    g.addColorStop(0, p.t0); g.addColorStop(0.55, p.t1); g.addColorStop(1, p.t2);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.fillRect(x - rx, y - ry, rx, ry);
    ctx.fillRect(x, y, rx, ry);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,.28)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, y, rx * 0.74, ry * 0.74, 0, 0, Math.PI * 2); ctx.stroke();
    if (p.label) {
      ctx.translate(x, y);
      ctx.scale(1, RATIO);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.font = `800 ${Math.round(rx * 0.95)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, 0, 1);
    }
    ctx.restore();
  }

  function poly(g, pts) {
    g.beginPath();
    pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.closePath();
  }

  // 動かない部分（壁・枠・床・受け皿）は一度だけ描いて使い回す
  let bgCanvas = null;
  function buildBackground() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = SW * dpr;
    bgCanvas.height = SH * dpr;
    const g = bgCanvas.getContext('2d');
    g.scale(dpr, dpr);

    // 壁：青い六角パネル
    const wall = g.createLinearGradient(0, 0, 0, SH);
    wall.addColorStop(0, '#1b4fd8'); wall.addColorStop(0.5, '#0f2f9e'); wall.addColorStop(1, '#091a63');
    g.fillStyle = wall;
    g.fillRect(0, 0, SW, SH);
    const hs = 30, hh = hs * Math.sqrt(3) / 2;
    g.strokeStyle = 'rgba(150,190,255,.28)';
    g.lineWidth = 2;
    for (let r = -1; r < SH / (hh * 2) + 1; r++) {
      for (let q = -1; q < SW / (hs * 1.5) + 1; q++) {
        const cx = q * hs * 1.5, cy = r * hh * 2 + (q % 2 ? hh : 0);
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          const px = cx + hs * 0.92 * Math.cos(a), py = cy + hs * 0.92 * Math.sin(a);
          if (k) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.closePath();
        g.fillStyle = (q + r) % 3 === 0 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,40,.12)';
        g.fill();
        g.stroke();
      }
    }
    const lamp = g.createRadialGradient(SW / 2, 0, 10, SW / 2, 0, 230);
    lamp.addColorStop(0, 'rgba(255,255,255,.4)');
    lamp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lamp;
    g.fillRect(0, 0, SW, SH);

    // 床（下段のプラットフォーム）
    poly(g, [proj(0, 0), proj(W, 0), proj(W, H), proj(0, H)]);
    const fl = g.createLinearGradient(0, T0, 0, T0 + D);
    fl.addColorStop(0, '#3a0d52'); fl.addColorStop(1, '#190733');
    g.fillStyle = fl;
    g.fill();
    g.strokeStyle = 'rgba(255,120,220,.10)';
    g.lineWidth = 1;
    for (let y = 40; y < H; y += 40) {
      const a = proj(0, y), b = proj(W, y);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    for (const x of [W / 3, (2 * W) / 3]) {
      const a = proj(x, 0), b = proj(x, H);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }

    // 側壁（青い板 + マゼンタのレール）
    for (const side of [0, 1]) {
      const x0 = side ? W : 0, out = side ? 6 : -6;
      const b0 = proj(x0, 0), b1 = proj(x0, GUTTER_Y);
      const t0 = proj(x0 + out, 0, 24), t1 = proj(x0 + out, GUTTER_Y, 24);
      const wg = g.createLinearGradient(0, T0, 0, T0 + D);
      wg.addColorStop(0, '#2c62e8'); wg.addColorStop(1, '#1236a8');
      poly(g, [b0, b1, t1, t0]);
      g.fillStyle = wg;
      g.fill();
      g.strokeStyle = '#ff49b8'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(t0.x, t0.y); g.lineTo(t1.x, t1.y); g.stroke();
      g.strokeStyle = '#7ff3ff'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(b0.x, b0.y); g.lineTo(b1.x, b1.y); g.stroke();
    }

    // 前面のふち + 受け皿
    const fy = syAt(H);
    g.fillStyle = '#ffd45a';
    g.fillRect(proj(0, H).x - 2, fy - 1, proj(W, H).x - proj(0, H).x + 4, 5);
    const tr = g.createLinearGradient(0, fy + 4, 0, SH);
    tr.addColorStop(0, '#120a2e'); tr.addColorStop(1, '#05030f');
    g.fillStyle = tr;
    g.fillRect(0, fy + 4, SW, SH - fy - 4);
    g.strokeStyle = '#7ff3ff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, fy + 4); g.lineTo(SW, fy + 4); g.stroke();
    g.fillStyle = 'rgba(190,200,255,.55)';
    g.font = '700 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('P A Y O U T', SW / 2, (fy + SH) / 2 + 4);

    // 上の枠（マゼンタの斜め枠 + リベット）
    g.beginPath();
    g.rect(0, 0, SW, T0 + 4);
    g.moveTo(42, 12); g.lineTo(SW - 42, 12); g.lineTo(SW - 16, T0 - 8); g.lineTo(16, T0 - 8); g.closePath();
    const bz = g.createLinearGradient(0, 0, 0, T0);
    bz.addColorStop(0, '#ff7ad6'); bz.addColorStop(1, '#b0227f');
    g.fillStyle = bz;
    g.fill('evenodd');
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(42, 12); g.lineTo(SW - 42, 12); g.lineTo(SW - 16, T0 - 8); g.lineTo(16, T0 - 8); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(70,0,70,.55)'; g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, SW - 3, T0 + 1);
    g.fillStyle = '#cfd6e8';
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const y = 12 + (T0 - 20) * t;
      const xl = 42 + (16 - 42) * t;
      g.beginPath(); g.arc(xl - 7, y, 2.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(SW - xl + 7, y, 2.2, 0, Math.PI * 2); g.fill();
    }
  }

  function tablePath() {
    poly(ctx, [proj(0, 0), proj(W, 0), proj(W, H), proj(0, H)]);
  }

  function drawJpZone() {
    const lucky = power.lucky > 0, x0 = jpX0(), x1 = jpX1();
    const glow = 0.5 + 0.25 * Math.sin(clock * 4) + (feverT > 0 || lucky ? 0.2 : 0);
    const rgb = lucky ? '61,255,170' : '255,214,90';
    const a = proj(x0, H - 30), d = proj(x0, H);
    const g = ctx.createLinearGradient(0, a.y, 0, d.y);
    g.addColorStop(0, `rgba(${rgb},0)`);
    g.addColorStop(1, `rgba(${rgb},${glow})`);
    poly(ctx, [a, proj(x1, H - 30), proj(x1, H), d]);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},.9)`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(proj(x1, H).x, proj(x1, H).y); ctx.stroke();
    const m = proj((x0 + x1) / 2, H - 11);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(1, 0.8);
    ctx.font = `900 ${Math.round(11 * m.s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = lucky ? `rgba(200,255,230,${0.6 + glow * 0.4})` : `rgba(255,241,176,${0.6 + glow * 0.4})`;
    ctx.fillText(lucky ? 'LUCKY JACKPOT' : 'JACKPOT', 0, 0);
    ctx.restore();
  }

  function drawDeck() {
    const f = front;
    const a = proj(0, 0, ZD), b = proj(W, 0, ZD), c = proj(W, f, ZD), d = proj(0, f, ZD);
    const tg = ctx.createLinearGradient(0, a.y, 0, d.y);
    tg.addColorStop(0, '#1a2a72'); tg.addColorStop(1, '#3a58c0');
    poly(ctx, [a, b, c, d]);
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,200,255,.18)';
    ctx.lineWidth = 1;
    for (let y = 18; y < f; y += 22) {
      const l = proj(0, y, ZD), r = proj(W, y, ZD);
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke();
    }

    // 電飾
    const speed = feverT > 0 ? 12 : 3;
    for (let i = 0, x = 14; x < W; i++, x += 26) {
      const p = proj(x, 4, ZD);
      const on = (i + Math.floor(clock * speed)) % 3 === 0;
      ctx.fillStyle = on ? (feverT > 0 ? '#ff7ac8' : '#fff1a0') : 'rgba(255,255,255,.16)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2); ctx.fill();
    }

    // デッキの上のコイン（奥から手前の順）
    const onDeck = coins.filter((c) => c.deck && !c.fall).sort((m, n) => m.y - n.y);
    for (const c of onDeck) {
      const p = proj(c.x, c.y, ZD);
      pileCoin(p.x, p.y, p.s, c.v, 1 + c.pop * 2.5);
    }

    // せり上がった前面（ネオンの縁）
    const f0 = proj(0, f), f1 = proj(W, f);
    const rg = ctx.createLinearGradient(0, d.y, 0, f0.y);
    rg.addColorStop(0, '#2a55d0'); rg.addColorStop(1, '#0d1f78');
    poly(ctx, [d, c, f1, f0]);
    ctx.fillStyle = rg;
    ctx.fill();
    const neon = feverT > 0 ? `rgba(255,90,170,${0.75 + 0.25 * Math.sin(clock * 10)})` : power.stroke > 0 ? '#5dffb0' : '#7ff3ff';
    ctx.strokeStyle = '#ff5fc4';
    ctx.lineWidth = 2;
    const my0 = d.y + (f0.y - d.y) * 0.35, my1 = c.y + (f1.y - c.y) * 0.35;
    ctx.beginPath(); ctx.moveTo(d.x, my0); ctx.lineTo(c.x, my1); ctx.stroke();
    ctx.fillStyle = 'rgba(220,230,255,.7)';
    for (let x = 18; x < W; x += 36) {
      const p = proj(x, f, ZD * 0.35);
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = neon;
    ctx.shadowBlur = 9;
    ctx.strokeStyle = neon;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.stroke();
    ctx.restore();
  }

  // 上の台の奥にある投入口（カーソルに合わせて左右に動く）
  function drawSlot() {
    const c = proj(dropX, 0, ZD + 12);
    const w = 38 * c.s, h = 15 * c.s;
    const lit = slotGlow > 0;
    const a = proj(dropX, 0, ZD + 2), b = proj(dropX, R + 8, ZD);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#0a1240';
    ctx.strokeStyle = lit ? '#ffffff' : '#7ff3ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#7ff3ff';
    ctx.shadowBlur = lit ? 14 : 6;
    ctx.fillRect(c.x - w / 2, c.y - h / 2, w, h);
    ctx.strokeRect(c.x - w / 2, c.y - h / 2, w, h);
    ctx.shadowBlur = 0;
    ctx.fillStyle = lit ? '#fff7c2' : '#03061a';
    ctx.fillRect(c.x - w * 0.36, c.y - h * 0.18, w * 0.72, h * 0.36);
    ctx.fillStyle = 'rgba(127,243,255,.9)';
    ctx.beginPath();
    ctx.moveTo(c.x - 5 * c.s, c.y + h / 2 + 3);
    ctx.lineTo(c.x + 5 * c.s, c.y + h / 2 + 3);
    ctx.lineTo(c.x, c.y + h / 2 + 3 + 6 * c.s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / (p.max * 0.5), 0, 1);
      ctx.fillStyle = p.color;
      if (p.shape === 'r') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawScene2D() {
    ctx.fillStyle = '#0b1a63';
    ctx.fillRect(-10, -10, SW + 20, SH + 20);
    if (!bgCanvas) buildBackground();
    ctx.drawImage(bgCanvas, 0, 0, SW, SH);

    if (feverT > 0) {
      tablePath();
      ctx.fillStyle = `rgba(255,60,140,${0.1 + 0.06 * Math.sin(clock * 8)})`;
      ctx.fill();
    }
    drawJpZone();
    drawDeck();

    // 台の上のコイン（奥から手前の順）
    const live = coins.filter((c) => !c.fall && !c.deck).sort((m, n) => m.y - n.y);
    for (const c of live) {
      const p = proj(c.x, c.y, c.z);
      pileCoin(p.x, p.y, p.s, c.v, 1 + c.pop * 2.5);
    }
    for (const c of coins) {
      if (!c.fall) continue;
      const p = proj(c.x, c.y);
      const q = Math.min(1, c.fall / 0.45);
      pileCoin(p.x, p.y, p.s, c.v, 1 - q * 0.4, 1 - q);
    }

    // 投入口（上の台の奥）から出たコインが、上の台に落ちる
    drawSlot();
    for (const g of incoming) {
      if (g.t < 0) continue;
      const e = Math.min(1, g.t / INTIME);
      const gx = g.sx === undefined ? g.x : g.sx + (g.x - g.sx) * e;
      const p = proj(gx, (R + 8) * e, ZD + 8 * (1 - e) + 14 * Math.sin(Math.PI * e));
      pileCoin(p.x, p.y, p.s, g.v, 1.05);
    }

  }

  function draw() {
    layer.fit();
    const A = layer.all;
    ctx.save();
    if (view3d) {
      ctx.clearRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0);
      try {
        view3d.render({
          clock, coins, incoming, inTime: INTIME, front, dropX, slotGlow, feverT, power, flash,
          shake: 0, rumble: 0, kick: 0,                                   // 画面の振動は、なし
          jpX0: jpX0(), jpX1: jpX1(),
        });
      } catch (err) {
        dropView3d();
      }
    }
    if (!view3d) {
      if (false && shake > 0 && !reduceMotion) {                          // 画面の振動は、なし
        const m = 7 * Math.min(1, shake * 3);
        ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
      }
      drawScene2D();
    }

    drawParticles();

    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const p of popups) {
      const q = proj(p.x, p.y);
      ctx.globalAlpha = 1 - p.t / 0.9;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.strokeText(p.text, q.x, q.y - p.t * 30);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, q.x, q.y - p.t * 30);
    }
    ctx.globalAlpha = 1;

    // コンボ表示（上の窓の中）
    if (combo >= 2) {
      const k = 1 + comboPop * 0.35;
      ctx.save();
      ctx.translate(SW - 34, 56);
      ctx.scale(k, k);
      ctx.textAlign = 'right';
      ctx.font = `900 ${Math.min(30, 15 + combo * 2)}px system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,40,.7)';
      ctx.strokeText(`${combo} COMBO`, 0, 0);
      ctx.fillStyle = combo >= 10 ? '#ff7ac8' : combo >= 6 ? '#7ff3ff' : '#fff1a0';
      ctx.fillText(`${combo} COMBO`, 0, 0);
      ctx.restore();
    }

    if (feverT > 0 && !view3d) {      // 3D 表示では、台の電球と回転灯が知らせる
      tablePath();
      ctx.strokeStyle = `rgba(255,90,170,${0.6 + 0.4 * Math.sin(clock * 10)})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.5, flash * 0.4)})`;
      ctx.fillRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0);
    }
    ctx.restore();
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (Finish3D.early(t, last)) return;
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
    last = t;
    const t0 = performance.now();
    update(dt);
    // 計算が重い環境では、コインの上限を下げて、動きを保つ（1フレームの計算が約9ミリ秒を超え続けたとき）
    costAvg = costAvg * 0.97 + (performance.now() - t0) * 0.03;
    if (costAvg > 9 && coinCap > 240) { coinCap = Math.max(240, coinCap - 40); costAvg = 5; }
    draw();
  }

  /* ───── 操作 ───── */
  function setAuto(on) {
    auto = on;
    autoT = 0;
    autoK = Math.floor(Math.random() * 100);
    autoBtn.setAttribute('aria-pressed', String(on));
  }

  // 画面上の位置を、台の世界の x に戻す（遠近の分を補正）
  function pointerToX(e) {
    const rect = cv.getBoundingClientRect();
    if (view3d) {
      const x = view3d.pick(e.clientX, e.clientY, rect);
      return x === null ? dropX : clamp(x, R, W - R);
    }
    const px = ((e.clientX - rect.left) / rect.width) * SW;
    const py = ((e.clientY - rect.top) / rect.height) * SH;
    const u = clamp((py - T0) / D, 0, 1);
    const t = (-0.6 + Math.sqrt(0.36 + 0.45 * u)) / 0.3;
    return clamp((px - SW / 2) / (0.6 + 0.3 * t) + W / 2, R, W - R);
  }

  function stopHold() { clearInterval(holdTimer); holdTimer = 0; }

  cv.addEventListener('pointermove', (e) => {
    dropX = pointerToX(e);
    if (view3d) { const r = cv.getBoundingClientRect(); view3d.setPointer(((e.clientX - r.left) / r.width) * 2 - 1); }
  });
  cv.addEventListener('pointerleave', () => { if (view3d) view3d.setPointer(0); });
  cv.addEventListener('pointerdown', (e) => {
    dropX = pointerToX(e); drop();
    stopHold();
    holdTimer = setInterval(() => { if (!document.hidden) drop(); }, HOLD_GAP);        // 押しっぱなしで、連続投入
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => cv.addEventListener(ev, stopHold));

  dropBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drop();
    stopHold();
    holdTimer = setInterval(drop, 180); // 押しっぱなしで連続投入
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => dropBtn.addEventListener(ev, stopHold));
  dropBtn.addEventListener('click', (e) => { if (e.detail === 0) drop(); }); // キーボード操作

  autoBtn.addEventListener('click', () => setAuto(!auto));
  powerBtns.forEach((b) => b.addEventListener('click', () => usePower(b.dataset.power)));
  resetBtn.addEventListener('click', () => {
    if (Wallet.challenge) { say('チャレンジ中は、台をリセットできません。'); return; }   // 新しいタワーが無料で立つので、記録が不公平になる
    if (!confirm('台のコインを最初の状態に戻します。（手持ちのコインは変わりません）')) return;
    fresh = false;
    initTable();
    pots = { ...POT_START };
    renderPot();
    save();
    say('台をリセットした。');
  });

  window.addEventListener('keydown', (e) => {
    if (!cv.offsetParent) return;
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); drop(); }
    if (e.key === 'ArrowLeft') { dropX = clamp(dropX - 14, R, W - R); e.preventDefault(); }
    if (e.key === 'ArrowRight') { dropX = clamp(dropX + 14, R, W - R); e.preventDefault(); }
    if (e.key === 'v' && e.target === document.body && view3d) {      // V キーで視点を順に切り替え
      const ids = view3d.views.map((x) => x.id);
      setView(ids[(ids.indexOf(view3d.view) + 1) % ids.length]);
    }
    const idx = ['1', '2', '3', '4'].indexOf(e.key);
    if (idx >= 0 && e.target === document.body) usePower(['stroke', 'shower', 'lucky', 'tower'][idx]);
  });
  window.addEventListener('pagehide', save);

  Wallet.onChange((n) => { dropBtn.disabled = n < 1; });
  dropBtn.disabled = Wallet.get() < 1;
  Progress.onChange(renderPowers);

  // はじめての台は、少し動かして山を作る。時間がかかるので、台を開くか、コインが入るときまで待つ
  let fresh = !load();
  function lay() { if (fresh) { fresh = false; initTable(); } }
  renderPot();
  renderStats();
  renderPowers();

  /* ───── 調整用：画面なしで高速シミュレーション ───── */
  function sim(seconds, rate, warmup = 0, opts = {}) {
    lay();
    const snap = JSON.stringify({ coins, incoming, front, dir, phase, fmCur, pots, stats, feverT, power, combo, comboT });
    const before = Wallet.get();
    const wasAuto = auto;
    auto = false;
    simulating = true;
    jpc = null; jpcPending = false;
    power = { stroke: opts.stroke ? 1e9 : 0, lucky: opts.lucky ? 1e9 : 0 };
    combo = 0; comboT = 0;
    const dt = 1 / 60;
    let acc = 0;
    const run = (secs) => {
      for (let t = 0; t < secs; t += dt) {
        acc += dt * rate;
        while (acc >= 1) { acc -= 1; dropX = opts.aim != null ? clamp(opts.aim + (Math.random() - 0.5) * 24, R, W - R) : R + Math.random() * (W - R * 2); drop(true); }
        update(dt);
      }
    };
    run(warmup);
    const s0 = { ...stats };
    Object.keys(dbg).forEach((k) => { dbg[k] = 0; });
    run(seconds);
    const res = {
      inserted: stats.ins - s0.ins, won: stats.won - s0.won, jackpots: stats.jp - s0.jp, pile: coins.length,
      deck: coins.filter((c) => c.deck && !c.fall).length,
      lvs: Array.from({ length: MAX_LV + 1 }, (_, l) => coins.filter((c) => c.lv === l && !c.fall).length),
    };
    res.rtp = +(res.won / Math.max(1, res.inserted)).toFixed(3);
    res.dbg = { ...dbg };
    const s = JSON.parse(snap);
    coins = s.coins; incoming = s.incoming; front = s.front; dir = s.dir; phase = s.phase; fmCur = s.fmCur;
    pots = s.pots; stats = s.stats; feverT = s.feverT; power = s.power; combo = s.combo; comboT = s.comboT;
    jpc = null;
    popups = []; particles = [];
    simulating = false;
    auto = wasAuto;
    Wallet.add(before - Wallet.get());
    renderPot();
    return res;
  }

  registerGame('pusher', {
    show() {
      make3d(); lay();
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
      renderPowers();
    },
    hide() {
      stopHold();
      setAuto(false);
      save();
      cancelAnimationFrame(raf);
      Sfx.ambient(0, 0, 0);
    },
    sim,
    startFever(sec) { lay(); startFever(sec); },
    shower(n) { lay(); shower(n); },
  });
})();
