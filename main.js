'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* 書体：看板と大きな字は、太い筆文字（sign）。本文・札・小さい字は、手書きのPOP（pop）。画像に焼く字にも、同じものを使う */
const Type = {
  sign: '"CP Sign", "CP Pop", "Hiragino Sans", Meiryo, sans-serif',
  pop: '"CP Pop", "Hiragino Maru Gothic ProN", Meiryo, sans-serif',
  // 書体が届くまで待つ。遅いときは、3秒であきらめて始める
  ready: document.fonts ? Promise.race([Promise.all(['20px "CP Sign"', '20px "CP Pop"'].map((f) => document.fonts.load(f, 'あA1'))).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]) : Promise.resolve(),
};

/*
 * チャレンジ中は、台の状態（プッシャーの盤面・氷山クルーンの途中・流氷亭・共通ジャックポット・収支の履歴）を、
 * 別の入れ物に保存する。通常の状態は、そのまま残り、チャレンジが終わると元に戻る。
 */
const CHAL_KEY = 'coinpark.chal';
const SANDBOX = new Set(['coinpark.pusher', 'coinpark.hyozan', 'coinpark.sushi', 'coinpark.pjp', 'coinpark.hist']);
const SANDBOX_PREFIX = 'coinpark.chal.';
const chalState = (() => {                              // 読み込み時に、チャレンジ中かどうかを決める
  try {
    const c = JSON.parse(localStorage.getItem(CHAL_KEY));
    if (c && Number.isFinite(c.start) && c.start > 0 && Number.isFinite(c.coins) && c.coins >= 0) return { start: Math.floor(c.start), coins: Math.floor(c.coins), t0: Number(c.t0) || Date.now() };
  } catch { /* 壊れた記録は、チャレンジなしとして扱う */ }
  return null;
})();
const storeKey = (k) => (chalState && SANDBOX.has(k) ? SANDBOX_PREFIX + k.slice('coinpark.'.length) : k);
const store = {
  get(k, d) {
    try { const v = localStorage.getItem(storeKey(k)); return v === null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(storeKey(k), JSON.stringify(v)); } catch { /* storage unavailable */ }
  },
};

