'use strict';

/*
 * 射的：3段の棚を流れる景品を、コルク銃で撃ち落とす。コルクは12個、時間は40秒。続けて当てると、点が増える。
 */
(() => {
  const CORKS = 12, SEC = 40, FLY = 0.15, SPAN = 6.4;
  const ROWS = [{ y: 0.75, z: 1.5, v: 1.0, gap: 1.9 }, { y: 2.3, z: 0.3, v: -1.5, gap: 1.8 }, { y: 3.8, z: -0.9, v: 2.1, gap: 1.8 }];
  // 景品：点・当たる幅と高さ（片側の幅、全体の高さ）・出やすさ（下・中・上の段）
  const KIND = { box: { p: 10, w: 0.42, h: 0.8, r: [6, 2, 0] }, ramune: { p: 20, w: 0.25, h: 1.15, r: [3, 5, 1] }, kokeshi: { p: 30, w: 0.29, h: 1.2, r: [1, 4, 4] }, neko: { p: 50, w: 0.4, h: 1.0, r: [0, 1, 4] }, fuda: { p: 100, w: 0.24, h: 0.62, r: [0, 0, 1] } };
  const S = { left: CORKS, t: SEC, run: 0, aim: [0, 2.4, 0.3], cool: 0, shots: [], hits: 0 };
  let V = null;
  const act = Booth.btn('primary bt-hold', '撃つ');
  const a = Arcade.open('shoot', {
    lead: '流れてくる景品を、押した所へ撃つ。上の段ほど速くて、点が高い。続けて当てると、点が増える。',
    w: 400, h: 310, go: '撃ちはじめる', hello: 'ベットを決めて、銃をとる。', swap: act, space: false, unit: '点', at: [0, 4, 0],
    table: [[60, 0.2], [110, 0.5], [160, 0.8], [200, 1], [260, 1.3], [330, 1.7], [410, 2.2], [510, 3], [640, 4], [800, 5]], house: [620, 430, 300, 190, 90],
    rules: [`コルクは${CORKS}個、時間は${SEC}秒。どちらかがなくなったら終わりです。`, '狙った所を押すと、その場所へ撃ちます。コルクが届くまでに景品が動くので、少し先を狙います。スペースキーと「撃つ」は、最後に狙った所へ撃ちます。', '点は、キャラメル10・ラムネ20・こけし30・まねき猫50・大当りの札100。', '続けて当てると、2回目から5点ずつ増えて足されます（最大+30点）。外すと、もとに戻ります。'],
    begin() { reset(); }, ready() { reset(); }, build,
  }), b = a.b;
  function reset() { Object.assign(S, { left: CORKS, t: SEC, run: 0, cool: 0, shots: [], hits: 0 }); if (V) V.reset(); }
  function aim(e) { if (V) V.aim(e); }
  function fire() {
    if (!a.live() || S.left < 1 || S.cool > 0) return;
    S.left--; S.cool = 0.3; V.fire(); Sfx.wood(0.5, 0.6); Sfx.thud(0.35, 1.7); Haptics.buzz(14);
  }
  b.box.addEventListener('pointermove', aim); b.box.addEventListener('pointerdown', (e) => { aim(e); fire(); }); b.hold(act, fire, () => {}); a.keys('Space', fire);
  function landed(it) {
    if (!it) { if (S.run > 1) b.say('続きが切れた'); S.run = 0; Sfx.thud(0.2, 1.5); return; }
    const k = KIND[it.k], bonus = Math.min(30, S.run * 5), got = k.p + bonus; S.run++; S.hits++;
    Sfx.wood(0.7, 1 + Math.min(8, S.run) * 0.06); if (k.p >= 50) Sfx.clink(0.5, 1.2, 0.03, true); Haptics.buzz(k.p >= 50 ? [20, 20, 40] : 16);
    a.set(a.score + got); b.pop(`${got}`, it.x, it.row.y + 1.5, it.row.z, k.p >= 50 ? 'big' : '');
  }

  function night(x, w, h) {                                 // 縁日の夜
    const q = Craft.seeded(31), { cut, brush, wash, tooth, kanban } = Craft;
    wash(x, 0, 0, w, h, ['#1f2c40', '#25334a', '#1b273a'], q, 70); wash(x, 0, h * 0.62, w, h * 0.4, ['#5a4a3a', '#64523f', '#4e4032'], q, 40);
    cut(x, [[0, h * 0.5], [w * 0.1, h * 0.36], [w * 0.2, h * 0.44], [w * 0.33, h * 0.3], [w * 0.47, h * 0.42], [w * 0.6, h * 0.33], [w * 0.74, h * 0.45], [w * 0.88, h * 0.34], [w, h * 0.46], [w, h * 0.66], [0, h * 0.66]], '#17232f', q, 14);
    for (const [u, c, c2, s] of [[0.05, '#a83a26', '#efe4c8', 'わたあめ'], [0.2, '#2f5f86', '#efe4c8', 'お面'], [0.72, '#4d7a4a', '#efe4c8', '金魚'], [0.86, '#a83a26', '#efe4c8', 'たこ焼']]) {
      const X = u * w, W = w * 0.125, T = h * 0.4; x.fillStyle = '#d8b878'; x.fillRect(X + 8, T + 40, W - 16, h * 0.2); x.fillStyle = '#6b4a30'; x.fillRect(X + 4, T + 40, 9, h * 0.27); x.fillRect(X + W - 13, T + 40, 9, h * 0.27); wash(x, X + 6, h * 0.6, W - 12, h * 0.07, [c, c], q, 20);
      cut(x, [[X - 12, T + 56], [X + 14, T - 22], [X + W - 14, T - 22], [X + W + 12, T + 56]], c, q, 3); for (let i = 1; i < 6; i += 2) cut(x, [[X + 14 + ((W - 28) * i) / 6, T - 22], [X + 14 + ((W - 28) * (i + 1)) / 6, T - 22], [X - 12 + ((W + 24) * (i + 1)) / 6, T + 56], [X - 12 + ((W + 24) * i) / 6, T + 56]], c2, q, 2);
      x.fillStyle = '#efe4c8'; x.fillRect(X + W * 0.14, T + 62, W * 0.72, 46); kanban(x, s, X + W / 2, T + 86, Math.min(36, (W * 0.66) / s.length), '#2b1a10', '#efe4c8', q);
      cut(x, [[X + W * 0.35, h * 0.5], [X + W * 0.62, h * 0.5], [X + W * 0.68, h * 0.6], [X + W * 0.3, h * 0.6]], '#3a3f4e', q, 5); x.fillStyle = '#3a3f4e'; x.beginPath(); x.arc(X + W * 0.48, h * 0.49, 19, 0, 7); x.fill();
    }
    for (const [y0, sag, n, o] of [[0.13, 0.1, 15, 0], [0.24, 0.07, 12, 0.03]]) { x.strokeStyle = '#0f1722'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40; x.lineTo(u * w, h * (y0 + Math.sin(u * Math.PI * 2) ** 2 * sag)); } x.stroke(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n + o, X = u * w, Y = h * (y0 + Math.sin(u * Math.PI * 2) ** 2 * sag) + 30, c = i % 3 ? '#e2b96a' : '#c8553a'; x.fillStyle = c; x.beginPath(); x.ellipse(X, Y, 21, 27, 0, 0, 7); x.fill(); for (let k = -2; k <= 2; k++) brush(x, X - 18, Y + k * 9, X + 18, Y + k * 9, 2, 'rgba(70,30,14,.5)', q, 0.2); x.fillStyle = '#1c1512'; x.fillRect(X - 10, Y - 31, 20, 6); x.fillRect(X - 10, Y + 25, 20, 6); } }
    tooth(x, w, h, q, 1.2);
  }
  function build() {
    const { box, cyl, ball, lathe, slab, plane, paint, lin, TAU } = Stage, { mat } = Craft;
    const { scene, camera } = Craft.scene({ fov: 32, w: 400, h: 310, cam: [0, 3.6, 14.5], at: [0, 2.65, 0], r: 9, bg: 0x1b273a, sun: [-4, 12, 11], k: 1.2, hemi: 0.8 });
    plane(52, 26, new THREE.MeshBasicMaterial({ map: paint(2048, 1024, night) }), scene, 0, 5, -9).receiveShadow = false;
    const woodX = mat('wood'), woodY = mat('wood', { axis: 'y' }), pt = mat('paint'), felt = mat('cloth', { size: 1 }), F = Stage.bin(), P = Stage.bin();
    ROWS.forEach((r, i) => { const h = i ? r.y - ROWS[i - 1].y : 2.2; F.add(box(14, h, 1.25), 0x7c2a20, 0, r.y - h / 2, r.z); F.add(box(14, 0.05, 1.27), 0x6c241b, 0, r.y - 0.02, r.z); }); F.add(box(14, 1.8, 0.2), 0x3a271c, 0, 5, -1.9); F.mesh(felt, scene);
    for (let i = 0; i < 3; i++) P.add(slab(13.6, 0.1, 0.07, 0.02, 0.01), 0xc9a05e, 0, ROWS[i].y - 0.09, ROWS[i].z + 0.65); P.add(slab(15.6, 0.22, 1.6, 0.05, 0.03), 0x8a5f3a, 0, -0.95, 5.6); P.mesh(woodX, scene);
    const Q = Stage.bin(); for (const s of [-1, 1]) Q.add(cyl(0.17, 9, 12), 0x6b4a30, s * 6.35, 3, 2.4); Q.mesh(woodY, scene);
    // 紅白の幕（左右）と、軒の幕
    const maku = paint(256, 512, (x, w, h) => { const q = Craft.seeded(2); for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#e8ddc2' : '#a83a26'; x.fillRect(i * 64, 0, 64, h); for (let k = 0; k < 3; k++) Craft.brush(x, i * 64 + 14 + k * 18, 0, i * 64 + 12 + k * 18, h, 9, 'rgba(50,20,10,.16)', q, 0.3); } Craft.tooth(x, w, h, q, 1.3); });
    for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(4.6, 7.4, 24, 1), v = g.attributes.position; for (let i = 0; i < v.count; i++) v.setZ(i, Math.sin(v.getX(i) * 5.4) * 0.14); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: maku, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2 })); m.position.set(s * 8.4, 2.4, 2.3); m.castShadow = m.receiveShadow = true; scene.add(m); }
    const eave = plane(17, 1.35, new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.2, map: paint(2048, 164, (x, w, h) => { const q = Craft.seeded(6); Craft.wash(x, 0, 0, w, h, ['#24405c', '#28465f', '#203a54'], q, 40); for (let i = 1; i < 14; i++) { x.fillStyle = 'rgba(10,16,24,.5)'; x.fillRect((i * w) / 14, 34, 3, h); } ['射', '的'].forEach((c, i) => { x.fillStyle = '#e8ddc2'; x.beginPath(); x.arc(w / 2 - 110 + i * 220, h * 0.55, 68, 0, 7); x.fill(); Craft.kanban(x, c, w / 2 - 110 + i * 220, h * 0.56, 98, '#a83a26', '#e8ddc2', q); }); Craft.kanban(x, 'コルク十二発', w * 0.26, h * 0.56, 56, '#e8ddc2', '#24405c', q); Craft.kanban(x, 'おさわり禁止', w * 0.74, h * 0.56, 56, '#e8ddc2', '#24405c', q); Craft.tooth(x, w, h, q); }) }), scene, 0, 6.35, 2.7); eave.castShadow = true;

    // 景品の形
    const G = {}, K = 0x1c1512, one = (f) => { const g = Stage.bin(); f(g); return g.geo(); };
    G.box = one((g) => { g.add(box(0.78, 0.78, 0.36), 0xd2a02f, 0, 0.4, 0); g.add(box(0.79, 0.24, 0.365), 0x6b3a22, 0, 0.42, 0); g.add(box(0.4, 0.09, 0.37), 0xefe4c8, 0, 0.42, 0.002); g.add(box(0.79, 0.05, 0.365), 0xa83a26, 0, 0.7, 0); g.add(box(0.79, 0.05, 0.365), 0xa83a26, 0, 0.11, 0); });
    G.ramune = one((g) => { g.add(lathe([[0.001, 0], [0.22, 0.01], [0.24, 0.1], [0.24, 0.52], [0.17, 0.66], [0.22, 0.78], [0.12, 0.92], [0.13, 1.06], [0.001, 1.07]], 24), 0x8fbfae, 0, 0, 0); g.add(cyl(0.246, 0.26, 24), 0xefe4c8, 0, 0.32, 0); g.add(cyl(0.249, 0.07, 24), 0x2f5f86, 0, 0.32, 0); g.add(cyl(0.14, 0.12, 16), 0x2f5f86, 0, 1.07, 0); });
    G.kokeshi = one((g) => { g.add(lathe([[0.001, 0], [0.23, 0], [0.25, 0.06], [0.2, 0.4], [0.17, 0.7], [0.001, 0.72]], 24), 0xe4cf9f, 0, 0, 0); g.add(ball(1, 24, 18), 0xe9d6aa, 0, 0.9, 0, 0, 0, 0, [0.29, 0.27, 0.28]); g.add(ball(1, 24, 12), K, 0, 1.0, -0.03, -0.25, 0, 0, [0.295, 0.2, 0.28]); g.add(ball(1, 12, 8), K, 0, 1.06, 0.2, 0.3, 0, 0, [0.13, 0.06, 0.08]); for (const s of [-1, 1]) { g.add(box(0.075, 0.014, 0.02), K, s * 0.1, 0.9, 0.268, 0, s * 0.3, s * -0.15); g.add(ball(1, 10, 8), 0xa83a26, s * 0.23, 1.02, 0.13, 0, 0, 0, [0.04, 0.09, 0.08]); } g.add(box(0.045, 0.02, 0.02), 0xa83a26, 0, 0.8, 0.265); for (const [y, r, c] of [[0.1, 0.249, 0xa83a26], [0.17, 0.241, 0x4d7a4a], [0.62, 0.183, 0xa83a26]]) g.add(cyl(r, 0.05, 24), c, 0, y, 0); for (let i = 0; i < 5; i++) { const t = (i / 5) * TAU; g.add(ball(1, 8, 6), 0xa83a26, Math.cos(t) * 0.075, 0.4 + Math.sin(t) * 0.075, 0.2, 0, 0, t, [0.05, 0.03, 0.02]); } });
    G.neko = one((g) => { const C = 0xeee6d2; g.add(ball(1, 22, 16), C, 0, 0.32, 0, 0, 0, 0, [0.36, 0.36, 0.32]); g.add(ball(1, 22, 16), C, 0, 0.78, 0.03, 0, 0, 0, [0.31, 0.26, 0.27]); for (const s of [-1, 1]) { g.add(new THREE.ConeGeometry(0.11, 0.2, 10), C, s * 0.19, 1.02, 0.02, 0, 0, s * -0.25); g.add(new THREE.ConeGeometry(0.06, 0.13, 8), 0xa83a26, s * 0.185, 1.0, 0.07, 0, 0, s * -0.25); g.add(ball(1, 10, 8), K, s * 0.11, 0.82, 0.275, 0, 0, 0, [0.028, 0.045, 0.02]); for (const k of [-1, 1]) g.add(box(0.13, 0.009, 0.01), K, s * 0.22, 0.75 + k * 0.025, 0.24, 0, s * 0.6, k * s * 0.12); g.add(ball(1, 12, 8), C, s * 0.17, 0.08, 0.27, 0, 0, 0, [0.1, 0.08, 0.13]); } g.add(ball(0.025, 8, 6), 0xa83a26, 0, 0.765, 0.3); g.add(ball(1, 14, 10), C, 0.33, 0.95, 0.12, 0, 0, -0.2, [0.09, 0.24, 0.1]); g.add(ball(1, 14, 10), C, -0.27, 0.4, 0.2, 0, 0, 0.4, [0.08, 0.2, 0.1]); g.add(cyl(0.29, 0.06, 24), 0xa83a26, 0, 0.58, 0.01); g.add(ball(1, 16, 10), 0xd2a02f, 0, 0.37, 0.31, 0, 0, 0, [0.12, 0.18, 0.04]); g.add(ball(1, 12, 8), 0x3a2f2a, 0.17, 0.94, 0.12, 0, 0, 0, [0.1, 0.07, 0.12]); });
    const fudaG = box(0.46, 0.62, 0.09), fudaM = new THREE.MeshStandardMaterial({ roughness: 0.95, map: paint(184, 248, (x, w, h) => { const q = Craft.seeded(7); Craft.wash(x, 0, 0, w, h, ['#d2a02f', '#c9982b', '#d8a838'], q, 24); x.strokeStyle = '#a83a26'; x.lineWidth = 9; x.strokeRect(9, 9, w - 18, h - 18); ['大', '当'].forEach((c, i) => Craft.kanban(x, c, w / 2, 76 + i * 98, 88, '#a83a26', '#d2a02f', q)); Craft.tooth(x, w, h, q); }) }); fudaG.translate(0, 0.31, 0);
    const pick = (i) => { const l = Object.entries(KIND).filter((e) => e[1].r[i]), n = l.reduce((s, e) => s + e[1].r[i], 0); let v = Math.random() * n; for (const [k, e] of l) { v -= e.r[i]; if (v < 0) return k; } return l[0][0]; };
    const items = []; ROWS.forEach((row, i) => { row.n = Math.ceil((SPAN * 2 + 1) / row.gap); for (let j = 0; j < row.n; j++) { const m = new THREE.Mesh(G.box, pt); m.castShadow = m.receiveShadow = true; scene.add(m); items.push({ row, i, m, x: 0, k: 'box', st: 0 }); } });
    const dress = (it) => { it.k = pick(it.i); it.m.geometry = it.k === 'fuda' ? fudaG : G[it.k]; it.m.material = it.k === 'fuda' ? fudaM : pt; it.st = 0; it.m.visible = true; it.m.rotation.set(0, 0, 0); };
    // 銃・コルク・皿・店番
    const gun = new THREE.Group(), gb = Stage.bin(); gb.add(slab(0.24, 0.34, 1.7, 0.08, 0.03), 0x7a4a2c, 0, -0.1, 0.7); gb.add(slab(0.2, 0.5, 0.8, 0.08, 0.03), 0x6b3f26, 0, -0.32, 1.7, -0.3); gb.mesh(mat('wood', { axis: 'z' }), gun); const gm = Stage.bin(); gm.add(cyl(0.1, 2.4, 14), 0x4a4d50, 0, 0.1, -0.7, Math.PI / 2); gm.add(cyl(0.13, 0.14, 14), 0x3a3c3e, 0, 0.1, -1.85, Math.PI / 2); gm.add(box(0.03, 0.12, 0.05), 0x3a3c3e, 0, 0.26, -1.8); gm.mesh(mat('tin'), gun); gun.position.set(0.5, -0.1, 6.9); scene.add(gun);
    const ck = Stage.bin().add(cyl(0.12, 0.24, 14, 0.095), 0xc99a62).geo(), cm = mat('paint', { size: 0.4 }), tray = Array.from({ length: CORKS }, (_, i) => { const m = new THREE.Mesh(ck, cm); m.position.set(-4.4 + (i % 6) * 0.33, -0.72, 5.5 + Math.floor(i / 6) * 0.38); m.castShadow = true; scene.add(m); return m; }), T = Stage.bin(); T.add(lathe([[0.001, 0], [1.3, 0], [1.42, 0.12], [1.36, 0.12], [1.26, 0.05], [0.001, 0.05]], 36), 0x2f5f86, -3.55, -0.84, 5.7, 0, 0, 0, [1, 1, 0.55]); T.mesh(pt, scene);
    const shot = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(ck, cm); m.visible = false; m.castShadow = true; scene.add(m); return { m, on: 0 }; });
    const p = Figures.penguin({ body: 0x2a3550, band: true, color: 0xb23a26 }); Craft.hariko(p.root); p.root.scale.setScalar(0.95); p.root.position.set(5.2, -1.4, 4.4); p.root.rotation.y = -0.45; scene.add(p.root); let mood = 0;
    const cross = new THREE.Group(), cb = Stage.bin(); for (let i = 0; i < 4; i++) cb.add(box(0.05, 0.2, 0.02), 0xefe4c8, Math.sin(i * 1.571) * 0.26, Math.cos(i * 1.571) * 0.26, 0, 0, 0, i * 1.571); cross.add(new THREE.Mesh(cb.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }))); cross.children[0].renderOrder = 9; scene.add(cross);
    const chips = Craft.bits(scene, box(0.12, 0.03, 0.09), new THREE.MeshStandardMaterial({ color: lin(0xd8b878), roughness: 1 }), 50);

    const ray = new THREE.Raycaster(), nv = new THREE.Vector2(), hit3 = new THREE.Vector3(), pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), org = new THREE.Vector3(), to = new THREE.Vector3(0, 2.6, 0.3); let kick = 0;
    const onPlane = (z) => { pl.constant = -z; return ray.ray.intersectPlane(pl, hit3); };
    // 今の狙いの先で、sec 秒後に当たる景品（手前の段から調べる）
    function find(sec) { for (const row of ROWS) { const q = onPlane(row.z + 0.1); if (!q) continue; for (const it of items) if (it.row === row && !it.st) { const k = KIND[it.k], x = it.x + row.v * pace() * sec; if (Math.abs(q.x - x) < k.w + 0.05 && q.y > row.y - 0.05 && q.y < row.y + k.h + 0.05) return it; } if (q.y < row.y && q.y > row.y - 1.5) return null; } return null; }
    const pace = () => 1 + (1 - Math.max(0, S.t) / SEC) * 0.45;
    V = {
      reset() { for (const row of ROWS) row.off = 0; let c = [0, 0, 0]; for (const it of items) { it.x = -SPAN - 0.5 + (c[it.i]++) * it.row.gap; dress(it); } tray.forEach((m) => { m.visible = true; }); shot.forEach((s) => { s.on = 0; s.m.visible = false; }); },
      aim(e) { const q = b.box.querySelector('.stage3d').getBoundingClientRect(); nv.set(((e.clientX - q.left) / q.width) * 2 - 1, -((e.clientY - q.top) / q.height) * 2 + 1); V.look(); },
      look() { ray.setFromCamera(nv, camera); const z = [1.5, 0.3, -0.9].find((v, i) => { const q = onPlane(v); return q && q.y < ROWS[i].y + 1.35; }); onPlane(z === undefined ? -0.9 : z); to.copy(hit3); cross.position.copy(to); },
      fire() { const s = shot.find((v) => !v.on) || shot[0]; org.set(0, 0.1, -1.95).applyMatrix4(gun.matrixWorld); ray.setFromCamera(nv, camera); s.on = 0.0001; s.a = org.clone(); s.b = to.clone(); s.r = ray.ray.clone(); s.m.visible = true; kick = 1; const n = CORKS - S.left - 1; if (tray[n]) tray[n].visible = false; },
      items, project(it, lead) { const v = new THREE.Vector3(it.x + it.row.v * pace() * lead, it.row.y + KIND[it.k].h * 0.5, it.row.z + 0.1).project(camera); return [v.x, v.y]; }, set(x, y) { nv.set(x, y); V.look(); }, KIND,
    };
    nv.set(0, 0.1); V.look(); V.reset();
    return {
      scene, camera, exposure: 1.02,
      update(dt0, t) {
        const dt = a.step(dt0), mv = a.ph === 'play' ? dt : dt0 * 0.6; S.cool = Math.max(0, S.cool - dt0);
        if (dt) { S.t -= dt; if (S.t < 5 && Math.floor(S.t) !== Math.floor(S.t + dt) && S.t > 0) Sfx.tick(); }
        for (const it of items) {
          it.x += it.row.v * pace() * mv; const W = it.row.n * it.row.gap, e = SPAN + 0.9;
          if (it.row.v > 0 ? it.x > e : it.x < -e) { it.x -= Math.sign(it.row.v) * W; dress(it); }
          if (it.st) { it.st += dt0; it.m.position.set(it.x + it.kx * it.st, it.row.y + 2.6 * it.st - 11 * it.st * it.st, it.row.z - it.st * 1.7); it.m.rotation.x = -it.st * 6; it.m.rotation.z = it.kx * it.st * 2; if (it.st > 0.75) it.m.visible = false; }
          else { it.m.position.set(it.x, it.row.y, it.row.z + 0.1); it.m.rotation.z = Math.sin(t * 5 + it.x * 2) * 0.012; }
        }
        for (const s of shot) if (s.on) { s.on += dt0; const k = Math.min(1, s.on / FLY); s.m.position.lerpVectors(s.a, s.b, k); s.m.position.y += Math.sin(k * Math.PI) * 0.12; s.m.rotation.set(Math.PI / 2, 0, t * 20); if (k >= 1) { s.on = 0; s.m.visible = false; ray.ray.copy(s.r); const it = a.ph === 'play' ? find(0) : null; if (it) { it.st = 0.001; it.kx = (it.x - s.b.x) * 1.5; mood = 0.9; } chips.emit(it ? 7 : 3, s.b.x, s.b.y, s.b.z + 0.2, 2, 2.6); if (a.ph === 'play') landed(it); } }
        if (a.live() && !shot.some((s) => s.on)) { if (S.t <= 0) a.finish('時間切れ', '', 1.0); else if (S.left < 1) a.finish('コルクを撃ちきった', '', 1.0); }
        kick = Math.max(0, kick - dt0 * 6); gun.lookAt(gun.position.x * 2 - to.x, gun.position.y * 2 - to.y, gun.position.z * 2 - to.z); gun.position.z = 6.9 + kick * 0.3; cross.visible = a.ph === 'play'; mood -= dt0;
        p.pose(a.ph === 'end' ? (a.lv > 2 ? 'win' : 'lose') : mood > 0 ? 'win' : 'idle', t, dt0); chips.tick(dt0);
        if (a.ph === 'play') b.show(`${a.score}点`, `${Math.max(0, Math.ceil(S.t))}秒　×${Arcade.x100(a.mult())}`);
      },
    };
  }
  Games.shoot.a = a; Games.shoot.S = S; Games.shoot.fire = fire; Games.shoot.V = () => V;
})();
