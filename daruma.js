'use strict';

/*
 * だるま落とし：左右どちらかから、いちばん下の輪を叩いて抜く。輪から出ている棒に当たらない側へ、回りこみながら叩く。
 */
const Otoshi = (() => {
  const make = (rnd = Math.random) => { const r = { n: 0, side: -1, t: 1, q: [], rnd, over: '' }; while (r.q.length < 9) next(r); return r; };
  // 輪を1つ足す。棒の向き：-1 左 / 1 右 / 0 なし。左と右のあいだには、かならず棒なしをはさむ（どの並びも、よけられる）
  function next(r) {
    const l = r.q.length ? r.q[r.q.length - 1].s : 0, i = r.i = (r.i || 0) + 1, p = Math.min(0.78, 0.46 + i * 0.002), hit = i > 3 && r.rnd() < p;
    const s = !hit ? 0 : l ? (r.rnd() < 0.62 ? l : 0) : r.rnd() < 0.5 ? -1 : 1; r.q.push({ s, c: i });
  }
  const drain = (n) => 0.13 + 0.42 * (1 - Math.exp(-n / 95));          // 1秒に減る時間
  const GAIN = 0.068;
  // side から叩く。'' / 'peg'（棒に当たった）
  function hit(r, side) {
    r.side = side; if (r.q[0].s === side) return (r.over = 'peg');
    r.last = r.q.shift(); next(r); r.n++; r.t = Math.min(1, r.t + GAIN);
    if (r.q[0].s === side) r.over = 'peg';
    return r.over;
  }
  const tick = (r, dt) => { r.t -= drain(r.n) * dt; if (r.t <= 0) { r.t = 0; r.over = r.over || 'time'; } };
  // 確認用：1回 sec 秒で叩き、slip の割合で左右を間違える人の、落とした数
  function sim(sec, slip, rnd = Math.random) {
    const r = make(rnd); while (!r.over && r.n < 2000) { tick(r, sec * (0.75 + rnd() * 0.5)); if (r.over) break; const bad = r.q[1].s || r.q[0].s; let s = bad ? -bad : r.side; if (rnd() < slip) s = -s; hit(r, s); }
    return r.n;
  }
  return { make, hit, tick, sim };
})();