/* ───── サウンド（WebAudio、外部ファイルなし） ───── */
const Sfx = (() => {
  let ctx = null;
  let on = store.get('coinpark.sound', true);
  const LEVELS = [0.4, 0.7, 1.0];                       // 効果音の大きさ：小・中・大（中が、初期設定）
  let lvl = Number.isFinite(Number(store.get('coinpark.sfxlevel', 1))) ? Math.min(2, Math.max(0, Math.floor(Number(store.get('coinpark.sfxlevel', 1))))) : 1;

  // 単純な音。マスター（コンプ・リミッター）を通し、立ち上がりに数msのランプを付け、音程と音量を毎回少し揺らす
  function tone(freq, dur, type = 'sine', vol = 0.07, delay = 0) {
    if (!ac()) return;
    try {
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq * (1 + (Math.random() * 2 - 1) * 0.012), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * (1 + (Math.random() * 2 - 1) * 0.12), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* audio not available */ }
  }

  /* ── 実物の質感：ノイズと、整数倍でない倍音で、金属・床・モーターの音を作る ── */
  let master = null, out = null, outWet = null, noiseBuf = null, voices = 0, amb = null, ambStamp = 0;

  function ac() {
    if (!on) return null;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') ctx.resume();             // suspended のほか、iOS の interrupted からも戻す
      if (!master) {
        master = ctx.createGain();
        master.gain.value = LEVELS[lvl];
        out = master;
        const comp = ctx.createDynamicsCompressor();
        const lim = ctx.createWaveShaper();                  // やわらかい上限（tanh）：どれだけ重なっても 0.8 を超えない
        lim.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(((i - 1024) / 1024) * 2) * 0.8);
        master.connect(comp).connect(lim).connect(ctx.destination);
        makeReverb();
        loadBank();
      }
      return ctx;
    } catch { return null; }
  }

  function noise() {
    if (!noiseBuf) {
      const n = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  // 短いノイズ（打撃の「コツ」）。freq 以上／以下を通す
  function burst(t, type, freq, vol, dur) {
    const s = ctx.createBufferSource();
    s.buffer = noise();
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.01);
  }

  function ring(t, freq, vol, dur, type = 'sine') {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // 金属のコイン同士が当たる音。v: 強さ 0〜1、pitch: 音の高さの倍率
  function clink(v = 0.6, pitch = 1, delay = 0, force = false) {
    if (!ac() || voices > (force ? 60 : 18)) return;
    voices++;
    setTimeout(() => { voices--; }, 220);
    const t = ctx.currentTime + delay, vol = 0.034 + 0.15 * v;
    burst(t, 'highpass', 3400 * pitch, vol, 0.022);
    const j = () => 0.94 + Math.random() * 0.12;
    ring(t, 2620 * pitch * j(), vol * 0.55, 0.06 + 0.1 * v);
    ring(t, 3970 * pitch * j(), vol * 0.4, 0.04 + 0.07 * v);
    ring(t, 6230 * pitch * j(), vol * 0.22, 0.03 + 0.04 * v);
  }

  // コインが台やトレーに落ちる、鈍い音
  function thud(v = 0.5, pitch = 1, delay = 0) {
    if (!ac() || voices > 18) return;
    voices++;
    setTimeout(() => { voices--; }, 220);
    const t = ctx.currentTime + delay, vol = 0.055 + 0.19 * v;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(190 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(70 * pitch, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.13);
    burst(t, 'lowpass', 1500, vol * 0.7, 0.05);
    clink(v * 0.45, pitch * 0.82, 0.01 + delay);
  }

  /*
   * 2026-12：報酬音の作り直し。純音のビープをやめ、実音のサンプル（sfx/）と、金属・ベルの合成を重ねる。
   * 頻出する小さな音は、短く控えめに。大きな出来事ほど、層・長さ・溜め（直前の無音）・残響で差をつける（音量だけで差をつけない）。
   * ピッチ・音量・間隔は、毎回、少しずつ揺らし、直前と同じサンプルは避ける。
   */
  const jit = (p) => 1 + (Math.random() * 2 - 1) * p;                 // 1 ± p
  const rnd = (a, b) => a + Math.random() * (b - a);
  const choose = (a) => a[Math.floor(Math.random() * a.length)];
  const ROOTS = [523.25, 587.33, 659.25, 783.99, 880];                // ペンタトニックの音。毎回、主音を変えて、同じ旋律にならないようにする

  const lastPick = {};
  function pick(list) {                                                // 直前に選んだものを避けて、選ぶ
    const key = list.join();
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastPick[key]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    lastPick[key] = i;
    return list[i];
  }

  /* ── 残響：減衰するノイズから作ったインパルス応答（尾ほど高域が減る）。大きな出来事にだけ、少し混ぜる ── */
  let revIn = null;
  function makeReverb() {
    const len = Math.floor(ctx.sampleRate * 1.3);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let y = 0;
      for (let i = 0; i < len; i++) {
        const p = i / len;
        y += ((Math.random() * 2 - 1) - y) * (0.55 - 0.47 * p);
        d[i] = y * Math.pow(1 - p, 3.2);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    revIn = ctx.createGain();
    outWet = revIn;
    revIn.connect(conv).connect(wet).connect(master);
  }
  function send(node, amt) {
    if (!outWet || !(amt > 0)) return;
    const g = ctx.createGain();
    g.gain.value = amt;
    node.connect(g).connect(outWet);
  }

  /* ── サンプル：sfx/ の MP3 を、最初に音を鳴らすときに読み込む（同じサイトの中だけ）。ファイルごとにピークをそろえて持つ ── */
  const FILES = ['money-drop1', 'money-drop2', 'money1', 'kira1', 'kira2', 'item-get1', 'item-get2', 'levelup1', 'jajean1',
    'doon1', 'trumpet1', 'incorrect2', 'drum-roll1', 'roll-finish1', 'people-performance-cheer1', 'clapping-hands1'];
  const bank = {};
  let sv = 0;                                                          // いま鳴っているサンプルの数（上限あり）
  function loadBank() {
    for (const n of FILES) {
      fetch('sfx/' + n + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b)).then((buf) => {
          let pk = 0;
          for (let c = 0; c < buf.numberOfChannels; c++) {
            const d = buf.getChannelData(c);
            for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; }
          }
          bank[n] = { buf, norm: 0.5 / Math.max(0.05, pk) };
        }).catch(() => {});
    }
  }

  // 読み込めていれば鳴らして true。まだなら false（呼び出し側が、合成で代わりを鳴らす）
  function sample(name, vol = 0.4, o = {}) {
    const b = bank[name];
    if (!b || !ac() || sv >= 14) return false;
    const t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = b.buf;
    src.playbackRate.value = (o.rate || 1) * Math.pow(2, (o.cents ? rnd(-o.cents, o.cents) : 0) / 1200);
    const g = ctx.createGain();
    g.gain.value = vol * b.norm * jit(0.08);
    src.connect(g).connect(out);
    send(g, o.wet);
    src.start(t);
    sv++;
    src.onended = () => { sv--; };
    return true;
  }

  // FMの金属ベル：整数でない変調比と、減衰する変調指数。上に、速く消える高い部分音を重ねる
  function fmBell(freq, vol, dur = 1.1, delay = 0, wet = 0.25) {
    if (!ac()) return;
    const t = ctx.currentTime + delay;
    const car = ctx.createOscillator(), mod = ctx.createOscillator();
    const mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = freq * jit(0.004);
    mod.frequency.value = freq * 3.5 * jit(0.006);
    mg.gain.setValueAtTime(freq * 2.2, t);
    mg.gain.exponentialRampToValueAtTime(freq * 0.05, t + dur * 0.7);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * jit(0.1), t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g).connect(out);
    send(g, wet);
    const up = ctx.createOscillator(), ug = ctx.createGain();
    up.frequency.value = freq * 2.76 * jit(0.005);
    ug.gain.setValueAtTime(0.0001, t);
    ug.gain.linearRampToValueAtTime(vol * 0.3, t + 0.002);
    ug.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.35);
    up.connect(ug).connect(out);
    car.start(t); mod.start(t); up.start(t);
    car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05); up.stop(t + dur * 0.35 + 0.05);
  }

  // コインがばらまかれる音：間隔とピッチが不規則で、だんだん詰まる
  function coins(n, delay, gap, v) {
    let t = delay;
    for (let i = 0; i < n; i++) {
      clink(v * rnd(0.55, 1), rnd(0.8, 1.25), t, true);
      t += gap * rnd(0.6, 1.3) * Math.pow(0.93, i);
    }
  }

  // 低い一撃（直前に無音を置くと、効く）
  function boom(v, delay = 0) {
    thud(v, 0.7, delay);
    sample('doon1', 0.5 * v, { delay, cents: 80 });
  }

  /* ── 派手な場面の部品：太鼓・シンバル・金管の和音・せり上がり・きらめき。時刻は、すべて「いまから何秒後」 ── */
  function osc(type, f0, f1, at, dur, vol, o = {}) {
    const t = ctx.currentTime + at, s = ctx.createOscillator(), g = ctx.createGain();
    s.type = type; s.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (o.det) s.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.atk || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = s;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 0.7; f.frequency.setValueAtTime(o.lp, t); f.frequency.exponentialRampToValueAtTime(o.lp2 || o.lp, t + dur); n = s.connect(f); }
    n.connect(g).connect(out); send(g, o.wet); s.start(t); s.stop(t + dur + 0.03);
  }
  function hiss(type, f0, f1, at, dur, vol, o = {}) {
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); s.loop = true; f.type = type; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.atk || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); send(g, o.wet); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
  }
  function kick(at = 0, v = 0.5) { osc('sine', 170, 44, at, 0.24, 0.62 * v, { atk: 0.002 }); hiss('highpass', 3000, 3000, at, 0.02, 0.12 * v); }
  function crash(at = 0, v = 0.5) { hiss('highpass', 5600, 3400, at, 1.3, 0.24 * v, { q: 0.5, wet: 0.2 }); hiss('bandpass', 8200, 7000, at, 0.4, 0.12 * v); }
  function clap(at = 0, v = 0.5) { for (let i = 0; i < 3; i++) hiss('bandpass', 1900, 1500, at + i * 0.012, 0.09, 0.24 * v, { q: 1.1 }); }
  // 金管：少しずらした、のこぎり波の和音。吹き始めが明るく、すぐ丸くなる
  function brass(freqs, at, dur, v = 0.5) { for (const f of freqs) for (const det of [-8, 8]) osc('sawtooth', f, f, at, dur, 0.075 * v, { det, atk: 0.014, lp: 4600, lp2: 1100, wet: 0.2 }); }
  // せり上がり：キュイーン
  function rise(at, dur, v = 0.5) { hiss('bandpass', 500, 8000, at, dur, 0.24 * v, { q: 1.6, atk: dur * 0.75 }); osc('sawtooth', 300, 2400, at, dur, 0.07 * v, { lp: 3600, atk: dur * 0.75 }); osc('sine', 900, 3600, at, dur, 0.07 * v, { atk: dur * 0.7 }); }
  // きらめき：和音をかけ上がる、小さな鐘
  function sparkle(root, n, at, gap, v = 0.5) { const m = [1, 1.25, 1.5]; for (let i = 0; i < n; i++) fmBell(root * m[i % 3] * Math.pow(2, Math.floor(i / 3)), 0.11 * v, 0.5 + 0.04 * i, at + i * gap, 0.3); }
  // 警報：ピロピロピロ
  function alarm(lo, hi, n, at, gap, v = 0.5) { for (let i = 0; i < n; i++) { const f = i % 2 ? hi : lo; osc('square', f, f, at + i * gap, gap * 0.95, 0.06 * v, { lp: 4200 }); osc('sine', f, f, at + i * gap, gap, 0.08 * v); } }

  // 大きな場面の通り道。新しい場面が来たら、前の音をすっと下げて、重なって濁るのを防ぐ。もっと大きな場面の途中なら、小さく重ねる
  let scene = null;
  function hush(sec = 0.12) {
    if (!scene) return;
    const t = ctx.currentTime;
    for (const g of [scene.dry, scene.wet]) g.gain.setTargetAtTime(0, t, sec / 3);
    scene = null;
  }
  // play(cue)：cue(秒, fn) で、その時刻の少し前に用意する。いちどに全部作ると、画面が引っかかるため。fn には、鳴らす時刻（いまから何秒後）が渡る
  function stage(rank, sec, play) {
    if (!ac()) return;
    const t = ctx.currentTime, under = scene && t < scene.end && scene.rank > rank;
    if (!under) hush();
    const dry = ctx.createGain(), wet = ctx.createGain(), me = { dry, wet, rank, end: t + sec };
    dry.gain.value = wet.gain.value = under ? 0.35 : 1;
    dry.connect(master); wet.connect(revIn);
    if (!under) scene = me;
    const run = (f, at) => { const keep = [out, outWet]; out = dry; outWet = wet; try { f(at); } finally { [out, outWet] = keep; } };
    const cue = (at, f) => setTimeout(() => { if (on && (under || scene === me)) run(f, Math.max(0, t + at - ctx.currentTime)); }, Math.max(0, at - 0.16) * 1000);
    run(() => play(cue), 0);
    setTimeout(() => { dry.disconnect(); wet.disconnect(); }, (sec + 6) * 1000);
  }
  const FA = 349.23, SIB = 466.16;                                     // 素材の調：trumpet1 はヘ長調、jajean1 は変ロ長調。合成の和音を、これに合わせる
  const chord = (r, m = [1, 1.25, 1.5]) => m.map((k) => r * k);

  // 抽選のボール・小さな刻み音：硬い一粒。毎回、高さが少し違う
  function pip(vol = 0.03, delay = 0) {
    if (!ac()) return;
    const t = ctx.currentTime + delay;
    burst(t, 'highpass', rnd(2200, 3200), vol, 0.014);
    ring(t, rnd(2300, 3600), vol * 0.5, 0.05);
  }

  /* ── 勝ちの階層：win（中）→ bigWin（大）→ megaJackpot（特大）。音量だけでなく、層と長さが違う ── */
  function win() {                                                      // ドン、ピロリロリン、ジャラッ
    stage(1, 1.3, (cue) => {
      const r = choose(ROOTS);
      kick(0, 0.5); hiss('bandpass', 1200, 7500, 0, 0.22, 0.09, { q: 1.2, atk: 0.14 });
      sparkle(r, 3, 0.02, 0.06, 0.75);
      if (!sample(pick(['item-get2', 'item-get1']), 0.42, { cents: 40, wet: 0.2 })) coins(4, 0.05, 0.08, 0.6);
      cue(0.2, (at) => { sparkle(r * 2, 2, at, 0.06, 0.75); coins(5, at - 0.05, 0.06, 0.65); });
      cue(0.32, (at) => { brass(chord(r / 2), at, 0.34, 0.5); fmBell(r * 4, 0.05, 1.1, at + 0.03, 0.45); });
    });
  }

  function bigWin() {                                                   // 一拍おいて、タタタ・ターン
    stage(2, 2.6, (cue) => {
      boom(0.9, 0.06); kick(0.06, 0.9);                                 // 直前に、60msの無音
      const real = sample('trumpet1', 0.52, { delay: 0.12, wet: 0.3 }), v = real ? 0.55 : 1;
      [0.12, 0.24, 0.36, 0.48].forEach((b, i) => cue(b, (at) => { brass(chord(i < 3 ? FA : SIB), at, i < 3 ? 0.12 : 0.2, v); kick(at, i < 3 ? 0.45 : 0.6); coins(2, at, 0.06, 0.75); if (i === 3) clap(at, 0.5); }));
      cue(0.7, (at) => { brass(chord(FA, [0.5, 1, 1.25, 1.5, 2]), at, 1.1, v); kick(at, 1); clap(at, 0.8); crash(at, 0.85); sample('money-drop2', 0.5, { delay: at + 0.05, cents: 60 }); });
      for (let i = 0; i < 4; i++) cue(0.76 + i * 0.13, (at) => { sparkle(FA * 2 * [1, 1.5, 2, 3][i], 2, at, 0.065, 0.8); alarm(FA * 4, FA * 5, 2, at, 0.065, 0.45); coins(3, at, 0.05, 0.9); });
    });
  }

  function megaJackpot() {                                              // ドーン → 金管と太鼓 → もう一度、ドーン → 歓声
    stage(3, 5, (cue) => {
      boom(1, 0.1); kick(0.1, 1); crash(0.1, 1);                        // 直前に、100msの無音
      osc('sine', 110, 34, 0.1, 0.9, 0.34, { atk: 0.003 });             // 腹にひびく、低い尾
      for (let i = 0; i < 5; i++) cue(0.3 + i * 0.14, (at) => alarm(SIB * 2, SIB * 3, 2, at, 0.07, 0.8));
      const beat = 0.18, song = [[SIB, 1], [SIB, 1], [SIB, 1], [SIB * 4 / 3, 2], [SIB * 4 / 3, 1], [SIB * 1.5, 2]];
      let b = 0.5;
      for (const [r, n] of song) { cue(b, (at) => { brass(chord(r), at, beat * n * 0.95, 0.85); brass([r / 2], at, beat * n, 1); kick(at, 0.7); if (n > 1) clap(at, 0.6); coins(2 * n, at, 0.07, 0.85); }); b += beat * n; }
      cue(b - 0.45, (at) => rise(at, 0.45, 0.8));                       // せり上がって
      cue(b, (at) => { brass(chord(SIB, [0.5, 1, 1.25, 1.5, 2]), at, 1.8, 1); kick(at, 1); clap(at, 1); crash(at, 1); osc('sine', 100, 34, at, 0.8, 0.3, { atk: 0.003 }); });
      cue(b + 0.01, (at) => { sample('jajean1', 0.6, { delay: at, wet: 0.3 }); sample('doon1', 0.5, { delay: at }); sample('money-drop2', 0.5, { delay: at + 0.1 }); sample('people-performance-cheer1', 0.5, { delay: at + 0.1 }); });
      for (let i = 0; i < 9; i++) cue(b + 0.08 + i * 0.15, (at) => { if (i < 7) sparkle(SIB * [1, 1.5, 2, 3, 4, 3, 4][i], 2, at, 0.07, 0.85 - i * 0.05); alarm(SIB * 2, SIB * 2.5, 2, at, 0.075, 0.5); coins(3, at, 0.05, 1 - i * 0.07); });
      cue(b + 0.6, (at) => { sample('money-drop1', 0.5, { delay: at, cents: 60 }); sample('clapping-hands1', 0.4, { delay: at + 0.2 }); });
    });
  }

  /* ── ガチャ：レア度は、素材・溜め・層で見せる ── */
  function gachaOne(rarity, delay) {
    if (rarity === 'N') { clink(0.28, rnd(1.1, 1.4), delay, true); }
    else if (rarity === 'R') { sample('kira2', 0.3, { delay, cents: 80, wet: 0.15 }) || fmBell(choose(ROOTS) * 2, 0.07, 0.8, delay, 0.3); }
    else if (rarity === 'SR') { sample('kira1', 0.42, { delay, cents: 40, wet: 0.2 }); fmBell(choose(ROOTS) * 2, 0.09, 1.2, delay + 0.04, 0.35); }
    else { sample('kira1', 0.5, { delay, wet: 0.3 }); fmBell(choose(ROOTS), 0.1, 1.6, delay, 0.45); }
  }

  function gachaReveal(rarities) {
    if (!ac()) return;
    rarities.forEach((r, i) => gachaOne(r, i * 0.07));
    const end = rarities.length * 0.07 + 0.15;
    const top = rarities.includes('UR') ? 'UR' : rarities.includes('SR') ? 'SR' : '';
    if (top === 'UR') {                                                  // 溜め：無音のあと、ファンファーレ
      boom(0.9, end + 0.1); kick(end + 0.1, 1); crash(end + 0.1, 0.9); rise(Math.max(0, end - 0.35), 0.4, 0.7);
      brass(chord(SIB, [0.5, 1, 1.25, 1.5, 2]), end + 0.12, 1.3, 0.7); coins(16, end + 0.3, 0.07, 0.8);
      sample('jajean1', 0.5, { delay: end + 0.12, wet: 0.3 });
      sparkle(SIB, 10, end + 0.2, 0.06, 0.9);
    } else if (top === 'SR') {
      sample(pick(['item-get1', 'item-get2']), 0.38, { delay: end, wet: 0.2 });
      kick(end, 0.7); crash(end, 0.45); sparkle(choose(ROOTS), 6, end + 0.04, 0.055, 0.7); coins(9, end + 0.05, 0.07, 0.65);
    }
  }

  /* ── ビンゴ ── */
  function tumble() {                                                    // 抽選機が回る、カラカラ
    if (!ac()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 18; i++) {
      const at = t + i * 0.045 * rnd(0.7, 1.3);
      burst(at, 'bandpass', rnd(900, 2600), 0.035 * rnd(0.5, 1), 0.02);
    }
    thud(0.15, rnd(1.4, 1.8), 0.02);
  }
  function mark() { if (!ac()) return; clink(0.4, rnd(1.15, 1.4), 0, true); fmBell(choose(ROOTS) * 2, 0.045, 0.3, 0.01, 0.1); }     // カードの数字に当たった
  function line() {                                                      // ラインがそろった：タン、ピロリン
    if (!ac()) return;
    kick(0, 0.55); clap(0, 0.35);
    sparkle(choose(ROOTS), 4, 0.01, 0.055, 0.8);
    if (!sample('item-get2', 0.36, { cents: 40, wet: 0.15 })) coins(3, 0.04, 0.08, 0.5);
    coins(5, 0.08, 0.06, 0.5);
  }
  function reach() {                                                     // リーチ：ドクン、ドクン、に、せり上がる警報
    if (!ac()) return;
    stage(1, 1, (cue) => {
      kick(0, 0.85); kick(0.15, 0.55);
      osc('sawtooth', 58, 87, 0, 0.95, 0.16, { lp: 260, lp2: 700, atk: 0.1 });
      for (let i = 0; i < 4; i++) { cue(0.04 + i * 0.12, (at) => alarm(1174.7, 1568, 2, at, 0.06, 0.8)); cue(0.52 + i * 0.11, (at) => alarm(1318.5, 1760, 2, at, 0.055, 0.95)); }
      cue(0.35, (at) => rise(at, 0.6, 0.55));
      cue(0.52, (at) => { kick(at, 0.95); kick(at + 0.15, 0.6); });
    });
  }
  function gold() {                                                      // 金色の合図：キュイーン、キラキラ
    if (!ac()) return;
    rise(0, 0.22, 0.8); kick(0.2, 0.7); crash(0.2, 0.35);
    if (!sample('kira1', 0.5, { delay: 0.16, wet: 0.3 })) fmBell(SIB * 2, 0.1, 1.0, 0.2, 0.35);
    sparkle(SIB * 2, 6, 0.2, 0.05, 0.75);
  }

  // 福引の、当たり鐘：カランカラン
  function handbell(sec = 1) {
    if (!ac()) return;
    for (let t = 0, i = 0; t < sec; t += 0.115 * jit(0.12), i++) fmBell((i % 2 ? 1760 : 1568) * jit(0.006), 0.085 * (1 - 0.4 * (t / sec)), 0.85, t, 0.35);
  }

  /* ── スロット：レバー・リールの回転・停止 ── */
  function lever() {                                                     // レバーを叩く：ガチャッ
    if (!ac()) return;
    const t = ctx.currentTime;
    thud(0.6, 1.1);
    clink(0.7, 0.7, 0.012, true);
    burst(t + 0.005, 'bandpass', 900, 0.14, 0.05);
    kick(0, 0.5); hiss('bandpass', 700, 3800, 0.03, 0.2, 0.09, { q: 1.4, atk: 0.12 });
  }
  let reelT = 0;
  function reelTick() { if (ac()) burst(ctx.currentTime, 'bandpass', rnd(1100, 1900), 0.065 * rnd(0.6, 1), 0.012); }
  function reelSpin(onOff) {                                             // 回転中のカタカタ（機械の刻み）
    clearInterval(reelT);
    reelT = 0;
    if (!onOff || !on) return;
    reelTick();
    reelT = setInterval(reelTick, 46);
  }
  function reelStop() {                                                  // リールが止まる：ガコン
    if (!ac()) return;
    const t = ctx.currentTime;
    thud(0.75, 0.95); kick(0, 0.45);
    burst(t, 'bandpass', 1500, 0.12, 0.035);
    clink(0.5, 0.8, 0.02, true);
  }
  function lamp(v = 1) {                                                 // 合図：ピキーン
    if (!ac()) return;
    fmBell(1318.5 * jit(0.004), 0.08 * v, 0.6, 0, 0.3); fmBell(1975.5 * jit(0.004), 0.07 * v, 0.75, 0.05, 0.35);
    hiss('highpass', 6000, 9000, 0, 0.16, 0.035 * v);
  }

  /* ── チンチロ：丼の中で、サイコロが、壁に当たって転がる ── */
  function dice(ms = 1400) {
    if (!ac()) return;
    const t = ctx.currentTime;
    let at = 0, gap = 0.05, k = 0;
    while (at < ms / 1000) {
      const fade = Math.max(0.15, 1 - at / (ms / 1000));
      const x = t + at;
      burst(x, 'bandpass', rnd(1700, 3300), 0.05 * fade * rnd(0.6, 1), 0.016);
      ring(x, rnd(2400, 4300), 0.03 * fade, 0.06);                        // 陶器の、短いカチッ
      if (k % 3 === 0) ring(x, 760 * rnd(0.98, 1.03), 0.014 * fade, 0.25);  // 丼が、かすかに鳴る
      if (k % 4 === 1) thud(0.18 * fade, rnd(1.2, 1.6), at);
      gap *= 1.09 * rnd(0.9, 1.1);
      at += gap;
      k++;
    }
  }
  // 物理計算の衝突1回分。v: 強さ（0〜1）
  function dieHit(v) {
    if (!ac()) return;
    const t = ctx.currentTime;
    burst(t, 'bandpass', rnd(1700, 3300), 0.012 + 0.05 * v, 0.016);
    ring(t, rnd(2400, 4300), 0.008 + 0.03 * v, 0.06);
    if (v > 0.4) ring(t, 760 * rnd(0.98, 1.03), 0.016 * v, 0.28);
  }
  /* ── 縁日の音 ── */
  function don(v = 0.7) { if (!ac()) return; kick(0, 0.75 * v); osc('sine', 118, 66, 0, 0.5, 0.4 * v, { atk: 0.002, wet: 0.12 }); osc('triangle', 236, 150, 0, 0.12, 0.13 * v); hiss('lowpass', 700, 260, 0, 0.07, 0.2 * v); }      // 太鼓の皮
  function ka(v = 0.7) { if (!ac()) return; osc('triangle', 1180, 860, 0, 0.05, 0.22 * v, { atk: 0.001 }); osc('sine', 2360, 1900, 0, 0.03, 0.09 * v, { atk: 0.001 }); hiss('bandpass', 2600, 1700, 0, 0.035, 0.24 * v, { q: 1.4 }); }      // 太鼓のふち
  function kane(v = 0.3) { if (!ac()) return; const f = rnd(2050, 2090); osc('square', f, f, 0, 0.07, 0.035 * v, { lp: 6000, atk: 0.001 }); osc('sine', f * 1.51, f * 1.51, 0, 0.16, 0.1 * v, { atk: 0.001 }); osc('sine', f * 2.73, f * 2.73, 0, 0.09, 0.06 * v, { atk: 0.001 }); }      // 手がね
  function fue(f, dur, v = 0.5) {                                        // しの笛。息の音と、ゆっくりしたゆれ
    if (!ac()) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), g2 = ctx.createGain();
    o.type = 'sine'; o2.type = 'triangle'; g2.gain.value = 0.3; o.frequency.setValueAtTime(f * 0.95, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045); o2.frequency.value = f * 2; l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(0.4, dur)); l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.15 * v, t + 0.03); g.gain.setValueAtTime(0.13 * v, t + Math.max(0.04, dur * 0.75)); g.gain.linearRampToValueAtTime(0.0001, t + dur); o.connect(g); o2.connect(g2).connect(g); g.connect(out); send(g, 0.25); for (const n of [o, o2, l]) { n.start(t); n.stop(t + dur + 0.03); } hiss('bandpass', f * 2, f * 2, 0, Math.min(0.12, dur), 0.035 * v, { q: 2 });
  }
  function plip(v = 0.7) { if (!ac()) return; osc('sine', 420, 980, 0, 0.09, 0.16 * v, { atk: 0.004 }); osc('sine', 620, 1500, 0.07, 0.07, 0.09 * v, { atk: 0.004 }); hiss('bandpass', 900, 2200, 0, 0.12, 0.08 * v, { q: 1.2 }); }      // 水に入る：ちゃぽ
  function rip(v = 0.8) { if (!ac()) return; for (let i = 0; i < 5; i++) hiss('bandpass', rnd(1400, 3200), rnd(900, 1800), i * 0.028, 0.045, 0.2 * v, { q: 1.6 }); osc('sine', 520, 210, 0.12, 0.2, 0.08 * v); }      // 紙がやぶれる
  function step() {                                                      // じゅうたんの上の、足音
    if (!ac()) return;
    burst(ctx.currentTime, 'lowpass', rnd(300, 460), 0.022, 0.05);
  }
  function wood(v = 0.5, pitch = 1) {                                     // 木を打つ：コン
    if (!ac()) return;
    const t = ctx.currentTime, f = 620 * pitch * rnd(0.97, 1.03);
    for (const [k, g0, d] of [[1, 0.16, 0.07], [2.42, 0.07, 0.035], [0.5, 0.1, 0.09]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * k * 1.12, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.02); g.gain.setValueAtTime(g0 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02); }
    burst(t, 'bandpass', 1500 * pitch, 0.1 * v, 0.014);
  }
  function chirp(freq) { tone(freq, 0.045, 'triangle', 0.03); tone(freq * 1.5, 0.025, 'sine', 0.014, 0.01); }      // ペンギンの、話し声
  function slash(v = 0.6) {                                               // 刀を振る：しゅっ
    if (!ac()) return;
    const t = ctx.currentTime;
    burst(t, 'bandpass', 2600, 0.2 * v, 0.05); burst(t + 0.02, 'highpass', 5200, 0.12 * v, 0.07); burst(t + 0.05, 'bandpass', 1500, 0.08 * v, 0.08);
  }
  function pettan(v = 0.6) {                                              // もちをつく：ぺたん
    if (!ac()) return;
    const t = ctx.currentTime;
    thud(v, 0.75); burst(t, 'lowpass', 900, 0.16 * v, 0.05); burst(t + 0.05, 'bandpass', rnd(1300, 1700), 0.06 * v, 0.06);
  }
  function hop() {                                                       // 跳んだ：布がこすれるような、短い風
    if (!ac()) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    burst(t, 'bandpass', rnd(700, 950), 0.05, 0.09);
    burst(t + 0.05, 'bandpass', rnd(1500, 1900), 0.025, 0.1);
    o.type = 'triangle'; o.frequency.setValueAtTime(210 * rnd(0.95, 1.05), t); o.frequency.exponentialRampToValueAtTime(430, t + 0.12);
    g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.16);
  }
  function splash() {                                                    // 氷の穴に落ちた：ぽちゃん
    if (!ac()) return;
    const t = ctx.currentTime;
    burst(t, 'lowpass', 900, 0.09, 0.07);
    burst(t + 0.05, 'bandpass', 2400, 0.03, 0.14);
    ring(t + 0.09, rnd(520, 640), 0.05, 0.12);
    ring(t + 0.15, rnd(820, 980), 0.03, 0.09);
  }
  function diceSettle() {                                                // 止まる直前の、細かい数回
    if (!ac()) return;
    const t = ctx.currentTime;
    [0, 0.07, 0.11].forEach((o) => { burst(t + o, 'bandpass', rnd(2000, 3000), 0.04, 0.014); ring(t + o, rnd(2600, 4000), 0.02, 0.05); });
    ring(t + 0.02, 780, 0.02, 0.35);
  }

  /* ── 競馬：ファンファーレ → 約2秒の静寂 → ゲート開放 → 蹄の音 → 歓声 ── */
  function fanfare() {                                                   // 太鼓を敷いた、ラッパ
    if (!ac()) return;
    const real = sample('trumpet1', 0.58, { wet: 0.35 });
    [0, 0.12, 0.24, 0.36].forEach((at, i) => { kick(at, 0.4 + 0.12 * i); brass(chord(FA), at, 0.11, real ? 0.4 : 0.9); });
    brass(chord(FA, [0.5, 1, 1.25, 1.5]), 0.58, 0.95, real ? 0.45 : 1); kick(0.58, 0.95); crash(0.58, 0.6);
  }
  function gate() {                                                      // ゲートが開く：金属の一撃と、ばね
    if (!ac()) return;
    thud(0.9, 0.55);
    clink(0.9, 0.7, 0.01, true);
    thud(0.5, 0.8, 0.02);
    burst(ctx.currentTime + 0.03, 'bandpass', 1800, 0.06, 0.12);
  }
  let hoofT = 0;
  function hoofStep() {                                                  // 1歩の周期：ダッ・ダッ・ダッ・ダン
    if (!ac()) return;
    const t = ctx.currentTime;
    [0, 0.085, 0.17, 0.3].forEach((o, k) => {
      const at = t + o + rnd(0, 0.012), vol = (k === 3 ? 0.07 : 0.05) * rnd(0.7, 1);
      burst(at, 'lowpass', rnd(420, 700), vol, 0.03);
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.setValueAtTime(110 * rnd(0.9, 1.1), at);
      osc.frequency.exponentialRampToValueAtTime(55, at + 0.035);
      g.gain.setValueAtTime(vol * 0.8, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
      osc.connect(g).connect(out);
      osc.start(at); osc.stop(at + 0.06);
    });
  }
  function hoof(onOff) {
    clearInterval(hoofT);
    hoofT = 0;
    if (!onOff || !on) return;
    hoofStep();
    hoofT = setInterval(hoofStep, 420);
  }
  /* ── 大勝ち・大負けの演出 ── */
  function drumroll(sec = 0.85) {                                        // 直前の、太鼓の連打。だんだん強く
    if (!ac()) return;
    hush(0.2); rise(sec * 0.25, sec * 0.75, 0.7);
    for (let t = 0, i = 0; t < sec; i++) { const k = t / sec, v = 0.09 + 0.17 * k; burst(ctx.currentTime + t, 'lowpass', 520 + 500 * k, v, 0.07); ring(ctx.currentTime + t, (i % 2 ? 96 : 104) * (1 + k * 0.25), v * 0.8, 0.08); t += 0.085 - 0.04 * k; }
  }
  function slam(v = 1, pitch = 1) {                                      // 大きな字が、落ちてくる：ドン
    if (!ac()) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150 * pitch, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.3); g.gain.setValueAtTime(0.32 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(out); send(g, 0.25); o.start(t); o.stop(t + 0.45); burst(t, 'lowpass', 900 * pitch, 0.2 * v, 0.09); sample('doon1', 0.62 * v, { rate: pitch, cents: 20 }); kick(0, 0.8 * v); hiss('highpass', 4200, 2600, 0, 0.5, 0.09 * v, { wet: 0.2 });
  }
  function wind(sec = 2.4) {                                             // からっ風：ひゅうう
    if (!ac()) return;
    hush(0.3);
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(); s.loop = true; f.type = 'bandpass'; f.Q.value = 7;
    f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(980, t + sec * 0.35); f.frequency.linearRampToValueAtTime(520, t + sec * 0.6); f.frequency.linearRampToValueAtTime(820, t + sec * 0.78); f.frequency.linearRampToValueAtTime(300, t + sec);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2, t + sec * 0.35); g.gain.linearRampToValueAtTime(0.1, t + sec * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + sec); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + sec + 0.05);
  }
  function rin() {                                                       // おりん：ちーん
    if (!ac()) return;
    const t = ctx.currentTime + 0.05; [[1046, 0.11, 2.6], [1052, 0.06, 2.4], [2890, 0.035, 1.1], [5480, 0.014, 0.5]].forEach(([f, v, d]) => ring(t, f, v, d));
  }
  function tohoho() { [[311, 0], [293, 0.26], [277, 0.52], [247, 0.8]].forEach(([f, d], i) => { tone(f, i === 3 ? 0.62 : 0.2, 'triangle', 0.075, d); tone(f * 0.5, i === 3 ? 0.62 : 0.2, 'sine', 0.06, d); }); }   // とほほ

  function crowd(v = 0.42) { sample('people-performance-cheer1', v, { cents: 60, wet: 0.2 }); }

  let eng = null;
  return {
    get on() { return on; },
    toggle() { on = !on; store.set('coinpark.sound', on); if (!on && eng) eng.stop(); if (master) master.gain.setTargetAtTime(on ? LEVELS[lvl] : 0, ctx.currentTime, 0.02); if (!on) this.ambient(0, 0, 0); return on; },
    clink,
    thud,
    // 板が行き止まりで止まる「ゴトッ」
    clunk(v = 0.5) {
      if (!ac()) return;
      const t = ctx.currentTime, vol = 0.05 + 0.12 * v;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.2);
      burst(t, 'lowpass', 500, vol * 0.8, 0.07);
    },
    // 投入口：コインがスリットに入り、シュートを転がり落ちる「カラカラ…」（だんだん速くなる）
    slot() {
      if (!ac()) return;
      const t0 = ctx.currentTime;
      let t = t0 + 0.01, gap = 0.07;
      for (let i = 0; i < 7; i++) { burst(t, 'bandpass', 2300 + i * 170, 0.02 + i * 0.004, 0.012); t += gap; gap *= 0.85; }
      ring(t0, 1900, 0.02, 0.1);
    },
    // 払い出し口に落ちたコイン：トレーにぶつかって、転がる
    tray(value = 1) {
      if (!ac()) return;
      const big = Math.min(1, 0.45 + value * 0.05);
      clink(big, 0.8 + Math.random() * 0.2);
      clink(big * 0.7, 1 + Math.random() * 0.2, 0.045 + Math.random() * 0.03);
      if (Math.random() < 0.6) clink(big * 0.4, 1.15, 0.12 + Math.random() * 0.05);
      if (value >= 3) { ring(ctx.currentTime, 1760, 0.02, 0.25); ring(ctx.currentTime + 0.05, 2349, 0.018, 0.3); }
    },
    // OUT：サイドの溝に落ちて、からんと鳴る
    gutter() { thud(0.4, 1.1); },
    // 連続音：板のモーターと、山が押されるときの、コインの擦れる音。毎フレーム呼ぶ（止まれば自然に消える）
    ambient(motor, scrape, speed) {
      if (!Number.isFinite(motor + scrape + speed)) return;                  // 数値が不正（NaN など）な呼び出しで、音の部品が、例外を出さないように
      if (!on) { if (amb) { amb.mg.gain.value = 0; amb.sg.gain.value = 0; } return; }
      if (!amb && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      if (!ac()) return;
      if (!amb) {
        const mo = ctx.createOscillator();
        mo.type = 'triangle';
        mo.frequency.value = 70;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 420;
        const mg = ctx.createGain();
        mg.gain.value = 0;
        mo.connect(lp).connect(mg).connect(master);
        mo.start();
        const sc = ctx.createBufferSource();
        sc.buffer = noise(); sc.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 0.8;
        const sg = ctx.createGain();
        sg.gain.value = 0;
        sc.connect(bp).connect(sg).connect(master);
        sc.start();
        amb = { mo, mg, bp, sg };
        setInterval(() => {                                  // 画面を離れた・タブが隠れた、など：更新が止まったら消す
          if (amb && performance.now() - ambStamp > 400) { amb.mg.gain.value = 0; amb.sg.gain.value = 0; }
        }, 250);
      }
      ambStamp = performance.now();
      const t = ctx.currentTime;
      amb.mg.gain.setTargetAtTime(0.03 * motor, t, 0.08);
      amb.mo.frequency.setTargetAtTime(62 + speed * 0.35, t, 0.08);
      amb.sg.gain.setTargetAtTime(0.07 * scrape, t, 0.06);
      amb.bp.frequency.setTargetAtTime(900 + scrape * 1400, t, 0.1);
    },
    // 車：回転数で高さの変わるエンジンと、風・タイヤ・砂利の音。毎フレーム呼ぶ（null か、呼ばれなくなったら、消える）
    motor(m) {
      if (!m || !on) { if (eng) eng.stop(); return; }
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; if (!ac()) return;
      if (!eng) {
        const mk = (type, k) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = k; o.connect(g); o.start(); return [o, g]; }, G = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
        const bus = G(), sh = ctx.createWaveShaper(), lp = F('lowpass', 900, 1.1), eg = G(), os = [mk('sawtooth', 0.5), mk('sawtooth', 0.34), mk('square', 0.2), mk('triangle', 0.6)], wob = ctx.createOscillator(), wg = G(5); wob.frequency.value = 23; wob.connect(wg); wob.start(); for (const [o, g] of os) { wg.connect(o.detune); g.connect(sh); } sh.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh(((i - 256) / 256) * 2.6)); sh.connect(lp).connect(eg).connect(bus);
        const n = (type, f, q) => { const s = ctx.createBufferSource(), b = F(type, f, q), g = G(); s.buffer = noise(); s.loop = true; s.connect(b).connect(g).connect(bus); s.start(0, Math.random() * 0.8); return [b, g]; }, wd = n('bandpass', 700, 0.5), sk = n('bandpass', 1500, 9), ru = n('lowpass', 260, 0.8), bo = n('bandpass', 1800, 1.4), dl = ctx.createDelay(0.4), dg = G(); dl.delayTime.value = 0.085; eg.connect(dl); dl.connect(dg).connect(dl); dg.connect(bus); bus.connect(master);
        eng = { at: 0, os, lp, eg, bus, wd, sk, ru, bo, dg, stop() { if (bus.gain.value > 0.001) bus.gain.setTargetAtTime(0, ctx.currentTime, 0.12); } }; setInterval(() => { if (performance.now() - eng.at > 350) eng.stop(); }, 250);
      }
      eng.at = performance.now(); const t = ctx.currentTime, set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k), f = 26 + m.rpm * 21; [1, 2.01, 3, 0.5].forEach((k, i) => set(eng.os[i][0].frequency, f * k, 0.03));
      set(eng.bus.gain, m.vol, 0.1); set(eng.lp.frequency, 260 + m.rpm * (m.load > 0.5 ? 330 : 150) + m.boost * 1300); set(eng.eg.gain, 0.055 + m.rpm * 0.0075 * m.load + m.boost * 0.03); set(eng.wd[1].gain, m.wind * m.wind * 0.17 + m.near * 0.16); set(eng.wd[0].frequency, 380 + m.wind * 900 + m.near * 700); set(eng.sk[1].gain, m.skid * 0.2, 0.06); set(eng.sk[0].frequency, 1250 + m.skid * 420 + Math.sin(t * 31) * 90, 0.02); set(eng.ru[1].gain, m.rough * 0.42); set(eng.bo[1].gain, m.boost * 0.14, 0.09); set(eng.dg.gain, m.tunnel * 0.46, 0.08);
    },
    // 昔のゲーム機の、矩形波の音。k: 'square' | 'triangle' | 'sawtooth' | 'noise'
    chip(k, f0, f1, dur = 0.1, vol = 0.05, at = 0) { if (!ac()) return; if (k === 'noise') hiss('bandpass', f0, f1, at, dur, vol * 2.2, { q: 0.6 }); else osc(k, f0, f1, at, dur, vol, { lp: 5200, atk: 0.002 }); },
    shift() { if (!ac()) return; burst(ctx.currentTime, 'bandpass', 900, 0.12, 0.05); hiss('bandpass', 2600, 700, 0.02, 0.16, 0.07, { q: 1.2 }); },
    beep(go) { if (!ac()) return; const f = go ? 1320 : 660; osc('square', f, f, 0, go ? 0.75 : 0.2, 0.07, { lp: 3600 }); osc('sine', f, f, 0, go ? 0.8 : 0.24, 0.16); if (go) crash(0, 0.4); },
    boost() { if (!ac()) return; hiss('bandpass', 400, 5200, 0, 0.7, 0.3, { q: 1.1, atk: 0.12, wet: 0.2 }); osc('sawtooth', 120, 620, 0, 0.55, 0.1, { lp: 2400, atk: 0.1 }); kick(0, 0.9); },
    shutter() { if (!ac()) return; hush(0.25); burst(ctx.currentTime, 'highpass', 2600, 0.34, 0.03); burst(ctx.currentTime + 0.09, 'bandpass', 1500, 0.3, 0.05); hiss('highpass', 7000, 9000, 0.12, 0.9, 0.035); },
    coin() { if (!ac()) return; if (!sample(pick(['money-drop1', 'money-drop2', 'money1']), 0.55, { cents: 120 })) clink(0.6, rnd(1.1, 1.3), 0, true); coins(3, 0.02, 0.05, 0.45); },
    flip(land = true) {                                       // 投げる：ピン → 回転のうなり → 着地のコロコロ（3Dの台では、着地は映像に合わせて別に鳴らす）
      if (!ac()) return;
      clink(0.55, 1.5, 0, true);
      const t = ctx.currentTime + 0.1;
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
      o.frequency.value = 2900;
      lfo.frequency.value = 15;
      lg.gain.value = 140;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.012, t + 0.15);
      g.gain.linearRampToValueAtTime(0.0001, t + 1.05);
      lfo.connect(lg).connect(o.frequency);
      o.connect(g).connect(out);
      o.start(t); lfo.start(t); o.stop(t + 1.1); lfo.stop(t + 1.1);
      if (!land) return;
      thud(0.45, 1.2, 1.25);
      coins(4, 1.28, 0.06, 0.4);
    },
    win,
    bigWin,
    megaJackpot, don, ka, kane, fue, plip, rip,
    jackpot: bigWin,
    lose() {                                                  // 外れ：短く、中立（祝わない）
      if (!ac()) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(200 * jit(0.02), t);
      o.frequency.exponentialRampToValueAtTime(140, t + 0.18);
      lp.type = 'lowpass'; lp.frequency.value = 600;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(lp).connect(g).connect(out);
      o.start(t); o.stop(t + 0.25);
      thud(0.2, 0.9);
    },
    bomb() {                                                  // 爆弾：低い一撃と、ノイズの広がり
      if (!ac()) return;
      const t = ctx.currentTime;
      thud(1, 0.6); kick(0, 1); osc('sine', 120, 32, 0, 0.8, 0.32, { atk: 0.002 }); sample('doon1', 0.45, { cents: 60 });
      burst(t, 'lowpass', 1400, 0.34, 0.5);
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
      lp.type = 'lowpass'; lp.frequency.value = 420;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(lp).connect(g).connect(out);
      o.start(t); o.stop(t + 0.5);
    },
    drop() { clink(0.2, 1.3, 0, true); },
    tick() { pip(0.045); },
    levelUp() {
      stage(1, 2, (cue) => {
        const v = sample('levelup1', 0.5, { wet: 0.25 }) ? 0.35 : 0.8;
        kick(0, 0.6); brass(chord(FA), 0, 0.16, v);
        cue(0.2, (at) => brass(chord(FA * 1.5), at, 0.16, v));
        cue(0.4, (at) => { brass(chord(FA, [1, 1.25, 1.5, 2]), at, 0.8, v * 1.1); kick(at, 0.9); crash(at, 0.5); });
        for (let i = 0; i < 4; i++) cue(0.44 + i * 0.11, (at) => sparkle(FA * 2 * [1, 1.5, 2, 3][i], 2, at, 0.055, 0.7));
      });
    },
    combo(n) {                                                // 半音ずつ上がる。続くほど、にぎやかに
      if (!ac()) return;
      const k = Math.min(n, 12), f = 523.25 * Math.pow(2, k / 12);
      fmBell(f, 0.075, 0.34, 0, 0.1); fmBell(f * 1.5, 0.05, 0.36, 0.05, 0.15);
      if (k >= 3) kick(0, 0.2 + k * 0.03);
      if (k >= 5) fmBell(f * 2, 0.05, 0.42, 0.1, 0.25);
      if (k >= 8) { fmBell(f * 3, 0.045, 0.5, 0.15, 0.3); crash(0, 0.2); }
    },
    power() {                                                 // せり上がって、ドン
      if (!ac()) return;
      rise(0, 0.3, 1); kick(0.28, 0.9); crash(0.28, 0.5);
      brass(chord(SIB), 0.28, 0.4, 0.8); sparkle(SIB * 2, 5, 0.3, 0.05, 0.7);
    },
    feverTick(i) { fmBell([587.33, 659.25, 783.99, 880][i % 4], 0.06, 0.26, 0, 0.1); },
    wheelTick() { pip(0.05); },
    gachaReveal,
    tumble, mark, line, reach, gold,
    ball() { pip(0.05); },
    fanfare, gate, hoof, crowd,
    handbell, lever, reelSpin, reelStop, lamp, dice, dieHit, diceSettle, splash, hop, wood, slash, chirp, pettan, step, drumroll, slam, wind, rin, tohoho,
    get level() { return lvl; },
    setLevel(n) {
      lvl = Math.min(2, Math.max(0, Math.floor(n)));
      store.set('coinpark.sfxlevel', lvl);
      if (master && on) master.gain.setTargetAtTime(LEVELS[lvl], ctx.currentTime, 0.05);
    },
  };
})();

