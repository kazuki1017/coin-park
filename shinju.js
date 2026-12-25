'use strict';

/*
 * 真珠とり（水族館）。押すともぐり、はなすと浮く。貝と泡のあいだを泳いで、真珠を集める。
 * 息は、水面に出ると戻る。クラゲに当たるか、息が切れると、1回しくじり。3回か、60秒で終わり。
 */
const Shinju = (() => {
  const TOP = 6.05, LOW = 0.75, AIR = 9, TIME = 60, X = -2.5;
  const make = () => ({ t: 0, y: 5.4, v: 0, air: AIR, life: 3, pt: 0, next: 3.2, safe: 0, L: [], id: 0, run: 0, gulp: false });
  const speed = (w) => 2.5 + Math.min(1.7, w.t * 0.032), oy = (o, t) => (o.k === 'j' ? o.y + Math.sin(t * o.w + o.p) * o.a : o.y), gape = (o, t) => 0.5 + 0.5 * Math.sin(t * 2.1 + o.p);      // gape: 貝の開きぐあい
  function spawn(w, rnd) {
    const u = rnd(), n = 7.6, add = (k, dx, y, o = {}) => w.L.push({ id: w.id++, k, x: n + dx, y, p: rnd() * 6.28, ...o });
    if (u < 0.56) { const deep = rnd() < 0.5, y = deep ? 1.5 + rnd() * 0.9 : 3.1 + rnd() * 1.4, c = 3 + Math.floor(rnd() * 3), s = (rnd() - 0.5) * 0.9; for (let i = 0; i < c; i++) add('p', i * 0.72, Math.max(1.3, Math.min(5.0, y + Math.sin((i / c) * 3.1) * s)), { deep }); w.next = c * 0.72 + 1.5; } else if (u < 0.78) { add('g', 0.6, 0.72); w.next = 2.6; } else w.next = 1.2;
    if (w.t > 7 && rnd() < 0.42 + w.t * 0.004) add('j', w.next * 0.8 + 0.5, 1.8 + rnd() * 2.7, { a: 0.35 + rnd() * 0.75, w: 1.1 + rnd() * 0.9 }), w.next += 1.5;
  }
  // 1こま進める。起きたことを返す: [種類, x, y, 点]
  function tick(w, dt, hold, rnd = Math.random) {
    const ev = [], sp = speed(w); w.t += dt; w.run += sp * dt; w.safe -= dt; w.v += ((hold ? -13 : 11) - w.v * 2.6) * dt; w.y += w.v * dt; if (w.y > TOP) { w.y = TOP; w.v = Math.min(0, w.v); } if (w.y < LOW) { w.y = LOW; w.v = Math.max(0, w.v); }
    if (w.y > TOP - 0.45) { if (w.air < AIR * 0.85 && !w.gulp) { w.gulp = true; ev.push(['air', X, w.y, 0]); } w.air = Math.min(AIR, w.air + dt * 11); } else { w.gulp = false; w.air -= dt; if (w.air <= 0) { w.air = AIR * 0.6; w.life--; w.v = 9; w.safe = 1.8; ev.push(['choke', X, w.y, 0]); } }
    if ((w.next -= sp * dt) <= 0) spawn(w, rnd);
    for (const o of w.L) { o.x -= sp * dt; if (o.got) continue; const y = oy(o, w.t), d = Math.hypot(o.x - X, y - w.y); if (o.k === 'j') { if (d < 0.66 && w.safe <= 0) { w.life--; w.safe = 1.8; ev.push(['sting', o.x, y, 0]); } } else if (d < (o.k === 'g' ? 0.95 : 0.7) && (o.k === 'p' || gape(o, w.t) > 0.3)) { o.got = true; const p = o.k === 'g' ? 30 : o.deep ? 10 : 5; w.pt += p; ev.push([o.k, o.x, y, p]); } }
    w.L = w.L.filter((o) => o.x > -7.5); return ev;
  }
  // 腕前べつの、ためし遊び。lag: 気づくのが遅れる秒 / err: 高さの読みちがい
  function sim(lag, err, rnd = Math.random) {
    const w = make(); let hold = false, think = 0, aim = 3; while (w.life > 0 && w.t < TIME) { if ((think -= 1 / 60) <= 0) { think = lag; const sp = speed(w), N = w.L.filter((o) => !o.got && o.k !== 'j' && o.x > X - 0.2 && o.x < X + 5).sort((p, q) => p.x - q.x)[0], J = w.L.find((o) => o.k === 'j' && o.x > X - 0.7 && o.x < X + 2.6); aim = w.air < 2.6 ? 6.2 : N ? N.y : w.air < 6 ? 6.2 : 3.4; if (J) { const y = oy(J, w.t + Math.max(0, (J.x - X) / sp)); if (Math.abs(y - aim) < 1.25) aim = y > 3.2 ? y - 1.45 : y + 1.45; } aim += (rnd() - 0.5) * err; hold = w.y + w.v * 0.2 > aim; } tick(w, 1 / 60, hold, rnd); } return w.pt;
  }
  // 二枚貝。open(0〜1)
  function clam(parent, s = 1) {
    const { mat } = Craft, root = new THREE.Group(), up = new THREE.Group(), B = Stage.bin(), U = Stage.bin(); root.scale.setScalar(s); parent.add(root); root.add(up); for (const [b, d, c] of [[B, 1, 0x7a5a78], [U, -1, 0x8a6a86]]) { b.add(new THREE.SphereGeometry(0.62, 28, 12, 0, 6.2832, Math.PI / 2, Math.PI / 2), c, 0, d > 0 ? 0.22 : 0, d > 0 ? 0 : 0.45, d > 0 ? 0 : Math.PI, 0, 0, [1.12, 0.45, 0.9]); b.add(Stage.cyl(0.6, 0.03, 28), 0xf0dcd8, 0, d > 0 ? 0.22 : -0.005, d > 0 ? 0 : 0.45, 0, 0, 0, [1.08, 1, 0.86]); for (let i = -3; i <= 3; i++) b.add(Stage.box(0.035, 0.03, 0.5 - Math.abs(i) * 0.07), 0x5f4560, i * 0.15, d > 0 ? 0.0 : 0.235 - Math.abs(i) * 0.02, (d > 0 ? 0 : 0.45), 0, i * 0.12, 0); }
    B.mesh(mat('paint'), root); U.mesh(mat('paint'), up); up.position.set(0, 0.24, -0.45); const pearl = new THREE.Mesh(Stage.ball(0.19, 22, 16), new THREE.MeshPhysicalMaterial({ color: Stage.lin(0xf6e6c0), roughness: 0.16, clearcoat: 1, emissive: Stage.lin(0xe0b050), emissiveIntensity: 0.3 })); pearl.position.set(0, 0.36, 0.08); root.add(pearl); return { root, pearl, open(k) { up.rotation.x = -k * 0.95; } };
  }
  return { TOP, LOW, AIR, TIME, X, make, speed, oy, gape, tick, sim, clam };
})();

