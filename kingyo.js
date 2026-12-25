'use strict';

/*
 * 金魚すくい（縁日）。押すとポイが水に入り、なぞると動き、はなすとすくい上げる。
 * 紙は、水の中にいる時間・速く動かした分・魚の重さで弱くなる。3本使ったら終わり（60秒まで）。
 */
const Kingyo = (() => {
  const W = 3.7, D = 2.15, R = 0.62, POI = 3, SEC = 60;                   // 水そうの半分の幅・奥行き / ポイの半径 / 本数 / 時間
  const KIND = [{ pt: 10, load: 0.11, v: 0.75, n: 9 }, { pt: 30, load: 0.19, v: 1.05, n: 3 }, { pt: 60, load: 0.36, v: 0.6, n: 1 }];      // 赤 / 黒い出目金 / 大きい更紗
  const WET = 0.17, MOVE = 0.055, EMPTY = 0.07;                         // 紙のへり方：1秒ごと / 1動くごと / すくうだけで
  const add = (n) => (n > 2 ? 30 : n > 1 ? 10 : 0);                      // いちどに2匹・3匹
  function make(rnd = Math.random) { const f = []; KIND.forEach((k, i) => { for (let j = 0; j < k.n; j++) f.push(born(i, rnd)); }); return { rnd, f, left: SEC, poi: POI, hp: 1, x: 0, z: 0.9, in: false, up: 0, pt: 0, got: [0, 0, 0], got1: null, ev: [], over: '' }; }
  function born(k, rnd) { const s = rnd() < 0.5 ? -1 : 1; return { k, x: s * (W - 0.3) * (0.4 + rnd() * 0.6), z: (rnd() * 2 - 1) * (D - 0.4), a: rnd() * 6.283, v: KIND[k].v, turn: 0, next: rnd() * 2, fear: 0, gone: 0, sz: [1, 1.1, 1.5][k] }; }
  // すくえるのは、ポイのまんなか近くにいる魚
  const inside = (r, f) => !f.gone && Math.hypot(f.x - r.x, f.z - r.z) < R * (f.k === 2 ? 0.66 : 0.8);
  function tick(r, dt, tx, tz, press) {
    if (r.over) return; r.left -= dt; let sp = 0;
    if (r.up > 0) { r.up -= dt; if (r.up <= 0) settle(r); }
    else {
      const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz), m = Math.min(d, (r.in ? 4.2 : 9) * dt); if (d > 0.001) { r.x += (dx / d) * m; r.z += (dz / d) * m; sp = m / Math.max(dt, 1e-4); }
      if (press && !r.in) { r.in = true; r.ev.push(['dip']); } if (r.in) { const was = r.hp; r.hp -= WET * dt + MOVE * m; if (was > 0.35 && r.hp <= 0.35) r.ev.push(['weak']); if (r.hp <= 0) { tear(r, []); } else if (!press) scoop(r); }
    }
    for (const f of r.f) {
      if (f.gone) { if ((f.gone -= dt) <= 0) Object.assign(f, born(f.k, r.rnd), { x: (r.rnd() < 0.5 ? -1 : 1) * W * 0.94, gone: 0 }); continue; } if (f.held) continue;
      f.next -= dt; if (f.next <= 0) { f.next = 0.7 + r.rnd() * 2; f.turn = (r.rnd() - 0.5) * 2.0; } f.fear = Math.max(0, f.fear - dt); const ax = f.x - r.x, az = f.z - r.z, d = Math.hypot(ax, az); if (r.in && r.up <= 0 && d < 1.35 && sp > 1.7 + (f.k === 2 ? 0.8 : 0) && f.fear <= 0) { f.fear = 0.55; f.a = Math.atan2(az, ax) + (r.rnd() - 0.5) * 0.8; f.turn = 0; }
      let da = f.turn; const wx = Math.abs(f.x) - (W - 0.45), wz = Math.abs(f.z) - (D - 0.4); if (wx > 0 || wz > 0) { const to = Math.atan2(-f.z * (wz > 0 ? 2 : 0.4), -f.x * (wx > 0 ? 2 : 0.4)); da = Math.atan2(Math.sin(to - f.a), Math.cos(to - f.a)) * 3.2; } f.a += da * dt; const v = f.v * (f.fear > 0 ? 3.0 : 1); f.x = Math.max(-W + 0.2, Math.min(W - 0.2, f.x + Math.cos(f.a) * v * dt)); f.z = Math.max(-D + 0.2, Math.min(D - 0.2, f.z + Math.sin(f.a) * v * dt));
    }
    if (r.left <= 0 && !r.over && r.up <= 0 && !r.in) r.over = 'time'; if (r.left <= -2 && !r.over) r.over = 'time';
  }
  function scoop(r) { r.in = false; r.up = 0.62; r.got1 = r.f.filter((f) => inside(r, f)); for (const f of r.got1) f.held = true; r.ev.push(['lift', r.got1]); }
  // 上げきった所で、紙がもつかどうかが決まる
  function settle(r) {
    const l = r.got1 || []; r.got1 = null; r.hp -= EMPTY + l.reduce((s, f) => s + KIND[f.k].load, 0); if (r.hp <= 0) { tear(r, l); return; }
    let p = add(l.length); for (const f of l) { p += KIND[f.k].pt; r.got[f.k]++; f.held = false; f.gone = 1.6 + r.rnd() * 1.6; } r.pt += p; r.ev.push(['got', l, p]);
  }
  function tear(r, l) { for (const f of l) { f.held = false; f.fear = 0.6; } r.in = false; r.up = 0; r.poi--; r.hp = r.poi > 0 ? 1 : 0; r.ev.push(['tear', l]); if (r.poi < 1) r.over = 'poi'; }
  // うまさ q（0〜1）で遊ばせたときの点数
  function sim(q, rnd = Math.random) {
    const r = make(rnd), dt = 1 / 30; let wait = 0, tx = 0, tz = 0, press = false, aim = null, t = 0; while (!r.over && t < 70) {
      t += dt; r.ev.length = 0; wait -= dt; if (r.up <= 0 && !press && wait <= 0) { aim = r.f.filter((f) => !f.gone && Math.hypot(f.x - r.x, f.z - r.z) < 3).sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z))[Math.floor(rnd() * (3 - q * 2))] || null; if (aim) { const l = 0.45; tx = aim.x + Math.cos(aim.a) * aim.v * l + (rnd() - 0.5) * (1 - q) * 1.0; tz = aim.z + Math.sin(aim.a) * aim.v * l + (rnd() - 0.5) * (1 - q) * 1.0; if (Math.hypot(tx - r.x, tz - r.z) < 0.2) press = true; } }
      if (press) { const n = r.f.filter((f) => inside(r, f)).length; if (aim) { tx = r.x + (aim.x - r.x) * 0.06; tz = r.z + (aim.z - r.z) * 0.06; } hold += dt; if ((n && rnd() < 0.05 + q * 0.3) || hold > 1.6 - q * 0.6) { press = false; wait = 0.8 - q * 0.3; hold = 0; } } else hold = 0; tick(r, dt, tx, tz, press);
    } return r.pt;
  }
  let hold = 0; return { W, D, R, POI, SEC, KIND, make, tick, sim, inside };
})();

