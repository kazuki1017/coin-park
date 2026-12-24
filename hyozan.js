'use strict';

/*
 * 氷山クルーン：セガ「100&メダル HYOZAAAN!!」の遊び方を参考にした、クルーン式のゲーム（非公式・セガとは無関係）。
 * ルールは hyozan-core.js。ここは、ボールの動き・表示・コインの出入りだけ。
 */
const Hyozan = (() => {
  const sec = $('#game-hyozan');
  if (!sec) return null;

  const KEY = 'coinpark.hyozan';
  const CW = 340, CH = 430, CX = 170, CY = 215, RO = 156, RI = 90, TAU = Math.PI * 2;
  const BETS = [1, 5, 10, 30, 50, 99];
  const cv = $('#hyCv');
  const layer = Stage.overlay(cv, CW, CH, true), ctx = layer.ctx;      // 演出は、全画面では、画面いっぱいに描く
  layer.fit();
  const goBtn = $('#hyGo'), autoBtn = $('#hyAuto'), fastBtn = $('#hyFast');
  const betBtns = $$('[data-hybet]', sec);
  const camBtn = $('#hyCam'), camName = $('#hyCamName'), betBtn = $('#hyBetBtn'), betBtnN = $('#hyBetBtnN'), stage = $('#hyStage');
  const torchEls = $$('.hy-torches i', sec), diaEls = $$('.hy-dias i', sec);
  const CAMS = [['drama', '実機ビュー'], ['follow', 'ボール追尾'], ['all', '全体'], ['top', '真上']];
  const glCv = $('#hyGl');
  let g3 = null;                         // 3D 表示（Three.js）。使えないときは null のままで、2D で描く
  function drop3d() { g3 = null; if (glCv) glCv.hidden = true; stage.classList.remove('gl'); }
  const msg = $('#hyMsg');
  const bigEl = $('#hyBig'), bigT = $('#hyBigT'), bigS = $('#hyBigS');
  const prog = (ev, n = 1) => { try { Progress.event(ev, n); } catch { /* 進行状況が使えなくても遊べる */ } };
  const xp = (n) => { try { Progress.addXp(n); } catch { /* 同上 */ } };

  const saved = store.get(KEY, {});
  let st = HyozanCore.newState();
  if (saved.st && typeof saved.st === 'object') {
    st.held = Math.min(3, Math.max(0, saved.st.held | 0));
    st.slots = HyozanCore.HOLD_POCKETS.slice(0, st.held);
    st.ty = Math.min(2, Math.max(0, saved.st.ty | 0));
    st.tg = Math.min(2, Math.max(0, saved.st.tg | 0));
    st.dia = Math.min(7, Math.max(0, saved.st.dia | 0));
    st.yellow = !!saved.st.yellow; st.green = !!saved.st.green;
  }
  let bet = BETS.includes(saved.bet) ? saved.bet : 1;
  let stats = { ins: +(saved.stats && saved.stats.ins) || 0, won: +(saved.stats && saved.stats.won) || 0, balls: +(saved.stats && saved.stats.balls) || 0, rushes: +(saved.stats && saved.stats.rushes) || 0, best: +(saved.stats && saved.stats.best) || 0 };
  let fast = !!saved.fast;
  let camMode = CAMS.some((c) => c[0] === saved.cam) && saved.camV === 3 ? saved.cam : (saved.view === 'top' ? 'top' : 'drama');   // 初期は、実機ビュー＝正面に固定（camV＝カメラ設定の版。古い保存値は、もどす）   // drama = 動いている段に寄る／all = 全体／top = 真上
  let auto = false;

  // 表示用（アニメーションの進みに合わせて動く）
  // ホールドされたボールは、2段目の穴（×3・×3・×2 の穴）の中に残る。穴の番号を覚えておく
  const slotsFromHeld = (n) => HyozanCore.HOLD_POCKETS.slice(0, Math.min(3, n));
  let view = { held: st.held, ty: st.ty, tg: st.tg, dia: st.dia, slots: slotsFromHeld(st.held) };
  let gen = null, phase = 'idle', pb = null, trav = null, prevStep = null, askKey = 't1', holdLeft = 0, settleT = 0;     // 1球の流れ／いまの段階／物理のボール／皿のあいだの移動
  let tenseT = 0;                                               // ドキドキの音の間隔
  let playing = false, curKey = 't1', wheelRot = 0, hi = -1, last = 0, raf = 0, running = false;
  let rushTotal = 0, autoTimer = 0, bigTimer = 0, ballWin = 0;
  let lastBallPos = null, lastDt = 0.016;
  let timeScale = 1, focus = 0;
  // 設定：段ごとの「確定UP」（ONの段では、ボールが、必ず、UPの穴に落ちる。3段目は、ブリザードラッシュの穴＝天井へ上がる）
  const FORCE_KEYS = ['t1', 't2', 't3'];
  const force = { t1: false, t2: false, t3: false };
  const noForce = !!Wallet.challenge;                          // チャレンジ中は、確定UPを使えない（記録が不公平になる）
  if (!noForce && saved.force && typeof saved.force === 'object') for (const k of FORCE_KEYS) force[k] = saved.force[k] === true;
  // ボールが止まる、約 TS 秒後に、止まる角度（ANG）へ、目当ての穴が来るように、ボールが皿に乗る前に、皿を回して、位置を合わせる（実測した、止まる時間と角度）
  const FORCE_TS = { t1: 4.4, t2: 6.0, t3: 3.0 }, FORCE_ANG = { t1: 0.33, t2: 0.23, t3: 0.40 };
  const FORCE_IN = { t2: { ts: 6.47, ang: 0.26, v0: 10 }, t3: { ts: 4.55, ang: 0.33, v0: 8 } };       // 中央から入るボール（再抽選・リフター）：入り方を決めて、止まる時間と角度を、そろえる
  const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let flashMode = saved.flash === 0 || saved.flash === 1 ? saved.flash : (reduceMotion ? 0 : 1);        // 画面の光：1＝ふつう（回数と強さを、制限）／0＝控えめ（光らせない）
  let sfxLv = [1, 2, 3].includes(saved.sfx) ? saved.sfx : 3;     // 効果音の迫力（1＝ふつう／2＝大／3＝特大）
  HySfx.setLevel(sfxLv);
  let spinMul = 1, spinTarget = 1;
  function forceAlign(key, dur, inner = false) {
    const T = HyozanPhys.TIER[key], omega = HyozanPhys.OMEGA0 * T.spd, sg = Math.sign(omega);
    const cells = HyozanCore.TABLES[key], E = HyozanCore.layout(key), tgt = forceTarget(key);
    const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    const ts = inner ? FORCE_IN[key].ts : FORCE_TS[key], ang = inner ? FORCE_IN[key].ang : FORCE_ANG[key];
    const rotNow = wheelRot * T.spd, want0 = sg * ang - omega * ts;
    let best = Infinity;
    cells.forEach((c, j) => {
      if (c.t !== tgt) return;
      const am = -Math.PI / 2 + (E[j] + E[j + 1]) / 2;
      let d = wrap((want0 - (am + rotNow - Math.PI / 2)) * sg); if (d < 0) d += TAU;
      if (d < best) best = d;
    });
    if (!Number.isFinite(best)) return;
    if (!g3) { wheelRot += best / Math.abs(T.spd); return; }          // 3D が使えない（平面）ときは、一気に合わせる
    if (best < Math.abs(omega) * dur * 0.3) best += TAU;               // ゆっくりすぎる回転は、もう一周ぶん、足す
    spinMul = spinTarget = best / (Math.abs(omega) * dur);            // ボールが、乗るまでの間に、速く（または、ゆっくり）回して、合わせる
  }
  const forceTarget = (key) => ({ t1: 'UP', t2: 'UP', t3: 'RUSH' }[key]);
  let askRedraw = false;                                       // いま、2段目で転がっているのは、3段目（ラッシュ）のあとの、再抽選のボールか
  // 確定UPが、いま、このボールに、効くか（再抽選のボールには、効かせない）
  const forcedNow = (key) => force[key] && !(key === 't2' && askRedraw);
  const idxOf = (key, type) => HyozanCore.TABLES[key].map((c, i) => (c.t === type ? i : -1)).filter((i) => i >= 0);
  // 入れない穴：ホールドで埋まった穴／確定UPのときは、UP以外のすべての穴（再抽選のボールは、確定UPがONでも、UPには入らない）
  function blockedFor(key, ballNo = 0) {
    const out = key === 't2' ? st.slots.slice() : [];
    const add = (i) => { if (!out.includes(i)) out.push(i); };
    if (key === 't3' && force.t3 && ballNo > 0) idxOf('t3', 'RUSH').forEach(add);       // 1球目が、ラッシュに入るので、2球目からは、ほかの穴へ
    else if (forcedNow(key)) HyozanCore.TABLES[key].forEach((c, i) => { if (c.t !== forceTarget(key)) add(i); });
    else if (key === 't2' && askRedraw && force.t2) idxOf('t2', 'UP').forEach(add);      // 再抽選では、UPに入らない
    return out;
  }
  const forceOn = () => FORCE_KEYS.filter((k) => force[k]);
  let multi = null;                           // 複数球抽選：3段目に、同時に乗って転がるボール
  let lot = null, pendingStep = null;          // 抽選の演出（×?・トーチ・ダイヤ）／まだ結果に反映していないステップ          // 穴に入る間際の、スローモーションと、ボールへの寄り（0〜1）
  let meds = [], pops = [], sparks2 = [], flashA = 0, rainAcc = 0, spoutT = 0, ledShown = -1, countT = 0, rattleT = 0, stars = [], sweeps = [], burst = 0, burstA = 0, glT = 0, lastSweepT = -1e9, glAcc = 0;      // ドパドパ演出（メダル・擬音・火花・光・数字のカウントアップ）
  let rushVerdict = null;                                        // 最上階（ラッシュ）で、球が入った直後の「継続／終了」の大きな表示
  let rushView = null, torchShow = null, sparks = [];          // ブリザードラッシュの演出／トーチチャンスの表示／終了時の火花
  let center = ['氷山クルーン', ''];

  const save = () => store.set(KEY, { st, bet, stats, fast, cam: camMode, camV: 3, force, sfx: sfxLv, flash: flashMode });

  /* ───── 描画 ───── */
  const COLORS = { UP: ['#f5c242', '#2a1d00'], DIA: ['#2fb7e8', '#02222e'], TORCH: ['#ff8a3d', '#2e1200'], RUSH: ['#ff4d6d', '#fff'], END: ['#8a1c3a', '#fff'], Q: ['#e24fb2', '#fff'], CQ: ['#e24fb2', '#fff'] };
  function cellStyle(c) {
    if (COLORS[c.t]) return COLORS[c.t];
    if (c.t === 'H') return ['#19b5a5', '#00201d'];
    if (c.m >= 4) return ['#4d86ff', '#fff'];
    if (c.m === 3) return ['#9b6bff', '#fff'];
    if (c.m === 2) return ['#3ddc97', '#032a1a'];
    return ['#6b7c98', '#fff'];
  }

  function drawWheel(now) {
    layer.fit();
    if (g3) renderGl(now);
    else if (camMode === 'top') drawTop(now);
    else drawTower(now);
  }

  // 3D：ボールの状態を、3D 表示に渡す。重ねた 2D には、メダル数字・トーチの表示などだけを描く
  function renderGl(now) {
    const rollInfo = (q) => { const [x, z] = q.pos(); return { mode: 'roll', tier: q.key, x, z, hop: q.hopAmp, done: q.done, settleP: q.settleP, q }; };
    let balls = [];
    if (playing && multi) {                              // 複数球：同時に、皿に乗って転がる
      for (let b = 0; b < multi.n; b++) {
        const q = multi.pbs[b];
        if (q) balls.push(rollInfo(q));
        else { const tr = multi.trav[b]; if (tr.t >= 0) balls.push({ mode: 'travel', kind: tr.kind, p: tr.t / tr.dur, tier: 't3', phiWorld: tr.phiWorld, inner: tr.inner }); }
      }
      const ci = balls.findIndex((x) => x.q && x.q === pb);          // 結果を見せている球を、先頭に（カメラが寄る）
      if (ci > 0) balls.unshift(balls.splice(ci, 1)[0]);
    } else if (playing && phase === 'travel' && trav) {
      balls = [{ mode: 'travel', kind: trav.kind, p: trav.t / trav.dur, tier: askKey, phiWorld: trav.phiWorld, inner: trav.inner }];
    } else if (playing && pb) balls = [rollInfo(pb)];
    g3.render({ now, dt: lastDt, wheelRot, curKey, hi, camMode, playing, held: view.held, slots: view.slots, rush: !!rushView, balls, focus });
    const A = layer.all; ctx.clearRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0);
    drawHud(now);
  }

  function drawTop(now) {
    const cells = HyozanCore.TABLES[curKey], n = cells.length, E = HyozanCore.layout(curKey), rot = wheelRot * HyozanPhys.TIER[curKey].spd;
    ctx.clearRect(0, 0, CW, CH);
    const bg = ctx.createRadialGradient(CX, CY, 20, CX, CY, 190);
    bg.addColorStop(0, '#1b4a7c'); bg.addColorStop(1, '#071427');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CW, CH);
    // 雪の粒
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 26; i++) {
      const x = (i * 97 + now * 0.01 * (1 + (i % 3))) % CW, y = (i * 53 + now * 0.03 * (1 + (i % 4))) % CH;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    // 外枠
    ctx.beginPath(); ctx.arc(CX, CY, RO + 7, 0, TAU);
    ctx.fillStyle = '#cfe9ff'; ctx.fill();
    ctx.beginPath(); ctx.arc(CX, CY, RO + 2, 0, TAU);
    ctx.fillStyle = '#0a1a33'; ctx.fill();

    for (let i = 0; i < n; i++) {
      const c = cells[i], a0 = rot + E[i] - Math.PI / 2, a1 = rot + E[i + 1] - Math.PI / 2, seg = a1 - a0;
      const [fill, ink] = cellStyle(c);
      ctx.beginPath();
      ctx.arc(CX, CY, RO, a0, a1);
      ctx.arc(CX, CY, RI, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.globalAlpha = i === hi ? 1 : 0.88;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#0a1a33'; ctx.lineWidth = 2; ctx.stroke();
      if (i === hi) {
        ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(now / 90)})`;
        ctx.fill();
      }
      const am = a0 + seg / 2, rm = (RO + RI) / 2;
      ctx.save();
      ctx.translate(CX + rm * Math.cos(am), CY + rm * Math.sin(am));
      ctx.fillStyle = ink;
      ctx.font = `800 ${n > 12 ? 12 : 17}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.label, 0, 0);
      if (c.t === 'H') { ctx.beginPath(); ctx.arc(0, 15, 3, 0, TAU); ctx.fill(); }   // ホールドの印
      ctx.restore();
    }
    // 中央
    ctx.beginPath(); ctx.arc(CX, CY, RI - 8, 0, TAU);
    ctx.fillStyle = '#0b2447'; ctx.fill();
    ctx.strokeStyle = '#7fd0ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8f6ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(center[0], CX, CY - 14, RI * 1.6);
    ctx.fillStyle = center[1] ? '#ffd45e' : '#9fb7d3';
    ctx.font = `900 ${center[1] ? 26 : 12}px system-ui, sans-serif`;
    ctx.fillText(center[1] || `BET ${bet}`, CX, CY + 16, RI * 1.6);

    if (playing && pb && phase !== 'travel') drawBall2D();
  }

  // 物理のボールの位置を、皿の角度と、中心からの距離の割合（0〜1）にする
  function ballPolar() {
    const [x, z] = pb.pos();
    const T = HyozanPhys.TIER[pb.key];
    return { phi: Math.atan2(z, x), ratio: Math.min(1, Math.hypot(x, z) / T.R) };
  }

  function drawBall2D() {
    const { phi, ratio } = ballPolar();
    const T = HyozanPhys.TIER[pb.key];
    const a = wheelRot * T.spd + phi, rr = RI + (RO - RI) * Math.min(1, Math.max(0, (ratio - T.k) / (1 - T.k)));
    const x = CX + rr * Math.cos(a), y = CY + rr * Math.sin(a) - pb.hopAmp * 6;
    const g = ctx.createRadialGradient(x - 2.5, y - 3, 1, x, y, 9);
    g.addColorStop(0, '#fff'); g.addColorStop(1, '#9cb4d6');
    ctx.beginPath(); ctx.arc(x, y, 8.5, 0, TAU);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  }

  /* ───── 筐体の視点：ガラスのような氷山（3段のクルーンと天井のルーレット）を、斜め前から見る ───── */
  const TIERS = [
    { key: 't4', cy: 104, rx: 50, ry: 15, h: 10, wall: 20, k: 0.42, spd: -1.7, name: '天井' },
    { key: 't3', cy: 172, rx: 82, ry: 25, h: 12, wall: 28, k: 0.48, spd: 1.2, name: '3段目' },
    { key: 't2', cy: 246, rx: 116, ry: 35, h: 14, wall: 32, k: 0.5, spd: -0.9, name: '2段目' },
    { key: 't1', cy: 326, rx: 152, ry: 47, h: 16, wall: 34, k: 0.52, spd: 0.7, name: '1段目' },
  ];
  const CAM = { t1: [1.12, 300], t2: [1.3, 236], t3: [1.5, 172], t4: [1.9, 110] };
  let cam = { s: 1, fy: CH / 2 };

  // 氷の白に混ぜて、やわらかい色にする
  function ice(hex, t) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return `rgb(${Math.round(r + (226 - r) * t)},${Math.round(g + (246 - g) * t)},${Math.round(b + (255 - b) * t)})`;
  }

  function updateCam(dt) {
    let s = 1, fy = CH / 2;
    if (camMode === 'drama' && playing) [s, fy] = CAM[curKey] || [1, CH / 2];
    const k = 1 - Math.exp(-6 * dt);
    cam.s += (s - cam.s) * k;
    cam.fy += (fy - cam.fy) * k;
  }

  function bubble(x, y, text, tx, ty, on) {
    ctx.save();
    ctx.translate(x, y);
    const s = on ? 1.1 : 1;
    ctx.scale(s, s);
    ctx.font = '900 14px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 22, h = 24;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 9);
    ctx.fillStyle = on ? '#fff26a' : '#ffd84d'; ctx.fill();
    ctx.strokeStyle = '#1559d8'; ctx.lineWidth = 3; ctx.stroke();
    // 吹き出しのしっぽ
    const dx = (tx - x) / s, dy = (ty - y) / s, L = Math.hypot(dx, dy) || 1;
    ctx.beginPath();
    ctx.moveTo(-6, h / 2 - 1); ctx.lineTo(dx * 0.55, dy * 0.55 + h / 2 * 0.0 + (dy > 0 ? 6 : -2)); ctx.lineTo(6, h / 2 - 1);
    ctx.fillStyle = '#ffd84d'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#14307a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  function arrow(x0, y0, x1, y1, bend) {
    const mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2;
    ctx.lineCap = 'round';
    for (const [col, lw] of [['#1559d8', 11], ['#ffe14a', 6]]) {
      ctx.strokeStyle = col; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    }
    const a = Math.atan2(y1 - my, x1 - mx);
    ctx.save(); ctx.translate(x1, y1); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -9); ctx.lineTo(-6, 9); ctx.closePath();
    ctx.fillStyle = '#ffe14a'; ctx.fill(); ctx.strokeStyle = '#1559d8'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }

  function drawTier(t, active, now) {
    const cells = HyozanCore.TABLES[t.key], n = cells.length, E = HyozanCore.layout(t.key), rot = wheelRot * t.spd;
    ctx.save();
    ctx.globalAlpha = active ? 1 : 0.8;
    // うしろ半分のガラスの壁
    const steps = 30;
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) { const a = Math.PI + (s / steps) * Math.PI; ctx.lineTo(CX + t.rx * Math.cos(a), t.cy + t.ry * Math.sin(a) - t.wall); }
    for (let s = steps; s >= 0; s--) { const a = Math.PI + (s / steps) * Math.PI; ctx.lineTo(CX + t.rx * Math.cos(a), t.cy + t.ry * Math.sin(a)); }
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, t.cy - t.ry - t.wall, 0, t.cy);
    wg.addColorStop(0, 'rgba(210,244,255,.38)'); wg.addColorStop(1, 'rgba(120,200,240,.10)');
    ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = 'rgba(230,250,255,.55)'; ctx.lineWidth = 1; ctx.stroke();
    for (let r = 1; r < 8; r++) {                          // 壁の縦のすじ
      const a = Math.PI + (r / 8) * Math.PI, x = CX + t.rx * Math.cos(a), y = t.cy + t.ry * Math.sin(a);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - t.wall); ctx.strokeStyle = 'rgba(235,252,255,.35)'; ctx.stroke();
    }
    // 側面（手前の半分）：氷のかたまり
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) { const a = (s / steps) * Math.PI; ctx.lineTo(CX + t.rx * Math.cos(a), t.cy + t.ry * Math.sin(a)); }
    for (let s = steps; s >= 0; s--) { const a = (s / steps) * Math.PI; ctx.lineTo(CX + t.rx * Math.cos(a), t.cy + t.ry * Math.sin(a) + t.h); }
    ctx.closePath();
    const sg = ctx.createLinearGradient(0, t.cy, 0, t.cy + t.ry + t.h);
    sg.addColorStop(0, '#f2fbff'); sg.addColorStop(0.6, '#a9ddf5'); sg.addColorStop(1, '#5fb0e0');
    ctx.fillStyle = sg; ctx.fill();
    ctx.shadowColor = active ? '#7ff3ff' : '#4ec9ff'; ctx.shadowBlur = active ? 14 : 6;
    ctx.strokeStyle = '#c9f4ff'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.shadowBlur = 0;
    const nd = Math.round(t.rx / 8);
    for (let k = 0; k <= nd; k++) {
      const a = 0.08 * Math.PI + (k / nd) * 0.84 * Math.PI;
      const lx = CX + t.rx * Math.cos(a), ly = t.cy + t.ry * Math.sin(a) + t.h * 0.55;
      const br = 0.35 + 0.65 * Math.max(0, Math.sin(k * 0.7 - now / 140));
      ctx.beginPath(); ctx.arc(lx, ly, 1.7 + 0.9 * t.rx / 152, 0, TAU);
      ctx.fillStyle = `rgba(90,235,255,${0.3 + 0.7 * br})`;
      ctx.shadowColor = '#4fe6ff'; ctx.shadowBlur = 9 * br;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // 皿の中央（穴）
    ctx.beginPath(); ctx.ellipse(CX, t.cy, t.rx * t.k, t.ry * t.k, 0, 0, TAU);
    ctx.fillStyle = '#12365e'; ctx.fill();
    // 穴の並び（やわらかい色）
    for (let i = 0; i < n; i++) {
      const c = cells[i], a0 = rot + E[i] - Math.PI / 2, a1 = rot + E[i + 1] - Math.PI / 2, seg = a1 - a0;
      const [fill, ink] = cellStyle(c);
      ctx.beginPath();
      const m = 7;
      for (let s = 0; s <= m; s++) { const a = a0 + (a1 - a0) * s / m; ctx.lineTo(CX + t.rx * Math.cos(a), t.cy + t.ry * Math.sin(a)); }
      for (let s = m; s >= 0; s--) { const a = a0 + (a1 - a0) * s / m; ctx.lineTo(CX + t.rx * t.k * Math.cos(a), t.cy + t.ry * t.k * Math.sin(a)); }
      ctx.closePath();
      ctx.fillStyle = ice(fill, active ? 0.18 : 0.38); ctx.fill();
      ctx.strokeStyle = 'rgba(12,40,80,.75)'; ctx.lineWidth = 1.1; ctx.stroke();
      if (active && i === hi) { ctx.fillStyle = `rgba(255,255,255,${0.45 + 0.3 * Math.sin(now / 90)})`; ctx.fill(); }
      const am = a0 + seg / 2, f = (1 + t.k) / 2;
      if (Math.sin(am) > 0.12) {                       // 手前側の穴だけ、文字を読める
        const px = CX + t.rx * f * Math.cos(am), py = t.cy + t.ry * f * Math.sin(am);
        ctx.fillStyle = ink === '#fff' ? '#0e2a55' : ink;
        ctx.font = `900 ${Math.max(8, Math.round((n > 12 ? 10 : 13) * t.rx / 110))}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c.label, px, py);
        if (c.t === 'UP' && (t.key === 't1' || t.key === 't2')) {     // UP の穴は、黄色い輪で目立たせる
          ctx.beginPath(); ctx.ellipse(px, py, 8 + t.rx / 16, 5 + t.ry / 9, 0, 0, TAU);
          ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 2.4; ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function spawnSparks() {
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * TAU, v = 60 + Math.random() * 190;
      sparks.push({ x: CW / 2, y: 120, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.9 + Math.random() * 0.8, c: ['#ffffff', '#7ff3ff', '#ff9ae0', '#ffe14a'][i % 4] });
    }
  }

  // ブリザードラッシュ：吹雪と、連荘数・獲得枚数を、大きな数字で交互に（実機の演出）
  function drawRush(now) {
    if (!rushView) return;
    const A = layer.all;
    ctx.fillStyle = 'rgba(235,250,255,.8)';
    for (let i = 0; i < (A.x0 < 0 ? 160 : 80); i++) {
      const x = A.x0 + ((i * 61 + now * 0.16 * (1 + (i % 3))) % (A.x1 - A.x0)), y = A.y0 + ((i * 37 + now * 0.4 * (1 + (i % 4))) % (A.y1 - A.y0));
      ctx.fillRect(x, y, 2.2, 2.2);
    }
    const alt = Math.floor(rushView.t / 0.9) % 2;
    const text = rushView.round ? (alt ? String(rushView.total) : `${rushView.round}連荘`) : 'RUSH!!';
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 12px system-ui, sans-serif'; ctx.fillStyle = '#bff3ff';
    ctx.fillText(alt && rushView.round ? '獲得コイン' : 'BLIZZARD RUSH', CW / 2, 22);
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#0a3a9a';
    ctx.strokeText(text, CW / 2, 60);
    const g = ctx.createLinearGradient(0, 36, 0, 82);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#8fe8ff');
    ctx.fillStyle = g; ctx.fillText(text, CW / 2, 60);
    ctx.restore();
    if (rushVerdict) {                                    // 継続／終了：入った直後に、画面を横切る帯で、はっきり分ける
      const v = rushVerdict, k = Math.min(1, v.t / 0.18), fade = Math.min(1, (v.life - v.t) / 0.35);
      const cont = v.cont, bh = 120, cy = CH * 0.42, h = bh * (0.4 + 0.6 * k);
      const base = cont ? ['#0f9d86', '#0a6a5a', '#b9fff0'] : ['#a3182c', '#5c0c18', '#ffd0d6'];
      ctx.save(); ctx.globalAlpha = fade;
      const bw = A.x1 - A.x0;
      ctx.fillStyle = base[0]; ctx.fillRect(A.x0, cy - h / 2, bw, h);
      ctx.fillStyle = base[1];                                              // 帯の上下の線と、斜めのしま（継続＝右へ流れる、終了＝止まる）
      ctx.fillRect(A.x0, cy - h / 2, bw, 4); ctx.fillRect(A.x0, cy + h / 2 - 4, bw, 4);
      ctx.save(); ctx.beginPath(); ctx.rect(A.x0, cy - h / 2 + 4, bw, h - 8); ctx.clip();
      ctx.globalAlpha = fade * 0.18; ctx.fillStyle = '#ffffff';
      const off = cont ? (v.t * 90) % 36 : 0;
      for (let x = A.x0 - 40 + off; x < A.x1 + 40; x += 36) { ctx.beginPath(); ctx.moveTo(x, cy + h / 2); ctx.lineTo(x + 14, cy + h / 2); ctx.lineTo(x + 14 + 30, cy - h / 2); ctx.lineTo(x + 30, cy - h / 2); ctx.fill(); }
      ctx.restore();
      ctx.globalAlpha = fade; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 13px system-ui, sans-serif'; ctx.fillStyle = base[2];
      ctx.fillText(cont ? `${v.round} 連荘目　ONE MORE` : `${v.round} 連荘で　OUT`, CW / 2, cy - 38);
      ctx.font = '900 54px system-ui, sans-serif'; ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = base[1];
      const word = cont ? '継続!!' : '終了';
      ctx.strokeText(word, CW / 2, cy + 2); ctx.fillStyle = '#ffffff'; ctx.fillText(word, CW / 2, cy + 2);
      ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = base[2];
      ctx.fillText(cont ? `×${v.m}　+${v.pay}　→ 次の球へ` : `合計 +${v.total} コイン`, CW / 2, cy + 40);
      ctx.restore();
    }
    if (rushView && playing && !rushVerdict) {            // 入る前に分かるように：穴の色の見かた（青緑＝継続、赤＝終了）
      ctx.save(); ctx.textBaseline = 'middle'; ctx.font = '800 12px system-ui, sans-serif';
      const lx = CW / 2 - 92, ly = 90;
      ctx.fillStyle = 'rgba(2,12,30,.7)'; ctx.fillRect(lx - 8, ly - 11, 200, 22);
      ctx.fillStyle = '#2fd6b0'; ctx.fillRect(lx, ly - 5, 10, 10); ctx.fillStyle = '#e8f6ff'; ctx.textAlign = 'left'; ctx.fillText('継続（セーフ）', lx + 15, ly);
      ctx.fillStyle = '#e24a2c'; ctx.fillRect(lx + 106, ly - 5, 10, 10); ctx.fillStyle = '#e8f6ff'; ctx.fillText('終了（OUT）', lx + 121, ly);
      ctx.restore();
    }
    for (const p of sparks) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  // 穴に入ったあとの抽選：×?の数字が回る／トーチチャンスのランプが止まる／ダイヤが1つずつ点く
  const LAMPS = 6, LIT = [0, 1, 3, 4];          // ランプ6つのうち、ペンギンが点灯しているのは4つ（これに止まればアタリ）
  function drawLottery(now) {
    if (!lot) return;
    const p = Math.min(1, lot.t / lot.dur);
    const x = 28, y = 118, w = CW - 56, h = 128;
    ctx.save();
    ctx.fillStyle = 'rgba(4,16,40,.9)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = lot.type === 'torch' ? '#ffd23a' : lot.type === 'dia' ? '#ff7ad8' : '#7ff3ff'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 14px system-ui, sans-serif'; ctx.fillStyle = '#e8f6ff';
    ctx.fillText(lot.type === 'torch' ? 'トーチチャンス！' : lot.type === 'dia' ? 'ダイヤチャンス！' : '×？ 抽選！', CW / 2, y + 20);
    if (lot.type === 'q') {
      const stop = p >= 0.78;
      const slowT = now / (45 + p * p * 260);
      const val = stop ? lot.value : (Math.floor(slowT) % (lot.max - lot.min + 1)) + lot.min;
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#0a3a9a';
      ctx.shadowColor = stop ? '#ffe14a' : '#6ff0ff'; ctx.shadowBlur = stop ? 20 : 8;
      const txt = `×${val}`;
      ctx.strokeText(txt, CW / 2, y + 74); ctx.fillStyle = stop ? '#ffe14a' : '#ffffff'; ctx.fillText(txt, CW / 2, y + 74);
      ctx.shadowBlur = 0;
      if (stop) { ctx.font = '800 13px system-ui, sans-serif'; ctx.fillStyle = '#9fe8ff'; ctx.fillText(`ベット × ${val}`, CW / 2, y + 112); }
    } else if (lot.type === 'torch') {
      const stopped = p >= 0.8;
      const cur = stopped ? lot.stopIdx : Math.floor(now / (60 + p * p * 220)) % LAMPS;
      const gap = (w - 36) / (LAMPS - 1);
      for (let i = 0; i < LAMPS; i++) {
        const lx = x + 18 + gap * i, ly = y + 66, lit = LIT.includes(i), on = i === cur;
        ctx.beginPath(); ctx.arc(lx, ly, 15, 0, TAU);
        ctx.fillStyle = on ? (lit ? '#fff3a0' : '#9fb0c8') : '#12294d'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = on ? '#fff' : '#3a5a90'; ctx.stroke();
        ctx.globalAlpha = lit ? 1 : 0.28; drawPenguin(ctx, lx, ly, 22); ctx.globalAlpha = 1;
      }
      if (stopped) {
        ctx.font = '900 16px system-ui, sans-serif';
        ctx.fillStyle = lot.hit ? '#ffe14a' : '#9fb0c8';
        ctx.fillText(lot.hit ? `アタリ！ ${lot.color === 'y' ? 'イエロー' : 'グリーン'}トーチ獲得` : 'ハズレ…', CW / 2, y + 108);
      }
    } else {
      const lit = lot.k === 0 ? 0 : Math.min(lot.k, Math.floor((p / 0.85) * lot.k + 0.0001));
      const gap = (w - 40) / 7;
      for (let i = 0; i < 8; i++) {
        const dx = x + 20 + gap * i, dy = y + 66, on = i < lit + (lot.have || 0) || i < (lot.have || 0);
        ctx.beginPath(); ctx.moveTo(dx, dy - 16); ctx.lineTo(dx + 12, dy - 3); ctx.lineTo(dx, dy + 14); ctx.lineTo(dx - 12, dy - 3); ctx.closePath();
        ctx.fillStyle = on ? '#ff7ad8' : '#3a2a50'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = on ? '#fff' : '#5a4a78'; ctx.stroke();
      }
      ctx.font = '900 16px system-ui, sans-serif'; ctx.fillStyle = '#ffe14a';
      ctx.fillText(p >= 0.85 ? (lot.k > 0 ? `ダイヤ +${lot.k}個！` : 'ダイヤ なし…') : '抽選中…', CW / 2, y + 108);
    }
    ctx.restore();
  }

  // 「OUT トーチチャンス!!」の表示（1段目でハズレても、トーチを獲得できる）
  function drawTorchPanel() {
    if (!torchShow) return;
    const x = CW - 150, y = CH - 100, a = Math.min(1, torchShow.t * 2);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(4,18,44,.88)';
    ctx.beginPath(); ctx.roundRect(x, y, 138, 56, 10); ctx.fill();
    ctx.strokeStyle = '#7ff3ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 22px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a78d8'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.strokeText('OUT', x + 10, y + 18); ctx.fillText('OUT', x + 10, y + 18);
    ctx.font = '800 11px system-ui, sans-serif'; ctx.fillStyle = '#9fe8ff';
    ctx.fillText('トーチチャンス!!', x + 10, y + 42);
    for (const [k, col, dim] of [[0, '#3ddc5a', torchShow.color !== 'g'], [1, '#ffd23a', torchShow.color !== 'y']]) {
      const tx = x + 98 + k * 20;
      ctx.globalAlpha = a * (dim ? 0.35 : 1);
      ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = dim ? 0 : 10;
      ctx.beginPath(); ctx.moveTo(tx, y + 12); ctx.lineTo(tx + 8, y + 26); ctx.lineTo(tx + 5, y + 42); ctx.lineTo(tx - 5, y + 42); ctx.lineTo(tx - 8, y + 26); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawTower(now) {
    // 背景（暗い青の洞窟に、水色の光）
    ctx.clearRect(0, 0, CW, CH);
    const bg = ctx.createLinearGradient(0, 0, 0, CH);
    bg.addColorStop(0, '#020a24'); bg.addColorStop(0.5, '#06326e'); bg.addColorStop(1, '#0a64b8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CW, CH);

    ctx.save();
    ctx.translate(CW / 2, CH / 2);
    ctx.scale(cam.s, cam.s);
    ctx.translate(-CX, -cam.fy);

    // 光の筋
    for (const [x, w, al] of [[70, 40, 0.10], [150, 70, 0.16], [250, 46, 0.1]]) {
      const lg = ctx.createLinearGradient(0, -20, 0, 330);
      lg.addColorStop(0, `rgba(160,240,255,${al})`); lg.addColorStop(1, 'rgba(160,240,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(x - w / 3, -20); ctx.lineTo(x + w / 3, -20); ctx.lineTo(x + w, 360); ctx.lineTo(x - w, 360); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.45)';                  // 雪
    for (let i = 0; i < 30; i++) {
      const x = (i * 97 + now * 0.012 * (1 + (i % 3))) % CW, y = (i * 53 + now * 0.04 * (1 + (i % 4))) % CH;
      ctx.fillRect(x, y, 1.8, 1.8);
    }
    // 天井の氷柱（吹雪が舞う）
    const sp = ctx.createLinearGradient(0, 8, 0, 110);
    sp.addColorStop(0, 'rgba(210,248,255,0)'); sp.addColorStop(1, 'rgba(210,248,255,.75)');
    ctx.fillStyle = sp;
    ctx.beginPath(); ctx.moveTo(CX - 28, 104); ctx.lineTo(CX - 4, 6); ctx.lineTo(CX + 4, 6); ctx.lineTo(CX + 28, 104); ctx.closePath(); ctx.fill();
    // 段のあいだの氷の柱
    for (let k = 0; k < TIERS.length - 1; k++) {
      const up = TIERS[k], lo = TIERS[k + 1];
      ctx.fillStyle = 'rgba(200,240,255,.24)';
      ctx.beginPath();
      ctx.moveTo(CX - up.rx * 0.85, up.cy + up.ry + up.h);
      ctx.lineTo(CX + up.rx * 0.85, up.cy + up.ry + up.h);
      ctx.lineTo(CX + lo.rx * 0.5, lo.cy);
      ctx.lineTo(CX - lo.rx * 0.5, lo.cy);
      ctx.closePath(); ctx.fill();
    }
    for (const t of TIERS) drawTier(t, t.key === curKey, now);

    // 中央のペンギンと、ホールドされているボール
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    drawPenguin(ctx, CX, TIERS[2].cy - 3, 32);
    if (view.held > 0) {
      ctx.fillStyle = '#9fe8ff'; ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`HOLD ×${view.held}`, CX, TIERS[2].cy + 26);
    }
    for (let k = 0; k < view.held; k++) {
      const x = CX - 22 + k * 22, y = TIERS[2].cy + 8;
      const g = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 6);
      g.addColorStop(0, '#fff'); g.addColorStop(1, '#8fd6ff');
      ctx.beginPath(); ctx.arc(x, y, 5.5, 0, TAU); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(0,40,90,.6)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // 矢印と、段の吹き出し
    arrow(40, TIERS[3].cy - 6, 54, TIERS[2].cy + 12, -16);
    arrow(86, TIERS[2].cy - 16, 112, TIERS[1].cy + 8, -14);
    arrow(CX + 38, TIERS[1].cy - 22, CX + 56, TIERS[0].cy + 12, 10);
    bubble(52, TIERS[3].cy + 44, '1段目', 80, TIERS[3].cy + 20, curKey === 't1');
    bubble(46, TIERS[2].cy - 24, '2段目', 78, TIERS[2].cy - 2, curKey === 't2');
    bubble(CX + 104, TIERS[1].cy - 40, '3段目', CX + 70, TIERS[1].cy - 8, curKey === 't3');

    // ボール
    if (playing && pb && phase !== 'travel') {
      const t = TIERS.find((k) => k.key === pb.key), { phi, ratio } = ballPolar();
      const a = wheelRot * t.spd + phi;
      const x = CX + t.rx * ratio * Math.cos(a), y = t.cy + t.ry * ratio * Math.sin(a) - pb.hopAmp * 3;
      const br = 3.8 + 5.2 * t.rx / 152;
      ctx.fillStyle = 'rgba(0,20,50,.35)';
      ctx.beginPath(); ctx.ellipse(x, y + br * 0.7, br, br * 0.4, 0, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(x - br * 0.3, y - br * 0.4, 1, x, y, br);
      g.addColorStop(0, '#fff'); g.addColorStop(1, '#9cc4e8');
      ctx.beginPath(); ctx.arc(x, y, br, 0, TAU); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(0,30,70,.55)'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();

    drawHud(now);
  }


  /* ───── ドパドパ演出：メダルが噴き出す・降りそそぐ／擬音／光／数字のカウントアップ ───── */
  const MED_MAX = 480;
  const roomy = () => Math.min(2.2, (layer.view.x1 - layer.view.x0) / CW);      // 画面が広いときは、広がりと枚数を増やす
  const rr = (a, b) => a + Math.random() * (b - a);

  function fxSpout(n, power = 0.6, quiet = false) {                      // 下の受け皿から、メダルが、ドパドパと噴き出す
    for (let i = 0; i < n && meds.length < MED_MAX; i++) {
      const sp = rr(0.5, 1) * (0.6 + power);
      meds.push({ x: CW / 2 + rr(-26, 26), y: layer.view.y1 - 26, vx: rr(-1, 1) * (70 + 190 * power) * roomy(), vy: -(420 + 560 * sp * power + rr(0, 140)), a: rr(0, TAU), va: rr(-9, 9), ph: rr(0, TAU), vph: rr(6, 14), s: rr(8.5, 11.5), t: 0, rest: false });
    }
    if (quiet) return;                                       // ラッシュ中の、続けて出る分は、音を鳴らしすぎない
    HySfx.pour(n, power);
  }

  function fxRain(n) {                                    // 上から、メダルが、降りそそぐ
    const V = layer.view; n = Math.round(n * roomy());
    for (let i = 0; i < n && meds.length < MED_MAX; i++) {
      meds.push({ x: rr(V.x0 + 6, V.x1 - 6), y: V.y0 + rr(-70, -8), vx: rr(-30, 30), vy: rr(60, 260), a: rr(0, TAU), va: rr(-7, 7), ph: rr(0, TAU), vph: rr(5, 12), s: rr(8, 11), t: 0, rest: false });
    }
  }

  function fxPop(text, big = 1) {                         // 「ドパッ！」などの、擬音の文字
    pops.push({ text, x: CW / 2 + rr(-16, 16), y: CH * 0.62, t: 0, life: 1.1, rot: rr(-0.18, 0.18), big });
  }

  function fxSparkle(x, y, n, color) {                    // 火花
    for (let i = 0; i < n; i++) {
      const a = rr(0, TAU), v = rr(60, 240);
      sparks2.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, life: rr(0.5, 1.1), c: color });
    }
  }

  // 画面が光る演出の、門番：どの光（全画面の白・画面のふちの色）も、500ミリ秒に1回まで（＝1秒に2回以下）。ドキドキ中は光らせない。「控えめ」では、光らせない
  let lastFlashT = -1e9;
  function flashAllowed() {
    if (!flashMode) return false;
    const n = performance.now();
    if (n - lastFlashT < 500 || stage.classList.contains('tense')) return false;
    lastFlashT = n;
    return true;
  }
  function fxFlash(a) { if (flashAllowed()) flashA = Math.max(flashA, Math.min(a, 0.45)); }

  // ギラギラ演出（パチンコ風）：きらめく星・光の筋・後光・ラッシュ中の周りのランプ。
  // 全画面の高速な点滅ではなく、小さな光と、ゆっくりした動きで見せる（光の筋は、500ミリ秒に1回まで）。「控えめ」では、出さない
  const GLITTER = ['#fff7c2', '#ffd24a', '#ffffff', '#9be8ff', '#ff9ad5', '#ffb23a', '#b9ff7a', '#c8a6ff'];
  function fxGlitter(n) {
    if (!flashMode) return;
    const V = layer.view; n = Math.round(n * 1.9);
    for (let i = 0; i < n && stars.length < 240; i++) stars.push({ x: rr(V.x0 + 6, V.x1 - 6), y: rr(V.y0 + 6, V.y1 - 6), s: rr(8, 22), t: -rr(0, 0.35), life: rr(0.8, 1.6), c: GLITTER[(Math.random() * GLITTER.length) | 0] });
  }
  function fxSweep() {
    if (!flashMode) return;
    const n = performance.now();
    if (n - lastSweepT < 500) return;
    lastSweepT = n; sweeps.push({ t: 0 });
  }
  function fxBurst(sec) { if (flashMode) burst = Math.max(burst, sec * 1.4); }
  function fxGlare(star, sec, sweep) { fxGlitter(star); fxBurst(sec); if (sweep) fxSweep(); }

  // 払い出しの大きさ（ベット何枚ぶんか）に合わせて、演出を大きく
  function fxPayout(s) {
    if (s.pay <= 0) return;
    const mult = s.pay / Math.max(1, bet);
    fxSpout(Math.round(Math.min(150, 4 + mult * 7)), Math.min(1, 0.4 + mult / 14));
    if (mult >= 12) { fxPop('ドパドパドパ!!', 1.3); fxFlash(0.55); fxRain(40); HySfx.win(3); fxGlare(70, 1.8, true); }
    else if (mult >= 6) { fxPop('ドパドパ!!', 1.1); fxFlash(0.35); HySfx.win(2); fxGlare(40, 1.1, true); }
    else if (mult >= 3) { fxPop('ドパッ!', 0.9); HySfx.win(1); fxGlare(22, 0.7, mult >= 4); }
  }

  function fxUpdate(dt) {
    const V = layer.view;
    for (const m of meds) {
      m.t += dt; m.ph += m.vph * dt;
      if (m.rest) { m.vx *= Math.pow(0.02, dt); m.x += m.vx * dt; continue; }
      m.vy += 1100 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.a += m.va * dt;
      if (m.x < V.x0 + 4) { m.x = V.x0 + 4; m.vx = Math.abs(m.vx) * 0.5; } else if (m.x > V.x1 - 4) { m.x = V.x1 - 4; m.vx = -Math.abs(m.vx) * 0.5; }
      const floor = V.y1 - (V.x0 < 0 ? 4 : 24) - (m.s * 0.25);
      if (m.y > floor && m.vy > 0) {
        if (m.vy > 160) { m.y = floor; m.vy = -m.vy * 0.36; m.va *= 0.6; }
        else { m.y = floor; m.vy = 0; m.rest = true; }
      }
    }
    const restMax = rushView ? 4.5 : 2.2;                    // ラッシュ中は、積もったメダルが、長く残る
    meds = meds.filter((m) => m.t < (m.rest ? restMax : 6) && m.y < V.y1 + 40);
    for (const p of pops) p.t += dt;
    pops = pops.filter((p) => p.t < p.life);
    for (const p of sparks2) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; }
    sparks2 = sparks2.filter((p) => p.t < p.life);
    flashA = Math.max(0, flashA - dt * 1.6);
    glT += dt;
    for (const p of stars) p.t += dt;
    stars = stars.filter((p) => p.t < p.life);
    for (const p of sweeps) p.t += dt;
    sweeps = sweeps.filter((p) => p.t < 0.85);
    burst = Math.max(0, burst - dt);
    burstA += ((burst > 0 && flashMode ? 1 : 0) - burstA) * Math.min(1, dt * 3.5);                  // 後光は、ゆっくり、現れて、ゆっくり、消える（点滅ではない）
    if (playing && rushView && !rushView.done && flashMode) {                                            // ラッシュ中は、ずっと、星がきらめく
      glAcc += dt * (20 + Math.min(30, (rushView.round || 0) * 3)); const k = Math.floor(glAcc); if (k > 0) { glAcc -= k; fxGlitter(k); }
    }
    // ブリザードラッシュ中は、連荘が増えるほど、ずっとメダルが降る
    if (playing && rushView && !rushView.done) {
      rainAcc += dt * (24 + Math.min(110, (rushView.round || 0) * 9));          // ラッシュ中は、最初から、たくさん降り、連荘が増えるほど、増える
      const k = Math.floor(rainAcc); if (k > 0) { rainAcc -= k; fxRain(k); }
      spoutT -= dt;
      if (spoutT <= 0) { spoutT = 0.32; fxSpout(6 + Math.min(18, rushView.round || 0), 0.55, true); }        // 下からも、ずっと、噴き出す
    }
    // メダル枚数の表示は、増えた分を、ドパドパと数え上げる
    const target = Wallet.get();
    if (ledShown < 0) ledShown = target;
    if (ledShown !== target) {
      const diff = target - ledShown;
      ledShown += Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, dt * 7)));
      if (Math.sign(target - ledShown) !== Math.sign(diff)) ledShown = target;
      $('#hyLedCredit').textContent = String(Math.max(0, Math.round(ledShown))).padStart(5, '0');
      if (performance.now() - countT > 55) { countT = performance.now(); HySfx.count(); }
    }
  }

  function drawGlare() {
    const A = layer.all, V = layer.view, far = Math.max(560, Math.hypot(A.x1 - A.x0, A.y1 - A.y0));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (burstA > 0.02) {                                                  // 後光：ゆっくり回る、光の筋
      const n = 20, cx = CW / 2, cy = CH * 0.52;
      for (let L = 0; L < 2; L++) {
        const a0 = glT * (L ? -0.35 : 0.5), hue = (glT * 45 + L * 140) % 360;
        ctx.fillStyle = L ? `hsla(${hue},95%,62%,${0.2 * burstA})` : `rgba(255,208,90,${0.3 * burstA})`;
        ctx.beginPath();                                                // 10本の筋を、1回で塗る
        for (let i = 0; i < n; i += 2) {
          const a = a0 + (i / n) * TAU, b = a0 + ((i + 1) / n) * TAU;
          ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far); ctx.lineTo(cx + Math.cos(b) * far, cy + Math.sin(b) * far); ctx.closePath();
        }
        ctx.fill();
      }
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, 190);                         // 中心の、金色の輝き
      gr.addColorStop(0, `rgba(255,236,160,${0.22 * burstA})`); gr.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = gr; ctx.fillRect(cx - 190, cy - 190, 380, 380);
    }
    for (const sw of sweeps) {                                            // 光の筋：斜めに、さっと、流れる
      const hh = (A.y1 - A.y0) * 1.2, x = A.x0 - 140 - hh * 0.2 + (sw.t / 0.85) * (A.x1 - A.x0 + 280 + hh * 0.4);
      ctx.save(); ctx.translate(x, (A.y0 + A.y1) / 2); ctx.rotate(-0.45);
      const g = ctx.createLinearGradient(-70, 0, 70, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.35, 'rgba(255,230,150,0.35)'); g.addColorStop(0.5, 'rgba(255,255,235,0.7)'); g.addColorStop(0.65, 'rgba(160,230,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(-70, -hh, 140, hh * 2);
      ctx.restore();
    }
    for (const p of stars) {                                              // きらめく星（四角い光）：1つ1つの点滅は、ゆっくり
      if (p.t < 0) continue;
      const r = p.s * Math.sin(Math.PI * p.t / p.life) * 1.5;
      if (r < 0.9) continue;
      ctx.drawImage(starArt(p.c), p.x - r, p.y - r, r * 2, r * 2);
    }
    if (playing && rushView && !rushView.done) {                          // ラッシュ中：画面のまわりを、ランプが走る（1つのランプは、1秒に2回以下）
      for (let R = 0; R < 2; R++) {                                       // 外と内の、2周：逆向きに走る
        const m = R ? 15 : 5, w = V.x1 - V.x0 - 2 * m, h = V.y1 - V.y0 - 2 * m, gap = 18, per = 2 * (w + h), cnt = Math.floor(per / gap), step = Math.floor(glT * 12) * (R ? -1 : 1);
        for (let i = 0; i < cnt; i++) {
          if ((((i - step) % 6) + 6) % 6 > 2) continue;
          let d = (i * gap) % per, x, y;
          if (d < w) { x = m + d; y = m; } else if ((d -= w) < h) { x = m + w; y = m + d; } else if ((d -= h) < w) { x = m + w - d; y = m + h; } else { d -= w; x = m; y = m + h - d; }
          x += V.x0; y += V.y0;
          const hue = (i * 14 + glT * 60) % 360;
          ctx.fillStyle = `hsla(${hue},100%,${R ? 62 : 70}%,.95)`;
          ctx.beginPath(); ctx.arc(x, y, R ? 3 : 4, 0, TAU); ctx.fill();
          ctx.fillStyle = `hsla(${hue},100%,65%,.3)`; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // メダルと星は、たくさん出るので、絵を先に作っておいて、貼るだけにする
  const sprite = (s, f) => { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.translate(s / 2, s / 2); f(x, s / 2); return c; };
  let medArt = null; const starArts = {};
  const medalArt = () => medArt || (medArt = sprite(64, (x) => { for (const [c, dx, dy, rx, ry] of [['#a87410', 0, 3, 29, 26.7], ['#f2c14a', 0, 0, 29, 26.7], ['#ffe9a0', -7, -8, 13, 7.5]]) { x.fillStyle = c; x.beginPath(); x.ellipse(dx, dy, rx, ry, 0, 0, TAU); x.fill(); } }));
  const starArt = (c) => starArts[c] || (starArts[c] = sprite(96, (x, q) => {
    const r = q / 1.5, pt = (k) => { x.beginPath(); x.moveTo(0, -k); x.quadraticCurveTo(0, 0, k, 0); x.quadraticCurveTo(0, 0, 0, k); x.quadraticCurveTo(0, 0, -k, 0); x.quadraticCurveTo(0, 0, 0, -k); x.fill(); };
    x.fillStyle = c; x.globalAlpha = 0.28; x.beginPath(); x.arc(0, 0, q, 0, TAU); x.fill(); x.globalAlpha = 1; pt(r); x.beginPath(); x.arc(0, 0, r * 0.3, 0, TAU); x.fill(); x.rotate(Math.PI / 4); x.globalAlpha = 0.7; pt(r * 0.6);
  }));

  function drawFx() {
    const restMaxNow = rushView ? 4.5 : 2.2, art = medalArt();
    if (flashA > 0.01) { const A = layer.all; ctx.fillStyle = `rgba(255,248,220,${flashA * 0.55})`; ctx.fillRect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0); }
    if (flashMode) drawGlare();
    for (const m of meds) {                                // メダル（くるくる回りながら）
      const w = Math.max(1.5, m.s * Math.abs(Math.cos(m.ph))), h = m.s;
      ctx.globalAlpha = m.rest ? Math.max(0, Math.min(1, (restMaxNow - m.t) / 0.8)) : 1;
      ctx.drawImage(art, m.x - w * 1.1, m.y - h * 1.2, w * 2.2, h * 2.4);
    }
    ctx.globalAlpha = 1;
    for (const p of sparks2) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.c; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    ctx.globalAlpha = 1;
    for (const p of pops) {                                // 擬音
      const k = Math.min(1, p.t / 0.14), sc = (0.4 + 0.75 * k + 0.06 * Math.sin(p.t * 22)) * p.big, a = Math.min(1, (p.life - p.t) / 0.3);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y - p.t * 26); ctx.rotate(p.rot); ctx.scale(sc, sc);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.lineWidth = 9; ctx.strokeStyle = '#5a2200'; ctx.strokeText(p.text, 0, 0);
      ctx.lineWidth = 4; ctx.strokeStyle = '#fff3c0'; ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = '#ff8a1a'; ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }

  function drawHud(now) {
    drawRush(now);
    drawLottery(now);
    drawTorchPanel();
    // 結果の表示（下の帯）
    ctx.fillStyle = 'rgba(4,18,44,.78)';
    ctx.beginPath(); ctx.roundRect(12, CH - 34, CW - 24, 26, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(127,243,255,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.fillStyle = '#9fd8ff'; ctx.font = '800 12px system-ui, sans-serif';
    const tn = (TIERS.find((k) => k.key === curKey) || {}).name || '';
    ctx.fillText(playing ? tn : '氷山クルーン', 24, CH - 21);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(center[1] || (playing ? center[0] : 'ボールを発射！'), CX, CH - 21, 150);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd45e'; ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText(playing && center[1] ? center[0] : '', CW - 24, CH - 21, 90);
    const fo = forceOn();                                  // 確定UPが、ONの間は、画面にも、はっきり出す
    if (fo.length) {
      ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(122,36,24,.9)'; ctx.fillRect(8, 8, 98, 22);
      ctx.fillStyle = '#fff'; ctx.font = '900 12px system-ui, sans-serif'; ctx.fillText('確定UP中', 14, 19);
      for (let i = 0; i < 3; i++) {
        const on = force[FORCE_KEYS[i]], x = 66 + i * 13;
        ctx.fillStyle = on ? '#ffb08a' : 'rgba(255,255,255,.25)'; ctx.fillRect(x, 14, 10, 10);
        ctx.fillStyle = on ? '#5a1608' : '#12306a'; ctx.font = '800 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + 5, 19.5); ctx.textAlign = 'left';
      }
      ctx.restore();
    }
    drawFx();                                              // メダル・擬音・光は、いちばん上に重ねる
  }

  /* ───── 表示の更新 ───── */
  const dots = (n, max, on = '●', off = '○') => on.repeat(Math.min(n, max)) + off.repeat(Math.max(0, max - n));
  const setBtn = $('#hySet'), setPanel = $('#hySetPanel');
  function renderForce() {
    const on = forceOn();
    $('#hySetState').textContent = on.length ? `確定UP：${on.map((k) => k.slice(1)).join('・')}段目` : noForce ? '確定UP：使えません' : '確定UP：なし';
    setBtn.classList.toggle('on', on.length > 0);
    $$('.hy-sw[data-force]').forEach((b) => {
      const k = b.dataset.force, v = !!force[k];
      b.setAttribute('aria-checked', String(v)); b.querySelector('b').textContent = v ? 'ON' : 'OFF';
    });
  }
  const flBtn = $('#hyFlash');
  const renderFlash = () => { flBtn.querySelector('b').textContent = flashMode ? 'ふつう' : '控えめ'; stage.classList.toggle('calm', !flashMode); };
  flBtn.addEventListener('click', () => { flashMode = flashMode ? 0 : 1; renderFlash(); save(); });
  renderFlash();
  const lvBtn = $('#hySfxLv');
  const SFX_NAMES = ['', 'ふつう', '大', '特大'];
  lvBtn.addEventListener('click', () => { sfxLv = sfxLv % 3 + 1; HySfx.setLevel(sfxLv); lvBtn.querySelector('b').textContent = SFX_NAMES[sfxLv]; save(); HySfx.win(2); });
  lvBtn.querySelector('b').textContent = SFX_NAMES[sfxLv];
  setBtn.addEventListener('click', () => { setPanel.hidden = !setPanel.hidden; setBtn.setAttribute('aria-expanded', String(!setPanel.hidden)); });
  $$('.hy-sw[data-force]').forEach((b) => b.addEventListener('click', () => { if (noForce) return; const k = b.dataset.force; force[k] = !force[k]; save(); renderStatus(); }));
  if (noForce) {
    $$('.hy-sw[data-force]').forEach((b) => { b.disabled = true; });
    $('p', setPanel).textContent = 'チャレンジ中は、確定でUPとラッシュ入りを使えません。';
  }

  function renderStatus() {
    renderForce();
    $('#hyHeld').textContent = dots(view.held, 3);
    $('#hyTy').textContent = dots(view.ty, 3) + (st.yellow ? ' ✓' : '');
    $('#hyTg').textContent = dots(view.tg, 3) + (st.green ? ' ✓' : '');
    $('#hyDia').textContent = view.dia;
    $('#hyLedCredit').textContent = String(Math.round(ledShown >= 0 ? ledShown : Wallet.get())).padStart(5, '0');      // 増えたぶんは、数え上げる（fxUpdate）
    $('#hyLedBet').textContent = bet;
    betBtnN.textContent = bet;
    camName.textContent = (CAMS.find((c) => c[0] === camMode) || CAMS[0])[1];
    stage.dataset.tier = curKey;
    torchEls.forEach((el, i) => {
      const yellow = i < 3, k = yellow ? i : i - 3, got = yellow ? view.ty : view.tg, ready = yellow ? st.yellow : st.green;
      el.classList.toggle('on', ready || k < got);
      el.classList.toggle('ready', ready);
    });
    diaEls.forEach((el, i) => el.classList.toggle('on', i < view.dia));
    goBtn.disabled = playing;
    betBtns.forEach((b) => { const on = +b.dataset.hybet === bet; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); b.disabled = playing; });
    autoBtn.setAttribute('aria-pressed', String(auto));
    autoBtn.classList.toggle('active', auto);
    fastBtn.setAttribute('aria-pressed', String(fast));
    fastBtn.classList.toggle('active', fast);
    $('#hyIn').textContent = stats.ins.toLocaleString('ja-JP');
    $('#hyWon').textContent = stats.won.toLocaleString('ja-JP');
    const net = stats.won - stats.ins;
    const netEl = $('#hyNet');
    netEl.textContent = (net > 0 ? '+' : '') + net.toLocaleString('ja-JP');
    netEl.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    $('#hyRush').textContent = stats.rushes;
    $('#hyBest').textContent = stats.best;
  }

  function say(t) { msg.textContent = t; }

  function big(title, sub) {
    bigT.textContent = title; bigS.textContent = sub;
    bigEl.hidden = false;
    bigEl.classList.remove('show');
    void bigEl.offsetWidth;
    bigEl.classList.add('show');
    clearTimeout(bigTimer);
    bigTimer = setTimeout(() => { bigEl.hidden = true; }, 2200);
  }

  /* ───── ボールの進行：発射 → 皿を転がる（物理）→ 穴に入る → 結果 → 次の段へ（ゲート） ───── */
  // 次の皿へ、どこを通って入るか
  function travelKindFor(ask, prev) {
    if (!prev) return 'launch';                                      // 発射口から、1段目へ
    if (ask.ask === 't2' && !ask.redraw) return 'ramp12';            // 1段目のUP → スロープ
    if (ask.ask === 't3' && prev.kind === 'up') return 'ramp23';     // 2段目のUP → リフター
    if (ask.ask === 't3') return 'lift';                             // 残りのボール（ホールド）が、中央から上がる
    if (ask.ask === 't2') return 'center2';                          // 3段目を終えたボールが、中央から2段目へ戻る（再抽選）
    return 'column';                                                 // ブリザードラッシュ：中央の柱から、天井へ
  }

  function beginAsk(v) {
    if (v.ask === 't3' && multi && v.ball > 1) {         // 2球目以降：すでに皿に乗って、止まっている
      askKey = 't3'; curKey = 't3';
      pb = multi.pbs[v.ball - 1]; hi = multi.idxs[v.ball - 1]; HySfx.land();
      handle(gen.next(multi.idxs[v.ball - 1]));
      return;
    }
    if (v.ask !== 't3') multi = null;
    if (v.ask === 't3' && v.balls > 1) { startMulti(v); return; }
    askKey = v.ask; curKey = askKey; hi = -1; askRedraw = !!v.redraw;
    const kind = travelKindFor(v, prevStep), E = HyozanPhys.ENTRY;
    const inner = !(kind === 'launch' || kind === 'ramp12' || kind === 'ramp23');
    const rnd = Math.random;
    trav = {
      kind, t: 0, inner,
      dur: g3 ? (kind === 'launch' ? 0.8 : inner ? 0.9 : 1.9) : 0.25,      // スロープ・リフター（エスカレーター）は、一定の速さで、ゆっくり上がる
      phiWorld: kind === 'launch' ? E.launch : kind === 'ramp12' ? E.ramp12 : kind === 'ramp23' ? E.ramp23 : rnd() * TAU,
      v0: inner ? 5 + rnd() * 6 : kind === 'launch' ? 15 + rnd() * 7 : kind === 'ramp12' ? 13 + rnd() * 6 : 11 + rnd() * 5,
      dir: inner ? (rnd() < 0.5 ? 1 : -1) : 1,
    };
    if (forcedNow(askKey)) {                                              // 確定UP：位置合わせ（皿の回転）と、止まる時間が安定する入り方
      if (inner && FORCE_IN[askKey]) { trav.phiWorld = 5.2; trav.dir = 1; trav.v0 = FORCE_IN[askKey].v0; }
      else if (askKey === 't3') trav.v0 = 5 + rnd() * 2;
      forceAlign(askKey, trav.dur, inner && !!FORCE_IN[askKey]);
    }
    pb = null; phase = 'travel';
    center = [askKey === 't4' ? '天井 ブリザードラッシュ' : `${{ t1: '1', t2: '2', t3: '3' }[askKey]}段目`, ''];
    renderStatus();
  }

  // 複数球抽選：2段目のUPに入ると、ホールドされていたボールと、いっしょに、3段目の皿へ（最大4球）
  function startMulti(v) {
    askKey = 't3'; curKey = 't3'; hi = -1; pb = null; trav = null; askRedraw = false;
    const E = HyozanPhys.ENTRY, rnd = Math.random;
    multi = { n: v.balls, pbs: [], idxs: [], trav: [], blk: [], settleT: 0 };
    for (let b = 0; b < v.balls; b++) {
      const rim = b === 0;                                       // 1球目は、リフター。ホールドの球は、中央から
      multi.trav.push({
        kind: rim ? 'ramp23' : 'lift', inner: !rim, t: g3 ? -b * 0.6 : 0, dur: g3 ? (rim ? 1.9 : 0.9) : 0.25,
        phiWorld: rim ? E.ramp23 : rnd() * TAU, v0: rim ? 11 + rnd() * 5 : 5 + rnd() * 6, dir: rim ? 1 : (rnd() < 0.5 ? 1 : -1),
      });
    }
    if (force.t3) { multi.trav[0].v0 = 5 + rnd() * 2; forceAlign('t3', multi.trav[0].dur); }          // 確定：1球目は、位置合わせ
    view.slots = []; view.held = 0;                              // ホールドの穴から、ボールが出ていく
    center = ['3段目', '']; phase = 'multi';
    renderStatus();
  }

  // ボールどうしが、ぶつかる（同じ重さの、はね返り）
  function collideBalls(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d >= 0.95 || d < 1e-6) return;
    const nx = dx / d, nz = dz / d, rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    const push = (0.95 - d) / 2;
    a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
    if (rel < 0) { a.vx += rel * nx; a.vz += rel * nz; b.vx -= rel * nx; b.vz -= rel * nz; }
  }

  function startRoll() {
    const T = HyozanPhys.TIER[askKey];
    pb = HyozanPhys.create(askKey, { mode: trav.inner ? 'inner' : 'rim', phiWorld: trav.phiWorld, dir: trav.dir, v0: trav.v0, rot0: wheelRot * T.spd, blocked: blockedFor(askKey) }, Math.random, HyozanCore);
    spinMul = spinTarget = 1;                                  // ボールが乗ったら、皿は、ふつうの速さに
    phase = 'roll';
  }

  // 流れが返したものを受ける：結果（ステップ）なら表示して少し止まり、次の穴が必要なら、次のボールを動かす
  function handle(r) {
    if (r.done) { finishBall(); return; }
    const v = r.value;
    if (v.step) {
      const lk = lotteryKindOf(v.step);
      if (lk) { startLottery(lk, v.step); return; }       // 抽選の演出を、先に見せる
      commitStep(v.step);
      return;
    }
    beginAsk(v);
  }

  // 穴に入ったあとの抽選があるのは、トーチチャンス・ダイヤチャンス・×?の穴
  function lotteryKindOf(s) {
    if (s.kind === 'torch') return 'torch';
    if (s.kind === 'dia') return 'dia';
    const c = HyozanCore.TABLES[s.wheel][s.i];
    if ((c.t === 'Q' || c.t === 'CQ') && s.m > 0) return 'q';
    return null;
  }

  function startLottery(kind, s) {
    pendingStep = s; phase = 'lottery';
    const dur = fast ? 0.7 : 1.9;
    lot = { type: kind, t: 0, dur, step: s };
    if (kind === 'q') { lot.value = s.m; lot.min = s.wheel === 't4' ? 2 : 1; lot.max = 10; }
    else if (kind === 'torch') {
      lot.hit = s.hit; lot.color = s.color;
      const pool = s.hit ? LIT : [0, 1, 2, 3, 4, 5].filter((i) => !LIT.includes(i));
      lot.stopIdx = pool[Math.floor(Math.random() * pool.length)];
    } else { lot.k = s.k; lot.have = view.dia; }
    lot.nextTick = 0;
  }

  function commitStep(s) {
    applyStep(s); prevStep = s;
    phase = 'hold'; holdLeft = s.wheel === 't4' ? 0.6 : (multi ? 0.75 : 1.1);
  }

  function onLanded() { handle(gen.next(pb.idx)); }

  function applyStep(s) {
    hi = s.i;
    const label = HyozanCore.TABLES[s.wheel][s.i].label;
    let line = '';
    let head = label;
    if (s.pay > 0) {
      ballWin += s.pay;
      Wallet.add(s.pay);
      stats.won += s.pay;
      prog('won', s.pay); prog('payout', s.pay);
      xp(Math.min(10, 1 + Math.floor(s.pay / Math.max(1, bet))));
      fxPayout(s);
    }
    switch (s.kind) {
      case 'up':
        fxSparkle(CW / 2, CH * 0.5, 36, '#9be8ff'); fxFlash(0.18); fxGlare(26, 0.8, true);
        HySfx.up();
        line = s.wheel === 't1' ? 'UP　2段目へ' : `UP　3段目へ（ボール${s.balls}球${s.noHold ? '・ホールドなし→トーチ全点灯' : ''}）`;
        if (s.wheel === 't2') view.held = 0;
        break;
      case 'torch':
        if (!s.hit) { HySfx.lose(); line = 'トーチ　ハズレ（ペンギンが点灯せず）'; head = 'ハズレ'; break; }
        HySfx.reach();
        fxSparkle(CW / 2, CH * 0.45, 40, s.color === 'y' ? '#ffd23a' : '#5dff8a');
        view.ty = s.ty; view.tg = s.tg;
        torchShow = { t: 1.8, color: s.color, got: s.got };
        if (s.got) { big('BONUS!', s.color === 'y' ? '3段目 3倍以上 確定!' : 'ダイヤボーナス ×2倍!'); fxSpout(60, 0.9); fxPop('ドパドパ!!', 1.1); fxFlash(0.4); fxGlare(50, 1.4, true); }
        line = `トーチ　${s.color === 'y' ? 'イエロー' : 'グリーン'}獲得` + (s.got ? (s.color === 'y' ? '　→ イエロートーチボーナス！ 次の3段目は3倍以上' : '　→ グリーントーチボーナス！ 次のダイヤボーナスが2倍') : '');
        break;
      case 'out':
        HySfx.lose();
        line = `OUT（ダイヤチャレンジは10枚以上のベット）`;
        head = 'OUT';
        break;
      case 'dia':
        view.dia = s.dia;
        line = `ダイヤ +${s.k}個（${s.full ? '8個そろった' : `${s.dia}/8`}）` + (s.full ? `　ボーナス +${s.bonus}` : '');
        if (s.full) { HySfx.win(3); big('DIAMOND!', `+${s.bonus} コイン`); fxRain(100); fxPop('ドパドパドパ!!', 1.3); fxFlash(0.6); fxSparkle(CW / 2, CH * 0.45, 60, '#9be8ff'); fxGlare(90, 2.2, true); } else { HySfx.dia(s.k); fxSparkle(CW / 2, CH * 0.5, 14 + 6 * s.k, '#9be8ff'); }
        break;
      case 'hold':
        view.held = s.heldN; view.slots = s.slots.slice();
        HySfx.hold();
        line = `${label} ホールド` + (s.held ? `　ボールが残ります（${s.heldN}/3）` : '　（ホールドはいっぱい）') + `　+${s.pay}`;
        break;
      case 'enter':
        fxRain(120); fxSpout(60, 1); fxPop('ドバァァッ!!', 1.3); fxFlash(0.6); fxSparkle(CW / 2, CH * 0.4, 60, '#bff3ff'); fxGlare(100, 2.4, true);
        HySfx.enter(); HySfx.rush(true, 0); buzzSafe([60, 40, 100]);
        line = 'ブリザードラッシュ';
        big('BLIZZARD RUSH!!', '天井へ');
        stats.rushes++; prog('blizzard'); xp(20);
        rushTotal = 0;
        rushView = { t: 0, round: 0, total: 0 };
        break;
      case 'mult':
        if (s.pay <= 0) HySfx.tick(0.4);
        line = `${s.balls ? `${s.ball}球目/${s.balls}球　` : ''}${label}${s.yellow ? '（イエロー効果で3倍以上）' : ''}　+${s.pay}`;
        break;
      case 'rush':
        rushTotal += s.pay;
        head = `${s.round}連荘`;
        if (s.end) { HySfx.end(); HySfx.rush(false); buzzSafe([120, 60, 200]); } else { HySfx.cont(); HySfx.rush(true, s.round); buzzSafe(25); }
        flashStage(s.end ? 'rend' : 'rcont');
        line = `${s.round}連荘　×${s.m}${s.dbl ? '（10連荘以降は2倍）' : ''}　+${s.pay}` + (s.end ? `　ラッシュ終了　合計 +${rushTotal}` : '　継続');
        prog('rush', s.round);
        if (rushView) { rushView.round = s.round; rushView.total = rushTotal; if (s.end) spawnSparks(); }
        if (s.end) { fxSpout(120, 1); fxRain(90); fxPop('ドバドバドバ!!!', 1.4); fxFlash(0.7); fxSparkle(CW / 2, CH * 0.45, 70, '#ffe27a'); fxGlare(60, 1.4, true); }
        else fxGlare(24 + Math.min(40, s.round * 4), 0.7, true);
        if (!s.end && s.round >= 3) fxPop(`${s.round}連荘!`, 0.9 + Math.min(0.5, s.round * 0.04));
        rushVerdict = { t: 0, life: s.end ? 2.4 : 2.0, cont: !s.end, round: s.round, m: s.m, pay: s.pay, total: rushTotal };
        if (s.round > stats.best) stats.best = s.round;
        if (s.end) xp(s.round * 2);                                  // 終了の表示は、rushVerdict（画面の中ほど）で、大きく出す
        break;
      default:
    }
    if (s.redraw) line = `再抽選（2段目に戻る）：${line}`;
    center = [head, s.pay > 0 ? `+${s.pay}` : ''];
    say(line);
    renderStatus();
  }

  let flashT = 0;
  function flashStage(cls) {                                      // 画面のふちを、継続＝青緑、終了＝赤に、光らせる
    if (!flashAllowed()) return;
    stage.classList.remove('rcont', 'rend'); void stage.offsetWidth; stage.classList.add(cls);
    clearTimeout(flashT); flashT = setTimeout(() => stage.classList.remove('rcont', 'rend'), 1100);
  }

  function buzzSafe(p) { try { Haptics.buzz(p); } catch { /* 振動が使えなくても遊べる */ } }

  function update(dt0) {
    // 勢いが落ちて、内側の壁の穴に近づいたら、ゆっくり（スローモーション）、ボールに寄る。入った穴は、そのまま寄って見せる
    let tsT = 1, focusT = 0;
    if (playing && pb && (phase === 'roll' || phase === 'settle' || phase === 'hold')) {
      if (phase === 'roll') {
        const sp = Math.hypot(pb.vx, pb.vz), r = Math.hypot(pb.x, pb.z);
        if (sp < 7 && r < pb.Ri + 3.5) { focusT = 1; if (!fast && sp < 4.5) tsT = 0.45; }
        if (pb.tense > 0.02) { focusT = 1; if (!fast) tsT = 0.3; }       // 止まりかけ：入るかどうか、ゆっくり、ドキドキ
      } else focusT = 1;
    }
    if (playing && phase === 'lottery') focusT = 1;
    if (playing && camMode === 'follow') focusT = 1;                  // ボール追尾：ずっと、ボールを追う
    timeScale += (tsT - timeScale) * (1 - Math.exp(-8 * dt0));
    focus += (focusT - focus) * (1 - Math.exp(-5 * dt0));
    const dt = (fast ? dt0 * 2.2 : dt0) * timeScale;       // 倍速：皿もボールも、速く進める
    if (playing && (phase === 'roll' || phase === 'multi')) {                              // 転がる間、ジャラジャラ
      const q = phase === 'multi' ? (multi && multi.pbs.find((x) => x && !x.done)) : pb;
      rattleT -= dt0;
      if (q && !q.done && rattleT <= 0) { const sp = Math.min(1, Math.hypot(q.vx, q.vz) / 14); HySfx.rattle(sp); rattleT = 0.06 + 0.09 * (1 - sp); }
    }
    spinMul += (spinTarget - spinMul) * (1 - Math.exp(-6 * dt0));
    wheelRot += dt * 0.38 * spinMul;
    fxUpdate(dt0);
    updateCam(dt0);
    if (torchShow) { torchShow.t -= dt0; if (torchShow.t <= 0) torchShow = null; }
    if (rushVerdict) { rushVerdict.t += dt0; if (rushVerdict.t >= rushVerdict.life) rushVerdict = null; }
    if (!rushView && HySfx.loop) HySfx.rush(false);
    if (rushView) { rushView.t += dt0; if (rushView.done !== undefined) { rushView.done -= dt0; if (rushView.done <= 0) rushView = null; } }
    if (sparks.length) {
      for (const p of sparks) { p.x += p.vx * dt0; p.y += p.vy * dt0; p.vy += 120 * dt0; p.life -= dt0; }
      sparks = sparks.filter((p) => p.life > 0);
    }
    if (!playing) return;
    if (phase === 'travel') {
      trav.t += dt;
      if (trav.t >= trav.dur) startRoll();
    } else if (phase === 'multi') {
      const T3 = HyozanPhys.TIER.t3;
      let allDone = true;
      for (let b = 0; b < multi.n; b++) {
        const tr = multi.trav[b];
        if (!multi.pbs[b]) {
          tr.t += dt;
          if (tr.t >= tr.dur) {
            const blk = blockedFor('t3', b);                            // 3段目は、同じ穴に、2球以上、入らない：先に止まった球の穴は、あとから来る球が、入れない穴になる
            for (const q of multi.pbs) if (q && q.done && !blk.includes(q.idx)) blk.push(q.idx);
            multi.blk[b] = blk;
            multi.pbs[b] = HyozanPhys.create('t3', { mode: tr.inner ? 'inner' : 'rim', phiWorld: tr.phiWorld, dir: tr.dir, v0: tr.v0, rot0: wheelRot * T3.spd, blocked: blk }, Math.random, HyozanCore);
          }
          allDone = false;
        }
      }
      const live = multi.pbs.filter((q) => q && !q.done);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) collideBalls(live[i], live[j]);
      multi.pbs.forEach((q, qi) => {
        if (!q) return;
        q.step(dt);
        for (const e of q.takeEvents()) { if (!fast || e.amp > 0.5) HySfx.tick(e.amp); }
        if (!q.done) allDone = false;
        else if (!q.taken) {                                            // 止まった：この穴を、ほかの球の、入れない穴にする（すぐ、次の球の計算から、効く）
          q.taken = true;
          multi.blk.forEach((arr, o) => { if (o !== qi && arr && !arr.includes(q.idx)) arr.push(q.idx); });
        }
      });
      pb = multi.pbs.find(Boolean) || null;
      if (allDone) {
        multi.settleT += dt;
        if (multi.settleT >= 0.5) {
          spinTarget = 1;                           // 全部、止まった。1球目から、順に、結果を見せる
          multi.idxs = multi.pbs.map((q) => q.idx);
          pb = multi.pbs[0]; hi = multi.idxs[0]; HySfx.land(); buzzSafe(15);
          handle(gen.next(multi.idxs[0]));
        }
      }
    } else if (phase === 'roll' || phase === 'settle') {
      pb.step(dt);
      for (const e of pb.takeEvents()) { if (!fast || e.amp > 0.5) HySfx.tick(e.amp); }          // しきりを乗り越えるたびに、コツン
      if (phase === 'roll') {                                                                   // ドキドキ：止まりかけの間、下の穴が光り、音が速く、高くなる
        const tn = pb.done ? 0 : pb.tense;
        if (tn > 0.02) {
          hi = pb.j;
          tenseT -= dt0;
          if (tenseT <= 0) { HySfx.tense(tn); buzzSafe(8); tenseT = 0.42 - 0.28 * tn; }
        } else if (hi >= 0 && !pb.done) hi = -1;
        stage.classList.toggle('tense', tn > 0.02);
      }
      if (phase === 'roll' && pb.done) { phase = 'settle'; settleT = 0; spinTarget = 1; hi = pb.idx; stage.classList.remove('tense'); HySfx.land(); buzzSafe(15); }
      else if (phase === 'settle') { settleT += dt; if (settleT >= 0.5) onLanded(); }
    } else if (phase === 'lottery') {
      lot.t += dt;
      lot.nextTick -= dt;
      if (lot.t < lot.dur * 0.8 && lot.nextTick <= 0) { HySfx.slot(); lot.nextTick = 0.06 + 0.2 * (lot.t / lot.dur) * (lot.t / lot.dur); }
      if (lot.t >= lot.dur) { const s = pendingStep; lot = null; pendingStep = null; commitStep(s); }
    } else if (phase === 'hold') {
      holdLeft -= dt;
      if (holdLeft <= 0) handle(gen.next());
    }
  }

  function finishBall() {
    if (ballWin > bet) Ranking.hit('hyozan', ballWin - bet, bet);
    playing = false; phase = 'idle'; pb = null; trav = null; gen = null; spinTarget = 1;
    if (rushView) rushView.done = 2.5;
    const keepSlots = st.slots.slice();
    view = { held: st.held, ty: st.ty, tg: st.tg, dia: st.dia, slots: keepSlots };
    multi = null;
    curKey = 't1'; hi = -1;
    center = ['氷山クルーン', ''];
    save();
    renderStatus();
    Drama.settle('hyozan', bet, ballWin);
    if (auto) scheduleAuto();
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => Drama.after(() => { if (auto && !playing) launch(); }), fast ? 250 : 700);
  }

  function launch() {
    if (playing) return;
    if (!Wallet.spend(bet)) { say('コインが足りません'); if (auto) { auto = false; renderStatus(); } return; }
    stats.ins += bet; stats.balls++; ballWin = 0;
    SharedJP.bet(bet, 'hyozan');
    prog('hyoPlay'); xp(1);
    HySfx.launch();
    multi = null;
    gen = HyozanCore.flow(st, bet);
    prevStep = null; playing = true;
    save();
    handle(gen.next());
  }

  // ページを離れる／タブを切り替えるときは、残りの獲得分を先に受け取る
  function flush() {
    if (!playing) return;
    // 動いている途中のボールは、重みで決めて、最後まで進める（獲得分を、先に受け取る）
    lot = null;
    let r;
    if (phase === 'hold') r = gen.next();
    else if (phase === 'lottery') {
      const s = pendingStep; pendingStep = null;
      if (s.pay > 0) { Wallet.add(s.pay); stats.won += s.pay; }
      if (s.kind === 'enter') stats.rushes++;
      if (s.kind === 'rush' && s.round > stats.best) stats.best = s.round;
      r = gen.next();
    } else r = gen.next(pb && pb.done ? pb.idx : HyozanCore.pickIndex(askKey));
    while (!r.done) {
      const v = r.value;
      if (v.step) {
        const s = v.step;
        if (s.pay > 0) { Wallet.add(s.pay); stats.won += s.pay; }
        if (s.kind === 'enter') stats.rushes++;
        if (s.kind === 'rush' && s.round > stats.best) stats.best = s.round;
        r = gen.next();
      } else r = gen.next(HyozanCore.pickIndex(v.ask));
    }
    finishBall();
  }

  /* ───── ループ ───── */
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (Finish3D.early(now, last)) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    lastDt = dt;
    update(dt);
    drawWheel(now);
  }

  betBtns.forEach((b) => b.addEventListener('click', () => { if (!playing) { bet = +b.dataset.hybet; save(); renderStatus(); } }));
  goBtn.addEventListener('click', launch);
  autoBtn.addEventListener('click', () => { auto = !auto; renderStatus(); if (auto && !playing) launch(); });
  fastBtn.addEventListener('click', () => { fast = !fast; save(); renderStatus(); });
  camBtn.addEventListener('click', () => { const i = CAMS.findIndex((c) => c[0] === camMode); camMode = CAMS[(i + 1) % CAMS.length][0]; save(); renderStatus(); });
  betBtn.addEventListener('click', () => { if (playing) return; bet = BETS[(BETS.indexOf(bet) + 1) % BETS.length]; save(); renderStatus(); });
  Wallet.onChange(() => { if (running) renderStatus(); });
  window.addEventListener('pagehide', flush);

  registerGame('hyozan', {
    show() {
      make3d();
      running = true; last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
      renderStatus();
    },
    hide() {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(autoTimer);
      auto = false;
      flush();
      save();
    },
    // 検証用：画面なしの高速な計測
    sim: (n, b) => HyozanCore.sim(n, b),
  });

  // 3D の台は、はじめて開いたときに作る（ページを開くときの待ち時間を減らす）
  let made = false;
  function make3d() {
    if (made) return;
    made = true;
    if (!glCv) return;
    if (typeof THREE === 'undefined' || typeof Hyozan3D === 'undefined') { glCv.hidden = true; return; }
    try {
      g3 = Hyozan3D.create({ canvas: glCv, W: 340, H: 430, tables: HyozanCore.TABLES, cellStyle, layout: HyozanCore.layout, onLost: drop3d });
      stage.classList.add('gl');
    } catch (err) { drop3d(); }
  }

  renderStatus();
  return {};
})();