(() => {
  let V = null, W = Shinju.make(), held = false, live = false;
  const dive = Booth.btn('primary bt-hold', 'もぐる');
  const a = Arcade.open('shinju', {
    lead: '押すともぐる。真珠を集める。', w: 400, h: 310, go: '飛びこむ', swap: dive, space: false, unit: '点', at: [0, 5, 1],
    table: [[90, 0.2], [200, 0.5], [340, 1], [460, 1.6], [580, 2.5], [700, 4], [850, 8]], house: [760, 600, 440, 290, 130],
    rules: ['「もぐる」か画面を押しているあいだ、もぐります。はなすと浮きます（スペースキーでも）。', '真珠は5点、深い所のは10点。底の貝が開いているときに通ると、金の真珠で30点。', '左の棒は、残りの息。水面に顔を出すと戻ります。', 'クラゲにさされるか、息が切れると1回。3回で終わりです。60秒まで。'],
    begin() { reset(); }, ready() { reset(); }, live() { live = true; }, release() { held = false; }, build,
  }), b = a.b;
  function reset() { W = Shinju.make(); held = live = false; if (V) V.fresh(); }
  const down = () => { if (a.live()) { held = true; Haptics.buzz(8); } }, up = () => { held = false; };
  b.hold(dive, down, up); b.box.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) down(); }); for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, up); a.keys('Space', down, up);

  function build() {
    const { mat, wash, seeded } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 3.5, 15.2], at: [0, 3.45, 0], warm: 0, bg: 0x1b617f, sun: [-2, 14, 7], hemi: 1.0 }), S = Shinju; scene.fog = null;
    const back = [0, 1].map((i) => { const p = Matsuri.back(scene, 30, 10.8, 2.2, -7, Floors3D.umi, 21); p.position.x = i * 30; if (i) p.scale.x = -1; if (i) p.material.side = THREE.DoubleSide; return p; }); Matsuri.back(scene, 40, 9, 11.4, -7.6, (x, w, h, q) => { Floors3D.sora(x, w, h, q, 1); }, 31);
    const sf = Stage.paint(1024, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(214,240,232,.95)'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 8) x.lineTo(i, 46 + Math.sin((i / w) * 6.2832 * 7) * 15 + Math.sin((i / w) * 6.2832 * 3) * 9); x.lineTo(w, h); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 8) x.lineTo(i, 70 + Math.sin((i / w) * 6.2832 * 7 + 0.4) * 15); x.lineTo(w, h); x.fill(); }); sf.wrapS = THREE.RepeatWrapping; sf.repeat.x = 2; const surf = Stage.plane(24, 1.1, new THREE.MeshBasicMaterial({ map: sf, transparent: true, depthWrite: false }), scene, 0, 6.05, 1.2); surf.receiveShadow = false; const film = Stage.plane(24, 7, new THREE.MeshBasicMaterial({ color: Stage.lin(0x2f8aa2), transparent: true, opacity: 0.16, depthWrite: false }), scene, 0, 2.55, 1.1); film.receiveShadow = false;
    const sand = Stage.bin(); sand.add(Stage.box(30, 1.4, 9), 0xb9a877, 0, -0.62, 0); sand.mesh(mat('snow'), scene); const rq = seeded(8), rocks = Array.from({ length: 11 }, (_, i) => { const g = new THREE.Group(), k = Stage.bin(), s = 0.4 + rq() * 0.7; k.add(new THREE.DodecahedronGeometry(s, 0), [0x3a6a74, 0x44767c, 0x55707a][i % 3], 0, 0.1, 0, rq(), rq(), 0, [1.4, 0.7, 1]); for (let j = 0; j < 4; j++) k.add(new THREE.ConeGeometry(0.09, 0.8 + rq() * 1.1, 6), [0xc4605a, 0xe0a070, 0x4f9a70, 0xb0587a][(i + j) % 4], (rq() - 0.5) * 1.6, 0.4, 0.3, (rq() - 0.5) * 0.4, 0, (rq() - 0.5) * 0.6); k.mesh(mat('paint'), g); g.position.set(-10 + i * 2, 0.05, -2.2 - rq() * 2); scene.add(g); return g; });
    // もぐり手。体を横にして泳ぐ
    const dv = new THREE.Group(), P = Matsuri.pen(dv, { body: 0x22304e, color: 0xc4391f }, 0.62, 0, 0, 0, 0, ['suimen']); P.root.rotation.set(0, Math.PI / 2, 0); const body = new THREE.Group(); dv.add(body); body.add(P.root); P.root.position.set(0, -0.62, 0); const tilt = new THREE.Group(); tilt.add(dv); scene.add(tilt); dv.rotation.z = -1.25; tilt.position.set(S.X, 5.4, 0.4);
    const pg = Stage.ball(0.17, 20, 14), pm = [new THREE.MeshPhysicalMaterial({ color: Stage.lin(0xf4f0e6), roughness: 0.18, clearcoat: 1, emissive: Stage.lin(0xc8d8e0), emissiveIntensity: 0.25 }), new THREE.MeshPhysicalMaterial({ color: Stage.lin(0xf0c8d0), roughness: 0.18, clearcoat: 1, emissive: Stage.lin(0xe08aa0), emissiveIntensity: 0.3 })], pool = Array.from({ length: 26 }, () => { const m = new THREE.Mesh(pg, pm[0]); m.visible = false; scene.add(m); return m; }), clams = Array.from({ length: 4 }, () => { const c = S.clam(scene, 1.05); c.root.visible = false; c.root.rotation.x = 0.18; return c; }), jel = Array.from({ length: 6 }, (_, i) => { const j = Floors3D.kurage(scene, [0xe08ac0, 0xd0a0e8][i % 2], 0.42); j.g.visible = false; return j; });
    const bm = new THREE.MeshBasicMaterial({ color: Stage.lin(0xdff3f0), transparent: true, opacity: 0.55 }), bub = Array.from({ length: 24 }, () => { const m = new THREE.Mesh(Stage.ball(0.06, 10, 8), bm); m.visible = false; scene.add(m); return { m, l: 0 }; }); const puff = (n, x, y) => { for (const o of bub) { if (o.l > 0) continue; if (n-- < 1) break; o.l = 0.7 + Math.random() * 0.6; o.m.position.set(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.3, 0.7); o.m.scale.setScalar(0.6 + Math.random() * 1.3); o.m.visible = true; } }; const coins = Stage.medalShower(scene, 0.2, 40, 0, 16);
    const hearts = Booth.mk('div', 'mt-life'), clock = Booth.mk('div', 'mt-sec'), gauge = Booth.mk('div', 'sj-air'), fill = Booth.mk('i'); for (let i = 0; i < 3; i++) hearts.append(Booth.mk('i', 'on')); gauge.append(fill, Booth.mk('b', '', '息')); b.hud.append(hearts, clock, gauge); let bt = 0, hurt = 0, joy = 0, warn = 0;
    V = { fresh() { hearts.hidden = gauge.hidden = a.ph === 'idle'; [...hearts.children].forEach((e) => e.classList.add('on')); clock.hidden = true; } }; V.fresh();
    return {
      scene, camera, exposure: 1.06,
      update(dt0, t) {
        const dt = a.step(dt0), sp = S.speed(W); if (dt && live) {
          for (const [k, x, y, p] of S.tick(W, dt, held)) {
            if (p) { b.pop(`+${p}`, x, y + 0.6, 1, p > 10 ? 'big' : ''); Sfx.clink(0.5, 1 + p * 0.02); if (p > 10) { Sfx.gold(); joy = 0.9; } Haptics.buzz(p > 10 ? 26 : 9); a.set(W.pt); }
            else if (k === 'air') { Sfx.splash(); puff(5, x, y); } else { hurt = 1; Haptics.buzz([50, 30, 80]); if (k === 'sting') { Sfx.wood(0.8, 0.4); Sfx.chirp(1500); b.pop('ビリッ', x, y + 0.6, 1, 'bad'); } else { Sfx.splash(); puff(14, x, y); b.pop('息が切れた', x + 1, y + 0.8, 1, 'bad'); } [...hearts.children].forEach((e, i) => e.classList.toggle('on', i < W.life)); if (W.life < 1) a.finish(k === 'sting' ? 'しびれて、動けない' : '息が続かない', 'lose', 1.1); else b.say(`あと${W.life}回`, 'lose'); }
          }
          if (W.t >= S.TIME && a.ph === 'play') a.finish('60秒、泳ぎきった', 'win', 1.0); clock.hidden = false; clock.textContent = Math.max(0, Math.ceil(S.TIME - W.t)); if (W.air < 2.6 && (warn -= dt) <= 0) { warn = 0.55; Sfx.thud(0.4, 0.8); } if ((bt -= dt) <= 0 && W.y < 5.4) { bt = 0.35 + Math.random() * 0.5; puff(1, S.X + 0.7, W.y + 0.2); if (Math.random() < 0.4) Sfx.plip(0.12); }
        } else if (a.ph === 'idle') { W.t += dt0; W.y = 5.45 + Math.sin(t * 1.6) * 0.12; W.v = Math.cos(t * 1.6) * 0.3; } else if (a.ph === 'end') { W.y += (S.TOP - 0.2 - W.y) * Math.min(1, dt0 * 1.8); W.v *= 0.9; W.t += dt0; }
        const mv = dt && live ? sp * dt : dt0 * 0.6; back.forEach((p) => { p.position.x -= mv * 0.3; if (p.position.x < -30) p.position.x += 60; }); rocks.forEach((g) => { g.position.x -= mv; if (g.position.x < -11) g.position.x += 22; }); sf.offset.x += mv * 0.03; surf.position.y = 6.05 + Math.sin(t * 1.4) * 0.04;
        tilt.position.set(tilt.position.x + ((a.ph === 'idle' ? 0.5 : S.X) - tilt.position.x) * Math.min(1, dt0 * 4), W.y, 0.4); tilt.rotation.z += (Math.max(-0.85, Math.min(0.8, W.v * 0.17)) - tilt.rotation.z) * Math.min(1, dt0 * 9); hurt = Math.max(0, hurt - dt0); joy = Math.max(0, joy - dt0); P.pose('idle', t, dt0); const f = Math.sin(t * (held ? 15 : 8)) * 0.55; P.L.rotation.z = -0.5 - f; P.R.rotation.z = 0.5 + f; P.head.rotation.x = -0.75; dv.rotation.x = hurt ? Math.sin(t * 50) * 0.16 : joy ? (1 - joy / 0.9) * 6.283 : 0; tilt.visible = W.safe <= 0 || Math.floor(t * 12) % 2 === 0 || a.ph !== 'play';
        let i = 0, c = 0, j = 0; for (const o of W.L) { const y = S.oy(o, W.t); if (o.k === 'p') { const m = pool[i]; if (!o.got && m) { i++; m.visible = true; m.material = pm[o.deep ? 1 : 0]; m.scale.setScalar(o.deep ? 1.15 : 1); m.position.set(o.x, y + Math.sin(t * 3 + o.p) * 0.05, 0.4); } } else if (o.k === 'g') { const m = clams[c]; if (m) { c++; m.root.visible = true; m.root.position.set(o.x, 0.12, 0.5); m.open(o.got ? 0 : S.gape(o, W.t)); m.pearl.visible = !o.got; } } else { const m = jel[j]; if (m) { j++; m.g.visible = true; m.g.position.set(o.x, y, 0.4); m.beat(t + o.p); } } } for (; i < pool.length; i++) pool[i].visible = false; for (; c < 4; c++) clams[c].root.visible = false; for (; j < 6; j++) jel[j].g.visible = false;
        for (const o of bub) if (o.l > 0) { o.l -= dt0; o.m.position.y += dt0 * 1.7; o.m.position.x -= mv * 0.8; if (o.l <= 0 || o.m.position.y > 6) { o.l = 0; o.m.visible = false; } } fill.style.height = `${Math.max(0, (W.air / S.AIR) * 100)}%`; gauge.classList.toggle('low', W.air < 2.6); coins.tick(dt0);
      },
    };
  }
  reset(); Object.defineProperty(Games.shinju, 'run', { get: () => W }); Object.assign(Games.shinju, { a, down, up, sim: Shinju.sim });
})();