(() => {
  let V = null, R = null, press = false, tx = 0, tz = 0.9; const key = { x: 0, z: 0 };
  const dip = Booth.btn('primary bt-hold', 'おして入れる'), a = Arcade.open('kingyo', {
    lead: '押してポイを水へ。魚の下ではなす。', w: 400, h: 310, go: 'すくう', swap: dip, space: false, unit: '点', at: [0, 3, 1],
    table: [[40, 0.2], [90, 0.5], [150, 0.9], [200, 1.4], [260, 2.2], [340, 4], [450, 8]], house: [360, 240, 160, 90, 40],
    rules: ['水そうを押すとポイが水に入り、なぞると動きます。はなすと、すくい上げます。', '赤い金魚10点、黒い出目金30点、大きい更紗60点。2匹いっしょなら＋10点、3匹なら＋30点。', '紙は、水の中にいるあいだ、速く動かすほど弱くなります。大きい魚は重いので、新しい紙で。', '速く近づくと、魚は逃げます。3本やぶれるか、60秒で終わりです。', 'キーボードは、矢印で動かし、スペースキーを押してはなします。'],
    begin() { reset(); }, ready() { reset(); }, release() { press = false; key.x = key.z = 0; }, build,
  }), b = a.b;
  function reset() { R = Kingyo.make(); press = false; tx = 0; tz = 0.9; if (V) V.fresh(); }
  const aim = (e) => { const p = V && V.at(e); if (p) { tx = p[0]; tz = p[1]; } };
  b.box.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !a.live()) return; try { b.box.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ } aim(e); if (e.pointerType !== 'mouse' && !R.in) { R.x = tx; R.z = tz; } press = true; });
  b.box.addEventListener('pointermove', (e) => { if (a.live() && (press || e.pointerType === 'mouse')) aim(e); }); for (const n of ['pointerup', 'pointercancel']) b.box.addEventListener(n, () => { press = false; });
  b.hold(dip, () => { if (a.live()) press = true; }, () => { press = false; }); a.keys('Space', () => { press = true; }, () => { press = false; });
  for (const [c, k, v] of [['ArrowLeft', 'x', -1], ['ArrowRight', 'x', 1], ['ArrowUp', 'z', -1], ['ArrowDown', 'z', 1]]) a.keys(c, () => { key[k] = v; }, () => { if (key[k] === v) key[k] = 0; });
  const NAME = ['赤い金魚', '出目金', '大きい更紗'];
  function events() {
    for (const [k, l, p] of R.ev.splice(0)) {
      if (k === 'dip') { Sfx.plip(0.7); V.ring(R.x, R.z, 0.7); }
      else if (k === 'weak') { b.say('紙がふにゃふにゃ……', 'lose'); Sfx.wood(0.2, 0.7); }
      else if (k === 'lift') { Sfx.plip(1); V.ring(R.x, R.z, 1.2); if (l.length) { Thrill.on(l.some((f) => f.k === 2) ? 2 : 1, 620); Haptics.buzz(12); } }
      else if (k === 'got') { if (!l.length) { b.pop('からっぽ', R.x, 1.4, R.z, 'bad'); continue; } a.set(R.pt); b.pop(`+${p}`, R.x, 1.9, R.z, l.length > 1 || l[0].k ? 'big' : 'hit'); Sfx.lamp(0.8); if (l.some((f) => f.k === 2)) { Sfx.gold(); V.joy(); } b.say(l.length > 1 ? `${l.length}匹いっしょ！` : `${NAME[l[0].k]}　${p}点`, 'win'); Haptics.buzz([20, 20, 40]); }
      else if (k === 'tear') { Sfx.rip(); Haptics.buzz([40, 30, 70]); V.torn(); b.pop(l.length ? 'やぶれて逃げた！' : 'やぶれた！', R.x, 1.6, R.z, 'bad'); press = false; b.say(R.poi > 0 ? `ポイは あと${R.poi}本` : '紙がなくなった', 'lose'); }
    }
    if (R.over && a.ph === 'play') a.finish(R.over === 'time' ? 'じかん！' : 'ポイがぜんぶやぶれた', 'lose', 1.2);
  }

  function build() {
    const { box, lin } = Stage, { mat, wash, brush, tooth, seeded } = Craft, W = Kingyo.W, D = Kingyo.D, { scene, camera } = Matsuri.scene({ cam: [0, 11.6, 8.4], at: [0, 0.1, 0.28], r: 7, k: 1.05 }), Y = 0.16;
    Stage.plane(40, 40, new THREE.MeshStandardMaterial({ map: Stage.paint(1024, 1024, (x, w, h) => { const q = seeded(3); wash(x, 0, 0, w, h, ['#a5846a', '#b08f74', '#98785f'], q, 50); for (let i = 0; i < 700; i++) { x.fillStyle = ['#7d644e', '#c4a78a'][i % 2]; x.beginPath(); x.ellipse(q() * w, q() * h, 2 + q() * 3, 2 + q() * 2, 0, 0, 7); x.fill(); } tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.2 }), scene, 0, -1.2, 0, -Math.PI / 2);
    const T = Stage.bin(); for (const s of [-1, 1]) { T.add(box(0.36, 1.3, D * 2 + 0.9), 0x3f7f9a, s * (W + 0.24), -0.3, 0); T.add(box(W * 2 + 0.9, 1.3, 0.36), 0x3f7f9a, 0, -0.3, s * (D + 0.24)); T.add(box(0.5, 0.1, D * 2 + 1.0), 0xe9e2cf, s * (W + 0.24), 0.38, 0); T.add(box(W * 2 + 1.0, 0.1, 0.5), 0xe9e2cf, 0, 0.38, s * (D + 0.24)); } T.mesh(mat('paint'), scene);
    Stage.plane(W * 2 + 0.2, D * 2 + 0.2, new THREE.MeshStandardMaterial({ map: Stage.paint(1200, 700, (x, w, h) => { const q = seeded(14); wash(x, 0, 0, w, h, ['#5fa9b8', '#6cb5c1', '#549bac'], q, 60); for (let i = 0; i < 26; i++) { const u = q() * w, v = q() * h; brush(x, u, v, u + 90 + q() * 120, v + (q() - 0.5) * 26, 12, 'rgba(206,236,232,.34)', q, 0.7); } tooth(x, w, h, q); }), roughness: 1, envMapIntensity: 0.3 }), scene, 0, -0.55, 0, -Math.PI / 2);
    // 水面の光。ゆっくり動く
    const glint = Stage.paint(512, 512, (x, w, h) => { const q = seeded(5); x.clearRect(0, 0, w, h); for (let i = 0; i < 34; i++) { const u = q() * w, v = q() * h; brush(x, u, v, u + 40 + q() * 60, v + (q() - 0.5) * 12, 5, 'rgba(255,250,228,.5)', q, 0.5); } }); glint.wrapS = glint.wrapT = THREE.RepeatWrapping; glint.repeat.set(2, 1.2); const water = Stage.plane(W * 2, D * 2, new THREE.MeshBasicMaterial({ map: glint, transparent: true, opacity: 0.42, depthWrite: false }), scene, 0, Y, 0, -Math.PI / 2); water.receiveShadow = false; water.renderOrder = 2;
    const seller = Matsuri.pen(scene, { body: 0x2f5f5a, band: true }, 0.9, -1.9, -1.2, -D - 1.35, 0.3, [['happi', 0xb8331f]]), kid = Matsuri.pen(scene, { body: 0x5a4a44, color: 0xe0a93a }, 0.72, 2.0, -1.2, -D - 1.25, -0.3);
    const bowl = Stage.bin(); bowl.add(Stage.lathe([[0.001, 0], [0.42, 0], [0.62, 0.34], [0.58, 0.34], [0.4, 0.07], [0.001, 0.07]], 30), 0xf0ead8, 0, 0, 0).add(new THREE.TorusGeometry(0.6, 0.035, 8, 34), 0x2f679a, 0, 0.34, 0, Math.PI / 2); const bm = bowl.mesh(mat('paint'), scene); bm.position.set(W + 0.1, 0.42, D - 0.5);
    const F = [], fresh = () => { for (const f of F) scene.remove(f.root); F.length = 0; for (const f of R.f) { const m = Matsuri.fish(f.k); m.root.scale.setScalar(1.15); m.f = f; scene.add(m.root); F.push(m); } };
    // ポイ：わくと柄と、紙
    const poi = new THREE.Group(), inner = new THREE.Group(); poi.add(inner); scene.add(poi); Stage.bin().add(new THREE.TorusGeometry(Kingyo.R, 0.05, 10, 44), 0xd8452a, 0, 0, 0, Math.PI / 2).add(Stage.box(0.13, 0.07, 1.35), 0xd8452a, 0, 0, Kingyo.R + 0.65).mesh(mat('paint'), inner);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const pt = new THREE.CanvasTexture(cv); pt.encoding = THREE.sRGBEncoding; const paper = new THREE.Mesh(new THREE.CircleGeometry(Kingyo.R * 0.98, 36), new THREE.MeshStandardMaterial({ map: pt, transparent: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2 })); paper.rotation.x = -Math.PI / 2; inner.add(paper); let lv = -1;
    function sheet(hp, torn) {      // 弱った分だけ、しみと、ほつれを描く
      const x = cv.getContext('2d'), q = seeded(9); x.clearRect(0, 0, 256, 256); x.fillStyle = `rgba(248,244,232,${0.5 + hp * 0.36})`; x.beginPath(); x.arc(128, 128, 127, 0, 7); x.fill(); const n = Math.round((1 - hp) * 26); for (let i = 0; i < n; i++) { const u = 30 + q() * 196, v = 30 + q() * 196; x.fillStyle = 'rgba(96,142,150,.24)'; x.beginPath(); x.ellipse(u, v, 14 + q() * 22, 10 + q() * 18, q() * 3, 0, 7); x.fill(); }
      x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < Math.max(0, Math.round((0.55 - hp) * 14)); i++) { x.beginPath(); x.ellipse(40 + q() * 176, 40 + q() * 176, 5 + q() * 6, 3 + q() * 4, q() * 3, 0, 7); x.fill(); } if (torn) { x.beginPath(); for (let i = 0; i < 18; i++) { const g = (i / 18) * 6.283, d = i % 2 ? 104 : 66 + q() * 24; x.lineTo(128 + Math.cos(g) * d, 128 + Math.sin(g) * d); } x.fill(); } x.globalCompositeOperation = 'source-over'; pt.needsUpdate = true;
    }
    const spare = [0, 1].map((i) => { const g = new THREE.Group(); Stage.bin().add(new THREE.TorusGeometry(0.36, 0.04, 8, 28), 0xd8452a, 0, 0, 0, Math.PI / 2).add(Stage.box(0.08, 0.05, 0.8), 0xd8452a, 0, 0, 0.74).mesh(mat('paint'), g); const p = new THREE.Mesh(new THREE.CircleGeometry(0.35, 24), new THREE.MeshStandardMaterial({ color: lin(0xf4efe0), roughness: 1 })); p.rotation.x = -Math.PI / 2; g.add(p); g.position.set(-W - 0.15 + i * 0.12, 0.5 + i * 0.07, -0.4 + i * 1.5); g.rotation.y = 0.2 + i * 0.2; scene.add(g); return g; });
    const rings = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: lin(0xeffaf2), transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = Y + 0.02; m.u = 9; scene.add(m); return m; }); let ri = 0, joy = 0, rip = 0;
    const bar = Booth.mk('i', 'mt-time'), clock = Booth.mk('div', 'mt-sec'); b.hud.append(bar, clock);
    V = { fresh() { lv = -1; rip = 0; fresh(); }, ring(x, z, s) { const m = rings[ri++ % 8]; m.position.x = x; m.position.z = z; m.u = 0; m.s = s; }, torn() { rip = 0.75; sheet(0.2, true); lv = -1; }, joy() { joy = 1.8; }, at(e) { const h = b.hit(e, [ground]); return h ? [Math.max(-W + 0.35, Math.min(W - 0.35, h.point.x)), Math.max(-D + 0.35, Math.min(D - 0.35, h.point.z))] : null; } };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial()); ground.rotation.x = -Math.PI / 2; ground.position.y = Y; ground.visible = false; scene.add(ground); ground.updateMatrixWorld(); V.fresh();
    return {
      scene, camera, exposure: 1.04,
      update(dt0, t) {
        const dt = a.step(dt0), live = a.ph === 'play'; if (key.x || key.z) { tx = Math.max(-W + 0.35, Math.min(W - 0.35, R.x + key.x * 0.5)); tz = Math.max(-D + 0.35, Math.min(D - 0.35, R.z + key.z * 0.5)); }
        rip = Math.max(0, rip - dt0); if (dt) { Kingyo.tick(R, dt, rip > 0 ? R.x : tx, rip > 0 ? R.z : tz, press && rip <= 0); events(); } else if (!live) { const k = R.left; Kingyo.tick(R, dt0, R.x, R.z, false); R.left = k; R.ev.length = 0; }
        for (const m of F) { const f = m.f; m.root.visible = !f.gone; const up = f.held ? Math.sin(Math.min(1, (0.62 - R.up) / 0.4) * Math.PI / 2) : 0; m.root.position.set(f.held ? f.x : f.x, -0.16 + up * 1.35, f.z - up * 0.1); m.root.rotation.set(f.held ? Math.sin(t * 34) * 0.4 : 0, -f.a, 0); m.wag(t * (f.fear > 0 ? 26 : 9) + f.x); }
        const k = R.up > 0 ? Math.sin(Math.min(1, (0.62 - R.up) / 0.4) * Math.PI / 2) : 0, y = R.up > 0 ? -0.34 + k * 1.35 : R.in ? -0.34 : 0.62; poi.position.x = R.x; poi.position.z = R.z - k * 0.1; poi.position.y += (y - poi.position.y) * Math.min(1, dt0 * 20); inner.rotation.x = R.in ? 0.0 : 0.12; inner.rotation.z = R.up > 0 ? Math.sin(t * 40) * 0.05 * (R.hp < 0.5 ? 2 : 1) : 0; poi.visible = live && (R.poi > 0 || rip > 0);
        const h = Math.round(R.hp * 20); if (rip <= 0 && h !== lv) { lv = h; sheet(Math.max(0, R.hp), false); } spare.forEach((g, i) => { g.visible = R.poi > i + 1; }); bar.style.transform = `scaleX(${live ? Math.max(0, R.hp).toFixed(3) : 0})`; bar.classList.toggle('low', R.hp < 0.35); const s = live ? String(Math.max(0, Math.ceil(R.left))) : ''; if (clock.textContent !== s) clock.textContent = s; clock.hidden = !live;
        for (const m of rings) { m.u += dt0 * 1.6; m.material.opacity = Math.max(0, 0.7 - m.u * 0.7); m.scale.setScalar(Math.max(0.01, (0.4 + m.u) * (m.s || 1))); } glint.offset.set(Math.sin(t * 0.3) * 0.08, t * 0.012); joy -= dt0; seller.pose(joy > 0 ? 'win' : 'watch', t, dt0); kid.pose(joy > 0 ? 'win' : rip > 0 ? 'lose' : 'watch', t + 1, dt0);
      },
    };
  }
  reset(); Object.assign(Games.kingyo, { a, run: () => R, press(v) { press = v; }, to(x, z) { tx = x; tz = z; }, sim: Kingyo.sim });
})();
