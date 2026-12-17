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

  return {
    get on() { return on; },
    toggle() { on = !on; store.set('coinpark.sound', on); return on; },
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

  let coins = Math.max(0, Math.floor(Number(store.get(KEY, START)) || 0));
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

  function set(n) {
    coins = Math.max(0, Math.floor(n));
    store.set(KEY, coins);
    rescue.hidden = coins > 0;
    tween();
    subs.forEach((f) => f(coins));
  }

  rescue.addEventListener('click', () => { set(coins + 50); Sfx.win(); });
  render();
  rescue.hidden = coins > 0;

  return {
    get: () => coins,
    add: (n) => set(coins + n),
    spend(n) {
      if (coins < n) return false;
      set(coins - n);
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
