'use strict';

/*
 * エアホッケー。ペンギンと1対1。先に5点、または60秒で多いほうの勝ち。同点なら、ベットが戻る。
 * 相手の強さで配当が変わる（LEVEL）。腕前のゲームなので、還元率は決まっていない。
 */
(() => {
  const X = 5, Z = 8, PR = 0.62, MR = 0.92, GW = 2.2, WIN = 5, TIME = 60;
  const LEVEL = [['よわい', 1.3, 6, 3.2], ['ふつう', 1.8, 9.5, 2.5], ['つよい', 3, 14, 1.9]];       // 名前, 倍率, 速さ, 読みのずれ
  const S = { on: false, t: 0, me: 0, op: 0, wait: 0, serve: 1, lv: 1, shake: 0 }, puck = { x: 0, z: 0, vx: 0, vz: 0 }, A1 = { x: 0, z: 6, vx: 0, vz: 0, tx: 0, tz: 6 }, B1 = { x: 0, z: -6, vx: 0, vz: 0, err: 0, et: 0 }, keys = {};
  let A = null;
  const lv = LEVEL.map(([n, k], i) => { const e = Booth.btn('seg', `${n} ×${k}`); e.addEventListener('click', () => { if (b.busy) return; S.lv = i; render(); }); return e; });
  const b = Booth.open('hockey', {
    lead: 'マレットを動かして、パックをペンギンのゴールへ。先に5点で勝ち。',
    w: 360, h: 400, bets: [10, 50, 100, 500], go: '試合開始', hello: '相手の強さとベットを決めて、試合開始。', start, panel: [Booth.row('', '相手の強さ', ...lv)],
    rules: ['手前の赤いマレットを、指かマウスで動かします。矢印キーやWASDでも動きます。', '先に5点をとるか、60秒たったときに点が多いほうが勝ちです。', '勝つと、よわい ×1.3 ／ ふつう ×1.8 ／ つよい ×3。同点なら、ベットが戻ります。', '自分のマレットは、まん中の線をこえられません。'],
    build,
  });
  b.box.classList.add('play');
  const render = () => lv.forEach((e, i) => { e.classList.toggle('active', i === S.lv); e.disabled = b.busy; });
  render();
  function start() { if (b.busy || !b.stake()) return; Object.assign(S, { on: true, t: TIME, me: 0, op: 0, wait: 1, serve: 1 }); place(); b.lock(true, '試合中'); render(); b.say('試合開始'); Sfx.gate(); }
  function place() { Object.assign(puck, { x: 0, z: S.serve * 2.2, vx: 0, vz: 0 }); }
  function finish() {
    S.on = false; const w = S.me > S.op, d = S.me === S.op, got = b.pay(w ? b.cost * LEVEL[S.lv][1] : d ? b.cost : 0); b.lock(false); render(); place();
    b.say(`${S.me} 対 ${S.op}　` + (w ? `勝ち　${Booth.num(got)}枚` : d ? '引き分け　ベットが戻った' : '負け'), w ? 'win' : d ? '' : 'lose'); A.look = w ? 'lose' : 'win'; A.lookT = 3;
    if (w) { A.coins.emit(14 + S.lv * 14, [0, 1, 6], { spread: [6, 0.2, 1], up: 10, out: 3, life: 2.4 }); if (S.lv === 2) A.paper.emit(80, [0, 9, 0], { spread: [10, 1, 10], up: 0, out: 1, life: 4 }); }
  }
  const point = (e) => { const h = b.hit(e, [A.wide]); if (h) { A1.tx = h.point.x; A1.tz = h.point.z - (e.pointerType === 'touch' ? 0.7 : 0); } };
  window.addEventListener('pointermove', (e) => { if (A && b.on && (S.on || b.box.contains(e.target))) point(e); });      // 台の外へはみ出しても、マレットはついてくる
  b.box.addEventListener('pointerdown', (e) => { if (A) { point(e); if (S.on) e.preventDefault(); } });
  for (const [c, k] of [['ArrowLeft', 'l'], ['ArrowRight', 'r'], ['ArrowUp', 'u'], ['ArrowDown', 'd'], ['KeyA', 'l'], ['KeyD', 'r'], ['KeyW', 'u'], ['KeyS', 'd']]) b.key(c, () => { keys[k] = 1; }, () => { keys[k] = 0; });

  const lim = (v, a, z) => Math.max(a, Math.min(z, v));
  function drive(m, tx, tz, sp, dt, z0, z1) {
    tx = lim(tx, -X + MR, X - MR); tz = lim(tz, z0, z1); const dx = tx - m.x, dz = tz - m.z, L = Math.hypot(dx, dz), q = Math.min(L, sp * dt), ox = m.x, oz = m.z; if (L > 1e-5) { m.x += (dx / L) * q; m.z += (dz / L) * q; } m.vx = (m.x - ox) / dt; m.vz = (m.z - oz) / dt;
  }
  function knock(m) {
    const dx = puck.x - m.x, dz = puck.z - m.z, L = Math.hypot(dx, dz) || 1e-6, r = PR + MR; if (L >= r) return;
    const nx = dx / L, nz = dz / L, v = (puck.vx - m.vx) * nx + (puck.vz - m.vz) * nz; puck.x = m.x + nx * r; puck.z = m.z + nz * r; if (v < 0) { puck.vx -= 1.75 * v * nx; puck.vz -= 1.75 * v * nz; if (v < -1.5) { Sfx.thud(Math.min(0.9, -v * 0.03 + 0.2), 1.5); if (m === A1) Haptics.buzz(10); } }
  }
  function ai(dt) {
    const [, , sp, err] = LEVEL[S.lv]; B1.et -= dt; if (B1.et < 0) { B1.et = 0.35 + Math.random() * 0.3; B1.err = (Math.random() - 0.5) * 2 * err; }
    let tx, tz;
    if (puck.z < 0.4 && puck.vz > -3 && puck.z > B1.z - 0.3) { tx = puck.x + B1.err * 0.5; tz = puck.z - 0.25; }                                // 自分の側に来た、おそいパックは打つ
    else if (puck.vz < 0) { const q = lim((-6.4 - puck.z) / puck.vz, 0, 1.2); let px = puck.x + puck.vx * q; const w = X - PR; while (Math.abs(px) > w) px = px > w ? 2 * w - px : -2 * w - px; tx = px * 0.9 + B1.err; tz = -6.4; } else { tx = puck.x * 0.4 + B1.err; tz = -6; }
    if (puck.z < B1.z) { tx = puck.x > B1.x ? puck.x - 1.4 : puck.x + 1.4; tz = -Z + MR; }
    drive(B1, tx, tz, sp, dt, -Z + MR, -MR);
  }
  function goal(mine) { if (mine) S.me++; else S.op++; S.serve = mine ? -1 : 1; S.wait = 1.1; S.shake = 0.4; A.look = mine ? 'lose' : 'win'; A.lookT = 1.6; b.pop(mine ? 'ゴール' : '失点', 0, 1.5, mine ? -5 : 4, mine ? 'big' : 'bad'); if (mine) { Sfx.lamp(); Sfx.handbell(); A.paper.emit(24, [0, 3, -7], { spread: [4, 1, 1], up: 6, out: 4, life: 2.4 }); } else Sfx.lose(); Haptics.buzz(40); place(); puck.z = S.serve * 2.2; if (S.me >= WIN || S.op >= WIN) finish(); }
  function phys(dt) {
    puck.x += puck.vx * dt; puck.z += puck.vz * dt; const f = Math.exp(-dt * 0.22); puck.vx *= f; puck.vz *= f; const sp = Math.hypot(puck.vx, puck.vz); if (sp > 27) { puck.vx *= 27 / sp; puck.vz *= 27 / sp; }
    const side = () => { Sfx.thud(0.25, 1.7); }; if (Math.abs(puck.x) > X - PR) { puck.x = Math.sign(puck.x) * (X - PR); puck.vx = -puck.vx * 0.92; side(); }
    if (Math.abs(puck.z) > Z - PR) { if (Math.abs(puck.x) < GW - PR * 0.5) { if (Math.abs(puck.z) > Z + 0.5) return goal(puck.z < 0); } else { puck.z = Math.sign(puck.z) * (Z - PR); puck.vz = -puck.vz * 0.92; side(); } }
    S.still = Math.hypot(puck.vx, puck.vz) < 0.8 ? (S.still || 0) + dt : 0; if (S.still > 1.6) { S.still = 0; S.serve = puck.z < 0 ? -1 : 1; S.wait = 0.5; place(); return; }        // すみで止まったら、置き直す
    knock(A1); knock(B1); puck.x = lim(puck.x, -X + PR, X - PR);
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 35, w: 360, h: 400, cam: [0, 20.5, 20], at: [0, 0, -2.7], r: 14, sun: [-8, 20, 6], k: 1.2, hemi: 0.5, room: [-16, -6, 26] });
    const { slab, box, cyl, lathe, lin, mat, TAU, INK } = Stage, P = Stage.bin(), M = Stage.bin();
    const top = Stage.paint(1000, 1600, (x, w, h) => {
      x.fillStyle = '#e9f1f1'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(39,71,107,.22)'; for (let i = 0; i < 25; i++) for (let j = 0; j < 40; j++) { x.beginPath(); x.arc(20 + i * 40, 20 + j * 40, 3.4, 0, TAU); x.fill(); }
      x.strokeStyle = '#c4391f'; x.lineWidth = 12; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); x.strokeStyle = '#27476b'; x.lineWidth = 10; x.beginPath(); x.arc(w / 2, h / 2, 170, 0, TAU); x.stroke(); for (const z of [0, h]) { x.beginPath(); x.arc(w / 2, z, 270, 0, TAU); x.stroke(); } for (const z of [0.27, 0.73]) { x.fillStyle = '#2f7f86'; x.fillRect(0, h * z - 6, w, 12); }
      x.save(); x.globalAlpha = 0.9; x.translate(w / 2, h / 2); Slot3D.sym(x, 'peng', 220); x.restore();
    });
    const floor = Stage.plane(10, 16, new THREE.MeshPhysicalMaterial({ map: top, roughness: 0.12, clearcoat: 1, envMapIntensity: 0.6 }), scene, 0, 0, 0, -Math.PI / 2);
    P.add(slab(12.6, 18.8, 1.6, 1.2, 0.2), 0x27476b, 0, -0.95, 0, Math.PI / 2); for (const s of [-1, 1]) { P.add(slab(1.0, 18.6, 0.9, 0.35, 0.15), 0xb83018, s * 5.55, 0.25, 0, Math.PI / 2); M.add(box(0.08, 0.5, 16), 0xe6e2d8, s * 5.03, 0.25, 0); for (const q of [-1, 1]) { P.add(slab(3.1, 1.0, 0.9, 0.35, 0.15), 0xb83018, s * 3.9, 0.25, q * 8.6, Math.PI / 2); M.add(box(2.8, 0.5, 0.08), 0xe6e2d8, s * 3.61, 0.25, q * 8.03); } P.add(slab(1.2, 3, 1.2, 0.2, 0.1), 0x1b2f47, s * 4.2, -3.2, 6); }
    for (const q of [-1, 1]) { P.add(box(4.6, 0.1, 1.3), 0x0c0806, 0, -0.08, q * 8.65); P.add(slab(4.8, 0.6, 0.5, 0.2, 0.08), 0xe8a92b, 0, 0.45, q * 9.25); }
    P.mesh(mat.plastic(), scene); M.mesh(mat.metal(), scene);
    const mal = (c) => { const g = new THREE.Group(), k = Stage.bin(); k.add(lathe([[0.001, 0.02], [MR, 0.02], [MR, 0.3], [MR * 0.86, 0.42], [0.42, 0.4], [0.36, 0.75], [0.44, 1.05], [0.3, 1.24], [0.001, 1.28]], 40), c); k.add(new THREE.TorusGeometry(MR * 0.93, 0.05, 8, 40), 0xf4ead0, 0, 0.32, 0, Math.PI / 2); k.mesh(Booth.vinyl(), g); scene.add(g); return g; };
    const m1 = mal(0xcf3f22), m2 = mal(0x2f7f86), pk = new THREE.Group(), pb = Stage.bin(); pb.add(lathe([[0.001, 0.04], [PR, 0.04], [PR, 0.24], [PR * 0.92, 0.28], [0.001, 0.28]], 40), 0xf0b93a); pb.add(new THREE.TorusGeometry(PR * 0.6, 0.035, 6, 32), 0x8f2415, 0, 0.28, 0, Math.PI / 2); pb.mesh(Booth.vinyl(), pk); scene.add(pk);
    const pg = Figures.penguin({ body: 0x22304e, color: 0x2f7f86, band: 'hachimaki' }); pg.root.scale.setScalar(1.7); pg.root.position.set(0, -1.7, -10.9); scene.add(pg.root);
    const led = Stage.screen(1024, 230, (x, w, h, me, op, t) => { x.fillStyle = '#120a06'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 9; x.strokeRect(8, 8, w - 16, h - 16); x.font = `900 40px ${Stage.FONT}`; x.fillStyle = '#e8d9b4'; x.textAlign = 'center'; x.fillText('あなた', 150, 58); x.fillText('ペンギン', 874, 58); Stage.seg(x, me, 122, 84, 58, 112, '#ff6a3a', '#2c130b'); Stage.seg(x, op, 846, 84, 58, 112, '#5fd0d8', '#0f2528'); Stage.seg(x, String(t).padStart(2, ' '), w / 2 - 66, 70, 58, 112, '#ffd46a', '#2c220b'); });
    Stage.plane(9, 2.02, mat.lit(led.tex, 0.9), scene, 0, 4.6, -12.2, -0.5).receiveShadow = false; const mq = Booth.marquee(scene, 'hockey', 5.4, 0, 6.35, -12.7, -0.45);
    const L = []; for (let z = -8.6; z <= 8.6; z += 0.86) L.push([-5.55, 0.74, z], [5.55, 0.74, z]); const rb = Stage.bulbs(scene, L, 0.1);
    const coins = Stage.medalShower(scene, 0.36, 60, 0, 26), paper = Stage.paperShower(scene, 0.3, 100, 0, 8); const wide = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial()); wide.rotation.x = -Math.PI / 2; wide.visible = false; scene.add(wide); A = { floor, wide, coins, paper, look: 'watch', lookT: 0 };
    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        if (dt > 0) {
          if (keys.l || keys.r || keys.u || keys.d) { A1.tx = A1.x + ((keys.r || 0) - (keys.l || 0)) * 2; A1.tz = A1.z + ((keys.d || 0) - (keys.u || 0)) * 2; }
          if (S.on) { S.t -= dt; if (S.t <= 0) finish(); }
          if (S.on && S.wait > 0) { S.wait -= dt; }
          const n = 4, h = dt / n; for (let i = 0; i < n; i++) { drive(A1, A1.tx, A1.tz, 46, h, MR, Z - MR); if (S.on && S.wait <= 0) { ai(h); phys(h); } else drive(B1, Math.sin(t) * 1.4, -6, 6, h, -Z + MR, -MR); }
        }
        S.shake = Math.max(0, S.shake - dt); camera.position.x = Stage.calm ? 0 : Math.sin(t * 50) * S.shake * 0.25; m1.position.set(A1.x, 0, A1.z); m2.position.set(B1.x, 0, B1.z); pk.position.set(puck.x, Math.abs(puck.z) > Z ? -0.3 : 0, puck.z); pk.rotation.y += puck.vx * dt * 0.3;
        A.lookT -= dt; pg.root.position.x += (B1.x * 0.5 - pg.root.position.x) * Math.min(1, dt * 5); pg.pose(A.lookT > 0 ? A.look : 'idle', t, dt); led.set(S.me, S.op, S.on ? Math.max(0, Math.ceil(S.t)) : TIME);
        rb.mode = mq.mode = S.on ? (S.t < 10 ? 'fever' : 'chase') : 'idle'; rb.tick(t); mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.hockey.trace = () => [puck.x, puck.z, puck.vx, puck.vz, A1.x, A1.z, B1.x, B1.z, S.me, S.op];
  Games.hockey.state = S; Games.hockey.demo = (e = 0.5) => { const slow = puck.z > 0 && puck.vz < 5; A1.tx = puck.x + (Math.random() - 0.5) * e; A1.tz = slow ? puck.z + 0.1 : 6.4; };   // 動作の確認用
})();
