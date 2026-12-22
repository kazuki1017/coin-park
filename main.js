'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const store = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ }
  },
};

/* ───── サウンド（WebAudio、外部ファイルなし） ───── */
const Sfx = (() => {
  let ctx = null;
  let on = store.get('coinpark.sound', true);

  function tone(freq, dur, type = 'sine', vol = 0.07, delay = 0) {
    if (!on) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* audio not available */ }
  }

  /* ── 実物の質感：ノイズと、整数倍でない倍音で、金属・床・モーターの音を作る ── */
  let master = null, noiseBuf = null, voices = 0, amb = null, ambStamp = 0;

  function ac() {
    if (!on) return null;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      if (!master) {
        master = ctx.createGain();
        master.gain.value = 0.7;
        const comp = ctx.createDynamicsCompressor();
        const lim = ctx.createWaveShaper();                  // やわらかい上限（tanh）：どれだけ重なっても 0.8 を超えない
        lim.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(((i - 1024) / 1024) * 2) * 0.8);
        master.connect(comp).connect(lim).connect(ctx.destination);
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
    s.connect(f).connect(g).connect(master);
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
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // 金属のコイン同士が当たる音。v: 強さ 0〜1、pitch: 音の高さの倍率
  function clink(v = 0.6, pitch = 1, delay = 0) {
    if (!ac() || voices > 18) return;
    voices++;
    setTimeout(() => { voices--; }, 220);
    const t = ctx.currentTime + delay, vol = 0.025 + 0.11 * v;
    burst(t, 'highpass', 3400 * pitch, vol, 0.022);
    const j = () => 0.94 + Math.random() * 0.12;
    ring(t, 2620 * pitch * j(), vol * 0.55, 0.06 + 0.1 * v);
    ring(t, 3970 * pitch * j(), vol * 0.4, 0.04 + 0.07 * v);
    ring(t, 6230 * pitch * j(), vol * 0.22, 0.03 + 0.04 * v);
  }

  // コインが台やトレーに落ちる、鈍い音
  function thud(v = 0.5, pitch = 1) {
    if (!ac() || voices > 18) return;
    voices++;
    setTimeout(() => { voices--; }, 220);
    const t = ctx.currentTime, vol = 0.04 + 0.14 * v;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(190 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(70 * pitch, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.13);
    burst(t, 'lowpass', 1500, vol * 0.7, 0.05);
    clink(v * 0.45, pitch * 0.82, 0.01);
  }

  return {
    get on() { return on; },
    toggle() { on = !on; store.set('coinpark.sound', on); if (!on) this.ambient(0, 0, 0); return on; },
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
      o.connect(g).connect(master);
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
    coin() { tone(988, 0.08, 'square', 0.04); tone(1319, 0.16, 'square', 0.04, 0.07); },
    flip() { [300, 420, 560, 740].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, i * 0.12)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.09, i * 0.09)); },
    lose() { tone(196, 0.3, 'sawtooth', 0.05); tone(147, 0.4, 'sawtooth', 0.05, 0.15); },
    bomb() { tone(110, 0.35, 'sawtooth', 0.09); tone(70, 0.45, 'square', 0.07, 0.05); },
    drop() { tone(660, 0.06, 'sine', 0.06); },
    tick() { tone(880, 0.05, 'square', 0.04); },
    jackpot() {
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.28, 'triangle', 0.09, i * 0.1));
      [1047, 1319, 1568].forEach((f) => tone(f, 0.8, 'sine', 0.05, 0.65));
    },
    levelUp() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.16, 'square', 0.05, i * 0.08)); },
    combo(n) { tone(440 + Math.min(n, 12) * 60, 0.07, 'square', 0.04); },
    power() { tone(330, 0.08, 'sawtooth', 0.05); tone(660, 0.14, 'sawtooth', 0.05, 0.07); },
    feverTick(i) { tone([660, 784, 880, 988][i % 4], 0.09, 'triangle', 0.05); },
    wheelTick() { tone(1200, 0.025, 'square', 0.03); },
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
  let coins = clampCoins(Number(store.get(KEY, START)));
  let shown = coins;
  let raf = 0;

  const render = () => { el.textContent = Math.round(shown).toLocaleString('ja-JP'); };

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
    const prev = coins;
    coins = clampCoins(n);
    store.set(KEY, coins);
    rescue.hidden = coins > 0;
    tween();
    subs.forEach((f) => f(coins, coins - prev, tag));       // tag: 'gift' = ゲームの外から入ったコイン（収支の集計に入れない）
  }

  rescue.addEventListener('click', () => { set(coins + 50, 'gift'); Sfx.win(); });
  render();
  rescue.hidden = coins > 0;

  return {
    get: () => coins,
    add: (n, tag = '') => set(coins + n, tag),
    spend(n, tag = '') {
      if (coins < n) return false;
      set(coins - n, tag);
      return true;
    },
    onChange: (f) => subs.push(f),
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
  ctx.font = `800 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(v), 0, 1);
  ctx.restore();
}

const Games = {};
const registerGame = (name, impl) => { Games[name] = impl; };
