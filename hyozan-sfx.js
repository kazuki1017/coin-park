'use strict';

/*
 * 氷山クルーンの効果音（Web Audio で、その場で合成）。
 * パチンコ・スロットのような、にぎやかで、気持ちよく鳴る音：
 *   コインが降りそそぐ「ジャラジャラ」／キック＋シンセの「ドン！パッ！」／上がっていくライザー／サイレン／ベル
 *   ラッシュ中は、テンポの速いビートが、ずっと鳴る（連荘が増えるほど、速く）。
 * 音は、サイトの「音 ON/OFF」（Sfx.on）に従う。
 */
const HySfx = (() => {
  let ctx = null, out = null, fin = null, noiseBuf = null, voices = 0;
  let loopOn = false, loopTimer = 0, nextT = 0, step = 0, loopRound = 0;
  let lv = 3;                                                        // 迫力：1＝ふつう／2＝大／3＝特大（やかましい）
  const HOT = 2.0;                                                   // ミックスの、熱い音量（リミッターの前。迫力のレベルでは、変えない）
  const FINAL = [0.25, 0.5, 0.89], MORE = [1, 1.6, 2.3];          // 最終段のゲイン：ふつう −12 dB／大 −6 dB／特大 −1 dB（最大でも 0.89）
  const rnd2 = (a, b) => a + Math.random() * (b - a);

  const on = () => typeof Sfx === 'undefined' || Sfx.on;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function ac() {
    if (!on()) return false;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();                  // 圧縮：やさしく（かけすぎない）
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.005; comp.release.value = 0.15;
      const lim = ctx.createDynamicsCompressor();                   // リミッター：はみ出す音を、ここで、止める
      lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
      const hard = ctx.createWaveShaper(); hard.curve = new Float32Array([-1, 0, 1]);   // 最後の、頭打ち（±1 より外へは、絶対に出さない）
      fin = ctx.createGain(); fin.gain.value = FINAL[lv - 1];
      const master = ctx.createGain(); master.gain.value = 1.0;
      const ws = ctx.createWaveShaper();                          // 少し歪ませて、音を、ざらっと、うるさく（上限で、頭打ち）
      const cur = new Float32Array(2048);
      for (let i = 0; i < cur.length; i++) { const x = (i / (cur.length - 1)) * 2 - 1; cur[i] = Math.tanh(1.8 * x) / Math.tanh(1.8); }
      ws.curve = cur; ws.oversample = '4x';
      master.connect(ws).connect(comp).connect(lim).connect(hard).connect(fin).connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = HOT;
      out.connect(master);
      const dl = ctx.createDelay(0.5); dl.delayTime.value = 0.105;      // 短い反響で、広がりを出す
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      const wet = ctx.createGain(); wet.gain.value = 0.22;
      out.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    loadSamples();
    return true;
  }

  // 効果音ラボ（https://soundeffect-lab.info/）の音：sfx/ に置いた MP3 を、最初に鳴らすときに、読み込む（同じサイトの中だけ）。
  // 読み込めない・まだのときは、これまでの合成音だけで鳴る。サンプルは、合成音の上に重ねる／差し替える
  const SAMPLES = ['money-drop1', 'money-drop2', 'money1', 'item-get1', 'item-get2', 'trumpet1', 'levelup1', 'jajean1', 'doon1', 'drum-roll1', 'roll-finish1', 'people-performance-cheer1', 'clapping-hands1', 'kira1', 'kira2', 'incorrect2'];
  const bufs = {};
  let loading = false;
  function loadSamples() {
    if (loading || !ctx) return;
    loading = true;
    SAMPLES.forEach((n) => {
      fetch('sfx/' + n + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b)).then((buf) => { bufs[n] = buf; }).catch(() => {});
    });
  }
  const has = (n) => !!bufs[n];
  // サンプルを鳴らす：dur＝そこまでで、すっと消す／rate＝速さ（音の高さも、変わる）
  function smp(name, t, vol = 1, rate = 1, dur = 0) {
    const b = bufs[name];
    if (!b || voices > 70) return;
    const len = dur ? Math.min(dur, b.duration / rate) : b.duration / rate;
    hold(len * 1000 + 80);
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t);
    if (dur && dur < b.duration / rate) { g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
    s.connect(g).connect(out); s.start(t); s.stop(t + len + 0.02);
  }

  const now = () => ctx.currentTime;
  const hold = (ms) => { voices++; setTimeout(() => { voices--; }, ms); };

  // 音程が動く、1つの音
  function osc(type, f0, f1, t, dur, vol, o = {}) {
    if (voices > 70) return;
    hold(dur * 1000 + 60);
    const s = ctx.createOscillator();
    s.type = type; s.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (o.det) s.detune.value = o.det;
    const g = ctx.createGain();
    const atk = o.atk || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = s;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + dur); node.connect(f); node = f; }
    node.connect(g).connect(out);
    s.start(t); s.stop(t + dur + 0.03);
  }

  // ノイズ（シャッ・ジャリッ・クラッシュ）
  function noise(t, dur, type, f0, f1, vol, q = 0.8, atk = 0.003) {
    if (voices > 70) return;
    hold(dur * 1000 + 60);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
  }

  const bell = (t, f, vol, dur = 0.5) => {                       // 金属のベル
    osc('sine', f, f, t, dur, vol);
    osc('sine', f * 2.76, f * 2.76, t, dur * 0.55, vol * 0.5);
    osc('sine', f * 5.4, f * 5.4, t, dur * 0.3, vol * 0.25);
  };
  const kick = (t, vol = 0.5) => { osc('sine', 165, 42, t, 0.2, vol, { atk: 0.002 }); noise(t, 0.02, 'highpass', 3000, 3000, vol * 0.25); };
  const clap = (t, vol = 0.3) => { for (let i = 0; i < 3; i++) noise(t + i * 0.012, 0.09, 'bandpass', 1800, 1500, vol, 1.1); };
  const hat = (t, vol = 0.07, open = false) => noise(t, open ? 0.16 : 0.035, 'highpass', 8200, 8200, vol, 0.7);
  const crash = (t, vol = 0.2) => noise(t, 1.3, 'highpass', 5200, 3500, vol, 0.5, 0.005);
  const stab = (t, freqs, vol, dur = 0.22, lp = 2800) => {      // シンセの和音
    for (const f of freqs) { osc('sawtooth', f, f, t, dur, vol, { det: -9, lp, lp2: lp * 0.5 }); osc('sawtooth', f, f, t, dur, vol, { det: 9, lp, lp2: lp * 0.5 }); }
  };
  const riser = (t, dur, vol = 0.2) => {                         // 上がっていく緊張
    noise(t, dur, 'bandpass', 300, 9000, vol, 1.6, dur * 0.8);
    osc('sawtooth', 120, 1100, t, dur, vol * 0.45, { lp: 2400, atk: dur * 0.8 });
  };
  function clinkAt(t, vol = 0.5, pitch = 1) {                    // コインが、ぶつかる
    const j = () => 0.94 + Math.random() * 0.12, v = 0.03 + 0.12 * vol;
    noise(t, 0.022, 'highpass', 3400 * pitch, 3400 * pitch, v, 0.8, 0.001);
    osc('sine', 2620 * pitch * j(), 2620 * pitch * j(), t, 0.07 + 0.1 * vol, v * 0.55, { atk: 0.001 });
    osc('sine', 3970 * pitch * j(), 3970 * pitch * j(), t, 0.05 + 0.07 * vol, v * 0.4, { atk: 0.001 });
    osc('sine', 6230 * pitch * j(), 6230 * pitch * j(), t, 0.035 + 0.04 * vol, v * 0.22, { atk: 0.001 });
  }

  const A = {
    // ボールの発射：シュッ、カチッ
    launch() { if (!ac()) return; const t = now(); osc('sine', 2400, 320, t, 0.15, 0.16); noise(t, 0.07, 'highpass', 6500, 6500, 0.1); clinkAt(t + 0.02, 0.5, 1.1); },
    // しきりを乗り越える：コツン
    tick(a = 0.6) { if (!ac()) return; const t = now(); noise(t, 0.02, 'highpass', 4800, 4800, 0.2 * Math.min(1, a + 0.3), 0.8, 0.001); osc('sine', 3100 * rnd(0.9, 1.1), 3100, t, 0.04, 0.13, { atk: 0.001 });
      if (lv >= 2) { clinkAt(t, 0.7, rnd(0.9, 1.5)); if (lv >= 3 && a > 0.5) clinkAt(t + 0.02, 0.5, rnd(1.1, 1.8)); } },
    // 抽選のカリカリ（ラチェット）
    slot() { if (!ac()) return; const t = now(); noise(t, 0.025, 'bandpass', 2400, 2400, 0.3, 2, 0.001); osc('square', 1500, 1200, t, 0.03, 0.12); },
    // 球が転がる：ジャラジャラ（速いほど、細かく、大きく）。毎フレームではなく、数十ミリ秒おきに呼ぶ
    rattle(speed = 0.5) {
      if (lv < 2 || !ac()) return; const t = now(), k = Math.max(0.2, Math.min(1, speed));
      const n = 1 + Math.round(2 * k * (lv - 1));
      for (let i = 0; i < n; i++) clinkAt(t + rnd2(0, 0.05), 0.35 + 0.35 * k, rnd2(0.7, 1.7));
      noise(t, 0.06, 'highpass', 6000, 4500, 0.03 + 0.05 * k * (lv - 1), 0.7, 0.002);
    },
    // 穴に止まった：カチッ
    land() { if (!ac()) return; const t = now(); kick(t, 0.28); clinkAt(t + 0.01, 0.8, 0.9); },
    // 入るかどうか：ドクン、ドクン、ピッ（近づくほど、速く、高く）
    tense(k = 0) {
      if (!ac()) return; const t = now();
      kick(t, 0.45 + 0.35 * k); kick(t + 0.13, 0.3 + 0.25 * k);
      osc('sine', 1300 + 2200 * k, 1300 + 2200 * k, t + 0.27, 0.07, 0.1 + 0.05 * k);
      if (k > 0.55) osc('sawtooth', 500 + 900 * k, 700 + 1100 * k, t, 0.3, 0.05, { lp: 2200 });
    },
    // UP：ピロリロリーン
    up() {
      if (!ac()) return; const t = now(); smp('kira1', t, 1.3);
      [1047, 1319, 1568, 2093].forEach((f, i) => osc('square', f, f, t + i * 0.055, 0.14, 0.09, { lp: 5200 }));
      bell(t + 0.24, 2093, 0.11, 0.7); bell(t + 0.3, 2637, 0.07, 0.7);
      noise(t, 0.3, 'bandpass', 800, 7000, 0.09, 1.4, 0.2);
      clinkAt(t + 0.05, 0.7); clinkAt(t + 0.11, 0.7, 1.2);
    },
    // トーチのアタリ：ピキーン！＋ボッ
    reach() {
      if (!ac()) return; const t = now();
      osc('sine', 3136, 3136, t, 0.7, 0.13, { atk: 0.002 }); osc('sine', 3951, 3951, t + 0.03, 0.6, 0.1, { atk: 0.002 }); osc('sine', 4699, 4699, t + 0.06, 0.5, 0.07, { atk: 0.002 });
      noise(t, 0.35, 'bandpass', 900, 9000, 0.12, 1.2, 0.05);
      noise(t + 0.05, 0.6, 'lowpass', 400, 2600, 0.16, 0.7, 0.1);
      kick(t, 0.5);
    },
    hold() { if (!ac()) return; const t = now(); kick(t, 0.32); clinkAt(t + 0.01, 0.8); clinkAt(t + 0.07, 0.6, 1.2); },
    // メダルの、ジャラジャラ：数が多いほど、長く、にぎやかに
    pour(n = 10, v = 0.6) {
      if (!ac()) return; const t = now();
      const c = Math.min(30 + 14 * (lv - 1), Math.round((4 + Math.floor(n / 3)) * MORE[lv - 1]));
      kick(t, 0.22 + 0.18 * v);
      if (has('money-drop2')) { smp(v > 0.7 ? 'money-drop2' : 'money-drop1', t, 0.9 + 0.5 * v, rnd(0.95, 1.08)); if (n >= 24) smp('money-drop2', t + 0.14, 0.9, rnd(1.05, 1.2)); }
      let dt = 0;
      for (let i = 0; i < (has('money-drop2') ? Math.ceil(c / 2) : c); i++) { dt += rnd(0.022, 0.06); clinkAt(t + dt, Math.max(0.25, v * (1 - i / (c * 1.6))), rnd(0.78, 1.5)); }
      if (n >= 24 || (lv >= 2 && n >= 10)) { for (let i = 0; i < 5 + 2 * (lv - 1); i++) bell(t + 0.05 + i * 0.05, 1760 * Math.pow(1.122, i * 2), 0.05, 0.3); }
      if (lv >= 2) { noise(t, 0.35 + 0.01 * Math.min(40, n), 'highpass', 5200, 3800, 0.1, 0.6, 0.02); }          // 受け皿に、ドバッと、当たる音
    },
    // 当たり：レベル1＝ピロリン、2＝ファンファーレ、3＝大当たりのファンファーレ
    win(level = 1) {
      if (!ac()) return; const t = now();
      if (level <= 1) { if (has('item-get1')) smp('item-get1', t, 1.2, 1, 1.2); else [1047, 1319, 1568, 2093].forEach((f, i) => bell(t + i * 0.07, f, 0.09, 0.4)); return; }
      const ch = [[523, 659, 784, 1047], [698, 880, 1047, 1397], [784, 988, 1175, 1568], [1047, 1319, 1568, 2093]];
      const real = has('trumpet1') && has('jajean1');                 // 本物の音があるときは、合成の和音を、やめる
      if (real) {
        if (level === 2) { smp('trumpet1', t, 1.4); smp('item-get2', t + 0.15, 1.2); }
        else { smp('jajean1', t, 1.5); smp('doon1', t + 0.05, 1.3); smp('item-get2', t + 0.25, 1.2); smp('people-performance-cheer1', t + 0.35, 1.4, 1, 3.0); smp('clapping-hands1', t + 0.5, 1.6, 1, 2.4); }
      }
      ch.forEach((c, i) => { if (!real) stab(t + i * 0.16, c, 0.075, i === 3 ? 0.55 : 0.2, 3200); if (i < 3) kick(t + i * 0.16, 0.4); });
      kick(t + 0.48, 0.7); clap(t + 0.48, 0.3); crash(t + 0.48, 0.18);
      if (lv >= 2) {                                              // 迫力：低い和音を重ね、サイレン、連打
        if (!real) ch.forEach((c, i) => stab(t + i * 0.16, c.map((f) => f / 2), 0.08, i === 3 ? 0.6 : 0.2, 1800));
        for (let i = 0; i < 8 * (lv - 1); i++) { osc('square', i % 2 ? 1568 : 1175, i % 2 ? 1568 : 1175, t + 0.05 + i * 0.07, 0.06, 0.06, { lp: 3600 }); hat(t + 0.05 + i * 0.07, 0.08); }
      }
      if (level >= 3) {
        ch.forEach((c, i) => stab(t + 0.7 + i * 0.12, c.map((f) => f * 2), 0.05, i === 3 ? 0.7 : 0.14, 4200));
        for (let i = 0; i < 6; i++) osc('square', i % 2 ? 1175 : 880, i % 2 ? 1175 : 880, t + 0.5 + i * 0.12, 0.1, 0.07, { lp: 3000 });     // サイレン
        for (let i = 0; i < 8; i++) clap(t + 0.5 + i * 0.07, 0.12);
        kick(t + 1.26, 0.8); crash(t + 1.26, 0.22);
      }
    },
    // 継続！：ドン、ジャーン、ピコーン
    cont() {
      if (!ac()) return; const t = now();
      if (lv >= 2) { clap(t + 0.12, 0.25); kick(t + 0.14, 0.6); stab(t + 0.12, [988, 1319, 1568], 0.07, 0.25, 4200); for (let i = 0; i < 3 * (lv - 1); i++) clinkAt(t + 0.05 * i, 0.8, rnd2(0.9, 1.6)); }
      kick(t, 0.75); clap(t + 0.01, 0.2);
      if (has('kira1')) { smp('kira1', t + 0.02, 1.5); smp('levelup1', t + 0.1, 1.1, 1.25, 1.1); }
      stab(t, [659, 784, 988, 1319], 0.09, has('kira1') ? 0.12 : 0.3, 3600);
      noise(t, 0.28, 'bandpass', 600, 8000, 0.1, 1.3, 0.16);
      osc('sine', 1318, 1976, t + 0.04, 0.14, 0.12); bell(t + 0.12, 1976, 0.1, 0.6); bell(t + 0.18, 2637, 0.07, 0.6);
      hat(t + 0.1, 0.1); hat(t + 0.18, 0.1);
    },
    // 終了：ブブーッ、ドスン
    end() {
      if (!ac()) return; const t = now();
      if (lv >= 2) { osc('square', 98, 70, t + 0.45, 0.4, 0.14, { lp: 700 }); noise(t + 0.2, 0.5, 'lowpass', 2200, 120, 0.2, 0.7); kick(t + 0.6, 0.8); }
      if (has('incorrect2')) smp('incorrect2', t, 3.0);
      osc('square', 196, 190, t, 0.15, 0.13, { lp: 1200 }); osc('square', 196, 150, t + 0.2, 0.32, 0.13, { lp: 1000 });
      kick(t + 0.02, 0.9); noise(t, 0.7, 'lowpass', 3200, 200, 0.14, 0.7);
      osc('sawtooth', 130, 55, t + 0.2, 0.5, 0.1, { lp: 600 });
    },
    // ブリザードラッシュ突入：ライザー→サイレン→ドーン
    enter() {
      if (!ac()) return; const t = now();
      if (lv >= 2) for (let i = 0; i < 10; i++) { const u = i / 10; hat(t + u * 1.0, 0.05 + 0.1 * u); if (i % 2) clap(t + u * 1.0, 0.1 + 0.2 * u); }
      riser(t, 1.0, 0.24);
      for (let i = 0; i < 4; i++) osc('square', i % 2 ? 1175 : 880, i % 2 ? 1175 : 880, t + 0.2 + i * 0.16, 0.14, 0.08, { lp: 3200 });
      const T = t + 1.0;
      if (has('drum-roll1')) { smp('drum-roll1', t, 1.6, 1, 1.0); smp('roll-finish1', T, 1.5, 1, 2.6); smp('money1', T + 0.05, 2.0); smp('money-drop2', T + 0.1, 1.4); smp('people-performance-cheer1', T + 0.2, 1.2, 1, 2.5); }
      kick(T, 1.0); clap(T, 0.35); crash(T, 0.28);
      stab(T, [262, 330, 392, 523], 0.11, 0.9, 3000); stab(T, [1047, 1319, 1568], 0.06, 0.7, 5200);
      for (let i = 0; i < 18; i++) clinkAt(T + 0.05 + i * rnd(0.03, 0.05), 0.7, rnd(0.8, 1.5));
    },
    // ダイヤ：キラキラ
    dia(k = 1) { if (!ac()) return; const t = now(); smp('kira2', t, 1.2, 1, 1.2); for (let i = 0; i < Math.min(9, 2 + k * 2); i++) bell(t + i * 0.06, rnd(2000, 4400), 0.06, 0.4); },
    // 外れ：ブッ
    lose() { if (!ac()) return; const t = now(); osc('sawtooth', 240, 85, t, 0.34, 0.12, { lp: 900, lp2: 300 }); kick(t, 0.3); },
    // メダルの数字が増える：チチチ
    count() { if (!ac()) return; const t = now(); osc('square', 2600 + rnd(0, 400), 2600, t, 0.02, 0.09, { atk: 0.001 }); },
  };

  // ラッシュ中の、ずっと鳴るビート（テンポは、連荘が増えるほど、速く）
  const BASS = [55, 55, 82.4, 55, 73.4, 55, 98, 82.4];
  const ARP = [0, 3, 7, 12, 7, 3, 10, 7, 0, 5, 8, 12, 8, 5, 10, 14];
  function schedule() {
    if (!loopOn || !on() || !ctx) return;
    if (document.hidden) { nextT = now() + 0.1; return; }
    const bpm = 148 + Math.min(34, loopRound * 3.5) + 8 * (lv - 1), sd = 60 / bpm / 4;
    if (nextT < now()) nextT = now() + 0.02;
    while (nextT < now() + 0.3) {
      const t = nextT, i = step % 16;
      if (i % 4 === 0) kick(t, 0.42 + 0.18 * (lv - 1));
      if (i % 4 === 2) hat(t, 0.075 + 0.04 * (lv - 1), true); else hat(t, 0.04 + 0.04 * (lv - 1));
      if (lv >= 2 && i === 0 && (step >> 4) % 2 === 0) stab(t, [330, 392, 494, 659], 0.05, sd * 6, 3000);                 // 2小節ごとに、ジャーン
      if (lv >= 3 && i % 8 === 6) osc('square', 1175, 880, t, sd * 1.5, 0.05, { lp: 3200 });                           // ピロロ、という、あおり
      if (lv >= 2 && i % 4 === 3) clinkAt(t, 0.5, rnd2(0.9, 1.6));                                                    // ジャラッ
      if (i === 4 || i === 12) clap(t, 0.12);
      if (i % 2 === 0) osc('sawtooth', BASS[(i / 2) % 8], BASS[(i / 2) % 8], t, sd * 1.8, 0.1, { lp: 420 });
      const semi = ARP[i], f = 440 * Math.pow(2, (semi - 9) / 12);
      osc('square', f, f, t, sd * 0.9, 0.028, { lp: 3200, atk: 0.002 });
      if (i === 0) bell(t, 1319, 0.03, 0.4);
      nextT += sd; step++;
    }
  }

  const api = Object.assign(A, {
    setLevel(n) { lv = Math.max(1, Math.min(3, Math.round(Number(n)) || 3)); if (fin) fin.gain.setTargetAtTime(FINAL[lv - 1], ctx.currentTime, 0.05); },
    rush(onOff, round = 0) {
      loopRound = round;
      if (onOff) {
        if (loopOn) return;
        if (!ac()) return;
        loopOn = true; step = 0; nextT = now() + 1.15;            // 突入の演出（ライザー）のあとから
        clearInterval(loopTimer); loopTimer = setInterval(schedule, 90);
      } else if (loopOn) {
        loopOn = false; clearInterval(loopTimer); loopTimer = 0;
      }
    },
  });
  // 値を読む項目は、Object.assign では、その時の値で、固定されてしまうので、あとから、定義する
  Object.defineProperties(api, { level: { get: () => lv }, loop: { get: () => loopOn } });
  return api;
})();
