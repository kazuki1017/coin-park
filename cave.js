'use strict';

/*
 * 氷の洞くつ。1段に3枚の氷。1枚は薄氷で、のると落ちる。1段進むごとに配当が上がり、いつでも持ち帰れる。
 * n 段目の倍率は 0.94 × 1.5^n（切り捨て）。無事に進める確率は 2/3 ずつなので、どこで引き返しても、期待値は約94%。
 */
(() => {
  const ROWS = 8, mult = (n) => (n ? Math.floor(0.94 * Math.pow(1.5, n) * 100) / 100 : 0), GX = 2.7, GZ = 3.4, px = (c) => (c - 1) * GX, pz = (r) => -r * GZ;
  const S = { on: false, row: 0, col: 1, bad: [], mv: 0, ck: 0, from: [0, 0], to: [0, 0], fall: 0, gone: [], next: null, open: false };
  let A = null;
  const step = [['左', 0], ['まん中', 1], ['右', 2]].map(([n, i]) => { const e = Booth.btn('seg', n); e.addEventListener('click', () => go(i)); return e; }), ladder = Booth.mk('div', 'cv-lad'), rungs = Array.from({ length: ROWS }, (_, i) => { const e = Booth.mk('span', '', `×${mult(i + 1)}`); ladder.append(e); return e; });
  const b = Booth.open('cave', {
    lead: '3枚の氷から1枚を選んで、奥へ進む。進むほど配当が上がる。薄氷にのると、全部なくなる。',
    w: 360, h: 330, bets: [10, 50, 100, 500], go: '入る', hello: 'ベットを決めて、洞くつに入る。', start, panel: [ladder, Booth.row('cv-step', '進む氷', ...step)],
    rules: ['1段に3枚の氷があり、1枚だけが薄氷です。左・まん中・右を選ぶか、氷を押して進みます（1〜3キー、←↑→キーでも）。', '「持ち帰る」で、その段の配当を受け取って終わります。', `配当（ベットに対する倍率）：${Array.from({ length: ROWS }, (_, i) => `${i + 1}段 ×${mult(i + 1)}`).join(' ／ ')}。8段目には宝箱があります。`, '薄氷の場所は、入ったときに決まっています。見分ける方法はありません。', 'どこで引き返しても、還元率は約94%で変わりません。'],
    build,
  });
  function render() { step.forEach((e) => { e.disabled = !S.on || S.mv > 0; }); rungs.forEach((e, i) => { e.classList.toggle('on', i < S.row); e.classList.toggle('next', S.on && i === S.row); }); if (S.on) b.lock(true, S.row ? `持ち帰る（${Booth.num(Math.floor(b.cost * mult(S.row) + 1e-6))}）` : '氷を選ぶ', S.row > 0 && !S.mv); }
  function start() {
    if (S.on) { if (S.row && !S.mv) take(); return; }
    if (b.busy || !b.stake()) return;
    Object.assign(S, { on: true, row: 0, col: 1, bad: Array.from({ length: ROWS }, () => Math.floor(Math.random() * 3)), mv: 0, fall: 0, gone: [], open: false }); A.reset(); b.lock(true, ''); render(); b.say('氷を選ぶ'); Sfx.gate();
  }
  function go(c) { if (!S.on || S.mv) return; S.next = c; S.mv = 0.001; S.from = [S.row ? px(S.col) : 0, pz(S.row)]; S.to = [px(c), pz(S.row + 1)]; Sfx.step(); render(); }
  function land() {
    Thrill.off(); S.ck = 0; S.mv = 0; S.row++; S.col = S.next; const r = S.row - 1;
    if (S.bad[r] === S.col) { S.fall = 0.001; S.gone.push([r, S.col]); S.on = false; Sfx.thud(0.8, 0.7); Sfx.splash(); Haptics.buzz([40, 40, 120]); const n = S.row - 1; S.row = 0; A.reveal(); b.pay(0); b.say(`薄氷だった　${n}段まで`, 'lose'); b.lock(true, '入る'); render(); b.after(2.4, () => { b.lock(false); }); return; }
    Sfx.combo(S.row); Haptics.buzz(12); b.pop(`×${mult(S.row)}`, px(S.col), 3, pz(S.row), S.row > 3 ? 'big' : '');
    if (S.row === ROWS) { S.open = true; take(); return; }
    b.say(`${S.row}段　いま ×${mult(S.row)}　つぎは ×${mult(S.row + 1)}`); render();
  }
  function take() { const n = S.row, got = b.pay(b.cost * mult(n)); S.on = false; A.reveal(); A.coins.emit(Math.min(60, 8 + n * 6), [px(S.col), 1, pz(n) + 1], { spread: [3, 0.2, 1], up: 9, out: 3, life: 2.4 }); if (n >= 5) A.paper.emit(80, [0, 7, pz(n)], { spread: [8, 1, 4], up: 0, out: 1, life: 4 }); b.say(`${n}段　×${mult(n)}　${Booth.num(got)}枚`, 'win'); b.lock(true, '入る'); render(); b.after(1.8, () => { b.lock(false); }); }
  [['Digit1', 0], ['Digit2', 1], ['Digit3', 2], ['ArrowLeft', 0], ['ArrowUp', 1], ['ArrowRight', 2]].forEach(([k, i]) => b.key(k, () => go(i)));
  b.box.addEventListener('pointerdown', (e) => { if (!S.on || S.mv || !A) return; const h = b.hit(e, A.pads[S.row]), c = h ? h.object.userData.c : b.near(e, [0, 1, 2].map((q) => [px(q), 0.1, pz(S.row + 1)]), 0.6); if (c >= 0) go(c); });      // 氷から少しずれても、いちばん近い列へ

  function build() {
    const { scene, camera } = Booth.hall({ fov: 40, w: 360, h: 330, cam: [0, 6, 9], at: [0, 0.6, -3], r: 16, env: 'snow', bg: 0x071826, sun: [4, 14, 6], k: 0.8, hemi: 0.55 }); scene.fog = new THREE.Fog(Stage.lin(0x0d2c40), 12, 42);
    const { slab, box, cyl, ball, lin, mat, TAU } = Stage, I = Stage.bin(), D = Stage.bin(), P = Stage.bin(), M = Stage.bin(), rnd = Stage.seeded(29), end = pz(ROWS);
    // 水面と、岩壁・つらら
    const water = Stage.plane(60, 70, new THREE.MeshPhysicalMaterial({ color: lin(0x0b3550), roughness: 0.12, clearcoat: 1, envMapIntensity: 0.6 }), scene, 0, -0.9, -14, -Math.PI / 2); water.receiveShadow = true;
    for (let i = 0; i < 74; i++) { const s = i % 2 ? 1 : -1, z = 7 - (i / 74) * 46, w = 6.2 + rnd() * 2.2; D.add(new THREE.DodecahedronGeometry(2.0 + rnd() * 1.6, 0), [0x2a5870, 0x1d4258, 0x3b7288][i % 3], s * (w + 1.2), rnd() * 7 - 0.5, z, rnd() * 3, rnd() * 3, 0); if (i % 2) I.add(new THREE.ConeGeometry(0.3 + rnd() * 0.4, 1.4 + rnd() * 2.6, 6), i % 3 ? 0xd9f0f4 : 0x86c8da, s * (4.9 + rnd() * 1.2), 0.1, z, 0, rnd() * 3, -s * 0.2); }
    for (let i = 0; i < 44; i++) I.add(new THREE.ConeGeometry(0.2 + rnd() * 0.35, 1.2 + rnd() * 2.4, 6), i % 3 ? 0xcfeaf0 : 0x7fc0d4, (rnd() - 0.5) * 12, 9.4, -2 - rnd() * 34, Math.PI, rnd() * 3, 0); for (let i = 0; i < 30; i++) D.add(new THREE.DodecahedronGeometry(2.4 + rnd() * 1.4, 0), 0x1d4258, (rnd() - 0.5) * 16, 11.6, 2 - rnd() * 40, rnd() * 3, rnd() * 3, 0);
    // 手前の岸と、奥の岸
    I.add(slab(9.4, 5.4, 1.4, 1.4, 0.25), 0x8fb4c4, 0, -0.75, 1.4, Math.PI / 2); I.add(slab(10, 7, 1.6, 1.6, 0.25), 0xe3f0f2, 0, -0.8, end - 6.2, Math.PI / 2); I.mesh(Booth.ice(), scene); D.mesh(mat.matte({ roughness: 0.7, envMapIntensity: 0.6 }), scene);
    // 宝箱
    P.add(slab(2.6, 1.3, 1.7, 0.12, 0.06), 0x6b3a1c, 0, 0.72, end - 4.6); M.add(slab(2.7, 0.18, 1.78, 0.05, 0.03), 0xe6c678, 0, 1.3, end - 4.6); for (const s of [-1, 1]) M.add(slab(0.24, 1.36, 1.78, 0.05, 0.03), 0xe6c678, s * 0.95, 0.72, end - 4.6); for (let i = 0; i < 26; i++) M.add(Stage.medalGeo(0.3, 0.07, 16), 0xf0c860, (rnd() - 0.5) * 2, 1.36 + rnd() * 0.2, end - 4.6 + (rnd() - 0.5) * 1.2, rnd(), rnd(), rnd()); M.mesh(mat.metal(), scene);
    const lid = new THREE.Group(), lb = Stage.bin(); lb.add(cyl(0.85, 2.6, 26), 0x6b3a1c, 0, 0, 0.85, 0, 0, Math.PI / 2, [1, 1, 1]); lb.mesh(mat.plastic(), lid); lid.position.set(0, 1.4, end - 5.45); scene.add(lid);
    // たいまつと、倍率の旗
    const fl = []; for (let r = 1; r <= ROWS; r++) { const s = r % 2 ? -1 : 1; P.add(cyl(0.07, 2.4, 8), 0x4a2a17, s * 4.5, 0.6, pz(r)); P.add(cyl(0.2, 0.3, 12, 0.12), 0x2b1a10, s * 4.5, 1.9, pz(r)); const f = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.6, 10), new THREE.MeshBasicMaterial({ color: lin(0xffb04a).multiplyScalar(1.9), toneMapped: false })); f.position.set(s * 4.5, 2.32, pz(r)); scene.add(f); fl.push(f); const p = Stage.plane(1.5, 0.66, new THREE.MeshBasicMaterial({ map: Stage.paint(300, 132, (x, w, h) => { x.fillStyle = r > 5 ? '#8f2415' : r > 2 ? '#1f5c58' : '#27476b'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e8a92b'; x.lineWidth = 9; x.strokeRect(5, 5, w - 10, h - 10); x.font = `900 70px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f7f0dd'; x.fillText('×' + mult(r), w / 2, h / 2 + 5); }), fog: false }), scene, -s * 4.45, 1.7, pz(r)); p.receiveShadow = false; P.add(cyl(0.05, 2.2, 8), 0x4a2a17, -s * 4.45, 0.4, pz(r) - 0.06); }
    P.mesh(mat.plastic(), scene); const l1 = Stage.lamp(scene, 0xffb45a, 1.1, 16, 0, 3.4, 0), l2 = Stage.lamp(scene, 0x7fd8ff, 0.8, 22, 0, 4, -8);
    // 氷の板
    const im = Booth.ice({ transparent: true }), pads = [], floes = [];
    for (let r = 0; r < ROWS; r++) { pads.push([]); floes.push([]); for (let c = 0; c < 3; c++) { const g = Stage.bin(), pts = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + rnd() * 0.3, q = 1.08 + rnd() * 0.2; return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q); }); g.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.32, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }), 0xe6f4f6, 0, -0.4, 0, -Math.PI / 2); const m = g.mesh(im.clone(), scene); m.position.set(px(c), 0, pz(r + 1)); const h = new THREE.Mesh(box(2.6, 1.6, 3), new THREE.MeshBasicMaterial()); h.visible = false; h.position.set(px(c), 0.4, pz(r + 1)); h.userData.c = c; scene.add(h); pads[r].push(h); floes[r].push({ m, sink: 0, bad: false }); } }
    const pg = Figures.penguin({ body: 0x22304e, color: 0xe8a92b }); pg.root.scale.setScalar(0.8); pg.root.rotation.y = Math.PI; scene.add(pg.root);
    const mark = [0, 1, 2].map((c) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.86, 40), new THREE.MeshBasicMaterial({ color: lin(0xffd46a), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; scene.add(m); return m; });
    const coins = Stage.medalShower(scene, 0.3, 60, 0, 24), paper = Stage.paperShower(scene, 0.28, 80, 0, 8); let cz = 0;
    A = { pads, coins, paper, reset() { for (const f of floes.flat()) { f.sink = 0; f.bad = false; f.m.visible = true; f.m.rotation.set(0, 0, 0); } }, reveal() { S.bad.forEach((c, r) => { floes[r][c].bad = true; }); } };
    return {
      scene, camera, exposure: 1.05,
      update(dt, t) {
        let x = S.row ? px(S.col) : 0, z = pz(S.row), y = 0;
        if (S.mv) { S.mv += dt / 0.42; const k = Math.min(1, S.mv); x = S.from[0] + (S.to[0] - S.from[0]) * k; z = S.from[1] + (S.to[1] - S.from[1]) * k; y = Math.sin(k * Math.PI) * 1.3; pg.root.rotation.y = Math.PI + Math.atan2(S.to[0] - S.from[0], -(S.to[1] - S.from[1])) * -1; if (S.mv >= 1) {          // のった氷が、きしむ。奥の段ほど、長く待つ
            const f = floes[S.row][S.next]; if (!S.ck) { Sfx.thud(0.4, 1.1); Sfx.clink(0.25, 0.6, 0.08, true); Thrill.on(S.row > 2 ? 2 : 1); }
            S.ck += dt; y = 0; pg.root.rotation.z = Math.sin(S.ck * 26) * 0.05; f.creak = Math.sin(S.ck * 30) * 0.05;
            if (S.ck > 0.4 + S.row * 0.09) { f.creak = 0; pg.root.rotation.z = 0; land(); }
          } }
        if (S.fall) { S.fall += dt; const [r, c] = S.gone[0]; x = px(c); z = pz(r + 1); y = -Math.min(3.4, S.fall * S.fall * 7); floes[r][c].sink = Math.min(1, S.fall * 1.6); if (S.fall > 2.2) S.fall = 0; }
        floes.forEach((row, r) => row.forEach((f, c) => { f.m.position.y = Math.sin(t * 1.2 + r * 1.7 + c * 2.1) * 0.05 - f.sink * 1.6; f.m.rotation.x = f.sink * 0.5; f.m.rotation.z = f.sink * 0.4 + (f.creak || 0); f.m.material.opacity = 1 - f.sink * 0.8; f.m.material.color.setHex(f.bad ? 0xe08a78 : 0xffffff); }));
        pg.root.position.set(x, y + 0.02, z); pg.pose(S.on ? 'idle' : S.open ? 'win' : 'idle', t, dt);
        mark.forEach((m, c) => { m.visible = S.on && !S.mv && S.row < ROWS; m.position.set(px(c), 0.12, pz(S.row + 1)); m.material.opacity = 0.55 + Math.sin(t * 5) * 0.3; });
        fl.forEach((f, i) => { f.scale.set(1, 1 + Math.sin(t * 13 + i * 2) * 0.18, 1); }); cz += (z - cz) * Math.min(1, dt * 3.4); l1.position.z = cz + 1; l2.position.z = cz - 8; lid.rotation.x += ((S.open ? -1.5 : 0) - lid.rotation.x) * Math.min(1, dt * 5);
        camera.position.set(Math.sin(t * 0.4) * 0.2, 6, cz + 9); camera.lookAt(0, 0.6, cz - 3); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  render();
  Games.cave.rate = () => Array.from({ length: ROWS }, (_, i) => mult(i + 1) * Math.pow(2 / 3, i + 1)); Games.cave.state = S; Games.cave.go = go;
})();
