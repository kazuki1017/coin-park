'use strict';

/*
 * 太鼓（縁日）。糸をつたって、ちょうちんが流れてくる。輪に重なったら、赤は「ドン」、青は「カッ」。
 * 笛のふしは、この店のために作ったもの。1曲およそ37秒。ちょうちんの数は毎回同じで、ならびは毎回ちがう。
 */
const Taiko = (() => {
  const BPM = 130, BEAT = 60 / BPM, BARS = 20, GOOD = 0.06, OK = 0.13, LEAD = 2.3;
  // 1小節を8つに分ける。d: ドン / k: カッ。同じ段の中は、ちょうちんの数が同じ
  const PAT = [
    ['d...d...', 'd...k...'], ['d.d.k...', 'd.k.d...', 'k.d.d...'], ['d.d.k.d.', 'd.k.d.k.', 'd.d.k.k.', 'k.d.k.d.'],
    ['d.ddk.d.', 'd.kkd.k.', 'd.d.kkd.', 'dd.kd.k.', 'k.ddk.d.'], ['ddk.ddk.', 'd.ddkkd.', 'd.kkddk.', 'dd.ddkk.'], ['ddkddkd.', 'd.dddkkd', 'ddkkddk.', 'dkdkdkd.'],
  ];
  const TIER = [0, 0, 1, 1, 2, 2, 2, 1, 3, 3, 2, 3, 3, 4, 3, 1, 4, 4, 5, 5];
  function chart(rnd = Math.random) {
    const n = []; TIER.forEach((t, b) => { const l = PAT[t], p = l[Math.floor(rnd() * l.length)].slice(0, 8); [...p].forEach((c, i) => { if (c !== '.') n.push({ t: (b * 4 + i / 2) * BEAT, k: c === 'd' ? 0 : 1, r: -1 }); }); });
    n.push({ t: BARS * 4 * BEAT, k: 0, r: -1, end: true }); return n;
  }
  // 笛のふし。[音の高さ（ラを0とする半音）, 長さ（拍）]
  const A = [[0, 1], [3, 0.5], [5, 0.5], [7, 1.5], [5, 0.5], [3, 1], [5, 0.5], [3, 0.5], [0, 2], [-2, 1], [0, 0.5], [3, 0.5], [5, 1], [3, 0.5], [0, 0.5], [-2, 1], [0, 1], [-5, 2]], B = [[7, 0.5], [7, 0.5], [10, 1], [7, 0.5], [5, 0.5], [3, 1], [5, 0.5], [7, 0.5], [5, 0.5], [3, 0.5], [0, 2], [12, 1], [10, 0.5], [7, 0.5], [10, 1], [7, 1], [5, 0.5], [3, 0.5], [5, 1], [0, 2]];
  const TUNE = (() => { const o = []; let t = 0; for (const p of [A, B, A, B, A]) for (const [s, l] of p) { o.push({ t: t * BEAT, f: 880 * Math.pow(2, s / 12), d: l * BEAT }); t += l; } return o.filter((x) => x.t < BARS * 4 * BEAT); })();
  const point = (q, combo) => (q === 2 ? 10 : 5) + Math.min(10, Math.floor(combo / 10) * 2);
  // sd: ずれ（秒） / slip: 打ちまちがえる割合
  function sim(sd, slip = 0.02, rnd = Math.random) { const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283); let pt = 0, c = 0; for (const n of chart(rnd)) { const e = Math.abs(g() * sd); if (e > OK || rnd() < slip) { c = 0; continue; } c++; pt += point(e <= GOOD ? 2 : 1, c); } return pt; }
  return { BPM, BEAT, BARS, GOOD, OK, LEAD, chart, TUNE, point, sim };
})();

