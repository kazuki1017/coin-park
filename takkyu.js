'use strict';

/*
 * 温泉卓球（温泉）。飛んできた球が、光る輪に重なった瞬間に打ち返す。ねらいは要らない。
 * 8回つづけて返すと、相手がふらふらの高い球を上げる。それを打つと、スマッシュ。3回のがすと終わり。
 */
const Takkyu = (() => {
  const MAX = 120, LOCK = 0.38;
  const fly = (n, k) => Math.max(0.56, 1.06 - n * 0.0105) * { n: 1, l: 1.42, d: 0.74, f: 1, c: 1.7 }[k];        // 相手が打ってから、手もとに来るまでの秒
  const wide = (n, k) => Math.max(0.056, 0.125 - n * 0.0011) * (k === 'c' ? 1.25 : 1);                       // 打ってよい時間（前後）
  const kind = (n, rnd = Math.random) => { if (n % 8 === 7) return 'c'; const u = rnd(); if (n < 3) return 'n'; if (n < 9) return u < 0.3 ? 'l' : 'n'; return u < 0.26 ? 'l' : u < 0.5 ? 'd' : u < (n < 16 ? 0.5 : 0.64) ? 'f' : 'n'; };
  const judge = (e, w) => (Math.abs(e) <= w * 0.36 ? 2 : Math.abs(e) <= w ? 1 : 0), point = (k, j) => (k === 'c' ? (j > 1 ? 80 : 50) : j > 1 ? 20 : 10);
  function sim(sd, rnd = Math.random) { const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283); let n = 0, life = 3, pt = 0; while (life && n < MAX) { const k = kind(n, rnd), j = judge(g() * sd * (k === 'n' ? 1 : 1.25), wide(n, k)); if (j) { pt += point(k, j); n++; } else life--; } return pt; }
  // 卓球台。のび: 長さ 3.6（z）、幅 2.1、高さ 1.16
  function table(parent, s = 1) {
    const g = new THREE.Group(), b = Stage.bin(), { box, cyl } = Stage; g.scale.setScalar(s); parent.add(g); b.add(box(2.1, 0.08, 3.6), 0x2f6e58, 0, 1.12, 0); for (const x of [-1.03, 1.03]) b.add(box(0.05, 0.006, 3.6), 0xf0ead8, x, 1.163, 0); for (const z of [-1.77, 1.77]) b.add(box(2.1, 0.006, 0.05), 0xf0ead8, 0, 1.163, z); b.add(box(0.025, 0.006, 3.6), 0xf0ead8, 0, 1.163, 0);
    for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.35]) b.add(cyl(0.05, 1.08, 10), 0x6b4226, x, 0.54, z); for (const z of [-1.35, 1.35]) b.add(box(1.7, 0.08, 0.06), 0x6b4226, 0, 0.4, z); for (const x of [-1.16, 1.16]) b.add(cyl(0.022, 0.32, 8), 0x3a3a3a, x, 1.3, 0); b.add(box(2.3, 0.035, 0.02), 0xf4efe0, 0, 1.44, 0); b.mesh(Craft.mat('paint'), g);
    const t = Stage.paint(512, 60, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(38,54,50,.8)'; x.lineWidth = 2; for (let i = 0; i <= w; i += 11) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i <= h; i += 11) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } }); Stage.plane(2.3, 0.27, new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }), g, 0, 1.3, 0).receiveShadow = false; return g;
  }
  return { MAX, LOCK, fly, wide, kind, judge, point, sim, table };
})();