/* ───── 振動（対応端末のみ） ───── */
const Haptics = (() => {
  let on = store.get('coinpark.vibrate', true);
  const supported = typeof navigator.vibrate === 'function';
  return {
    supported,
    get on() { return on; },
    toggle() { on = !on; store.set('coinpark.vibrate', on); return on; },
    buzz(pattern) {
      if (!on || !supported) return;
      // ユーザーが一度も操作していないうちは、ブラウザが振動を拒否して警告を出すので呼ばない
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      try { navigator.vibrate(pattern); } catch { /* ignore */ }
    },
  };
})();

/* ───── 画面下のお知らせ ───── */
const Toast = {
  show(text, ms = 2800) {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), ms);
  },
};

/* ───── コイン残高（全ゲーム共通・localStorage に保存） ───── */
const Wallet = (() => {
  const KEY = 'coinpark.coins';
  const START = 100;
  const el = $('#coinCount');
  const rescue = $('#rescue');
  const subs = [];

  const MAX_COINS = 999999999;                              // 保存データが書き換えられても、表示が壊れない上限
  const clampCoins = (n) => (Number.isNaN(n) ? 0 : Math.min(MAX_COINS, Math.max(0, Math.floor(n))));
  let real = clampCoins(Number(store.get(KEY, START)));  // 通常の持ち金（チャレンジ中は、さわらない）
  const chal = chalState;                                  // チャレンジ中なら、{ start, coins, t0 }
  let ending = false;
  let coins = chal ? clampCoins(chal.coins) : real;
  let shown = coins;
  if (chal) document.body.classList.add('chal');
  let raf = 0;

  const render = () => { el.textContent = Math.round(shown).toLocaleString('ja-JP'); el.parentNode.classList.toggle('rich', shown >= 100000); el.parentNode.classList.toggle('digits5', shown >= 10000); };

  function tween() {
    cancelAnimationFrame(raf);
    const from = shown, to = coins, t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 450);
      shown = from + (to - from) * (1 - Math.pow(1 - p, 3));
      render();
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function set(n, tag = '') {
    if (ending) return;
    const prev = coins;
    const next = clampCoins(n);
    if (chal && tag === 'gift') {                         // ボーナスは、通常の持ち金に入る（チャレンジの記録には入れない）
      if (next > prev) { real = clampCoins(real + next - prev); store.set(KEY, real); }
      return;
    }
    coins = next;
    if (chal) { chal.coins = coins; store.set(CHAL_KEY, chal); } else store.set(KEY, coins);
    rescue.hidden = chal ? true : coins > 0;
    tween();
    const diff = coins - prev;                              // 途中で実績のコインが入っても、この1回ぶんの増減を伝える
    subs.forEach((f) => f(coins, diff, tag));       // tag: 'gift' = ゲームの外から入ったコイン（収支の集計に入れない）
  }

  rescue.addEventListener('click', () => { if (chal) return; set(coins + 50, 'gift'); Sfx.win(); });
  render();
  rescue.hidden = chal ? true : coins > 0;

  return {
    get: () => coins,
    add: (n, tag = '') => set(coins + n, tag),
    spend(n, tag = '') {
      if (coins < n) return false;
      set(coins - n, tag);
      return true;
    },
    onChange: (f) => subs.push(f),
    /* チャレンジ：決まった持ち金から始めて、どこまで増やせるかを競う */
    get challenge() { return chal && !ending ? { start: chal.start, t0: chal.t0 } : null; },
    beginChallenge(start) {                                // 台の状態を新しくするため、ページを読み込み直す
      if (chal || ending) return false;
      try {
        for (const k of SANDBOX) localStorage.removeItem(SANDBOX_PREFIX + k.slice('coinpark.'.length));
        localStorage.setItem(CHAL_KEY, JSON.stringify({ start, coins: start, t0: Date.now() }));
      } catch { return false; }
      location.reload();
      return true;
    },
    finishChallenge() {                                    // 結果を返す。そのあと、ページを読み込み直して通常に戻る
      if (!chal || ending) return null;
      ending = true;
      const r = { start: chal.start, final: coins, ms: Math.max(0, Date.now() - chal.t0) };
      try { localStorage.removeItem(CHAL_KEY); } catch { /* 消せなくても、次の読み込みで続きから */ }
      return r;
    },
  };
})();