(() => {
  let V = null, R = null; const COL = ['ドン', 'カッ'];
  const pads = Matsuri.pads([['ドン', 'red'], ['カッ', 'blue']], (i) => hit(i));
  const a = Arcade.open('taiko', {
    lead: 'ちょうちんが輪に重なったら、赤はドン、青はカッ。', w: 400, h: 310, go: 'たたく', swap: pads, space: false, unit: '点', at: [0, 5, 1],
    table: [[250, 0.2], [450, 0.5], [650, 0.9], [850, 1.4], [1000, 2], [1150, 3], [1350, 5]], house: [1240, 1020, 780, 520, 260],
    rules: ['ちょうちんが左の輪に重なったときに打ちます。赤は「ドン」、青は「カッ」。', 'ぴったりなら「良」で10点、すこしずれると「可」で5点。', '続けて当てると、10回ごとに1つあたり2点ふえます（10点まで）。', '1曲で終わり。外しても、途中では終わりません。', 'キーボードは、F・Jがドン、D・Kがカッです。'],
    begin() { reset(); }, ready() { reset(); }, live() { R.on = true; }, build,
  }), b = a.b;
  function reset() { R = { t: -1.4, n: Taiko.chart(), i: 0, tune: 0, beat: 0, combo: 0, best: 0, pt: 0, good: 0, ok: 0, miss: 0, on: false, done: false }; if (V) V.fresh(); }
  function hit(k) {
    if (!a.live()) return; V.strike(k); Haptics.buzz(k ? 8 : 14); if (k) Sfx.ka(0.8); else Sfx.don(0.85);
    const n = R.n.find((x) => x.r < 0 && Math.abs(x.t - R.t) <= Taiko.OK); if (!n) return;
    if (n.k !== k) { n.r = 0; miss(); return; }
    const q = Math.abs(n.t - R.t) <= Taiko.GOOD ? 2 : 1; n.r = q; R.combo++; R.best = Math.max(R.best, R.combo); if (q > 1) R.good++; else R.ok++; R.pt += Taiko.point(q, R.combo); V.burst(k, q); a.set(R.pt);
    if (R.combo % 10 === 0) { b.pop(`${R.combo}回つづいた`, 0.4, 4.6, 1.6, 'big'); Sfx.combo(Math.min(8, R.combo / 10)); V.cheer(); }
  }
  function miss() { if (R.combo > 9) Sfx.wood(0.4, 0.5); R.combo = 0; R.miss++; V.judge('不可', 'bad'); }
  b.box.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !a.live()) return; hit(b.near(e, [[0, 1.75, 1]], 0.2) === 0 ? 0 : 1); });
  for (const [c, k] of [['KeyF', 0], ['KeyJ', 0], ['KeyD', 1], ['KeyK', 1], ['ArrowLeft', 0], ['ArrowRight', 1]]) a.keys(c, () => hit(k)); a.keys('Space', () => hit(0));

  function build() {
    const { box, cyl } = Stage, { mat, wash, kanban, tooth, seeded, brush } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 3.9, 15.2], at: [0, 2.95, 0] });
    Matsuri.back(scene, 34, 17, 6.0, -8, (x, w, h, q) => { Matsuri.dusk(x, w, h, q, 0.78); Matsuri.town(x, w, h, q, 0.74); wash(x, 0, h * 0.76, w, h * 0.24, ['#7d6456', '#876d5d', '#735b4e'], q, 40); }); Matsuri.string(scene, [-9, 8.0, -5], [9, 7.9, -5], 14, 0.34, 0.8);
    // やぐらの上。板の間と、紅白の幕、手すり
    const W = Stage.bin(); for (let i = 0; i < 12; i++) W.add(box(1.13, 0.3, 6), i % 2 ? 0xa67c50 : 0x9a7048, (i - 5.5) * 1.15, -0.55, 0.4); for (const x of [-5.2, 5.2]) { W.add(box(0.3, 9, 0.3), 0x7a4a2c, x, 3.4, -1.8); } W.add(box(11, 0.22, 0.22), 0x7a4a2c, 0, 1.2, -1.8); W.add(box(11, 0.3, 0.3), 0x7a4a2c, 0, 7.2, -1.8); W.mesh(mat('wood'), scene);
    const mk = Stage.plane(10.6, 1.7, new THREE.MeshStandardMaterial({ map: Stage.paint(1600, 256, (x, w, h) => { const q = seeded(6); Matsuri.maku(x, 0, 0, w, h + 20, q, 14); tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.3 }), scene, 0, 0.35, -1.7); mk.receiveShadow = true;
    const D = Matsuri.drum(scene, 1.62), L = Stage.bin(); D.position.set(0, 1.72, 1.0); for (const s of [-1, 1]) { L.add(box(0.26, 2.7, 0.26), 0x5b3c26, s * 1.45, 0.6, 0.0, 0, 0, s * -0.26); L.add(box(0.3, 0.24, 2.6), 0x5b3c26, s * 1.75, -0.32, 0.2); } L.mesh(mat('wood', { axis: 'y' }), scene);
    const P = [Matsuri.pen(scene, { body: 0x2a3550, band: true }, 0.92, -3.55, -0.4, -0.2, 0.55), Matsuri.pen(scene, { body: 0x5a3a34, band: true, color: 0xe0a93a }, 0.92, 3.55, -0.4, -0.2, -0.55)];
    const stick = [-1, 1].map((s) => { const g = new THREE.Group(); Stage.bin().add(cyl(0.085, 2.1, 12, 0.11), 0xe0c08a, 0, 1.05, 0).add(Stage.ball(0.1, 12, 8), 0xe0c08a, 0, 2.1, 0).mesh(mat('wood', { axis: 'y' }), g); g.position.set(s * 2.3, 0.1, 2.9); g.rotation.set(-0.3, 0, s * 0.5); scene.add(g); return { g, s, k: 0, rim: 0 }; });
    // 糸と、輪と、流れるちょうちん
    const HX = -3.25, HY = 5.35, V0 = 3.7, rope = (x) => HY + 0.85 + Math.sin((x + 5) * 0.32) * 0.1; Stage.bin().add(Stage.tube(Array.from({ length: 15 }, (_, i) => { const x = -7 + i; return [x, rope(x), 1.6]; }), 0.03, 60, 5), 0x2b1c18).mesh(mat('cloth'), scene).castShadow = false;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.075, 12, 44), new THREE.MeshStandardMaterial({ color: Stage.lin(0xe6b04a), emissive: Stage.lin(0xe6b04a), emissiveIntensity: 0.25, roughness: 0.6 })); ring.position.set(HX, HY, 1.66); scene.add(ring);
    const tex = [0, 1].map((k) => Stage.paint(256, 300, (x, w, h) => { const q = seeded(k + 3), c = [['#cf3d22', '#d9472b', '#c23419'], ['#2f679a', '#3973a6', '#285c8c']][k]; x.clearRect(0, 0, w, h); x.fillStyle = '#2b1c18'; x.fillRect(82, 4, 92, 26); x.fillRect(82, 270, 92, 26); x.save(); x.beginPath(); x.ellipse(w / 2, h / 2, 120, 128, 0, 0, 7); x.clip(); wash(x, 0, 0, w, h, c, q, 34); for (let i = 1; i < 7; i++) brush(x, 0, i * 43, w, i * 43, 4, k ? 'rgba(12,34,60,.5)' : 'rgba(90,16,6,.5)', q, 0); x.restore(); kanban(x, k ? 'カッ' : 'ドン', w / 2, h / 2 + 4, 92, '#fbf1d8', c[0], q); tooth(x, w, h, q); })), M = tex.map((t) => new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, toneMapped: false }));
    const geo = new THREE.PlaneGeometry(1.06, 1.24), pool = Array.from({ length: 22 }, () => { const m = new THREE.Mesh(geo, M[0]); m.visible = false; scene.add(m); return m; }), last = new THREE.Vector3(1.35, 1.35, 1), one = new THREE.Vector3(1, 1, 1);
    const paper = Craft.bits(scene, new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshStandardMaterial({ color: Stage.lin(0xf0d9a4), side: THREE.DoubleSide, roughness: 1 }), 90, 9), jd = Booth.mk('div', 'mt-judge'); b.hud.append(jd); let jt = 0, side = 0, joy = 0, skin = 0, glow = 0;
    V = {
      fresh() { pool.forEach((m) => { m.visible = false; }); jt = 0; jd.hidden = true; }, judge(s, c) { jd.textContent = s; jd.className = 'mt-judge ' + c; jd.hidden = false; jt = 0.42; },
      strike(k) { side ^= 1; stick[side].k = 1; stick[side].rim = k; skin = k ? 0.35 : 1; }, burst(k, q) { glow = q > 1 ? 1 : 0.5; V.judge(q > 1 ? '良' : '可', q > 1 ? 'good' : 'ok'); paper.emit(q > 1 ? 9 : 4, HX, HY, 1.8, 3, 3.5); }, cheer() { joy = 1.4; },
    };
    V.fresh();
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0);
        if (dt && R.on) {
          R.t += dt; while (R.tune < Taiko.TUNE.length && Taiko.TUNE[R.tune].t <= R.t) { const n = Taiko.TUNE[R.tune++]; Sfx.fue(n.f, n.d * 0.94, 0.5); }
          while (R.beat * Taiko.BEAT / 2 <= R.t) { const i = R.beat++; if (R.t < Taiko.BARS * 4 * Taiko.BEAT) Sfx.kane(i % 2 ? 0.16 : i % 8 ? 0.26 : 0.4); }
          for (const n of R.n) if (n.r < 0 && R.t - n.t > Taiko.OK) { n.r = 0; miss(); }
          const e = R.n[R.n.length - 1]; if (!R.done && e.r >= 0 && R.t > e.t + 0.3) { R.done = true; const all = !R.miss; a.finish(all ? 'ぜんぶ当てた！' : `良 ${R.good}　可 ${R.ok}　不可 ${R.miss}`, all ? 'win' : '', 1.0); if (all) Sfx.crowd(); joy = 2; }
        }
        let j = 0; if (a.ph === 'play' || a.ph === 'end') for (const n of R.n) { const x = HX + (n.t - R.t) * V0; if (n.r > 0 || x > 7 || x < -7 || j >= pool.length) continue; const m = pool[j++]; m.visible = true; m.material = M[n.k]; m.position.set(x, rope(x) - 0.85 * (n.end ? 1.12 : 1), 1.7 + (n.k ? 0 : 0.004) - n.t * 0.0004); m.rotation.z = Math.sin(t * 4 + n.t * 3) * 0.07; m.scale.copy(n.end ? last : one); m.position.y -= n.r === 0 ? 0.0 : 0; } for (; j < pool.length; j++) pool[j].visible = false;
        jt -= dt0; if (jt <= 0) jd.hidden = true; joy -= dt0; skin = Math.max(0, skin - dt0 * 9); glow = Math.max(0, glow - dt0 * 5); D.skin.position.z = -skin * 0.09; D.scale.setScalar(1 + skin * 0.015); ring.material.emissiveIntensity = 0.25 + glow; ring.scale.setScalar(1 + glow * 0.16); 
        for (const s of stick) { s.k = Math.max(0, s.k - dt0 * 6.5); const u = s.k > 0.55 ? 1 : s.k / 0.55; s.g.rotation.x = -0.25 - u * (s.rim ? 0.62 : 0.72); s.g.rotation.z = s.s * (0.42 + (s.rim ? -0.18 : 0.42) * u); }
        P.forEach((p, i) => { p.pose(joy > 0 ? 'win' : 'idle', t, dt0); if (a.ph === 'play' && joy <= 0) { const u = Math.sin((R.t / Taiko.BEAT) * Math.PI + i * Math.PI); p.root.position.y = -0.4 + Math.abs(u) * 0.12; p.root.rotation.z = u * 0.06; } }); paper.tick(dt0);
      },
    };
  }
  reset(); Object.assign(Games.taiko, { a, run: () => R, hit, sim: Taiko.sim });
})();