(() => {
  const FOE = [['弟子のペン', [['yukata', 0x3f6f9a], 'tenugui'], 0x3a4a5e], ['番頭さん', [['happi', 0x8f2415], 'hat'], 0x4a3428], ['女将さん', [['yukata', 0xb8586a], ['bow', 0xe0a93a]], 0x3a2f4e]].map(([n, w, c]) => ({ n, w, c })); let V = null, R = null;
  const hitBtn = Booth.btn('primary bt-hold', '打つ');
  const a = Arcade.open('takkyu', {
    lead: '輪に球が重なったら、打つ。', w: 400, h: 310, go: 'サーブ', swap: hitBtn, space: false, unit: '点', at: [0, 5, 0],
    table: [[120, 0.2], [300, 0.5], [600, 1], [950, 1.6], [1350, 2.5], [1900, 4], [2600, 8]], house: [2100, 1400, 900, 520, 220],
    rules: ['「打つ」か画面を押すと、ラケットを振ります（スペースキーでも）。球が輪に重なった瞬間が打ちごろです。', 'ふつうに返すと10点、ぴったりなら20点。', '相手は、高い球・速い球・打つふりもまぜてきます。', '8回返すごとに、チャンスボール。決めると50点（ぴったりなら80点）で、相手が交代します。', '3回のがすと終わりです。'],
    begin() { reset(); }, ready() { reset(); }, live() { wind(); }, release() {}, build,
  }), b = a.b;
  function reset() { R = { n: 0, life: 3, pt: 0, ph: 'none', t: 0, T: 1, W: 0.1, k: 'n', x0: 0, x1: 0, lock: 0, foe: 0, swing: 9, fs: 9 }; if (V) V.fresh(); }
  function wind() { R.k = Takkyu.kind(R.n); R.ph = 'wind'; R.t = 0; R.T = { n: 0.3, l: 0.42, d: 0.55, f: 0.85, c: 0.5 }[R.k]; R.x1 = (Math.random() * 2 - 1) * 1.5; R.cue = false; if (R.k === 'd') { b.say('速いのが来る'); Sfx.lamp(0.5); } else if (R.k === 'c') b.say('チャンス！', 'win'); }
  function shoot() { R.ph = 'in'; R.t = 0; R.T = Takkyu.fly(R.n, R.k); R.W = Takkyu.wide(R.n, R.k); R.fs = 0; R.bo = false; Sfx.wood(0.7, R.k === 'd' ? 1.5 : R.k === 'l' || R.k === 'c' ? 0.85 : 1.15); if (R.k === 'l' || R.k === 'c') Sfx.chirp(700); V.ring(true); }
  function press() {
    if (!a.live() || !R || R.lock > 0) return; R.swing = 0; if (R.ph !== 'in') { R.lock = Takkyu.LOCK; Sfx.wind(0.12); return; }
    const e = R.t - R.T, j = Takkyu.judge(e, R.W); if (!j) { R.lock = Takkyu.LOCK; Sfx.wind(0.15); if (e > -0.5) b.pop('はやい', R.x1, 3.7, 4, 'bad'); return; }
    const p = Takkyu.point(R.k, j), sm = R.k === 'c'; R.pt += p; R.n++; R.ph = 'out'; R.t = 0; R.T = sm ? 0.3 : 0.52; R.sm = sm; R.bo = false; V.ring(false); Haptics.buzz(sm ? [30, 20, 50] : j > 1 ? 24 : 14); Sfx.wood(1, j > 1 ? 1.35 : 1.05); if (j > 1) Sfx.lamp(0.7); if (sm) { Sfx.slash(); Sfx.don(1); }
    b.pop(sm ? 'スマッシュ' : j > 1 ? 'ぴったり' : `+${p}`, R.x1, 3.8, 4, sm || j > 1 ? 'big' : ''); a.set(R.pt); if (R.n >= Takkyu.MAX) { a.finish('全員に勝った', 'win', 1.2); Sfx.crowd(); }
  }
  function miss() { R.life--; V.lives(R.life); V.ring(false); R.ph = 'lost'; R.t = 0; Sfx.thud(0.5, 0.7); Haptics.buzz([40, 30, 60]); b.pop('スカッ', R.x1, 3.8, 4, 'bad'); if (R.life < 1) a.finish('3回のがした', 'lose', 1.1); else b.say(`あと${R.life}回`, 'lose'); }
  hitBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); }); hitBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) press(); }); hitBtn.addEventListener('contextmenu', (e) => e.preventDefault()); b.box.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) press(); }); a.keys('Space', press);

  function build() {
    const { box, cyl, ball } = Stage, { mat, wash, seeded } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 5.5, 12.4], at: [0, 2.75, 0], warm: 1.0, bg: 0x8a6a48 });
    Matsuri.back(scene, 26, 13, 3.0, -8.2, (x, w, h, q) => { Floors3D.fuji(x, w, h * 0.72, q); wash(x, 0, h * 0.7, w, h * 0.3, ['#a8733f', '#b27c47', '#9c6936'], q, 40); }, 44);
    const G = Stage.bin(); G.add(box(24, 0.3, 20), 0xa9a565, 0, -0.15, 0); for (let i = -3; i <= 3; i++) G.add(box(0.12, 0.31, 20), 0x3f4d3c, i * 3.4, -0.149, 0); G.add(box(24, 0.31, 0.12), 0x3f4d3c, 0, -0.149, -3.6); G.mesh(mat('cloth'), scene); for (const x of [-7.4, 7.4]) Stage.bin().add(box(0.5, 12, 0.5), 0x5b3a22, x, 5, -5).mesh(mat('wood', { axis: 'y' }), scene); Matsuri.lanterns(scene, [[-5.6, 7.7, -3.4, 1], [5.6, 7.7, -3.4, 1]], 0.55); const NZ = 3.6, S = 2, TT = Takkyu.table(scene, S); Floors3D.steam(scene, 5, -9, 9, -7, -6, tk());
    const F = FOE.map((f) => Matsuri.pen(scene, { body: f.c }, 1.12, 0, 0.5, -5.0, 0, f.w)), st = Stage.bin(); st.add(box(4.4, 0.5, 1.8), 0x8a5a34, 0, 0.25, -5.0); st.mesh(mat('wood'), scene);
    const paddle = (c, k) => { const g = new THREE.Group(), p = Stage.bin(); p.add(cyl(0.42 * k, 0.07 * k, 30), c, 0, 0, 0, Math.PI / 2); p.add(cyl(0.425 * k, 0.03 * k, 30), 0xd9b27a, 0, 0, 0, Math.PI / 2); p.add(box(0.13 * k, 0.5 * k, 0.09 * k), 0xb98a50, 0, -0.6 * k, 0); p.mesh(mat('paint'), g); scene.add(g); return g; }; const mine = paddle(0xc4422a, 1.15), his = paddle(0x35689a, 0.9), fl = Stage.bin().add(ball(0.3, 16, 12), 0x22304e, 0, 0, 0, 0, 0, 0.3, [0.7, 1.7, 0.5]).mesh(mat('paint'), scene);
    const bl = new THREE.Mesh(ball(0.15, 20, 14), new THREE.MeshStandardMaterial({ color: Stage.lin(0xfffaf0), emissive: Stage.lin(0xfff0d0), emissiveIntensity: 0.35, roughness: 0.6 })); bl.castShadow = true; scene.add(bl); const rm = new THREE.MeshBasicMaterial({ color: Stage.lin(0xffd46a), transparent: true, depthTest: false, side: THREE.DoubleSide }), rg = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.325, 48), rm), r0 = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.33, 40), new THREE.MeshBasicMaterial({ color: Stage.lin(0xfff6dc), transparent: true, opacity: 0.85, depthTest: false })); rg.renderOrder = r0.renderOrder = 9; scene.add(rg, r0); rg.visible = r0.visible = false;
    const coins = Stage.medalShower(scene, 0.2, 40, 0, 22), say = Booth.mk('div', 'mt-say chant'), hearts = Booth.mk('div', 'mt-life'); say.hidden = true; for (let i = 0; i < 3; i++) hearts.append(Booth.mk('i', 'on')); b.hud.append(say, hearts); const TOP = 2.33, HY = 3.0, HZ = 4.1, FZ = -4.1; let ox = 0, mx = 0, fx = 0, fall = 0, who = 0, sayT = 0; const tks = [];
    function tk() { return (build.t = []); } const steamT = build.t;
    V = { fresh() { hearts.hidden = a.ph === 'idle'; V.lives(3); V.foe(0); V.ring(false); bl.visible = false; fall = 0; }, lives(n) { [...hearts.children].forEach((e, i) => e.classList.toggle('on', i < n)); }, foe(i) { who = i; F.forEach((p, k) => { p.root.visible = k === i; }); }, ring(on) { rg.visible = r0.visible = on; }, call(s) { say.textContent = s; say.hidden = false; say.classList.remove('go'); void say.offsetWidth; say.classList.add('go'); sayT = 1.5; } }; if (R) V.fresh(); else reset();
    // 球の道すじ。k: 0→1。相手の側の台で1回、はねてから手もとへ
    const arc = (k, xa, xb, za, zb, h, bz) => { const B = 0.6; let y; const z = za + (zb - za) * k, x = xa + (xb - xa) * k; if (k < B) { const u = k / B; y = HY + (TOP + 0.15 - HY) * u + Math.sin(u * Math.PI) * h; } else { const u = Math.min(1.6, (k - B) / (1 - B)); y = TOP + 0.15 + (HY - TOP - 0.15) * u + Math.sin(Math.min(1, u) * Math.PI) * 0.35 * Math.max(0.5, bz); } bl.position.set(x, y, z); };
    return {
      scene, camera, exposure: 1.04,
      update(dt0, t) {
        const dt = a.step(dt0), H = { n: 0.7, l: 2.3, d: 0.12, f: 0.7, c: 3.0 }; R.lock -= dt; R.swing += dt0; R.fs += dt0; R.t += R.ph === 'none' ? 0 : dt; for (const f of steamT) f(t, dt0); if ((sayT -= dt0) < 0) say.hidden = true;
        if (a.ph === 'play' && dt) {
          if (R.ph === 'wind') { bl.visible = true; bl.position.set(fx + 0.55, HY + (R.n ? 0 : Math.sin(Math.min(1, R.t / R.T) * Math.PI) * 0.9), FZ + 0.1); if (R.k === 'f' && R.t > 0.28 && !R.cue) { R.cue = true; R.fs = 0.05; b.say('……ふりだけ'); Sfx.wind(0.12); } if (R.t >= R.T) { ox = fx + 0.55; shoot(); } }
          else if (R.ph === 'in') { const k = R.t / R.T; arc(k, ox, R.x1, FZ, HZ, H[R.k], 1); if (k > 0.6 && !R.bo) { R.bo = true; Sfx.wood(0.42, 1.8); } if (R.t > R.T + R.W) miss(); }
          else if (R.ph === 'out') { const k = Math.min(1, R.t / R.T); arc(k, R.x1, fx + 0.55, HZ, FZ, R.sm ? 0 : 0.7, 0.6); if (k > 0.6 && !R.bo) { R.bo = true; Sfx.wood(R.sm ? 0.8 : 0.4, 1.7); } if (k >= 1) { if (R.sm) { R.ph = 'down'; R.t = 0; fall = 1; Sfx.thud(1, 0.7); Sfx.crowd(); coins.emit(16, [fx, 5, -4], { spread: [2, 0.3, 0.4], up: 4, out: 3, life: 1.6 }); } else { fx = Math.max(-1.6, Math.min(1.6, (Math.random() * 2 - 1) * 1.6)); wind(); } } }
          else if (R.ph === 'down') { bl.position.z -= dt * 14; if (R.t > 1.15) { fall = 0; R.foe = (R.foe + 1) % 3; V.foe(R.foe); V.call(`つぎは、${FOE[R.foe].n}`); Sfx.don(0.8); R.ph = 'gap'; R.t = 0; } }
          else if (R.ph === 'lost') { bl.position.z += dt * 9; bl.position.y -= dt * 3; if (R.t > 0.9) wind(); }
          else if (R.ph === 'gap' && R.t > 0.9) wind();
        }
        if (a.ph !== 'play') { rg.visible = r0.visible = false; if (a.ph === 'idle') bl.visible = false; }
        if (rg.visible) { const l = Math.max(0, R.T - R.t); rg.position.set(R.x1, HY, HZ + 0.05); r0.position.copy(rg.position); rg.scale.setScalar(1 + (l / R.T) * 2.8); const ok = Math.abs(R.t - R.T) <= R.W; rm.color.copy(Stage.lin(ok ? 0xff5a2a : 0xffd46a)); r0.scale.setScalar(ok ? 1.25 : 1); }
        const tx = R.ph === 'in' ? R.x1 : mx * 0.96; mx += (tx - mx) * Math.min(1, dt0 * 10); const w = R.swing < 0.24 ? Math.sin((R.swing / 0.24) * Math.PI) : 0; mine.position.set(mx + 0.62 - w * 0.62, HY - 0.32 + w * 0.3, HZ + 0.55 - w * 0.4); mine.rotation.set(-0.25 - w * 0.5, 0.25 + w * 0.3, -0.5 + w * 0.75); fl.position.set(mine.position.x + 0.28, mine.position.y - 0.98, mine.position.z + 0.3); fl.rotation.z = mine.rotation.z * 0.5;
        const P = F[who], gx = fx, fs = R.fs < 0.26 ? Math.sin((R.fs / 0.26) * Math.PI) : 0, wd = R.ph === 'wind' ? Math.min(1, R.t / 0.25) : 0; P.root.position.x += (gx - P.root.position.x) * Math.min(1, dt0 * 9); P.pose(a.ph === 'end' && R.life < 1 ? 'win' : 'idle', t, dt0); if (a.ph === 'play') P.R.rotation.x = -1.25 - fs * 0.9 + wd * (R.k === 'd' ? 1.1 : 0.3); P.root.rotation.x += ((fall ? -1.25 : 0) - P.root.rotation.x) * Math.min(1, dt0 * 11); P.root.position.z = -5.0 - (fall ? 0.4 : 0);
        his.visible = !fall; his.position.set(P.root.position.x + 0.72 - fs * 0.3, HY - 0.3 + (R.k === 'd' ? wd * 0.75 : R.k === 'l' || R.k === 'c' ? -wd * 0.4 : 0), FZ + 0.0 + fs * 0.3); his.rotation.set(0.2 + fs * 0.6, 0, -0.35 + fs * 0.5); coins.tick(dt0);
      },
    };
  }
  reset(); Object.defineProperty(Games.takkyu, 'run', { get: () => R }); Object.assign(Games.takkyu, { a, press, sim: Takkyu.sim });
})();