/* ───── 共通ヘルパー ───── */
function setupCanvas(cv, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = w * dpr;
  cv.height = h * dpr;
  cv.style.aspectRatio = `${w} / ${h}`;
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  return c;
}

// v: 1 = 金貨, 3 = 銀貨, 10 = 赤い大コイン
function drawCoin(ctx, x, y, r, v = 1, scale = 1, alpha = 1) {
  const pal = v >= 10 ? ['#ffd3d8', '#ff5a6e', '#a8203a', '#5e0f22']
            : v >= 3  ? ['#ffffff', '#c9d6e6', '#7d8ea6', '#3d4a5e']
                      : ['#fff1b0', '#f5c242', '#b9811c', '#6b4608'];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(1.5, 4, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal[2];
  ctx.beginPath();
  ctx.arc(0, 2.4, r, 0, Math.PI * 2);
  ctx.fill();

  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, pal[0]);
  g.addColorStop(0.55, pal[1]);
  g.addColorStop(1, pal[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pal[2];
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = pal[3];
  ctx.font = `800 ${Math.round(r * 0.9)}px ${Type.pop}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(v), 0, 1);
  ctx.restore();
}

// ペンギン。氷山クルーンの中央・ランプ・3D、ペンギンダービーの走者で、同じ形を使う。h は全体の高さ。
function drawPenguin(ctx, x, y, h, o = {}) {
  const u = h / 11;
  ctx.save();
  ctx.translate(x, y);
  if (o.rot) ctx.rotate(o.rot);
  if (o.flip) ctx.scale(-1, 1);
  const ell = (cx, cy, rx, ry, fill, rot = 0) => {
    ctx.beginPath();
    ctx.ellipse(cx * u, cy * u, rx * u, ry * u, rot, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ell(-1.7, 5.2, 1.5, .6, '#e8892a');                 // あし
  ell(1.7, 5.2, 1.5, .6, '#e8892a');
  ell(-3.7, 1, .9, 2.6, '#18233d', .35);              // ひれ
  ell(3.7, 1, .9, 2.6, '#18233d', -.35);
  ell(0, .4, 3.7, 4.9, '#24365c');                    // からだ
  ctx.lineWidth = Math.max(1, u * .28);
  ctx.strokeStyle = 'rgba(214,232,255,.55)';
  ctx.stroke();
  ell(0, 1.5, 2.3, 3.4, '#f1ead8');                   // おなか
  if (o.scarf) {                                       // マフラー（走者の見分け）
    ctx.fillStyle = o.scarf;
    ctx.fillRect(-3.2 * u, -.9 * u, 6.4 * u, 1.3 * u);
  }
  ell(-1.2, -2.5, .85, .85, '#fff');                  // め
  ell(1.2, -2.5, .85, .85, '#fff');
  ell(-1.1, -2.4, .4, .4, '#111');
  ell(1.3, -2.4, .4, .4, '#111');
  ctx.beginPath();                                     // くちばし
  ctx.moveTo(-1 * u, -1.4 * u); ctx.lineTo(1 * u, -1.4 * u); ctx.lineTo(0, -.2 * u);
  ctx.closePath();
  ctx.fillStyle = '#f0a02a';
  ctx.fill();
  ctx.restore();
}

function drawBomb(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 2, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1b1b1f';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#6a6a74';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-r * .35, 2 - r * .35, r * .22, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.fill();
  ctx.beginPath();                                     // 導火線
  ctx.moveTo(r * .3, 2 - r * .9);
  ctx.quadraticCurveTo(r * .9, 2 - r * 1.5, r * .6, 2 - r * 1.9);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#b79a62';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * .6, 2 - r * 1.9, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = '#ff6a2c';
  ctx.fill();
  ctx.restore();
}

const Games = {};
const registerGame = (name, impl) => { Games[name] = impl; };
