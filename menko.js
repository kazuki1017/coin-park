'use strict';

/*
 * めんこ（5階 駄菓子屋横丁）。地面の札の、ふちのそばに手札をたたきつけ、風でひっくり返す。
 * 1回目に押すと落とす場所、2回目に押すと強さが決まる。返せば、その札をもらえて手札も戻る。返せないと手札をなくし、5枚なくすと終わり。
 */
const Menko = (() => {
  const RANK = [[10, 0.42, '紙'], [20, 0.52, '紙'], [30, 0.62, '厚紙'], [50, 0.74, 'ろう引き'], [80, 0.86, 'なまり入り']];      // 点・重さ・種類
  const LOOK = ['ねじりはちまき', '宇宙ぼうし', '忍者', '大将', '海賊', '力士', '王さま', 'ひょっとこ'];
  const deal = (n, rnd = Math.random) => { const k = Math.min(4, Math.floor(rnd() * (1.3 + n * 0.3))), [pt, w] = RANK[k]; return { k, pt, w, look: Math.floor(rnd() * LOOK.length), x: (rnd() - 0.5) * 2.4, ry: (rnd() - 0.5) * 0.7, side: rnd() < 0.5 ? -1 : 1 }; };
  const aim = (t, n) => Math.sin(t * (1.75 + Math.min(1.7, n * 0.09))) * 2.9;              // 横に行き来する、落とす場所
  const force = (t, n) => { const s = 1.05 + Math.min(1.2, n * 0.055), u = (t * s) % 2; return u < 1 ? u : 2 - u; };
  const HALF = 0.72;                                                                      // 札の幅の半分
  // 札のふちから、どれだけずれたか。0に近いほど、風が下へ入る
  const edge = (c, x) => Math.abs(Math.abs(x - c.x) - HALF);
  const lift = (c, x, f) => { const e = edge(c, x), k = e < 0.12 ? 1 : Math.max(0, 1 - (e - 0.12) / 0.62), p = f > 0.94 ? 1 - (f - 0.94) * 1.6 : f; return p * (0.25 + 0.75 * k); };      // 強すぎると、少し流れる
  function judge(c, x, f) { const l = lift(c, x, f), over = l - c.w; return { l, over, win: over >= 0, close: Math.abs(over) < 0.1, just: edge(c, x) < 0.13 && f > 0.86 }; }
  function sim(sk = 0.5, rnd = Math.random) { const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283); let n = 0, life = 5, pt = 0, com = 0; while (life > 0 && n < 200) { const c = deal(n, rnd), sp = (1.75 + Math.min(1.7, n * 0.09)) * 2.9, x = c.x + c.side * HALF + g() * sp * (0.028 + (1 - sk) * 0.1), f = Math.min(1, 1 - Math.abs(g() * (1.05 + Math.min(1.2, n * 0.055)) * (0.028 + (1 - sk) * 0.1))), j = judge(c, x, f); if (j.win) { com++; pt += c.pt + (j.just ? 10 : 0) + Math.min(5, com - 1) * 5; n++; } else { life--; com = 0; } } return pt; }
  return { RANK, LOOK, deal, aim, force, HALF, edge, judge, sim };
})();

