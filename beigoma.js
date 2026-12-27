'use strict';

/*
 * ベーゴマ（5階 駄菓子屋横丁）。樽に布をはった床で、相手のコマとぶつけ合う。
 * ひもを巻いて（長押し）はなすと、投げこむ。ぶつかる瞬間に「はじく」を押すと、相手を大きくはじき飛ばす。
 * 相手より長く回っていれば勝ち。勝つたびに強い相手になり、2回負けると終わり。
 */
const Beigoma = (() => {
  const R = 3.0, r = 0.46, DT = 1 / 120;                                 // 床の半径、コマの半径
  const FOE = (n) => ({ w: 0.84 + Math.min(0.5, n * 0.05), at: 0.95 + n * 0.085, name: ['たばこ屋のせがれ', '床屋のケンちゃん', '銭湯の番台', '魚屋のトド吉', 'となり町の番長', '駅長さん', '横丁の名人'][n % 7] });
  const wind = (t) => { const v = t / 1.05; return v <= 1 ? v : Math.max(0.3, 1 - (v - 1) * 1.5); };      // 巻きすぎると、ひもがゆるむ
  const make = (n, p, rnd = Math.random) => { const a = rnd() * 6.283, f = FOE(n); const top = (w, k, at) => ({ x: Math.cos(k) * 2.1, z: Math.sin(k) * 2.1, vx: -Math.sin(k) * 3.6, vz: Math.cos(k) * 3.6, w, at, y: 0, out: 0, tilt: 0 }); return { n, me: top(0.62 + p * 0.42, a, 1.04), foe: top(f.w * (0.95 + rnd() * 0.1), a + 3.14 + (rnd() - 0.5), f.at), t: 0, cool: 0, crit: 0, hits: 0, end: 0, armed: 0, near: 0 }; };
  // 1コマ進める。返り値: 'hit' | 'crit' | 'win' | 'lose' | ''
  function step(g, press, rnd = Math.random) {
    g.t += DT; g.cool = Math.max(0, g.cool - DT); g.armed = Math.max(0, g.armed - DT); let ev = ''; if (press && g.cool <= 0) { g.armed = 0.15; g.cool = 0.55; }
    for (const p of [g.me, g.foe]) { if (p.out) { p.y -= 6 * p.out * DT; p.out += DT * 3; p.x += p.vx * DT; p.z += p.vz * DT; continue; } const d = Math.hypot(p.x, p.z), s = Math.max(0, p.w); p.vx += (-p.x * 5.2 - p.z * 0.16 * s) * DT; p.vz += (-p.z * 5.2 + p.x * 0.16 * s) * DT; const f = 1 - (0.13 + (s < 0.2 ? 0.7 : 0)) * DT; p.vx *= f; p.vz *= f; p.x += p.vx * DT; p.z += p.vz * DT; p.w -= 0.02 * DT; p.tilt = s < 0.34 ? (0.34 - s) * 1.5 : 0.04; if (d > R - 0.1 && Math.hypot(p.vx, p.vz) > 3.6 + s * 1.5 && p.vx * p.x + p.vz * p.z > 0) p.out = 0.3; else if (d > R) { const q = (p.vx * p.x + p.vz * p.z) / d; p.x *= R / d; p.z *= R / d; if (q > 0) { p.vx -= 1.5 * q * p.x / R; p.vz -= 1.5 * q * p.z / R; } } }
    const a = g.me, b = g.foe, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01; g.gap = (g.gap || 0) + DT; if (!a.out && !b.out && a.w > 0.02 && b.w > 0.02) { const q = Math.min(9, 1.5 + g.gap * 5) * DT / d; a.vx += dx * q; a.vz += dz * q; b.vx -= dx * q; b.vz -= dz * q; const nx = dx / d, nz = dz / d, vt = ((b.vx - a.vx) * -nz + (b.vz - a.vz) * nx) * Math.min(1, (g.gap > 0.25 ? 3.2 : 0) * DT) * 0.5; a.vx += -nz * vt; a.vz += nx * vt; b.vx -= -nz * vt; b.vz -= nx * vt; }
    const va = (a.vx - b.vx) * dx / d + (a.vz - b.vz) * dz / d; g.near = !a.out && !b.out && va > 0.4 ? (d - 2 * r) / va : 9;      // ぶつかるまでの、およその秒
    if (!a.out && !b.out && d < 2 * r) {
      const nx = dx / d, nz = dz / d, o = (2 * r - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
      if (va > 0) { const c = g.armed > 0, k = 0.75 + va * 0.34 + (a.w + b.w) * 0.4, sp = 0.9 * (a.w + b.w), ka = k * 0.6 * (c ? 0.4 : 1) * b.at / (0.55 + a.w * 0.5), kb = k * 0.6 * (c ? 1.7 : 1) * a.at / (0.55 + b.w * 0.5); a.vx += -nx * (va * 0.6 + ka) - nz * sp * 0.4; a.vz += -nz * (va * 0.6 + ka) + nx * sp * 0.4; b.vx += nx * (va * 0.6 + kb) + nz * sp * 0.4; b.vz += nz * (va * 0.6 + kb) - nx * sp * 0.4; const u = 0.02 + va * 0.0052; a.w -= u * b.at * (c ? 0.6 : 1) * (0.6 + rnd() * 0.8); b.w -= u * a.at * (c ? 1.9 : 1) * (0.6 + rnd() * 0.8); g.hits++; g.gap = 0; if (c) { g.crit++; g.armed = 0; g.cool = 0.12; } ev = c ? 'crit' : 'hit'; g.at = [a.x + nx * r, a.z + nz * r]; }
    }
    if (!g.end) { const da = a.out || a.w <= 0.02, db = b.out || b.w <= 0.02; if (da || db) { g.end = db && (!da || b.w <= a.w) ? 1 : -1; g.how = (g.end > 0 ? b : a).out ? 'はじき出した' : '止まった'; ev = g.end > 0 ? 'win' : 'lose'; } }
    return ev;
  }
  const gain = (g) => 50 + g.n * 10 + g.crit * 5 + Math.round(Math.max(0, g.me.w) * 60) + Math.round(Math.max(0, 14 - g.t) * 4);
  function sim(sk = 0.5, rnd = Math.random) { let n = 0, life = 2, pt = 0; while (life && n < 60) { const g = make(n, Math.min(1, 0.55 + sk * 0.45 - rnd() * (1 - sk) * 0.5), rnd); let e = '', plan = 9, k = 0; while (!g.end && k++ < 120 * 60) { if (g.near < 0.35 && g.cool <= 0 && plan > 5) plan = g.near - 0.12 + (rnd() - 0.5) * (1.05 - sk) * 0.5; let pr = false; if (plan < 5) { plan -= DT; if (plan <= 0) { pr = true; plan = 9; } } e = step(g, pr, rnd); } if (g.end > 0) { pt += gain(g); n++; } else life--; } return pt; }
  return { R, r, DT, FOE, wind, make, step, gain, sim };
})();

(() => {
  const D = Beigoma; let V = null, st = null, held = false, wt = 0, press = false, acc = 0;
  const pad = Matsuri.pads([['巻く', 'red']], () => down(), () => up());
  const a = Arcade.open('beigoma', {
    lead: '巻いて投げる。ぶつかる瞬間に、はじく。', w: 330, h: 300, go: '勝負', swap: pad, space: false, unit: '点', at: [0, 2, 0],
    table: [[100, 0.2], [250, 0.5], [450, 0.9], [700, 1.4], [1000, 2.2], [1400, 3.5], [2000, 7]], house: [1650, 1100, 700, 400, 150],
    rules: ['「巻く」を長押しすると、ひもが巻けます。はなすと投げます。いっぱいまで巻くと強く、巻きすぎるとゆるみます（スペースキーでも）。', 'コマどうしがぶつかる瞬間に「はじく」を押すと、相手の回転を大きく削り、外へはじき飛ばします。コマが光ったら押しどきです。', '相手が先に止まるか、床の外へ落ちれば勝ちです。勝つと50点と、残った回転・早さ・はじいた回数の分。', '勝つたびに強い相手になります。2回負けると終わりです。'],
    begin() { b.sec.classList.add('rt-on'); st = { n: 0, life: 2, pt: 0, g: null, t: 0, ph: 'wind' }; next(); }, ready() { b.sec.classList.remove('rt-on'); st = null; if (V) V.reset(); }, live() { tell(); }, release() { held = false; wt = 0; }, build,
  }), b = a.b;
  function tell() { if (st) b.say(`相手は ${D.FOE(st.n).name}`); }
  function next() { st.ph = 'wind'; st.g = null; st.t = 0; wt = 0; held = false; lab('巻く'); if (V) V.reset(); if (a.live()) tell(); }
  function lab(s) { pad.el[0].textContent = s; }
  function down() { if (!a.live() || !st) return; if (st.ph === 'wind') { held = true; wt = 0; Sfx.clunk(0.2); } else if (st.ph === 'spin') { press = true; } }
  function up() { if (!held) return; held = false; if (!a.live() || !st || st.ph !== 'wind') return; if (wt < 0.15) { b.say('長押しで巻く'); wt = 0; return; } const p = D.wind(wt); st.g = D.make(st.n, p); st.ph = 'throw'; st.t = 0; st.p = p; b.say(p > 0.94 ? 'きれいに巻けた' : p > 0.7 ? 'まずまず' : 'ゆるい'); Sfx.rip(0.5); Haptics.buzz(16); lab('はじく'); wt = 0; }
  b.box.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) down(); }); for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, up); a.keys('Space', down, up);
  function run(dt) {
    if (!st || a.ph !== 'play') return; if (held) { const w = wt; wt += dt; if (Math.floor(w * 11) !== Math.floor(wt * 11)) Sfx.chip('triangle', 220 + D.wind(wt) * 260, 200 + D.wind(wt) * 240, 0.04, 0.05); if (wt > 2.2) up(); return; }
    st.t += dt; if (st.ph === 'throw') { if (st.t > 0.55) { st.ph = 'spin'; st.t = 0; Sfx.wood(0.5, 0.7); Sfx.clink(0.5, 0.7); V.dust(st.g.me); V.dust(st.g.foe); } return; }
    if (st.ph === 'spin') {
      const slow = V.slow > 0 ? 0.28 : 1; V.slow = Math.max(0, V.slow - dt); acc = Math.min(0.1, acc + dt * slow * 0.8);
      while (acc >= D.DT && !st.g.end) { acc -= D.DT; const e = D.step(st.g, press); press = false; if (e === 'hit') { Sfx.clink(0.6, 0.8 + Math.random() * 0.4); V.spark(8); Haptics.buzz(8); } if (e === 'crit') { Sfx.kane(0.35); Sfx.clink(1, 0.6); V.spark(34); V.slow = 0.3; V.shake = 1; Haptics.buzz([20, 10, 40]); b.pop('はじいた', st.g.at[0], 1.0, st.g.at[1], 'big'); } if (e === 'win' || e === 'lose') { st.ph = 'fin'; st.t = 0; V.slow = 0.7; Thrill.off(); } }
      const m = Math.min(st.g.me.w, st.g.foe.w); if (m < 0.2 && !st.th) { st.th = 1; Thrill.on(1); b.say('どちらが先に止まる'); } return;
    }
    if (st.ph === 'fin') {      // どちらが残ったかを見せてから、判定を出す
      acc = Math.min(0.05, acc + dt * (st.t < 0.7 ? 0.35 : 1)); while (acc >= D.DT) { acc -= D.DT; D.step(st.g, false); } if (st.t > 0.9 && !st.said) { st.said = 1; const w = st.g.end > 0; if (w) { const p = D.gain(st.g); st.pt += p; st.n++; a.set(st.pt); b.pop('勝ち', 0, 1.5, 0, 'hit'); b.say(`${st.g.how}　＋${p}点`, 'win'); Sfx.gold(); Sfx.crowd(0.3); V.mood = 'win'; } else { st.life--; b.pop('負け', 0, 1.5, 0, 'bad'); Sfx.lose(); V.mood = 'lose'; b.say(st.life ? `${st.g.how}　あと1回` : `${st.g.how}`, 'lose'); } }
      if (st.t > 2.5) { st.said = 0; st.th = 0; if (st.life < 1) { st.ph = 'over'; Progress.event('beigomaPlay'); Progress.event('beigomaWin', st.n); if (st.n > 4) Progress.event('beigoma5'); a.finish(`${st.n}人に勝った`, st.n > 2 ? 'win' : 'lose', 0.6); } else next(); }
    }
  }

  function build() {
    const { mat, wash, cut, brush, tooth, kanban } = Craft, { scene, camera } = Matsuri.scene({ w: 330, h: 300, cam: [0, 7.6, 8.6], at: [0, 0.1, 0.1], warm: 0.9, r: 6, k: 1.35 });
    // 路地の地面と、板べい
    Matsuri.back(scene, 40, 16, 4.6, -9.5, (x, w, h, q) => { wash(x, 0, 0, w, h, ['#6d4c34', '#77543a', '#61432e'], q, 60); for (let i = 0; i < 24; i++) brush(x, (i / 24) * w, 0, (i / 24) * w, h, 7, '#3e2a1e', q, 0.2); [['たばこ', 0.12, '#b8331f'], ['氷', 0.36, '#2f6f9a'], ['しょうゆ', 0.62, '#7a2a1c'], ['紙芝居', 0.86, '#3f6a4a']].forEach(([s, u, c]) => { x.save(); x.translate(w * u, h * 0.5); x.rotate((q() - 0.5) * 0.05); cut(x, [[-150, -86], [150, -86], [150, 86], [-150, 86]], c, q, 5); kanban(x, s, 0, 4, 300 / Math.max(3, s.length + 0.6), '#f6e8c8', c, q); x.restore(); }); });
    const gr = Stage.plane(40, 30, new THREE.MeshStandardMaterial({ map: Stage.paint(1024, 768, (x, w, h) => { const q = Craft.seeded(3); wash(x, 0, 0, w, h, ['#a98a63', '#b39470', '#9d7f5a'], q, 50); for (let i = 0; i < 420; i++) { x.fillStyle = ['#8a6e4c', '#c4a982', '#7a6248'][i % 3]; x.beginPath(); x.ellipse(q() * w, q() * h, 1 + q() * 5, 1 + q() * 3, q() * 3, 0, 7); x.fill(); } x.strokeStyle = 'rgba(240,232,214,.75)'; x.lineWidth = 5; x.beginPath(); x.arc(w * 0.32, h * 0.6, 40, 0, 7); x.moveTo(w * 0.28, h * 0.52); x.lineTo(w * 0.22, h * 0.7); x.stroke(); tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.2 }), scene, 0, -2.6, -2, -Math.PI / 2); gr.receiveShadow = true;
    // 樽と、布の床（まん中がくぼむ）
    const W = Stage.bin(), H = Stage.bin(); for (let i = 0; i < 26; i++) { const t = (i / 26) * 6.283; W.add(Stage.box(0.82, 2.7, 0.2), [0x9a6a40, 0x8a5c36, 0xa87648][i % 3], Math.sin(t) * 3.3, -1.3, Math.cos(t) * 3.3, 0, t, 0); } W.mesh(mat('wood', { axis: 'y' }), scene); for (const y of [-0.55, -1.9]) H.add(new THREE.TorusGeometry(3.44, 0.07, 8, 60), 0x4a4038, 0, y, 0, Math.PI / 2, 0, 0, [1, 1, 2.2]); H.mesh(Stage.mat.metal({ roughness: 0.5 }), scene);
    const Y = (d) => -0.42 * (1 - Math.min(1, d / D.R) ** 2), bed = new THREE.PlaneGeometry(8, 8, 60, 60), bp = bed.attributes.position; bed.rotateX(-Math.PI / 2); for (let i = 0; i < bp.count; i++) { let x = bp.getX(i), z = bp.getZ(i); const m = Math.max(Math.abs(x), Math.abs(z)) / 4, l = Math.hypot(x, z) || 1, rr = m * 3.72; x = (x / l) * rr; z = (z / l) * rr; const o = Math.max(0, rr - 3.3), a = Math.atan2(z, x); bp.setXYZ(i, x * (1 - o * 0.1), Y(rr) + (rr > D.R ? 0.02 : 0) - o * 1.7 + (o > 0 ? Math.sin(a * 22) * 0.05 * o * 4 : 0), z * (1 - o * 0.1)); } bed.computeVertexNormals();
    const cloth = new THREE.Mesh(bed, new THREE.MeshStandardMaterial({ map: Stage.paint(1024, 1024, (x, w, h) => { const q = Craft.seeded(8); wash(x, 0, 0, w, h, ['#3c5a78', '#426282', '#36526e'], q, 40); for (let i = 0; i < 420; i++) { x.fillStyle = 'rgba(226,232,224,.1)'; x.fillRect(q() * w, 0, 2, h); x.fillRect(0, q() * h, w, 2); } x.strokeStyle = 'rgba(238,230,206,.8)'; x.lineWidth = 9; x.beginPath(); x.arc(w / 2, h / 2, w * 0.13, 0, 7); x.stroke(); x.lineWidth = 5; x.beginPath(); x.arc(w / 2, h / 2, w * 0.36, 0, 7); x.stroke(); cut(x, [[w * 0.66, h * 0.62], [w * 0.8, h * 0.6], [w * 0.82, h * 0.74], [w * 0.67, h * 0.75]], '#8a4a3a', q, 6); x.setLineDash([12, 9]); x.strokeStyle = '#e6d8b0'; x.lineWidth = 3; x.strokeRect(w * 0.675, h * 0.625, w * 0.13, h * 0.105); tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.2, side: THREE.DoubleSide }), scene); cloth.receiveShadow = true; cloth.castShadow = true; scene.add(cloth);
    // コマ：鋳物。上の面に字、横にらせんのみぞ
    const top = (c, face, s) => { const g = new THREE.Group(), sp = new THREE.Group(), B = Stage.bin(); B.add(Stage.lathe([[0.001, -0.42], [0.05, -0.36], [0.2, -0.14], [0.36, 0.06], [0.45, 0.13], [0.46, 0.2], [0.41, 0.24], [0.001, 0.24]], 8), 0x8d8f94, 0, 0, 0).mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.34, flatShading: true, envMapIntensity: 1.2 }), sp); const t = Stage.plane(0.8, 0.8, new THREE.MeshStandardMaterial({ map: Stage.paint(256, 256, (x) => { x.fillStyle = '#c9c4b4'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.fillStyle = c; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill(); x.strokeStyle = '#f4e8c8'; x.lineWidth = 7; x.beginPath(); x.arc(128, 128, 92, 0, 7); x.stroke(); kanban(x, face, 128, 134, 124, '#f8ecc8', c, Craft.seeded(s)); }), transparent: true, metalness: 0.2, roughness: 0.4 }), sp, 0, 0.246, 0, -Math.PI / 2); t.castShadow = false; g.add(sp); const glow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = -0.3; g.add(glow); scene.add(g); return { g, sp, glow, a: 0 }; };
    const A = top('#b8331f', '勝', 3), B = top('#2f5a4a', '王', 5), shA = Craft.blob(scene, 0.62), shB = Craft.blob(scene, 0.62);
    // ひも
    const cord = new THREE.Group(), cb = Stage.bin(); for (let i = 0; i < 9; i++) cb.add(new THREE.TorusGeometry(0.16 + i * 0.026, 0.024, 6, 26), i % 2 ? 0xe8dcc0 : 0xcbb995, 0, -0.3 + i * 0.036, 0, Math.PI / 2); cb.mesh(mat('cloth'), cord); A.sp.add(cord);
    const boy = Matsuri.pen(scene, { body: 0x5a4a44, color: 0xe0a93a }, 0.98, -2.9, -2.6, -5.0, 0.5, ['mugi']), foe = Matsuri.pen(scene, { body: 0x3a3f4e, band: true, color: 0xc4391f }, 1.1, 0.2, -2.6, -5.4, 0), kid = Matsuri.pen(scene, { body: 0x2f5f5a }, 0.86, 3.2, -2.6, -4.9, -0.5, [['happi', 0x27476b]]);
    // 巻きぐあいの帯
    const gc = document.createElement('canvas'), gx = gc.getContext('2d'); gc.width = 640; gc.height = 90; const gt = new THREE.CanvasTexture(gc); gt.encoding = THREE.sRGBEncoding; const gauge = Stage.plane(4.2, 0.59, new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthTest: false, fog: false, toneMapped: false }), scene, 0, 0.5, 3.1, -0.72); gauge.renderOrder = 9; gauge.castShadow = gauge.receiveShadow = false;
    const drawG = () => { const x = gx, v = wt / 1.05; x.clearRect(0, 0, 640, 90); x.fillStyle = '#241812'; x.beginPath(); x.roundRect(4, 14, 632, 62, 12); x.fill(); x.fillStyle = '#5a4030'; x.fillRect(16, 26, 608, 38); const u = 608 / 1.5; x.fillStyle = '#4f9a5a'; x.fillRect(16 + u * 0.9, 26, u * 0.16, 38); x.fillStyle = '#f2c94a'; x.fillRect(16 + u * 0.96, 26, u * 0.06, 38); x.fillStyle = v > 1.06 ? '#d8402a' : '#f4e6c4'; x.fillRect(16, 34, Math.min(608, v * u), 22); x.fillStyle = '#fff'; x.fillRect(14 + Math.min(604, v * u), 18, 7, 54); gt.needsUpdate = true; };
    const bits = Craft.bits(scene, new THREE.BoxGeometry(0.06, 0.06, 0.16), new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }), 90, 12), dust = Craft.bits(scene, new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshStandardMaterial({ color: 0xc8b48e, roughness: 1 }), 50, 5);
    V = { slow: 0, shake: 0, mood: 'idle', reset() { V.mood = 'idle'; V.slow = 0; acc = 0; press = false; }, spark(n) { const q = st.g.at; bits.emit(n, q[0], Y(Math.hypot(...q)) + 0.4, q[1], 5, 5, 0, 0.5); }, dust(p) { dust.emit(10, p.x, 0, p.z, 1.6, 2, 0, 0.5); } };
    const cam0 = camera.position.clone();
    const place = (T, sh, p, dt, t, k) => { const d = Math.hypot(p.x, p.z), y = (p.out ? p.y : Y(d)) + 0.42; T.g.position.set(p.x, y, p.z); T.a += dt * (4 + Math.max(0, p.w) * 34) * (p.w > 0.02 ? 1 : 0.02) * k; T.sp.rotation.y = -T.a; const w = p.w > 0.02 ? p.tilt : 0.62, q = t * (5 + p.w * 6); T.g.rotation.set(Math.cos(q) * w + p.vz * 0.03, 0, -Math.sin(q) * w - p.vx * 0.03); sh.visible = !p.out; sh.position.set(p.x, Y(d) + 0.03, p.z); };
    return { scene, camera, exposure: 1.03, glow: 0.25, update(dt0, t) {
      const dt = a.step(dt0); run(dt); const g = st && st.g, ph = st ? st.ph : 'idle', k = V.slow > 0 && ph !== 'wind' ? 0.3 : 1; gauge.visible = ph === 'wind' && a.ph === 'play'; if (gauge.visible) drawG(); cord.visible = ph === 'wind' || ph === 'idle' || (ph === 'throw' && st.t < 0.12); cord.children[0].scale.setScalar(ph === 'wind' ? 0.35 + 0.65 * Math.min(1, wt / 1.05) : 0.9);
      if (g && ph !== 'throw') { place(A, shA, g.me, dt0, t, k); place(B, shB, g.foe, dt0, t + 1, k); const hot = ph === 'spin' && g.near < 0.2 && g.cool <= 0; A.glow.material.opacity += ((hot ? 1 : 0) - A.glow.material.opacity) * 0.5; A.glow.scale.setScalar(hot ? 1.15 : 1); }
      else if (g) { const u = Math.min(1, st.t / 0.55), e = u * u; for (const [T, s, p, x0, z0] of [[A, shA, g.me, 1.6, 6.4], [B, shB, g.foe, 0.2, -6]]) { T.g.position.set(x0 + (p.x - x0) * u, 1.9 + (Y(2.1) + 0.42 - 1.9) * e + Math.sin(u * Math.PI) * 0.7, z0 + (p.z - z0) * u); T.g.rotation.set(0, 0, 0.3 * (1 - u)); T.a += dt0 * 30; T.sp.rotation.y = -T.a; s.visible = false; } }
      else { const wob = held ? Math.sin(t * 40) * 0.03 : 0; A.g.position.set(0.1 + wob, 0.95, 3.15); A.g.rotation.set(0.75, 0, 0.12); A.sp.rotation.y = held ? -t * 9 : t * 0.6; shA.visible = false; B.g.position.set(0.3, 0.98, -3.6); B.g.rotation.set(0.5, 0, 0); B.sp.rotation.y = t * 0.7; shB.visible = false; A.glow.material.opacity = 0; if (!st) { A.g.position.set(-0.75, Y(0.75) + 0.42, 0.2); B.g.position.set(0.8, Y(0.8) + 0.42, -0.1); for (const T of [A, B]) { T.g.rotation.set(Math.cos(t * 6) * 0.05, 0, Math.sin(t * 6) * 0.05); T.sp.rotation.y = -t * 20; } } }
      const w = V.mood; foe.pose(w === 'win' ? 'lose' : w === 'lose' ? 'win' : ph === 'throw' ? 'throw' : 'watch', t, dt0); boy.pose(w === 'win' ? 'win' : 'watch', t + 1, dt0); kid.pose(w === 'win' ? 'win' : 'watch', t + 2, dt0); bits.tick(dt0); dust.tick(dt0, -0.4); V.shake = Math.max(0, V.shake - dt0 * 5); const z = ph === 'spin' || ph === 'fin' ? 0.9 : 1; V.z = (V.z || 1) + (z - (V.z || 1)) * Math.min(1, dt0 * 3); camera.position.set(cam0.x + Math.sin(t * 70) * V.shake * 0.08, cam0.y * V.z, cam0.z * V.z); camera.lookAt(0, 0.1, 0.1);
    } };
  }
  Object.assign(Games.beigoma, { a, run: () => st, down, up, sim: Beigoma.sim });
})();
