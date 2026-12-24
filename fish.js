'use strict';

/*
 * 氷穴つり。糸をおろし、うきが沈んだら合わせて、張りを見ながら巻く。
 *   魚はアタリの時点で決まる（FISH の割合）。全部釣り上げたときの還元率は 97%。糸を切ったり、にがしたりすると下がる。
 */
(() => {
  // [名前, 割合, 倍率, 長さcm, 引きの強さ, 色]
  const FISH = [['ワカサギ', 0.5, 0.3, [8, 14], 0.35, 0xb9c4c4], ['ニジマス', 0.26, 1, [28, 44], 0.55, 0x9a8f7c], ['カレイ', 0.14, 1.5, [30, 52], 0.7, 0x8a6a48], ['サケ', 0.07, 2.5, [60, 82], 0.9, 0xb0604e], ['マダラ', 0.025, 5, [80, 105], 1.12, 0x7f8a72], ['オヒョウ', 0.005, 10, [150, 210], 1.3, 0x5f6a58]];
  const pick = () => { let r = Math.random(); for (const f of FISH) { r -= f[1]; if (r < 0) return f; } return FISH[0]; };
  const S = { ph: 'idle', t: 0, wait: 0, f: null, cm: 0, ten: 0.5, prog: 0, hold: false, burst: 0, bt: 0, low: 0, nib: 0 };
  let A = null;
  const act = Booth.btn('primary bt-hold', '合わせる'), gauge = Booth.mk('div', 'fs-gauge'), safe = Booth.mk('i', 'fs-safe'), pin = Booth.mk('i', 'fs-pin'), bar = Booth.mk('i', 'fs-bar'); gauge.append(safe, pin, bar);
  const b = Booth.open('fish', {
    lead: 'うきが沈んだら、合わせる。糸の張りを見ながら、巻いて釣り上げる。',
    w: 360, h: 320, bets: [10, 50, 100, 500], go: '糸をおろす', hello: 'ベットを決めて、糸をおろす。', start, swap: act, release, space: false,
    rules: ['うきが大きく沈んだら、すぐに「合わせる」（絵のどこを押しても、スペースキーでも）。小さくゆれるだけのときは、まだ待ちます。', 'かかったら、「巻く」を押している間だけ糸を巻きます。張りが上がりすぎると糸が切れ、ゆるみすぎると逃げられます。', '下の目盛りの針が、緑の間にあるときだけ、魚が近づきます。', `倍率：${FISH.map((f) => `${f[0]} ×${f[2]}`).join(' ／ ')}。`, `かかる割合：${FISH.map((f) => `${f[0]} ${f[1] * 100}%`).join(' ／ ')}。大きい魚ほど、強く引きます。`, 'スペースキーで、すべて操作できます。全部釣り上げたときの還元率は、97%です。'],
    build,
  });
  b.hud.append(gauge); gauge.hidden = true;
  const btns = () => { act.disabled = !['wait', 'bite', 'reel'].includes(S.ph); act.textContent = S.ph === 'reel' ? '巻く（押している間）' : '合わせる'; gauge.hidden = S.ph !== 'reel'; };
  btns();
  function start() { if (b.busy || !b.stake()) return; Object.assign(S, { ph: 'cast', t: 0, hold: false }); b.lock(true, '釣り中'); btns(); b.say('糸をおろした'); Sfx.lever(); }
  function press() {
    if (S.ph === 'wait') { b.say('まだ早い'); S.wait += 0.6; Sfx.tick(); } else if (S.ph === 'bite') { Object.assign(S, { ph: 'reel', t: 0, ten: 0.5, prog: 0.12, hold: true, burst: 0, bt: 0.8, low: 0 }); act.classList.remove('now'); b.say('かかった'); Sfx.splash(); Haptics.buzz(40); btns(); } else if (S.ph === 'reel') S.hold = true;
  }
  function release() { S.hold = false; }
  b.hold(act, press, release); b.hold(b.box, press, release); b.key('Space', () => { if (S.ph === 'idle') { if (!b.go.disabled) start(); } else press(); }, release);
  function end(ok, text) {
    Thrill.off(); act.classList.remove('now');
    S.ph = ok ? 'show' : 'idle'; S.t = 0; S.hold = false;
    if (ok) { const f = S.f; b.after(0.7, () => { const got = b.pay(b.cost * f[2]); b.say(`${f[0]}　${S.cm}cm　×${f[2]}　${Booth.num(got)}枚`, got > b.cost ? 'win' : ''); if (got > b.cost) A.coins.emit(Math.min(50, 8 + f[2] * 6), [-1, 0.6, 3], { spread: [5, 0.2, 1], up: 9, out: 3, life: 2.4 }); if (f[2] >= 5) A.paper.emit(80, [0, 8, 1], { spread: [12, 1, 6], up: 0, out: 1, life: 4 }); }); b.after(2.6, () => { S.ph = 'idle'; b.lock(false); btns(); }); Sfx.splash(); } else { b.pay(0); b.say(text, 'lose'); b.lock(false); }
    btns();
  }

  function model(f) {
    const g = Stage.bin(), { ball } = Stage, c = f[5], L = 0xe9e6d6, flat = f[0] === 'カレイ' || f[0] === 'オヒョウ';
    g.add(ball(1, 30, 20), c, 0, 0, 0, 0, 0, 0, flat ? [1.05, 0.62, 0.14] : [1.05, 0.36, 0.24]); g.add(ball(1, 30, 20), L, 0.02, flat ? 0 : -0.07, flat ? -0.02 : 0, 0, 0, 0, flat ? [1, 0.58, 0.14] : [1, 0.31, 0.235]);
    const tri = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); };
    g.add(tri([[-0.9, 0], [-1.55, 0.42], [-1.4, 0], [-1.55, -0.42]]), c, 0, 0, -0.025); g.add(tri(flat ? [[0.6, 0.45], [-0.75, 0.38], [-0.2, 0.9]] : [[0.3, 0.28], [-0.4, 0.3], [-0.35, 0.62]]), c, 0, 0, -0.025); g.add(tri(flat ? [[0.6, -0.45], [-0.75, -0.38], [-0.2, -0.9]] : [[0.2, -0.28], [-0.2, -0.3], [-0.25, -0.52]]), c, 0, 0, -0.025);
    for (const s of flat ? [1] : [-1, 1]) { g.add(ball(0.08), 0xf6f2e0, 0.72, 0.09, s * (flat ? 0.12 : 0.17)); g.add(ball(0.05), 0x15100d, 0.74, 0.09, s * (flat ? 0.18 : 0.225)); }
    if (f[0] === 'ニジマス') g.add(ball(1, 24, 12), 0xc4685a, 0, 0.03, 0, 0, 0, 0, [0.9, 0.06, 0.252]); for (let i = 0; i < 9; i++) if (f[0] !== 'ワカサギ') g.add(ball(0.045, 8, 6), 0x3a3428, -0.6 + i * 0.14, 0.14 + (i % 3) * 0.04, flat ? 0.12 : 0.19 - Math.abs(i - 4) * 0.012);
    const m = new THREE.Group(); g.mesh(Booth.vinyl({ roughness: 0.25, clearcoat: 0.8 }), m); m.visible = false; return m;
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 36, w: 360, h: 320, cam: [0.4, 5.4, 13.2], at: [0, 2.0, 0], r: 11, env: 'snow', bg: 0x16324a, sun: [-8, 12, 8], k: 1.0, hemi: 0.75 });
    scene.fog = new THREE.Fog(Stage.lin(0x4f7f96), 26, 70);
    const { slab, box, cyl, ball, lathe, lin, mat, TAU } = Stage, P = Stage.bin(), I = Stage.bin(), rnd = Stage.seeded(8); Booth.sky(scene, -34, -5, 96);
    const ground = Stage.paint(1024, 1024, (x, w, h) => { x.fillStyle = '#cfdfe6'; x.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(120,165,190,.16)'; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 70, 4 + rnd() * 14, 0, 0, TAU); x.fill(); } });
    Stage.plane(90, 60, mat.print(ground, { roughness: 0.75 }), scene, 0, 0, -8, -Math.PI / 2);
    // 氷の穴
    const wtex = Stage.paint(512, 512, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 20, w / 2, w / 2, w / 2); g.addColorStop(0, '#04131f'); g.addColorStop(0.8, '#0c3247'); g.addColorStop(1, '#4b8ba3'); x.fillStyle = g; x.fillRect(0, 0, w, w); }), water = new THREE.Mesh(new THREE.CircleGeometry(1.75, 48), mat.print(wtex, { roughness: 0.08, envMapIntensity: 1 })); water.rotation.x = -Math.PI / 2; water.position.set(-0.8, 0.02, 1.6); scene.add(water);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; I.add(new THREE.DodecahedronGeometry(0.22 + rnd() * 0.2, 0), i % 3 ? 0xeef7f8 : 0xa9d3de, -0.8 + Math.cos(a) * 1.9, 0.05, 1.6 + Math.sin(a) * 1.9, rnd() * 3, rnd() * 3, 0); }
    for (let i = 0; i < 16; i++) { const x = (i % 2 ? 1 : -1) * (6 + rnd() * 14), z = -6 - rnd() * 14; I.add(new THREE.ConeGeometry(0.8 + rnd() * 1.6, 1.6 + rnd() * 4, 6), i % 3 ? 0xdcedf0 : 0x8fc3d2, x, 0.9, z, 0, rnd() * 3, (rnd() - 0.5) * 0.3); }
    I.mesh(Booth.ice(), scene);
    // テント・バケツ・いす・ランタン
    const tent = Stage.bin(); tent.add(new THREE.ConeGeometry(3.4, 4.6, 6), 0xb8402a, -6.8, 2.3, -4.2, 0, 0.3, 0); tent.add(new THREE.ConeGeometry(3.46, 1.2, 6, 1, true), 0xefe0bd, -6.8, 0.62, -4.2, 0, 0.3, 0, [1, 1, 1]); tent.add(new THREE.ConeGeometry(1.0, 2.4, 3), 0x2b1a10, -5.7, 1.15, -1.75, 0.18, 0, 0); tent.mesh(mat.matte({ side: THREE.DoubleSide }), scene);
    P.add(slab(1.5, 0.9, 1.3, 0.1, 0.05), 0x6b432a, 3.3, 0.45, 0.2); P.add(cyl(0.72, 1.1, 28, 0.55), 0x2f7f86, 5.4, 0.55, 2.2); P.add(cyl(0.62, 0.04, 28), 0x0c3247, 5.4, 1.06, 2.2); P.add(cyl(0.3, 0.7, 18), 0xffcf7a, -4.2, 0.55, 1.2); P.add(cyl(0.38, 0.14, 18), 0x2b1a10, -4.2, 0.13, 1.2); P.add(cyl(0.1, 0.2, 18, 0.4), 0x2b1a10, -4.2, 1.0, 1.2);
    P.mesh(mat.plastic(), scene); const lantern = Stage.lamp(scene, 0xffb45a, 1.1, 12, -4.2, 1.5, 1.9);
    const pg = Figures.penguin({ body: 0x22304e, color: 0xc4391f }); pg.root.position.set(3.3, 0.72, 0.4); pg.root.rotation.y = -1.0; pg.root.scale.setScalar(1.05); scene.add(pg.root);
    // さお：短い筒をつないで、しならせる
    const NR = 14, rod = new THREE.InstancedMesh(cyl(0.05, 1, 8, 0.07), new THREE.MeshStandardMaterial({ color: lin(0x3b2114), roughness: 0.4 }), NR), line = new THREE.Mesh(cyl(0.012, 1, 5), new THREE.MeshBasicMaterial({ color: 0xf4f4ee })); rod.castShadow = true; rod.frustumCulled = false; scene.add(rod, line);
    const uki = new THREE.Group(), ub = Stage.bin(); ub.add(ball(0.2), 0xd23a22, 0, 0.1, 0); ub.add(ball(0.202, 24, 8), 0xf7f2e2, 0, 0.02, 0, 0, 0, 0, [1, 0.7, 1]); ub.add(cyl(0.03, 0.5, 8), 0xe8a92b, 0, 0.45, 0); ub.mesh(Booth.vinyl(), uki); scene.add(uki);
    const rip = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xd4eef4, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(-0.8, 0.04, 1.6); scene.add(m); return m; });
    const fm = FISH.map((f) => { const m = model(f); scene.add(m); return m; });
    const flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 540 }, (_, i) => (i % 3 === 1 ? rnd() * 12 : i % 3 ? rnd() * 22 - 16 : (rnd() - 0.5) * 30)), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.8 })); scene.add(flakes);
    const coins = Stage.medalShower(scene, 0.32, 60, 0.05, 26), paper = Stage.paperShower(scene, 0.3, 80, 0.05, 8); A = { coins, paper };
    const d = new THREE.Object3D(), p0 = new THREE.Vector3(2.35, 2.35, 1.5), a = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), tip = new THREE.Vector3(); let bend = 0.15, dip = 0;
    const link = (m, i, q, r) => { v.copy(r).sub(q); const L = v.length(); d.position.copy(q).add(r).multiplyScalar(0.5); d.quaternion.setFromUnitVectors(up, v.normalize()); d.scale.set(1 - i / 22, L, 1 - i / 22); d.updateMatrix(); m.setMatrixAt(i, d.matrix); };
    const at = (k, o) => { const w = bend * k * k; return o.set(p0.x - 3.3 * k + w * 0.4, p0.y + 2.5 * k - w * 2.5, p0.z + 0.1 * k); };
    return {
      scene, camera, exposure: 1.0,
      update(dt, t) {
        S.t += dt; let target = 0.12, sink = Math.sin(t * 2.2) * 0.03;
        if (S.ph === 'cast' && S.t > 0.8) { S.ph = 'wait'; S.t = 0; S.wait = 1.8 + Math.random() * 3.6; S.nib = 0.8 + Math.random(); Sfx.splash(); btns(); b.say('アタリを待つ'); }
        else if (S.ph === 'wait') { S.nib -= dt; if (S.nib < 0.35 && S.nib > 0) sink -= Math.abs(Math.sin(t * 16)) * 0.13; if (S.nib < 0) { S.nib = 0.9 + Math.random() * 1.6; Sfx.tick(); } if (S.t > S.wait) { S.ph = 'bite'; S.t = 0; S.f = pick(); S.cm = Math.round(S.f[3][0] + Math.random() * (S.f[3][1] - S.f[3][0])); b.say('いま　合わせる', 'win'); b.pop('！', -0.8, 2.4, 1.6, 'hit'); act.classList.add('now'); Sfx.splash(); Haptics.buzz([30, 30, 30]); btns(); } }
        else if (S.ph === 'bite') { sink = -0.6; target = 0.4; if (S.t > 1.3) end(false, 'えさを取られた'); }
        else if (S.ph === 'reel') {
          const w = S.f[4]; S.bt -= dt; if (S.bt < 0) { S.burst = S.burst ? 0 : 0.3 + Math.random() * 0.7; S.bt = S.burst ? 0.35 + Math.random() * 0.5 : 0.7 + Math.random() * 1.1; if (S.burst) { Sfx.splash(); Haptics.buzz(20); } }
          S.ten += ((S.hold ? 0.62 : -0.7) + S.burst * w * 0.75 + Math.sin(t * 9) * 0.1 * w) * dt; const ok = S.ten > 0.2 && S.ten < 0.82;
          if (ok) S.prog += dt * (S.hold ? 0.27 : 0.07) / (0.75 + w * 0.5); else S.prog -= dt * 0.05; S.prog = Math.max(0, S.prog); if (S.prog > 0.68 && !Thrill.level) Thrill.on(1); else if (S.prog < 0.6 && Thrill.level) Thrill.off();
          S.tick = (S.tick || 0) + dt; if (S.hold && S.tick > 0.1) { S.tick = 0; Sfx.tick(); } S.low = S.ten < 0.05 ? S.low + dt : 0; S.ten = Math.max(0, S.ten); target = 0.25 + S.ten * 0.75; sink = -0.7 + Math.sin(t * 9) * 0.1;
          pin.style.left = `${Math.min(100, S.ten * 100)}%`; bar.style.width = `${Math.min(100, S.prog * 100)}%`; gauge.classList.toggle('bad', !ok);
          if (S.ten >= 1) end(false, `糸が切れた　${S.f[0]}だった`); else if (S.low > 0.9) end(false, `逃げられた　${S.f[0]}だった`); else if (S.prog >= 1) end(true);
        }
        bend += (target - bend) * Math.min(1, dt * 7); dip += (sink - dip) * Math.min(1, dt * 12);
        at(0, a); for (let i = 0; i < NR; i++) { at((i + 1) / NR, c); link(rod, i, a, c); a.copy(c); } rod.instanceMatrix.needsUpdate = true; tip.copy(a);
        const pull = S.ph === 'reel' ? Math.sin(t * 3.1) * 0.55 * S.f[4] : 0, show = S.ph === 'show', k = show ? Stage.ease.out(Math.min(1, S.t / 0.7)) : 0, ex = -0.8 + pull * 0.9, ey = S.ph === 'cast' ? 3.4 - Stage.ease.inOut(Math.min(1, S.t / 0.8)) * 3.3 : show ? 0.1 + k * 2.6 : S.ph === 'idle' ? 2.6 + Math.sin(t) * 0.05 : 0.1 + dip, ez = 1.6 + (S.ph === 'reel' ? Math.cos(t * 2.3) * 0.35 : 0);
        uki.position.set(ex, ey, ez); uki.visible = !show && ey > -0.45; c.set(ex, Math.max(0, ey + (show ? 0.5 : 0.6)), ez); v.copy(c).sub(tip); line.position.copy(tip).add(c).multiplyScalar(0.5); line.scale.y = v.length(); line.quaternion.setFromUnitVectors(up, v.normalize());
        fm.forEach((m, i) => { m.visible = show && FISH[i] === S.f; if (m.visible) { const s = 0.55 + Math.min(1.25, S.cm / 110); m.scale.setScalar(s); m.position.set(ex, ey - 0.3 - s * 0.5, ez + 0.3); m.rotation.set(0, Math.sin(t * 2) * 0.5, 1.2 - k * 0.9 + Math.sin(t * 16) * 0.12 * (1 - Math.min(1, S.t / 2.4))); } });
        rip.forEach((m, i) => { const q = (t * (S.ph === 'reel' || S.ph === 'bite' ? 1.3 : 0.4) + i / 3) % 1; m.scale.setScalar(0.2 + q * 1.45); m.position.x = -0.8; m.material.opacity = (1 - q) * 0.5; });
        lantern.intensity = 1.05 + Math.sin(t * 11) * 0.06; pg.pose(show ? 'win' : S.ph === 'reel' ? 'watch' : 'idle', t, dt);
        const q = flakes.geometry.attributes.position; for (let i = 0; i < 180; i++) { let y = q.getY(i) - dt * 0.9; if (y < 0) y += 12; q.setY(i, y); } q.needsUpdate = true; flakes.position.x = Math.sin(t * 0.4) * 0.6;
        coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.fish.pick = pick; Games.fish.rate = () => FISH.reduce((r, f) => r + f[1] * f[2], 0); Games.fish.state = S; Games.fish.press = press; Games.fish.release = release;
})();
