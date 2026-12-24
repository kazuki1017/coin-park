'use strict';

/*
 * 大勝ちと大負けの、特別演出。どの台も、精算のときに Drama.settle(台, 賭けた枚数, 戻った枚数) を呼ぶ。
 *   大勝ち（10倍以上、持ち金が倍、3万枚以上）／ 超大勝ち（50倍以上、20万枚以上）
 *   大負け（持ち金の4割を一度に失う、負けつづけて半分になる）／ すっからかん（10枚も残らない）
 * 流れ：台の結果を見せる → 暗くなって、太鼓 → 字が1つずつ落ちる → 枚数。押すと、とばせる。
 *   Drama.after(fn): 演出の間は待って、終わってから呼ぶ（オート用）
 */
const Drama = (() => {
  const TAU = Math.PI * 2, REST = 40000, INK = '#21120c', num = (n) => Math.round(n).toLocaleString('ja-JP');
  const LINES = {
    win: ['やったぁ！', 'すごい、すごい！', 'きょうは、ごちそうだね！'],
    lose: ['しょんぼり……', 'ひとやすみ、する？', 'つぎは、ゆっくりいこ？'],
    bust: ['おさいふ、からっぽ……', 'にぼしも、かえないね……'],
  };
  let run = null, last = null, on = false, S = null, queue = [], sheet = null, lineAt = 0;

  /* ───── どれを出すか ───── */
  function judge(bet, total, after) {
    const net = total - bet, before = after - net;
    if (net > 0) {
      if (run && (run.sum -= net) <= 0) run = null;
      const m = bet > 0 ? total / bet : 0;
      if ((m >= 50 && net >= 500) || net >= 200000) return { kind: 'win', lv: 2, net, m };
      if (net >= 100 && (m >= 10 || net >= before) || net >= 30000) return { kind: 'win', lv: 1, net, m };
      return null;
    }
    if (net === 0) return null;
    if (!run) run = { from: before, sum: 0 };
    run.sum -= net; const all = run.sum;
    if (after < 10 && all >= 50) return { kind: 'bust', lv: 2, net: -all, left: after, long: all > -net };
    if ((-net >= 300 && -net >= before * 0.4) || -net >= 30000) return { kind: 'lose', lv: 1, net };
    if ((all >= 500 && all >= run.from * 0.5) || all >= 100000) return { kind: 'lose', lv: 1, net: -all, long: all > -net };
    return null;
  }
  function settle(game, bet, total) {
    if (!baking) setTimeout(bake, 500);                      // 最初の精算のあとに、ペンギンの絵を用意しておく（遊んでいる間は、しない）
    const r = judge(bet, total, Wallet.get()); if (!r || on || document.hidden || (window.App && App.current !== game)) return;   // 台を離れたあとの精算では、出さない
    if (r.kind !== 'win') run = null;                       // 一度見せたら、数えなおす
    if (r.kind !== 'bust' && last && last.kind === r.kind && performance.now() - last.at < REST && r.lv <= last.lv && Math.abs(r.net) < Math.abs(last.net) * 2) return;
    play(game, r);
  }

  /* ───── 絵の材料 ───── */
  const seeded = (n) => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
  const make = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  function grit(x, w, h, n, a, r) { for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(30,14,6,${r() * a})` : `rgba(255,240,210,${r() * a})`; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 1.6); } }
  // 切り紙の、放射の帯
  const wheel = (c1, c2, c3) => make(1000, 1000, (x) => {
    const r = seeded(7); x.fillStyle = c1; x.fillRect(0, 0, 1000, 1000);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, d = 0.1 + r() * 0.03; x.fillStyle = i % 2 ? c2 : c3; x.beginPath(); x.moveTo(500, 500); for (let k = 0; k <= 6; k++) { const q = 760 + r() * 10, b = a - d + (k / 6) * d * 2; x.lineTo(500 + Math.cos(b) * q, 500 + Math.sin(b) * q); } x.closePath(); x.fill(); }
    grit(x, 1000, 1000, 9000, 0.12, r);
  });
  // 1文字。太いふちと、ずらした影。紙のざらつき
  const glyph = (s, fill, edge, side) => make(320, 320, (x) => {
    const r = seeded(s.codePointAt(0)); x.font = `900 220px ${Type.sign}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.strokeStyle = x.fillStyle = side; x.lineWidth = 34; x.strokeText(s, 170, 176); x.strokeStyle = edge; x.strokeText(s, 158, 160); x.fillStyle = fill; x.fillText(s, 158, 160);
    x.globalCompositeOperation = 'source-atop'; grit(x, 320, 320, 2600, 0.2, r);
  });
  // ペンギンとメダルを、3Dの部品から1枚の絵に焼いておく。横8コマ。0〜2行: よろこぶ / 3行: しょんぼり / 4行: 回るメダル
  // 一度に作ると画面が止まるので、少しずつ、間をあけて進める
  const CW = 280, CH = 240, U = 4.2, H = (U * CH) / CW;
  let baking = false;
  function bake() {
    if (sheet || baking || !window.THREE || !Stage.usable) return;
    baking = true;
    const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-U / 2, U / 2, 0, -H * 5, 1, 60), one = document.createElement('canvas'), all = make(CW * 8, CH * 5, () => {}), key = new THREE.DirectionalLight(Stage.lin(0xfff0dc), 1.7), birds = [], spin = new THREE.Group();
    s.environment = Stage.env('hall'); key.position.set(-5, 9, 14); s.add(new THREE.HemisphereLight(0xffffff, Stage.lin(0x5a4632), 0.7), key); cam.position.z = 30;
    const jobs = [{ color: 0xc4391f }, { body: 0x2f5d57, band: 1 }, { body: 0x5a3a2a, color: 0xe0a93a }, { color: 0x4a6076 }].map((o, q) => () => { const p = Figures.penguin(o); p.root.position.set(0, -(q + 1) * H + 0.24, 0); p.root.rotation.y = q === 3 ? -0.62 : 0.12 * (q - 1); s.add(p.root); birds.push(p); });
    jobs.push(() => { const m = new THREE.Mesh(Stage.medalGeo(1.25, 0.24, 36), Stage.medalMat(1)); m.rotation.x = Math.PI / 2; spin.add(m); spin.position.y = -4.5 * H; s.add(spin); }, 'wait');
    for (let i = 0; i < 8; i++) jobs.push(() => {
      birds.forEach((p, q) => { const t = 1 + (i / 8) * (q < 3 ? 0.4488 : 2.094); for (let k = 0; k < 12; k++) p.pose(q < 3 ? 'win' : 'lose', t, 0.05); p.root.children[0].position.y = 0; if (q === 3) { p.head.rotation.x = 0.78; p.head.position.z = 0.16; p.tilt.rotation.x = 0.3; p.tilt.scale.y = 0.93; } });
      spin.rotation.y = (i / 8) * Math.PI; if (!Stage.snapshot(s, cam, one, CW, CH * 5, 1.05)) throw new Error('snapshot'); all.getContext('2d').drawImage(one, i * CW, 0);
    });
    const next = () => {
      const f = jobs.shift(); if (!f) { sheet = all; s.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); return; }
      if (f === 'wait') { Stage.prepare(s, cam, next); return; }
      try { f(); } catch (e) { console.error(e); return; } setTimeout(next, 90);
    };
    setTimeout(next, 30);
  }
  const cache = {}, once = (k, f) => cache[k] || (cache[k] = f());

  /* ───── 上演 ───── */
  function play(game, r) {
    const el = document.createElement('div'), cv = document.createElement('canvas'), say = document.createElement('p'), pick = (a) => a[lineAt++ % a.length];
    on = true; el.className = `drama ${r.kind}`; el.setAttribute('role', 'status'); say.className = 'dr-sr'; cv.setAttribute('aria-hidden', 'true'); el.append(cv, say); document.body.append(el);
    const word = r.kind === 'bust' ? 'すっからかん' : r.kind === 'lose' ? '大負け' : r.lv > 1 ? '超大勝ち' : '大勝ち', gap = r.kind === 'bust' ? 0.17 : r.kind === 'lose' ? 0.42 : 0.34, T0 = 1.35;
    const at = [...word].map((c, i, a) => T0 + i * gap + (i === a.length - 1 ? 0.16 : 0)), done = at[at.length - 1] + 0.35;
    S = { game, r, el, cv, x: cv.getContext('2d'), say, word: [...word], at, t: 0, done, end: done + (r.kind === 'bust' ? 9 : r.kind === 'lose' ? 3.4 : r.lv > 1 ? 5.6 : 3.8), out: 0, hit: 0, shake: 0, tick: 0, bits: [], line: pick(LINES[r.kind]), raf: 0, was: performance.now(), seed: Math.random() };
    last = { kind: r.kind, lv: r.lv, net: r.net, at: performance.now() };
    size(); S.raf = requestAnimationFrame(loop);
    bake();
  }
  function size() {
    if (!S) return; const w = window.innerWidth, h = window.innerHeight, k = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.2e6 / (w * h)));
    S.w = w; S.h = h; S.cv.width = Math.round(w * k); S.cv.height = Math.round(h * k); S.x.setTransform(k, 0, 0, k, 0, 0);
  }
  function loop(now) { if (!S) return; S.raf = requestAnimationFrame(loop); const dt = Math.min(0.1, Math.max(0, (now - S.was) / 1000)); S.was = now; step(dt); }
  function leave() { if (S && !S.out) S.out = 0.001; }
  function stop() {
    if (!S) return; cancelAnimationFrame(S.raf); S.el.remove(); S = null; on = false; if (last) last.at = performance.now(); const q = queue; queue = []; q.forEach((f) => f());
  }
  function buttons() {
    const b = document.createElement('div'); b.className = 'dr-btns';
    const add = (t, cls, fn) => { const e = document.createElement('button'); e.className = cls; e.textContent = t; e.addEventListener('click', (v) => { v.stopPropagation(); fn(); }); b.append(e); return e; };
    const help = $('#rescue'); if (!help.hidden) add('+50 もらう', 'primary', () => { help.click(); leave(); });
    add('とじる', 'ghost', leave); S.el.append(b);
  }

  // 音と、できごと
  function cues(a, b) {
    const { r, at } = S, hit = (t) => a < t && b >= t, win = r.kind === 'win';
    if (hit(0.45)) { if (win) Sfx.drumroll(0.85); else Sfx.wind(r.kind === 'bust' ? 3.2 : 2.4); Haptics.buzz(20); }
    at.forEach((t, i) => { if (hit(t)) { S.hit = i + 1; if (r.kind === 'bust') Sfx.wood(0.5, 1.1 - i * 0.07); else Sfx.slam(win ? 1 : 0.75, win ? 1 + i * 0.12 : 0.9 - i * 0.12); S.shake = win ? 1 : 0.6; Haptics.buzz(win ? 45 : 30); if (win) burst(10 + r.lv * 6); } });
    if (hit(S.done)) {
      S.say.textContent = `${S.word.join('')}　${r.net > 0 ? '+' : '−'}${num(Math.abs(r.net))}枚　${S.line}`;
      if (win) { if (r.lv > 1) Sfx.megaJackpot(); else { Sfx.fanfare(); Sfx.crowd(0.3); } Haptics.buzz(r.lv > 1 ? [60, 40, 60, 40, 60, 40, 200] : [40, 30, 120]); } else { Sfx.rin(); Haptics.buzz([80]); }
      if (r.kind === 'bust') buttons();
    }
    if (hit(S.done + 0.7) && !win) Sfx.tohoho();
    if (hit(S.done + 1.35) && win) Sfx.coin();
  }
  function burst(n) {
    const c = S.w / 2; for (let i = 0; i < n; i++) S.bits.push({ x: c + (Math.random() - 0.5) * S.w * 0.5, y: S.h * 0.34, vx: (Math.random() - 0.5) * S.w * 1.1, vy: -S.h * (0.4 + Math.random() * 0.9), a: Math.random() * 8, va: 8 + Math.random() * 14, s: 0.7 + Math.random() * 0.7, coin: Math.random() < 0.62, c: Math.floor(Math.random() * 4), n: 0 });
  }

  function step(dt) {
    const s = S; if (!s) return; const was = s.t; s.t += dt; if (window.App && App.current !== s.game) { stop(); return; }
    if (s.out) { s.out += dt; if (s.out > 0.34) { stop(); return; } } else { cues(was, s.t); if (S !== s) return; if (s.t > s.end) leave(); }
    s.shake = Math.max(0, s.shake - dt * 4.5);
    if (s.r.kind === 'win' && s.t > s.done && s.t < s.end - 0.8) { s.tick -= dt; if (s.tick <= 0) { s.tick = s.r.lv > 1 ? 0.05 : 0.09; s.bits.push({ x: Math.random() * s.w, y: -30, vx: (Math.random() - 0.5) * 60, vy: s.h * 0.2, a: Math.random() * 8, va: 6 + Math.random() * 10, s: 0.6 + Math.random() * 0.7, coin: Math.random() < 0.7, c: Math.floor(Math.random() * 4), n: 0 }); } }
    if (s.r.kind !== 'win' && s.t > 0.6) { s.tick -= dt; if (s.tick <= 0) { s.tick = 0.16; s.bits.push({ leaf: 1, x: -30, y: s.h * (0.15 + Math.random() * 0.8), vx: s.w * (0.3 + Math.random() * 0.35), vy: s.h * 0.05, a: Math.random() * 8, va: 2 + Math.random() * 4, s: 0.6 + Math.random() * 0.8, c: Math.floor(Math.random() * 3) }); } }
    for (const q of s.bits) { q.a += q.va * dt; q.x += q.vx * dt; if (q.leaf) { q.y += (q.vy + Math.sin(q.a) * 40) * dt; continue; } q.vy += s.h * (q.coin ? 2.1 : 0.9) * dt; if (!q.coin) { q.vy = Math.min(q.vy, s.h * 0.35); q.vx *= 1 - dt * 1.5; } q.y += q.vy * dt; if (q.coin && q.vy > 0 && q.y > s.h - 12 && q.n < 2) { q.y = s.h - 12; q.vy *= -0.38; q.n++; } }
    s.bits = s.bits.filter((q) => q.y < s.h + 60 && q.x < s.w + 60);
    draw(s);
  }

  /* ───── 描く ───── */
  const back = (k) => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
  function text(x, t, px, py, sz, c, e = 0, al = 'center', face = Type.sign) { x.font = `900 ${sz}px ${face}`; x.textAlign = al; x.textBaseline = 'middle'; if (e) { x.lineJoin = 'round'; x.lineWidth = e; x.strokeStyle = INK; x.strokeText(t, px, py); } x.fillStyle = c; x.fillText(t, px, py); return x.measureText(t).width; }
  const cell = (x, row, i, cx, foot, h) => { const w = (h * CW) / CH; x.drawImage(sheet, (((i % 8) + 8) % 8) * CW, row * CH, CW, CH, cx - w / 2, foot - h, w, h); };
  function bubble(x, t, px, py, sz, W, tail, left = false) {
    x.font = `900 ${sz}px ${Type.pop}`; const w = x.measureText(t).width + sz * 1.6, h = sz * 2.1, l = left ? Math.min(W - w - 8, px) : Math.max(10, Math.min(W - w - 10, px - w / 2)), q = 6;
    x.fillStyle = INK; x.fillRect(l + 3, py - h / 2 + 4, w, h); x.fillStyle = '#f3ead2'; x.beginPath(); x.moveTo(l + q, py - h / 2); x.lineTo(l + w - 2, py - h / 2 + 2); x.lineTo(l + w - q, py + h / 2); x.lineTo(l + 1, py + h / 2 - 3); x.closePath(); x.fill();
    x.beginPath(); if (left) { x.moveTo(l + 4, py - 8); x.lineTo(l + 4, py + 8); x.lineTo(l - 12, py + 4); } else x.moveTo(tail - 9, py + h / 2 - 3); if (!left) { x.lineTo(tail + 9, py + h / 2 - 3); x.lineTo(tail + 2, py + h / 2 + 13); } x.closePath(); x.fill(); text(x, t, l + w / 2, py + 1, sz, '#4a2417', 0, 'center', Type.pop);
  }
  function letters(s, y, sz) {
    const { x, r } = s, n = s.word.length, win = r.kind === 'win', col = win ? (r.lv > 1 ? ['#d8351c', '#fff3d2', INK] : ['#ffd257', INK, '#5c150c']) : ['#cfd6dc', '#1a1d26', '#0b0c12'];
    const adv = s.word.map((c) => (c >= '\u3041' && c <= '\u3096' && n < 6 ? 0.84 : 0.98)), all = adv.reduce((a, b) => a + b, 0); let pen = -all / 2;   // かなは、幅がせまいので、少し詰める
    s.word.forEach((c, i) => {
      const mid = pen + adv[i] / 2; pen += adv[i];
      const k = Math.min(1, (s.t - s.at[i] + 0.12) / 0.12); if (k <= 0) return; const after = Math.max(0, s.t - s.at[i]), G = once(`${c}${r.kind}${r.lv}`, () => glyph(c, ...col));
      let px = s.w / 2 + mid * sz, py = y, a = [-0.05, 0.03, -0.02, 0.05, -0.04, 0.03][i], sc = win ? 1 + (1 - k) * 2.4 : 1;
      if (win) { sc *= 1 + Math.sin(Math.min(1, after / 0.3) * Math.PI) * 0.07; if (s.t > s.done && !Stage.calm) py += Math.sin(s.t * 6 - i * 0.7) * sz * 0.03; }
      else {
        py -= (1 - k) * s.h * 0.5; if (r.kind === 'lose') a = [-0.09, 0.05, 0.12][i];
        if (i === n - 1 && s.t > s.done) { const f = Math.min(1, (s.t - s.done) / 0.45), g = f < 0.75 ? Math.pow(f / 0.75, 2) : 1 - Math.sin(((f - 0.75) / 0.25) * Math.PI) * 0.06; a += g * (r.kind === 'lose' ? 0.62 : 0.8); px += g * sz * 0.16; py += g * sz * 0.14; }   // 最後の字が、かたむいて倒れる
      }
      x.save(); x.translate(px, py); x.rotate(a); x.scale(sc, sc); x.globalAlpha *= win ? k : 1; const d = sz * 1.42; x.drawImage(G, -d / 2, -d / 2, d, d); x.restore();
    });
  }
  function draw(s) {
    const { x, w, h, r, t } = s, win = r.kind === 'win', bust = r.kind === 'bust', open = win ? Math.min(1, Math.max(0, (t - (s.at[0] - 0.05)) / 0.22)) : 0, dark = Math.min(1, Math.max(0, (t - 0.45) / 0.5)), cx = w / 2, land = w > h;
    const sz = Math.min((w * (win ? 0.9 : 0.8)) / s.word.length, h * (land ? 0.34 : 0.24)), ty = h * (bust && land ? 0.2 : 0.27), by = h * (land ? (bust ? 0.4 : 0.55) : 0.475), bs = Math.min(h * 0.085, w * 0.085, 64), ph = Math.min(h * (land ? (bust ? 0.3 : 0.38) : 0.27), w * 0.5), foot = bust ? h * (land ? 0.79 : 0.85) : h + 6, birds = Math.max(3, Math.floor(w / (ph * 0.66))) | 1;
    x.save(); x.clearRect(0, 0, w, h); x.globalAlpha = s.out ? Math.max(0, 1 - s.out / 0.3) : 1; const A = x.globalAlpha;
    s.el.style.setProperty('--d', String(dark * A));
    if (s.shake > 0 && !Stage.calm) x.translate((Math.random() - 0.5) * 16 * s.shake, (Math.random() - 0.5) * 16 * s.shake);
    if (win) {
      if (open < 1) { const R = Math.hypot(w, h) * (0.6 - 0.36 * Math.min(1, Math.max(0, (t - 0.45) / 0.85))), fy = h * 0.45, g = x.createRadialGradient(cx, fy, R * 0.7, cx, fy, R); g.addColorStop(0, 'rgba(16,7,4,.28)'); g.addColorStop(1, 'rgba(16,7,4,.94)'); x.globalAlpha = A * dark; x.fillStyle = g; x.fillRect(-20, -20, w + 40, h + 40); x.globalAlpha = A; }
      if (open > 0) {
        const D = Math.hypot(w, h) * 1.35, W = once('wheel' + r.lv, () => (r.lv > 1 ? wheel('#e2a02a', '#f1c552', '#d98b1e') : wheel('#a92b19', '#c84323', '#8f2014')));
        x.save(); x.beginPath(); x.arc(cx, ty, Math.hypot(w, h) * open, 0, TAU); x.clip(); x.translate(cx, ty + h * 0.06); x.rotate(Stage.calm ? 0.2 : t * 0.12); x.drawImage(W, -D / 2 - w * 0.2, -D / 2 - w * 0.2, D + w * 0.4, D + w * 0.4); x.restore();
        x.fillStyle = r.lv > 1 ? '#8f2415' : '#3a120b'; x.beginPath(); x.moveTo(-30, h + 30); for (let i = 0; i <= 12; i++) x.lineTo((w * i) / 12, h - ph * 0.26 + (i % 2) * 7); x.lineTo(w + 30, h + 30); x.closePath(); x.fill();
      }
    } else if (dark > 0) {                                   // しょんぼりの、丸い明かり
      const g = x.createRadialGradient(cx, foot - ph * 0.4, ph * 0.3, cx, foot - ph * 0.4, ph * 1.5); g.addColorStop(0, `rgba(196,206,222,${0.34 * dark})`); g.addColorStop(1, 'rgba(196,206,222,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = `rgba(210,218,232,${0.16 * dark})`; x.beginPath(); x.ellipse(cx, foot - 8, ph * 0.72, ph * 0.13, 0, 0, TAU); x.fill();
    }
    const paper = ['#f3ead2', '#2f7f86', '#d8351c', '#ffd257'];
    const bits = (front) => { for (const q of s.bits) {
      if (!q.leaf && (q.s > 1) !== front) continue; x.save(); x.translate(q.x, q.y);
      if (q.leaf) { x.rotate(q.a); x.scale(q.s, q.s); x.fillStyle = ['#7a5a34', '#5e4630', '#8a6d3e'][q.c]; x.beginPath(); x.moveTo(-13, 0); x.lineTo(-3, -6); x.lineTo(11, -2); x.lineTo(15, 1); x.lineTo(4, 6); x.closePath(); x.fill(); x.fillStyle = 'rgba(20,14,10,.5)'; x.fillRect(-12, -0.7, 26, 1.4); }
      else if (q.coin && sheet) { const z = 56 * q.s; x.rotate(Math.sin(q.a * 0.3) * 0.6); x.drawImage(sheet, (Math.floor(q.a) % 8) * CW + 40, 4 * CH + 20, 200, 200, -z / 2, -z / 2, z, z); }
      else { x.rotate(q.a * 0.4); x.scale(1, Math.cos(q.a)); x.fillStyle = q.coin ? '#e0a93a' : paper[q.c]; x.fillRect(-6 * q.s, -8 * q.s, 12 * q.s, 16 * q.s); }
      x.restore();
    } };
    bits(false);
    // ペンギン
    if (sheet && win && t > s.at[0]) {
      if (!s.came) s.came = t;
      const n = birds, up = Math.min(1, (t - s.came) / 0.4);
      for (let i = 0; i < n; i++) { const o = (i * 0.37 + s.seed) % 1, f = Stage.calm ? 0 : ((t / 0.4488 + o) % 1) * 8, hop = Stage.calm ? 0 : Math.abs(Math.sin((f / 8) * Math.PI)) * ph * (r.lv > 1 ? 0.2 : 0.13); cell(x, i % 3, Math.floor(f), (w * (i + 0.5)) / n, h + ph * 0.1 + (1 - back(up)) * ph - hop, ph); }
    }
    if (sheet && !win && t > 0.75) { if (!s.came) s.came = t; x.globalAlpha = A * Math.min(1, (t - s.came) / 0.4); cell(x, 3, Stage.calm ? 0 : Math.floor(((t % 2.094) / 2.094) * 8), cx, foot, ph); x.globalAlpha = A; }
    if (r.kind === 'bust' && t > s.done + 0.3) {             // からっ風で転がる、草の玉
      const k = (t - s.done - 0.3) / 3.4, R = ph * 0.17, px = -R + (w + R * 2) * k, py = foot - R - Math.abs(Math.sin(k * 16)) * R * 0.9, q = seeded(3); x.save(); x.translate(px, py); x.rotate(k * 14); x.strokeStyle = '#a08a5c'; x.lineWidth = 2; for (let i = 0; i < 16; i++) { x.beginPath(); x.ellipse((q() - 0.5) * R * 0.3, (q() - 0.5) * R * 0.3, R * (0.6 + q() * 0.4), R * (0.35 + q() * 0.6), q() * TAU, 0, TAU); x.stroke(); } x.restore();
    }
    bits(true); letters(s, ty, sz);
    if (t > s.done) {                                        // 枚数の札
      const k = Math.min(1, (t - s.done) / 0.2), c = Math.min(1, (t - s.done) / 1.3), v = Math.abs(r.net) * (1 - Math.pow(1 - c, 3)), str = `${win ? '+' : '−'}${num(v)}枚`, full = `${win ? '+' : '−'}${num(Math.abs(r.net))}枚`, sub = win ? (r.m >= 10 ? `×${r.m >= 100 || r.m % 1 < 0.05 ? num(r.m) : r.m.toFixed(1)}` : '') : r.kind === 'bust' ? `のこり ${num(r.left)}枚` : r.long ? 'ここまでの負け' : '';
      x.font = `900 ${bs}px ${Type.sign}`; const tw = x.measureText(full).width, bw = tw + bs * 1.5, bh = bs * 1.7;
      x.save(); x.translate(cx, by); x.scale(1, k); x.rotate(win ? -0.012 : 0.015); x.fillStyle = win ? '#fff3d2' : '#4a4f5c'; x.fillRect(-bw / 2 - 5, -bh / 2 - 5, bw + 10, bh + 10); x.fillStyle = win ? INK : '#14161e'; x.fillRect(-bw / 2, -bh / 2, bw, bh); text(x, str, 0, 2, bs, win ? '#ffd257' : '#c3ccd6');
      if (sub) { const z = bs * 0.5, q = text(x, sub, 0, -999, z, '#000') + z * 1.2; x.fillStyle = win ? '#d8351c' : '#4a4f5c'; x.fillRect(bw / 2 - q * 0.72, -bh / 2 - z * 1.25, q, z * 1.6); text(x, sub, bw / 2 - q * 0.72 + q / 2, -bh / 2 - z * 0.42, z, '#fff6e0'); }
      x.restore();
    }
    if (t > s.done + 0.8 && sheet) { const z = Math.max(14, Math.min(22, w * 0.036)); bubble(x, s.line, win ? w * 0.5 / birds : cx + ph * 0.42, win ? h - ph * 1.1 : foot - ph * 0.62, z, w, w * 0.5 / birds, !win); }
    if (t > s.done + 1.2 && r.kind !== 'bust') { x.globalAlpha = A * 0.8; text(x, '押すと、とじる', w - 14, 22, 15, '#fff6e0', 3, 'right'); }
    x.restore();
  }

  /* ───── 操作：演出の間は、台に届かないようにする ───── */
  window.addEventListener('keydown', (e) => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab' || e.key.toLowerCase() === 'f') return;
    if (e.target instanceof Element && e.target.closest('.dr-btns') && (e.key === 'Enter' || e.key === ' ')) { e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && S && S.t > S.done + 0.5) leave();
  }, true);
  document.addEventListener('click', (e) => { if (S && S.el.contains(e.target) && S.t > S.done + 0.5) leave(); });
  window.addEventListener('resize', size);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  return {
    settle, stop, after(fn) { if (on) queue.push(fn); else fn(); }, get on() { return on; },
    judge, reset() { run = last = null; }, step, get S() { return S; },          // 確認用
  };
})();