/* ───── 台 ───── */
(() => {
  const PH = 0.98, SHOW = 6;                               // PH: 輪の高さ / SHOW: 見える輪の数
  let V = null, r = Otoshi.make(), swing = 1, drop = 0, moved = 0;
  const two = Booth.mk('div', 'ar-two'), L = Booth.btn('primary bt-hold', '左から'), R = Booth.btn('primary bt-hold', '右から'); two.append(L, R);
  const a = Arcade.open('daruma', {
    lead: 'いちばん下の輪を、左か右から叩いて抜く。横に出ている棒の、反対側から叩く。',
    w: 400, h: 330, go: '叩く', hello: 'ベットを決めて、叩きはじめる。', swap: two, space: false, unit: '個', at: [0, 4.6, 1.4],
    table: [[15, 0.2], [30, 0.5], [45, 0.8], [60, 1], [80, 1.3], [105, 1.7], [135, 2.2], [170, 3], [220, 4], [280, 5]], house: [230, 150, 95, 60, 30],
    rules: ['「左から」「右から」で、その側へ回って叩きます（←→キー、画面の左半分・右半分でも）。スペースキーは、今いる側から叩きます。', '輪には、左か右に棒が出ているものがあります。ペンギンのいる側に棒が落ちてくると、頭に当たって終わりです。', '上の線香がなくなっても終わりです。叩くと少し戻り、数が増えるほど早く燃えます。'],
    begin() { reset(); bar.hidden = false; }, ready() { reset(); bar.hidden = true; }, build,
  }), b = a.b;
  const bar = Booth.mk('div', 'ar-bar'), fill = Booth.mk('i'); bar.append(fill); b.hud.append(bar); bar.hidden = true;
  function reset() { r = Otoshi.make(); swing = 1; drop = 0; if (V) V.reset(); }
  function hit(s) {
    if (!a.live() || r.over) return;
    const from = r.side, over = Otoshi.hit(r, s); swing = 0; if (from !== s) moved = 1;
    if (r.last) { V.fly(r.last, s); r.last = null; drop = 1; Sfx.wood(0.7, 0.9 + (r.n % 5) * 0.045); Haptics.buzz(9); a.set(r.n); if (r.n % 50 === 0) { b.pop(`${r.n}個`, 0, 4.8, 1.4, 'big'); Sfx.gold(); } }
    if (over) end();
  }
  function end() {
    Haptics.buzz([60, 40, 120]);
    if (r.over === 'peg') { Sfx.wood(1, 0.5); Sfx.thud(0.7, 0.8); V.bonk(); a.finish('棒が頭に当たった'); } else { Sfx.thud(0.4, 0.6); a.finish('線香が燃えつきた'); }
  }
  b.hold(L, () => hit(-1), () => {}); b.hold(R, () => hit(1), () => {}); a.keys('ArrowLeft', () => hit(-1)); a.keys('ArrowRight', () => hit(1)); a.keys('Space', () => hit(r.side));
  b.box.addEventListener('pointerdown', (e) => { const q = b.box.querySelector('.stage3d').getBoundingClientRect(), F = Stage.F, mid = F ? q.left + F.x + F.w / 2 : q.left + q.width / 2; hit(e.clientX < mid ? -1 : 1); });

  function room(x, w, h) {                                  // 座敷：障子と、床の間
    const q = Craft.seeded(21), { cut, brush, wash, tooth, kanban } = Craft, FL = h * 0.8;
    wash(x, 0, 0, w, FL, ['#a98f63', '#b09768', '#a0865a'], q, 60);
    brush(x, 0, h * 0.13, w, h * 0.13, 30, '#4a3020', q, 0); brush(x, 0, h * 0.2, w, h * 0.2, 14, '#5a3c28', q, 0);
    for (const x0 of [0.02, 0.19, 0.56, 0.73, 0.9]) {      // 障子
      const u = w * x0, W = w * 0.165, T = h * 0.215, H = FL - T; x.fillStyle = '#efe6cf'; x.fillRect(u, T, W, H); wash(x, u, T, W, H * 0.8, ['#efe6cf', '#f2ead6', '#e9dfc5'], q, 40);
      x.fillStyle = '#8f7350'; x.fillRect(u, T + H * 0.8, W, H * 0.2); for (let i = 0; i < 9; i++) brush(x, u, T + H * 0.8 + i * 12, u + W, T + H * 0.8 + i * 12, 9, 'rgba(60,36,20,.28)', q, 0.2);
      x.fillStyle = '#5a3c28'; for (let i = 0; i <= 4; i++) x.fillRect(u + (W * i) / 4 - (i % 4 ? 2.5 : 8), T, i % 4 ? 5 : 16, H); for (let i = 0; i <= 7; i++) x.fillRect(u, T + (H * 0.8 * i) / 7 - 2.5, W, i % 7 ? 5 : 13);
    }
    cut(x, [[w * 0.8, h * 0.44], [w * 0.8 + 44, h * 0.44], [w * 0.8 + 44, h * 0.53], [w * 0.8, h * 0.53]], '#e4d7b2', q, 3);      // 障子の、つぎはぎ
    const u = w * 0.365, W = w * 0.185, T = h * 0.215; wash(x, u, T, W, FL - T, ['#6f7a5e', '#76805f', '#687458'], q, 60);      // 床の間
    x.fillStyle = '#d9c9a0'; x.fillRect(u + W * 0.27, T + 24, W * 0.46, h * 0.4); x.fillStyle = '#efe6cf'; x.fillRect(u + W * 0.31, T + 64, W * 0.38, h * 0.31); ['七', '転', '八', '起'].forEach((c, i) => kanban(x, c, u + W * 0.5, T + 112 + i * 82, 74, '#231a16', '#efe6cf', q)); cut(x, [[u + W * 0.6, T + 364], [u + W * 0.655, T + 364], [u + W * 0.655, T + 392], [u + W * 0.6, T + 392]], '#a83a26', q, 3);
    for (const p of [u, u + W]) brush(x, p, T, p, FL, 22, '#4a3020', q, 0); brush(x, u, FL - 40, u + W, FL - 40, 30, '#4a3020', q, 0);
    wash(x, 0, FL, w, h - FL, ['#8f8a55', '#98925c', '#878250'], q, 30); tooth(x, w, h, q, 1.2);
  }
  function build() {
    const { box, cyl, ball, lathe, slab, plane, paint, lin, TAU } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 28, w: 400, h: 330, cam: [0, 5.2, 19.5], at: [0, 3.95, 0], r: 8, bg: 0x5a4630, sun: [-5, 13, 10], k: 1.1 });
    plane(44, 22, new THREE.MeshBasicMaterial({ map: paint(2048, 1024, room) }), scene, 0, 6.5, -7).receiveShadow = false;
    const tatami = paint(1024, 1024, (x, w, h) => { const q = Craft.seeded(3); x.fillStyle = '#a7a264'; x.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 5) { x.fillStyle = `rgba(${q() < 0.5 ? '70,66,30' : '226,218,150'},${0.1 + q() * 0.2})`; x.fillRect(0, i, w, 2 + q() * 2); } for (const y of [0, h / 2]) { x.fillStyle = '#2c3a3c'; x.fillRect(0, y, w, 34); for (let i = 0; i < w; i += 32) { x.fillStyle = '#6f7a5e'; x.fillRect(i + 8, y + 9, 16, 16); } } x.fillStyle = 'rgba(60,54,24,.6)'; x.fillRect(w * 0.62, 34, 3, h / 2 - 34); x.fillRect(w * 0.2, h / 2 + 34, 3, h); Craft.tooth(x, w, h, q); }); tatami.wrapS = tatami.wrapT = THREE.RepeatWrapping; tatami.repeat.set(4, 1.6);
    plane(56, 22, new THREE.MeshStandardMaterial({ map: tatami, roughness: 1, envMapIntensity: 0.2 }), scene, 0, -0.8, 1, -Math.PI / 2);
    const woodX = mat('wood'), woodY = mat('wood', { axis: 'y' }), pt = mat('paint'), T = Stage.bin();
    T.add(slab(8.6, 0.24, 4.4, 0.08, 0.04), 0x7a4a2c, 0, -0.14, 0); for (const s of [-1, 1]) T.add(slab(0.5, 0.5, 3.4, 0.05, 0.03), 0x5b3520, s * 3.5, -0.5, 0); T.mesh(woodX, scene);
    // 輪：ろくろ目の帯が入る。色は、輪ごとに変える
    const ring = Stage.bin(); ring.add(lathe([[0.001, 0], [1.16, 0], [1.24, 0.08], [1.24, PH - 0.1], [1.16, PH - 0.02], [0.001, PH - 0.02]], 40), 0xffffff); for (const y of [0.3, 0.62]) ring.add(cyl(1.247, 0.05, 40), 0x9a8a78, 0, y, 0);
    const CS = [0xb23a26, 0xd2a02f, 0x4d7a4a, 0x2f5f86, 0xe4d8ba, 0x6a4a72].map(lin), d = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const mk = (geo, m, n) => { const q = new THREE.InstancedMesh(geo, m, n); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; for (let i = 0; i < n; i++) q.setMatrixAt(i, zero); scene.add(q); return q; };
    const FLY = 6, N = SHOW + FLY, rings = mk(ring.geo(), pt, N), pg = Stage.bin(); pg.add(cyl(0.15, 1.5, 14, 0.13), 0xc9a05e, 1.8, PH / 2, 0, 0, 0, Math.PI / 2); pg.add(cyl(0.2, 0.16, 14), 0xa83a26, 2.5, PH / 2, 0, 0, 0, Math.PI / 2); const pegs = mk(pg.geo(), woodX, N);
    const put = (i, q, x, y, rz, z = 0) => { d.position.set(x, y, z); d.rotation.set(0, 0, rz); d.scale.setScalar(1); d.updateMatrix(); rings.setMatrixAt(i, d.matrix); rings.setColorAt(i, CS[q.c % CS.length]); if (q.s) { d.rotation.set(0, q.s < 0 ? Math.PI : 0, q.s < 0 ? -rz : rz); d.updateMatrix(); pegs.setMatrixAt(i, d.matrix); } else pegs.setMatrixAt(i, zero); };
    // だるま
    const D = new THREE.Group(); scene.add(D); const face = paint(1024, 512, (x, w, h) => {
      const q = Craft.seeded(9); Craft.wash(x, 0, 0, w, h, ['#ab3320', '#b23a26', '#a3301e'], q, 40); const c = w * 0.5;
      x.fillStyle = '#efe0c2'; x.beginPath(); x.ellipse(c, h * 0.4, 118, 92, 0, 0, TAU); x.fill(); for (const s of [-1, 1]) { x.fillStyle = '#f7f0de'; x.beginPath(); x.ellipse(c + s * 50, h * 0.4, 33, 34, 0, 0, TAU); x.fill(); x.fillStyle = '#1c1512'; if (s < 0) { x.beginPath(); x.arc(c - 48, h * 0.41, 14, 0, TAU); x.fill(); } x.lineWidth = 4; x.strokeStyle = '#1c1512'; x.beginPath(); x.ellipse(c + s * 50, h * 0.4, 33, 34, 0, 0, TAU); x.stroke(); for (let k = 0; k < 5; k++) Craft.brush(x, c + s * 12, h * 0.29 - k * 3, c + s * (84 + k * 5), h * 0.24 + k * 7, 9, '#1c1512', q, 0.3); for (let k = 0; k < 4; k++) Craft.brush(x, c + s * 14, h * 0.5 + k * 4, c + s * (70 + k * 9), h * 0.55 + k * 8, 7, '#1c1512', q, 0.3); }
      Craft.brush(x, c - 18, h * 0.53, c + 18, h * 0.53, 7, '#a3301e', q, 0); x.strokeStyle = '#d2a02f'; x.lineWidth = 9; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(c + s * (150 + k * 22), h * 0.6, 60 + k * 26, s < 0 ? -0.6 : Math.PI - 0.6, s < 0 ? 1.1 : Math.PI + 1.1 - 0.5); x.stroke(); } Craft.kanban(x, '福', c, h * 0.78, 90, '#d2a02f', '#ab3320', q); Craft.tooth(x, w, h, q, 1.3); });
    const dm = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.8, 0.02], [1.16, 0.3], [1.28, 0.78], [1.16, 1.32], [0.92, 1.78], [0.55, 2.08], [0.001, 2.18]].map((p) => new THREE.Vector2(...p)), 44, -Math.PI), new THREE.MeshStandardMaterial({ map: face, roughness: 0.92, envMapIntensity: 0.3 })); dm.castShadow = dm.receiveShadow = true; D.add(dm);
    // ペンギンと、木づち
    const p = Figures.penguin({ body: 0x2a3550, color: 0xb23a26 }); Craft.hariko(p.root); p.root.scale.setScalar(0.46); scene.add(p.root); const sh = Craft.blob(scene, 0.8);
    const ham = new THREE.Group(), hb = Stage.bin(); hb.add(cyl(0.06, 1.5, 10), 0xc9a05e, 0, 0.6, 0); hb.add(cyl(0.3, 0.86, 20), 0x9a6a3e, 0, 1.35, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) hb.add(cyl(0.31, 0.07, 20), 0x5b3520, s * 0.38, 1.35, 0, 0, 0, Math.PI / 2); hb.mesh(woodY, ham); scene.add(ham);
    const chips = Craft.bits(scene, box(0.16, 0.04, 0.07), new THREE.MeshStandardMaterial({ color: lin(0xc9a05e), roughness: 1 }), 50);
    // 湯のみと、みかん
    const T2 = Stage.bin(); T2.add(lathe([[0.001, 0], [0.24, 0], [0.32, 0.1], [0.34, 0.62], [0.29, 0.62], [0.26, 0.14], [0.001, 0.1]], 28), 0x6f8f86, 3.6, -0.02, 1.2); for (const [x, y, z] of [[-3.7, 0.2, 1.1], [-3.25, 0.2, 1.35], [-3.5, 0.52, 1.2]]) { T2.add(ball(0.27, 18, 12), 0xd98a2b, x, y, z, 0, 0, 0, [1, 0.8, 1]); T2.add(ball(0.05, 8, 6), 0x4d7a4a, x, y + 0.21, z); } T2.mesh(pt, scene);
    let fl = [], fi = 0, hurt = 0, tip = 0, px = -2.3;
    V = {
      reset() { for (let i = 0; i < N; i++) { rings.setMatrixAt(i, zero); pegs.setMatrixAt(i, zero); } fl = []; hurt = tip = 0; },
      fly(q, s) { fl = fl.filter((f) => f.i !== SHOW + (fi % FLY)); fl.push({ q, i: SHOW + (fi++ % FLY), x: 0, y: 0, vx: -s * 17, vy: 2.4, rz: 0 }); chips.emit(5, s * 1.25, 0.5, 0.4, 2, 3, s * -1); },
      bonk() { hurt = 1; chips.emit(10, r.side * 2, 1.2, 0.4, 3, 4); },
    };
    V.reset();
    return {
      scene, camera, exposure: 1.0,
      update(dt0, t) {
        const dt = a.step(dt0); if (dt && !r.over) { Otoshi.tick(r, dt); if (r.over) end(); }
        drop = Math.max(0, drop - dt0 * 11); swing = Math.min(1, swing + dt0 * 9); moved = Math.max(0, moved - dt0 * 9);
        for (let i = 0; i < SHOW; i++) put(i, r.q[i], 0, i * PH + drop * PH, 0);
        fl = fl.filter((f) => { f.vy -= 26 * dt0; f.x += f.vx * dt0; f.y += f.vy * dt0; f.rz -= f.vx * dt0 * 0.22; if (Math.abs(f.x) > 17) { rings.setMatrixAt(f.i, zero); pegs.setMatrixAt(f.i, zero); return false; } put(f.i, f.q, f.x, Math.max(0, f.y), f.rz); return true; });
        rings.instanceMatrix.needsUpdate = pegs.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
        const late = a.ph === 'play' && r.t < 0.3; tip += ((late ? Math.sin(t * 17) * 0.05 : 0) - tip) * Math.min(1, dt0 * 12); D.position.set(0, SHOW * PH + drop * PH, 0); D.rotation.z = Math.sin(t * 1.3) * 0.012 + tip;
        const tx = r.side * 2.3; px += (tx - px) * Math.min(1, dt0 * 26); const s = r.side, over = hurt > 0;
        p.root.position.set(px, Math.sin(moved * Math.PI) * 0.35, 0.55); p.root.rotation.y = -s * 1.15; p.root.rotation.z += ((over ? s * -1.35 : 0) - p.root.rotation.z) * Math.min(1, dt0 * 12); p.pose(a.ph === 'end' ? (over ? 'lose' : a.lv > 3 ? 'win' : 'lose') : 'idle', t, dt0); if (a.ph !== 'end') { p.R.rotation.x = p.L.rotation.x = -1.2 + (1 - swing) * 0.7; }
        sh.position.set(px, 0.01, 0.55);
        const w = swing < 0.35 ? swing / 0.35 : 1 - (swing - 0.35) / 0.65; ham.visible = !over; ham.position.set(px - s * 0.42, 0.3 + p.root.position.y, 0.95); ham.rotation.z = s * (-0.32 + w * 1.5) * 1; ham.rotation.y = 0;
        chips.tick(dt0, 0);
        if (a.ph !== 'idle') { fill.style.width = `${r.t * 100}%`; bar.classList.toggle('low', r.t < 0.3); }
      },
    };
  }
  Games.daruma.a = a; Games.daruma.run = () => r; Games.daruma.hit = hit; Games.daruma.sim = Otoshi.sim;
})();