(() => {
  const M = Menko; let V = null, st = null;
  const pad = Matsuri.pads([['ねらう', 'red']], () => tap());
  const a = Arcade.open('menko', {
    lead: '札のふちをねらい、強くたたいて返す。', w: 330, h: 300, go: '勝負', swap: pad, space: false, unit: '点', at: [0, 1.6, 0],
    table: [[60, 0.2], [140, 0.5], [260, 0.9], [420, 1.4], [650, 2.2], [1000, 3.5], [1600, 7]], house: [1300, 820, 500, 280, 100],
    rules: ['1回目に押すと、横に動く手の場所が決まります。札の右か左のふちが、いちばん風の入る場所です。', '2回目に押すと、たたく強さが決まります。帯の右はしの、金色のあたりが最も強く入ります（スペースキーや絵を押しても同じです）。', '札が返れば、もらえて点になります。重い札ほど点が高く、続けて返すとさらに5点ずつ増えます。', '返せないと、手札を1枚なくします。5枚なくすと終わりです。'],
    begin() { b.sec.classList.add('rt-on'); st = { n: 0, life: 5, pt: 0, com: 0, ph: 'aim', t: Math.random() * 3, c: M.deal(0), x: 0, f: 0 }; lab('ここだ'); if (V) V.fresh(); }, ready() { b.sec.classList.remove('rt-on'); st = null; if (V) V.fresh(); }, live() { tell(); }, build,
  }), b = a.b;
  const lab = (s) => { pad.el[0].textContent = s; };
  function tell() { const [p, , k] = M.RANK[st.c.k]; b.say(`${M.LOOK[st.c.look]}の札（${k}・${p}点）`); }
  function tap() {
    if (!a.live() || !st) return; if (st.ph === 'aim') { st.x = M.aim(st.t, st.n); st.ph = 'force'; st.t = 0; lab('たたく'); Sfx.ka(0.5); Haptics.buzz(10); const e = M.edge(st.c, st.x); b.say(e < 0.13 ? 'ふちに、ぴったり' : e < 0.35 ? 'ふちの近く' : 'ふちから遠い'); }
    else if (st.ph === 'force') { st.f = M.force(st.t, st.n); st.j = M.judge(st.c, st.x, st.f); st.ph = 'throw'; st.t = 0; Sfx.slash(0.35); }
  }
  b.box.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) tap(); }); a.keys('Space', tap);
  function run(dt) {
    if (!st || a.ph !== 'play') return; st.t += dt; const j = st.j;
    if (st.ph === 'throw' && st.t > 0.3) { st.ph = 'air'; st.t = 0; Sfx.slam(0.5 + st.f * 0.5, 1.3); Sfx.pettan(0.7); Haptics.buzz(st.f > 0.8 ? 50 : 20); V.puff(st.x, st.f); V.shake = st.f; if (j.close || j.win) Thrill.on(j.close ? 2 : 1, 2500); }
    // 札が立ち上がり、どちらへ倒れるか迷ってから、決まる
    if (st.ph === 'air' && st.t > (j.close ? 1.55 : j.win ? 0.95 : 0.7)) {
      st.ph = 'fin'; st.t = 0; Thrill.off(); Sfx.wood(0.6, 1.2);
      if (j.win) { st.com++; const p = st.c.pt + (j.just ? 10 : 0) + Math.min(5, st.com - 1) * 5; st.pt += p; st.n++; a.set(st.pt); b.pop(j.just ? '会心' : j.close ? 'ぎりぎり返した' : '返した', 0, 1.7, 0, 'hit'); b.say(`＋${p}点${st.com > 1 ? `　${st.com}枚つづけて` : ''}`, 'win'); Sfx.combo(st.com); if (st.c.k > 2) Sfx.gold(); V.mood = 'win'; }
      else { st.com = 0; st.life--; b.pop(j.close ? 'おしい' : '返らない', 0, 1.7, 0, 'bad'); b.say(M.edge(st.c, st.x) > 0.4 ? 'ふちから、はなれていた' : st.f < 0.7 ? '力が足りない' : '重い札だった', 'lose'); Sfx.lose(); V.mood = 'lose'; }
    }
    if (st.ph === 'fin' && st.t > 1.35) { V.mood = 'idle'; if (st.life < 1) { st.ph = 'over'; Progress.event('menkoPlay'); Progress.event('menkoFlip', st.n); a.finish(`${st.n}枚もらった`, st.n > 9 ? 'win' : 'lose', 0.6); return; } if (j.win) st.c = M.deal(st.n); st.ph = 'aim'; st.t = Math.random() * 3; st.j = null; lab('ここだ'); V.fresh(); tell(); }
  }

  /* ───── 札の絵：放射の地に、かぶりものをしたペンギンの顔 ───── */
  const COL = [['#e8b83a', '#d8462a', '#2a3a5a'], ['#7ac0d0', '#2f6fa8', '#f4e8c8'], ['#b8c48a', '#3f7a52', '#f4e8c8'], ['#f0c04a', '#a8281e', '#26304a'], ['#d8a06a', '#7a4a7a', '#f4e8c8']];
  function art(x, S, look, k) {
    const q = Craft.seeded(look * 7 + k), [c1, c2, c3] = COL[k], P = (f, s, w) => { if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = w || 3; x.stroke(); } }, E = (a, b, r, s, f, o = 0) => { x.beginPath(); x.ellipse(a, b, r, s, o, 0, 7); P(f); };
    x.save(); x.scale(S / 200, S / 200); x.fillStyle = c1; x.fillRect(0, 0, 200, 200); for (let i = 0; i < 14; i++) { x.fillStyle = c2; x.beginPath(); x.moveTo(100, 104); const t = (i / 14) * 6.283; x.lineTo(100 + Math.cos(t) * 190, 104 + Math.sin(t) * 190); x.lineTo(100 + Math.cos(t + 0.22) * 190, 104 + Math.sin(t + 0.22) * 190); x.fill(); } x.fillStyle = 'rgba(255,250,230,.18)'; for (let i = 0; i < 400; i++) x.fillRect((i % 20) * 10 + 2, Math.floor(i / 20) * 10 + 2, 3, 3);
    E(100, 190, 66, 60, '#26304a'); E(100, 196, 40, 46, '#f6efdc'); E(100, 104, 54, 52, '#26304a'); for (const s of [-1, 1]) E(100 + s * 22, 110, 24, 26, '#f6efdc'); E(100, 128, 34, 20, '#f6efdc'); for (const s of [-1, 1]) { E(100 + s * 19, 104, 8, 10, '#1a1a22'); E(100 + s * 19 + 3, 100, 3, 3, '#fff'); x.beginPath(); x.moveTo(100 + s * 8, 90); x.lineTo(100 + s * 34, 82); P(null, '#1a1a22', 6); } x.beginPath(); x.moveTo(84, 118); x.lineTo(116, 118); x.lineTo(100, 136); x.closePath(); P('#f0902a', '#7a3a14', 2.5); for (const s of [-1, 1]) E(100 + s * 38, 124, 8, 5, 'rgba(232,110,90,.7)');
    ({
      0() { x.beginPath(); x.moveTo(46, 82); x.quadraticCurveTo(100, 52, 154, 82); x.lineTo(152, 66); x.quadraticCurveTo(100, 36, 48, 66); x.closePath(); P('#f8f4ea', '#8a2a20', 3); for (let i = 0; i < 5; i++) E(62 + i * 19, 64 - Math.sin((i + 0.5) * 0.63) * 9, 4, 4, '#c8322a'); x.beginPath(); x.moveTo(148, 70); x.lineTo(184, 48); x.lineTo(176, 76); x.lineTo(190, 90); x.lineTo(150, 80); P('#f8f4ea', '#8a2a20', 3); },
      1() { x.beginPath(); x.arc(100, 102, 72, 0, 7); P('rgba(200,232,244,.22)', '#e8e4da', 11); x.beginPath(); x.arc(100, 102, 56, 3.6, 4.4); P(null, 'rgba(255,255,255,.85)', 7); x.beginPath(); x.moveTo(100, 30); x.lineTo(100, 8); P(null, '#d8462a', 5); E(100, 10, 7, 7, '#ffd24a'); },
      2() { x.beginPath(); x.moveTo(44, 90); x.quadraticCurveTo(50, 38, 100, 40); x.quadraticCurveTo(150, 38, 156, 90); x.quadraticCurveTo(100, 66, 44, 90); P('#3a3458'); x.beginPath(); x.moveTo(44, 126); x.quadraticCurveTo(100, 114, 156, 126); x.quadraticCurveTo(150, 168, 100, 166); x.quadraticCurveTo(50, 168, 44, 126); P('#3a3458'); x.beginPath(); x.roundRect(72, 54, 56, 20, 4); P('#c4c8cc', '#5a5e66', 3); x.beginPath(); x.moveTo(152, 70); x.lineTo(192, 40); x.lineTo(180, 78); P('#3a3458'); },
      3() { x.beginPath(); x.moveTo(40, 92); x.quadraticCurveTo(46, 34, 100, 34); x.quadraticCurveTo(154, 34, 160, 92); x.quadraticCurveTo(100, 62, 40, 92); P('#a8281e', '#3a1410', 3); x.beginPath(); x.moveTo(100, 58); x.quadraticCurveTo(54, 40, 42, 4); x.quadraticCurveTo(74, 28, 100, 34); x.quadraticCurveTo(126, 28, 158, 4); x.quadraticCurveTo(146, 40, 100, 58); P('#f2c43a', '#7a4a14', 3); E(100, 48, 10, 10, '#f8ecc0'); },
      4() { x.beginPath(); x.moveTo(34, 78); x.quadraticCurveTo(100, 50, 166, 78); x.quadraticCurveTo(150, 24, 100, 34); x.quadraticCurveTo(50, 24, 34, 78); P('#1e1e28', '#e8b83a', 4); E(100, 52, 10, 9, '#f4efe2'); x.fillStyle = '#f4efe2'; x.fillRect(94, 58, 12, 6); x.beginPath(); x.ellipse(119, 105, 14, 15, 0, 0, 7); P('#1a1a22'); x.beginPath(); x.moveTo(52, 84); x.lineTo(150, 112); P(null, '#1a1a22', 4); },
      5() { x.beginPath(); x.moveTo(58, 66); x.quadraticCurveTo(100, 34, 142, 66); x.quadraticCurveTo(100, 54, 58, 66); P('#1e1a1a'); E(100, 40, 20, 14, '#1e1a1a'); E(100, 30, 10, 14, '#1e1a1a'); x.beginPath(); x.moveTo(40, 168); x.quadraticCurveTo(100, 196, 160, 168); x.lineTo(156, 186); x.quadraticCurveTo(100, 212, 44, 186); P('#e8b83a', '#7a3a14', 3); },
      6() { x.beginPath(); x.moveTo(52, 72); x.lineTo(44, 22); x.lineTo(76, 46); x.lineTo(100, 12); x.lineTo(124, 46); x.lineTo(156, 22); x.lineTo(148, 72); x.quadraticCurveTo(100, 52, 52, 72); P('#f2c43a', '#7a4a14', 4); for (const [m, n, c] of [[44, 20, '#c8322a'], [100, 11, '#2f6fa8'], [156, 20, '#c8322a']]) E(m, n, 7, 7, c); },
      7() { x.beginPath(); x.moveTo(44, 84); x.quadraticCurveTo(60, 40, 100, 42); x.quadraticCurveTo(140, 40, 156, 84); x.quadraticCurveTo(100, 62, 44, 84); P('#f4f0e6'); for (let i = 0; i < 9; i++) E(58 + (i % 5) * 21, 58 + Math.floor(i / 5) * 12, 4.5, 4.5, '#2f6fa8'); E(100, 126, 14, 12, '#f0902a'); E(100, 126, 7, 6, '#5a2010'); },
    })[look]();
    x.fillStyle = c3; x.fillRect(0, 172, 200, 28); x.fillStyle = c3 === '#f4e8c8' ? '#7a2018' : '#f8ecc8'; x.font = `900 ${Math.min(22, 176 / M.LOOK[look].length)}px ${Type.sign || Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(M.LOOK[look], 100, 187); x.beginPath(); x.arc(26, 26, 19, 0, 7); P('#f8ecc8', '#7a2018', 3); x.fillStyle = '#7a2018'; x.font = `900 20px ${Type.pop}`; x.fillText(String(M.RANK[k][0]), 26, 27); x.strokeStyle = '#f8ecc8'; x.lineWidth = 6; x.strokeRect(3, 3, 194, 194);
    x.restore();
  }

  function build() {
    const { mat, wash, cut, brush, tooth, kanban } = Craft, { scene, camera } = Matsuri.scene({ w: 330, h: 300, cam: [0, 6.0, 7.4], at: [0, 0.35, -0.2], warm: 0.9, r: 6, k: 1.4 });
    Matsuri.back(scene, 34, 13, 4.4, -7.4, (x, w, h, q) => { wash(x, 0, 0, w, h, ['#86603e', '#92693f', '#795636'], q, 60); for (let i = 0; i < 20; i++) brush(x, (i / 20) * w, 0, (i / 20) * w, h, 8, '#4a3220', q, 0.2); cut(x, [[0, h * 0.7], [w, h * 0.7], [w, h], [0, h]], '#6a6258', q, 6); for (let i = 0; i < 24; i++) cut(x, [[(i / 24) * w + 4, h * 0.71], [((i + 1) / 24) * w - 4, h * 0.71], [((i + 1) / 24) * w - 4, h * 0.84], [(i / 24) * w + 4, h * 0.84]], ['#8a8072', '#7c7264', '#958a7a'][i % 3], q, 6); [['めんこ', 0.2, '#b8331f'], ['あめ', 0.5, '#2f6a5a'], ['くじ引き', 0.8, '#8a5a1c']].forEach(([s, u, c]) => { x.save(); x.translate(w * u, h * 0.42); x.rotate((q() - 0.5) * 0.06); cut(x, [[-170, -84], [170, -84], [170, 84], [-170, 84]], '#f0e4c4', q, 5); kanban(x, s, 0, 4, 330 / (s.length + 0.6), c, '#f0e4c4', q); x.restore(); }); });
    const gr = Stage.plane(30, 22, new THREE.MeshStandardMaterial({ map: Stage.paint(1536, 1126, (x, w, h) => { const q = Craft.seeded(6); wash(x, 0, 0, w, h, ['#b2946a', '#bc9f76', '#a68a62'], q, 60); for (let i = 0; i < 700; i++) { x.fillStyle = ['#94794f', '#cdb088', '#83694a', '#d6c09a'][i % 4]; x.beginPath(); x.ellipse(q() * w, q() * h, 1 + q() * 6, 1 + q() * 4, q() * 3, 0, 7); x.fill(); } x.strokeStyle = 'rgba(246,240,224,.8)'; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.ellipse(w / 2, h * 0.52, w * 0.17, h * 0.135, 0, 0.1, 6.2); x.stroke(); tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.2 }), scene, 0, 0, 0, -Math.PI / 2); gr.receiveShadow = true;
    const S = M.HALF * 2, tex = {}, face = (l, k) => tex[l * 10 + k] || (tex[l * 10 + k] = Stage.paint(320, 320, (x) => art(x, 320, l, k))), backT = Stage.paint(200, 200, (x) => { const q = Craft.seeded(2); wash(x, 0, 0, 200, 200, ['#c8b48c', '#d2be98', '#bca880'], q, 26); x.strokeStyle = '#a83a26'; x.lineWidth = 6; x.strokeRect(12, 12, 176, 176); kanban(x, '勝', 100, 106, 92, '#a83a26', '#c8b48c', q); tooth(x, 200, 200, q); });
    const card = (l, k) => { const g = new THREE.Group(), B = Stage.bin(); B.add(Stage.box(S, 0.05, S), 0xd8c8a0).mesh(mat('paint'), g); const f = Stage.plane(S * 0.985, S * 0.985, new THREE.MeshStandardMaterial({ map: face(l, k), roughness: 0.55, envMapIntensity: 0.5 }), g, 0, 0.0275, 0, -Math.PI / 2), r = Stage.plane(S * 0.985, S * 0.985, new THREE.MeshStandardMaterial({ map: backT, roughness: 0.9 }), g, 0, -0.0275, 0, Math.PI / 2); scene.add(g); return { g, f, r, set(l2, k2) { f.material.map = face(l2, k2); } }; };
    const T = card(3, 3), Me = card(0, 0), won = [], hand = [0, 1, 2, 3, 4].map((i) => { const c = card((i * 3 + 1) % 8, i % 3); c.g.scale.setScalar(0.52); c.g.position.set(-1.7 + i * 0.85, 0.3, 3.0); c.g.rotation.set(0.95, 0, (i - 2) * -0.05); return c; });
    // ねらいの印：たたく場所の影と、札のふちの金の線
    const mark = new THREE.Group(), ringM = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false }), rg = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 36), ringM); rg.rotation.x = -Math.PI / 2; mark.add(rg); const ln = Stage.plane(0.05, 1.9, ringM, mark, 0, 0, 0, -Math.PI / 2); ln.castShadow = false; mark.position.y = 0.09; scene.add(mark); const em = new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, fog: false }), eg = [-1, 1].map((s) => { const p = Stage.plane(0.2, S * 1.12, em, T.g, s * M.HALF, 0.034, 0, -Math.PI / 2); p.castShadow = p.receiveShadow = false; return p; });
    const gc = document.createElement('canvas'), gx = gc.getContext('2d'); gc.width = 640; gc.height = 90; const gt = new THREE.CanvasTexture(gc); gt.encoding = THREE.sRGBEncoding; const gauge = Stage.plane(4.0, 0.5625, new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthTest: false, fog: false, toneMapped: false }), scene, 0, 0.35, 1.95, -0.66); gauge.renderOrder = 9; gauge.castShadow = gauge.receiveShadow = false;
    const drawG = (v) => { const x = gx; x.clearRect(0, 0, 640, 90); x.fillStyle = '#241812'; x.beginPath(); x.roundRect(4, 14, 632, 62, 12); x.fill(); x.fillStyle = '#5a4030'; x.fillRect(16, 26, 608, 38); x.fillStyle = '#4f9a5a'; x.fillRect(16 + 608 * 0.72, 26, 608 * 0.28, 38); x.fillStyle = '#f2c94a'; x.fillRect(16 + 608 * 0.87, 26, 608 * 0.1, 38); x.fillStyle = '#f4e6c4'; x.fillRect(16, 35, v * 604, 20); x.fillStyle = '#fff'; x.fillRect(12 + v * 604, 18, 8, 54); gt.needsUpdate = true; };
    const foe = Matsuri.pen(scene, { body: 0x5a4a44, color: 0xe0a93a, band: true }, 0.92, 0.1, 0, -3.6, 0), k1 = Matsuri.pen(scene, { body: 0x2f5f5a }, 0.78, -2.5, 0, -3.2, 0.5, ['mugi']), k2 = Matsuri.pen(scene, { body: 0x3a4a6e }, 0.72, 2.5, 0, -3.3, -0.5, [['happi', 0xb8331f]]), dust = Craft.bits(scene, new THREE.SphereGeometry(0.09, 7, 5), new THREE.MeshStandardMaterial({ color: 0xd6bf94, roughness: 1 }), 70, 3), cam0 = camera.position.clone();
    V = { mood: 'idle', shake: 0, puff(x, f) { dust.emit(Math.round(10 + f * 26), x, 0.1, 0, 3.2 * f, 2.2 * f, 0, 0.7); }, fresh() { const c = st ? st.c : { x: 0, ry: 0.15, look: 3, k: 3 }; T.set(c.look, c.k); T.g.position.set(c.x, 0.03, 0); T.g.rotation.set(0, 0, 0); hand.forEach((h, i) => { h.g.visible = !st || i < st.life; }); } }; V.fresh();
    const ez = (u) => u * u * (3 - 2 * u);
    return { scene, camera, exposure: 1.03, update(dt0, t) {
      const dt = a.step(dt0); run(dt); const ph = st ? st.ph : 'idle', c = st && st.c, j = st && st.j, on = a.ph === 'play';
      mark.visible = on && (ph === 'aim' || ph === 'force'); if (mark.visible) { mark.position.x = ph === 'aim' ? M.aim(st.t, st.n) : st.x; const e = M.edge(c, mark.position.x); ringM.color.setHex(e < 0.13 ? 0xffd23a : e < 0.4 ? 0xfff2c0 : 0xd8d0c0); rg.scale.setScalar(e < 0.13 ? 1.3 : 1); } em.opacity = on && ph === 'aim' ? 0.55 + Math.sin(t * 6) * 0.3 : 0; eg.forEach((p) => { p.visible = em.opacity > 0.01; });
      gauge.visible = on && ph === 'force'; if (gauge.visible) drawG(M.force(st.t, st.n));
      // 手札：かまえて、ふり下ろす
      Me.g.visible = !!st && (ph === 'aim' || ph === 'force' || ph === 'throw' || ph === 'air' || ph === 'fin'); if (st) { const x = ph === 'aim' ? M.aim(st.t, st.n) : st.x; if (ph === 'aim' || ph === 'force') { const v = ph === 'force' ? M.force(st.t, st.n) : 0.2; Me.g.scale.setScalar(0.8); Me.g.position.set(x, 1.0 + v * 0.8, 1.85 + v * 0.2); Me.g.rotation.set(0.7 + v * 0.3, 0, Math.sin(t * 9) * 0.03); } else if (ph === 'throw') { const u = Math.min(1, st.t / 0.3), e = u * u * u; Me.g.scale.setScalar(0.8 + e * 0.2); Me.g.position.set(x, (1.0 + st.f * 0.8) * (1 - e) + Math.sin(u * 3.14) * 0.6 + 0.07, (1.85 + st.f * 0.2) * (1 - e)); Me.g.rotation.set((0.7 + st.f * 0.3) * (1 - e), 0, 0); } else { const sd = Math.sign(x - c.x) || 1; Me.g.position.set(x + sd * Math.min(0.5, st.t * 0.9) * (ph === 'fin' ? 1 : 0.6), ph === 'air' ? 0.07 + Math.max(0, Math.sin(st.t * 14) * 0.08 * (1 - st.t * 3)) : 0.05, 0.1); Me.g.rotation.set(0, sd * 0.12, 0); } }
      // 札：風で立ち上がり、迷って、倒れる
      if (st && (ph === 'air' || ph === 'fin')) {
        const sd = Math.sign(st.x - c.x) || 1; let r, h; if (ph === 'air') { const T0 = j.close ? 1.55 : j.win ? 0.95 : 0.7, u = Math.min(1, st.t / T0); if (j.close) { const up = ez(Math.min(1, u / 0.3)), fl = u > 0.82 ? ez((u - 0.82) / 0.18) : 0; r = up * 1.5 + Math.sin(st.t * 11) * 0.11 * (u > 0.28 && u < 0.84 ? 1 : 0); r += (j.win ? Math.PI - r : -r) * fl; h = Math.sin(Math.min(Math.PI, r)) * M.HALF + up * 0.12 * (1 - fl); } else if (j.win) { r = ez(u) * Math.PI * (j.just ? 3 : 1); h = Math.sin(u * Math.PI) * (j.just ? 1.7 : 1.15); } else { r = Math.sin(u * Math.PI) * Math.max(0.08, Math.min(1, j.l * 0.9)); h = Math.sin(r) * M.HALF; } } else { r = j.win ? Math.PI : 0; h = 0; }
        let gone = 0; if (ph === 'fin' && j.win && st.t > 0.7) gone = ez(Math.min(1, (st.t - 0.7) / 0.5)); T.g.position.set(c.x + (3.4 - c.x) * gone, 0.03 + h + Math.sin(gone * Math.PI) * 1.2, gone * 2.2); T.g.rotation.set(0, 0, sd * r); T.g.scale.setScalar(1 - gone * 0.7);
      } else { T.g.scale.setScalar(1); if (!st) T.g.rotation.set(0, 0, 0); }
      const w = V.mood; foe.pose(w === 'win' ? 'lose' : w === 'lose' ? 'win' : 'watch', t, dt0); k1.pose(w === 'win' ? 'win' : 'watch', t + 1, dt0); k2.pose(w === 'win' ? 'win' : 'idle', t + 2, dt0); dust.tick(dt0, 0.04); V.shake = Math.max(0, V.shake - dt0 * 4); const z = ph === 'air' && j.close ? 0.86 : 1; V.z = (V.z || 1) + (z - (V.z || 1)) * Math.min(1, dt0 * 5); camera.position.set(cam0.x, cam0.y * V.z + Math.sin(t * 80) * V.shake * 0.05, cam0.z * V.z); camera.lookAt(0, 0.35, -0.2);
    } };
  }
  Object.assign(Games.menko, { a, run: () => st, tap, sim: Menko.sim });
})();
