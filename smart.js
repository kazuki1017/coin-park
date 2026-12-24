'use strict';

/*
 * スマートボール。7つの玉をはじいて、3×3の穴に入れる。タテ・ヨコ・ナナメにそろった列の数で、配当が決まる（PAY）。
 * 玉の動きは、板の上の2D（x −5〜5、y 0〜14。下が手前）の計算。釘と壁で、はね返る。ばねの強さと、わずかなばらつきで、行き先が変わる。
 * 還元率は Games.smart.sim()（強さをでたらめにして、画面なしで遊ぶ）で確かめる。
 */
(() => {
  const BALLS = 7, R = 0.3, G = 7.5, HX = [-3.05, -0.45, 2.15], HY = [6.3, 8.7, 11.1], HOLES = HY.flatMap((y) => HX.map((x) => [x, y]));
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]], PAY = [0, 0.5, 1, 2.5, 4, 15];
  // 釘：穴の上の「ハ」の字と、すき間の列
  const PINS = [];
  for (const [x, y] of HOLES) PINS.push([x - 0.62, y - 0.32], [x + 0.62, y - 0.32], [x - 0.5, y + 0.42], [x + 0.5, y + 0.42]);
  for (const x of [-3.95, -2.6, -1.3, 0.4, 1.7, 3.1]) PINS.push([x, 3.3 + Math.abs(x + 0.4) * 0.14]);
  for (const x of [-3.4, -1.9, -0.45, 1.0, 2.5]) PINS.push([x, 4.7]);
  for (const y of [7.5, 9.9]) for (const x of [-3.95, -1.75, 0.85, 3.25]) PINS.push([x, y]);
  const SEG = [[4.15, 4.5, 4.15, 14.4]], GATE = [4.15, 4.5, 5, 3.4], BUMP = [-5, 4.85, -4.1, 5.25];                  // BUMP: 左のゴム。強い玉を、右へはね返す

  function step(q, dt, full, on) {
    q.vy += G * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    const bounce = (nx, ny, e) => { const v = q.vx * nx + q.vy * ny; if (v < 0) { q.vx -= (1 + e) * v * nx; q.vy -= (1 + e) * v * ny; if (on && v < -1.2) on(-v); } };
    if (q.y < 5) { const d = Math.hypot(q.x, q.y - 5), m = 5 - R; if (d > m) { const nx = -q.x / d, ny = -(q.y - 5) / d; q.x = -nx * m; q.y = 5 - ny * m; bounce(nx, ny, 0.12); } }
    else { if (q.x < -5 + R) { q.x = -5 + R; bounce(1, 0, 0.4); } if (q.x > 5 - R) { q.x = 5 - R; bounce(-1, 0, 0.2); } }
    if (!q.out && q.x < 4.15 - R && q.y < 5) q.out = true;
    for (const s of q.out ? [...SEG, GATE, BUMP] : SEG) {
      const dx = s[2] - s[0], dy = s[3] - s[1], k = Math.max(0, Math.min(1, ((q.x - s[0]) * dx + (q.y - s[1]) * dy) / (dx * dx + dy * dy))), ex = q.x - s[0] - dx * k, ey = q.y - s[1] - dy * k, d = Math.hypot(ex, ey) || 1e-6;
      if (d < R + 0.05) { q.x += (ex / d) * (R + 0.05 - d); q.y += (ey / d) * (R + 0.05 - d); bounce(ex / d, ey / d, s === BUMP ? 0.75 : 0.35); }
    }
    for (const [px, py] of PINS) { const ex = q.x - px, ey = q.y - py; if (Math.abs(ex) > 0.5 || Math.abs(ey) > 0.5) continue; const d = Math.hypot(ex, ey) || 1e-6; if (d < R + 0.1) { q.x += (ex / d) * (R + 0.1 - d); q.y += (ey / d) * (R + 0.1 - d); bounce(ex / d, ey / d, 0.5); } }
    const sp = Math.hypot(q.vx, q.vy); q.age += dt; q.still = sp < 0.3 ? q.still + dt : 0; if (q.still > 0.25) { q.vx += (Math.random() - 0.5) * 3; q.vy -= 1; q.still = 0; }
    if (q.age > 14) return q.out ? -2 : -3;                                          // 止まってしまった玉は、片づける
    if (q.out) for (let i = 0; i < 9; i++) if (!full[i] && Math.hypot(q.x - HOLES[i][0], q.y - HOLES[i][1]) < 0.36 && sp < 7.5) return i;
    if (q.y > 14.2) return q.out ? -2 : q.y > 13.2 && q.vy >= 0 ? -3 : -1;                 // −2: 手前に落ちた / −3: 勢いが足りず、レーンに戻った
    return -1;
  }
  const fire = (p) => ({ x: 4.6, y: 13.2, vx: 0, vy: -(12.6 + p * 6.4) * (0.985 + Math.random() * 0.03), out: false, still: 0, age: 0 });
  const lines = (f) => LINES.filter((l) => l.every((i) => f[i])).length;

  const S = { on: false, man: false, last: -1, left: 0, full: new Array(9).fill(false), q: null, p: 0, hold: false, pt: 0, acc: 0 };
  let A = null;
  const pull = Booth.btn('primary bt-hold', '押して引く・はなして打つ'), gauge = Booth.mk('div', 'fs-gauge sm'), bar = Booth.mk('i', 'fs-bar'), pin = Booth.mk('i', 'fs-pin'); gauge.append(bar, pin); gauge.hidden = true;
  const pow = Booth.mk('div', 'sm-pow'); pow.append(gauge);
  const b = Booth.open('smart', {
    lead: 'ばねを引いて、玉をはじく。9つの穴に入れて、1列そろえる。',
    w: 360, h: 420, bets: [10, 50, 100, 500], go: '玉を出す', hello: 'ベットを決めて、玉を出す。', start, swap: pull, panel: [pow], release,
    rules: ['玉は7つ。「引く」を押している間、ばねが引かれ、はなすと玉が飛びます（スペースキーでも）。台の絵を下へなぞると、引いた長さで強さを決められます。白い印は、前に打った強さです。強さで、落ちる場所が変わります。', '同じ穴に、玉は1つだけ。うまった穴の上は、玉が通りすぎます。', `タテ・ヨコ・ナナメの8本のうち、そろった列の数で配当が決まります：${PAY.slice(1, 6).map((k, i) => `${i + 1}列 ×${k}`).join(' ／ ')}（玉7つでは、5列が最高）。`, '勢いが足りずに戻ってきた玉は、打ち直しです。', '還元率は、強さをでたらめにして打つと約78%。落ちやすい場所をねらって打つと、上がります。'],
    build, space: false,
  });
  b.box.style.cursor = 'grab';
  const btns = () => { gauge.hidden = !S.on; pin.hidden = S.last < 0; pin.style.left = `${S.last * 100}%`; pull.disabled = !S.on || !!S.q || S.left < 1; };
  btns();
  function start() { if (b.busy || !b.stake()) return; Object.assign(S, { on: true, left: BALLS, full: new Array(9).fill(false), q: null, p: 0 }); b.lock(true, '玉をはじく'); btns(); b.say(`のこり ${BALLS}`); Sfx.lever(); }
  function press() { if (!S.on || S.q || S.left < 1 || S.hold) return; S.hold = true; S.man = false; S.pt = 0; }
  function release() { if (!S.hold) return; S.hold = false; if (S.man && S.p < 0.03) return; S.last = S.p; S.left--; S.q = fire(S.p); S.acc = 0; Sfx.lever(); Sfx.thud(0.3 + S.p * 0.5, 1.3); btns(); }
  b.hold(pull, press, release); b.key('Space', () => { if (S.on) press(); else if (!b.go.disabled) start(); }, release);
  // 台を下へなぞって、引く
  let y0 = 0;
  b.box.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; press(); if (!S.hold) return; S.man = true; S.p = 0; y0 = e.clientY; try { b.box.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ } });
  b.box.addEventListener('pointermove', (e) => { if (S.hold && S.man) S.p = Math.max(0, Math.min(1, (e.clientY - y0) / Math.max(120, (Stage.F ? Stage.F.h : b.box.clientHeight) * 0.32))); });
  for (const n of ['pointerup', 'pointercancel']) b.box.addEventListener(n, () => { if (S.man) release(); });
  // あと1つでそろう列があるか
  const near = () => LINES.some((l) => l.filter((i) => S.full[i]).length === 2);
  function landed(i) {
    Thrill.off();
    S.q = null;
    if (i === -3) { S.left++; b.say(`勢いが足りない　のこり ${S.left}`); } else if (i >= 0) { const o = lines(S.full); S.full[i] = true; const n = lines(S.full); Sfx.lamp(); Sfx.thud(0.6, 0.8); if (n > o) { Sfx.line(); } b.say(n > o ? `${n}列　のこり ${S.left}` : `のこり ${S.left}`, n > o ? 'win' : ''); } else { Sfx.clunk(0.4); b.say(`のこり ${S.left}`); }
    if (!S.left) finish(); btns();
  }
  function finish() {
    S.on = false; const n = lines(S.full), got = b.pay(b.cost * PAY[n]); b.lock(false);
    b.say(n ? `${n}列　×${PAY[n]}　${Booth.num(got)}枚` : 'そろわず', got > b.cost ? 'win' : n ? '' : 'lose');
    if (n) A.coins.emit(Math.min(56, 8 + PAY[n] * 5), [0, 2, 6.4], { spread: [5, 0.2, 0.8], up: 9, out: 3, life: 2.4 }); if (n > 2) A.paper.emit(80, [0, 9, 0], { spread: [10, 1, 9], up: 0, out: 1, life: 4 });
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 32, w: 360, h: 420, cam: [0, 22.4, 17], at: [0, 0.1, -0.7], r: 13, sun: [-7, 18, 4], k: 1.35, room: [-15, -8, 30] });
    const { slab, box, cyl, ball, lin, mat, TAU, INK } = Stage, g = new THREE.Group(), P = Stage.bin(), M = Stage.bin(), rnd = Stage.seeded(17); g.rotation.x = 0.1; scene.add(g);
    const Z = (y) => y - 7;
    const face = Stage.paint(1000, 1400, (x, w, h) => {
      Stage.wood(x, w, h, 33, '#8a5a2e'); x.fillStyle = 'rgba(240,215,160,.36)'; x.fillRect(0, 0, w, h);
      x.save(); x.globalAlpha = 0.85; for (let i = 0; i < 18; i++) { if (i % 2) continue; const p = Math.PI + (i / 18) * Math.PI, q = Math.PI + ((i + 1) / 18) * Math.PI; x.fillStyle = '#cf3f22'; x.beginPath(); x.moveTo(500, 500); x.arc(500, 500, 500, p, q); x.fill(); } x.restore();
      x.fillStyle = '#efe0bd'; x.beginPath(); x.arc(500, 500, 330, Math.PI, 0); x.fill(); x.fillStyle = INK.gold; x.beginPath(); x.arc(500, 500, 292, Math.PI, 0); x.fill(); x.save(); x.translate(500, 372); Slot3D.sym(x, 'peng', 220); x.restore();
      x.fillStyle = '#1f5c58'; x.fillRect(26, 520, 760, 764); x.strokeStyle = '#efe0bd'; x.lineWidth = 8; x.strokeRect(42, 536, 728, 732);
      x.strokeStyle = 'rgba(239,224,189,.4)'; x.lineWidth = 14; for (const l of LINES) { const [a, z] = [HOLES[l[0]], HOLES[l[2]]]; x.beginPath(); x.moveTo(500 + a[0] * 100, a[1] * 100); x.lineTo(500 + z[0] * 100, z[1] * 100); x.stroke(); }
      HOLES.forEach(([hx, hy], i) => { const px = 500 + hx * 100, py = hy * 100; for (const [r, c] of [[88, '#2b1a10'], [82, ['#cf3f22', '#e8a92b', '#efe0bd'][i % 3]], [56, '#2b1a10'], [44, '#0c0806']]) { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); } });
      Stage.letters(x, 'スマートボール', 405, 1345, 62, INK.cream, INK.brown, INK.red); x.fillStyle = 'rgba(43,26,16,.35)'; x.fillRect(916, 420, 84, 980);
    });
    Stage.plane(10, 14, mat.print(face, { roughness: 0.45, envMapIntensity: 0.6 }), g, 0, 0, 0, -Math.PI / 2);
    P.add(slab(11.6, 15.6, 1.6, 0.6, 0.2), 0x5a3218, 0, -0.95, 0, Math.PI / 2);
    for (const s of [-1, 1]) P.add(slab(0.7, 15.6, 1.1, 0.25, 0.12), 0xb83018, s * 5.4, 0.2, 0, Math.PI / 2); P.add(slab(11.4, 0.7, 1.1, 0.25, 0.12), 0xb83018, 0, 0.2, 7.4, Math.PI / 2); P.add(slab(11.4, 0.6, 1.1, 0.25, 0.12), 0xb83018, 0, 0.2, -7.4, Math.PI / 2);
    // 上の丸いレールと、発射レーン
    const arch = Array.from({ length: 33 }, (_, i) => { const a = Math.PI + (i / 32) * Math.PI; return [Math.cos(a) * 5.04, 0.3, Z(5 + Math.sin(a) * 5.04)]; }); M.add(Stage.tube(arch, 0.09, 80, 8), 0xe6c678); for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(s * 5.06, 0); sh.lineTo(s * 5.06, 5.06); sh.lineTo(0, 5.06); for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 - (i / 20) * (Math.PI / 2); sh.lineTo(s * Math.cos(a) * 5.06, Math.sin(a) * 5.06); } P.add(new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }), 0x8f2415, 0, 0, Z(5), -Math.PI / 2); }
    P.add(slab(0.12, 9.9, 0.5, 0.05, 0.02), 0xc79a45, 4.15, 0.25, Z(9.45), Math.PI / 2); M.add(cyl(0.05, 1.35, 8), 0xe6c678, 4.57, 0.3, Z(3.95), Math.PI / 2, 0, 0.66);
    P.add(slab(1.0, 0.5, 0.2, 0.08, 0.03), 0xe8a92b, -4.55, 0.27, Z(5.05), 0, -0.418, 0);
    const pm = new THREE.InstancedMesh(cyl(0.085, 0.62, 10, 0.1), new THREE.MeshStandardMaterial({ color: lin(0xe9cd84), metalness: 0.9, roughness: 0.25 }), PINS.length), d = new THREE.Object3D(); PINS.forEach(([x, y], i) => { d.position.set(x, 0.3, Z(y)); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); }); pm.castShadow = true; g.add(pm);
    for (const [x, y] of HOLES) M.add(new THREE.TorusGeometry(0.44, 0.05, 8, 32), 0xe6c678, x, 0.03, Z(y), Math.PI / 2);
    P.mesh(mat.plastic(), g); M.mesh(mat.metal(), g);
    const gl = new THREE.Mesh(box(10.1, 0.04, 14), mat.glass({ opacity: 0.05 })); gl.position.y = 0.78; g.add(gl);
    // 玉と、ばね
    const cols = [0x2f6fa8, 0xc8432a, 0x3f8a5c, 0xd9a02c, 0x7a5a92], bm = (i) => new THREE.MeshPhysicalMaterial({ color: lin(cols[i % 5]), roughness: 0.08, clearcoat: 1, envMapIntensity: 1.3, emissive: lin(cols[i % 5]), emissiveIntensity: 0.15 });
    const mk = (i) => { const m = new THREE.Mesh(ball(R, 24, 18), bm(i)); m.castShadow = true; m.visible = false; g.add(m); return m; };
    const live = mk(0), inh = HOLES.map((_, i) => mk(i)), wait = Array.from({ length: BALLS }, (_, i) => mk(i));
    const kb = Stage.bin(), knob = new THREE.Group(); kb.add(cyl(0.13, 2.2, 14), 0xd8d3c8, 0, 0.3, 0.9, Math.PI / 2); kb.add(ball(0.42), 0xb83018, 0, 0.3, 2.1); kb.add(cyl(0.26, 0.2, 18), 0xe6c678, 0, 0.3, -0.2, Math.PI / 2); kb.mesh(mat.metal({ metalness: 0.5 }), knob); knob.position.x = 4.6; g.add(knob);
    const coil = new THREE.Mesh(Stage.tube(Array.from({ length: 60 }, (_, i) => [Math.cos(i * 0.75) * 0.22, 0.3 + Math.sin(i * 0.75) * 0.22, (i / 59) * 1]), 0.035, 200, 6), new THREE.MeshStandardMaterial({ color: lin(0xe9e4d8), metalness: 0.9, roughness: 0.3 })); coil.position.x = 4.6; g.add(coil);
    // そろった列の光
    const beams = LINES.map((l) => { const a = HOLES[l[0]], z = HOLES[l[2]], L = Math.hypot(z[0] - a[0], z[1] - a[1]) + 1.2, m = new THREE.Mesh(box(L, 0.03, 0.2), new THREE.MeshBasicMaterial({ color: lin(0xffd46a).multiplyScalar(1.6), transparent: true, opacity: 0.8, toneMapped: false })); m.position.set((a[0] + z[0]) / 2, 0.06, Z((a[1] + z[1]) / 2)); m.rotation.y = -Math.atan2(z[1] - a[1], z[0] - a[0]); m.visible = false; g.add(m); return m; });
    const mq = Booth.marquee(scene, 'smart', 8.6, 0, 3.2, -9.6, -0.75);
    const coins = Stage.medalShower(scene, 0.34, 60, 0.4, 26), paper = Stage.paperShower(scene, 0.3, 80, 0.4, 8); A = { coins, paper };
    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        if (S.q && S.q.out && !Thrill.level && near()) Thrill.on(1);
        bar.style.width = `${(S.hold ? S.p : 0) * 100}%`;
        if (S.hold && !S.man) { S.pt += dt; const k = (S.pt / 1.25) % 2; S.p = k < 1 ? k : 2 - k; }
        if (S.q) { S.acc += dt; let hit = 0; while (S.acc > 1 / 240 && S.q) { S.acc -= 1 / 240; const r = step(S.q, 1 / 240, S.full, (v) => { hit = Math.max(hit, v); }); if (r !== -1) landed(r); } if (hit) Sfx.clink(Math.min(0.5, hit * 0.06), 1.5, 0, true); }
        live.visible = !!S.q; if (S.q) { live.position.set(S.q.x, R, Z(S.q.y)); live.rotation.x += S.q.vy * dt * 2; live.material.color.copy(inh[S.left % 5].material.color); }
        inh.forEach((m, i) => { m.visible = S.full[i]; m.position.set(HOLES[i][0], 0.08, Z(HOLES[i][1])); });
        wait.forEach((m, i) => { const n = i < S.left && !(S.q && false); m.visible = S.on && n; if (i === 0 && !S.q) m.position.set(4.6, R, Z(13.2) + (S.hold ? S.p * 0.5 : 0)); else m.position.set(-4.6 + (i - (S.q ? 0 : 1)) * 0.68, R, 6.68); });
        const pz = S.hold ? S.p : 0; knob.position.z = Z(13.75) + pz * 0.75; coil.position.z = Z(13.75); coil.scale.z = 0.5 + pz * 0.75;
        LINES.forEach((l, i) => { beams[i].visible = l.every((q) => S.full[q]); beams[i].material.opacity = 0.6 + Math.sin(t * 6) * 0.25; });
        b.show(S.on ? `玉 ${S.left}` : '', S.on && S.hold ? `強さ ${Math.round(S.p * 100)}` : '');
        mq.mode = S.on ? 'chase' : 'idle'; mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.smart.sim = (n = 3000, aim = Math.random) => {
    const hist = new Array(9).fill(0); let w = 0, fell = 0, back = 0;
    for (let i = 0; i < n; i++) { const f = new Array(9).fill(false); for (let k = 0; k < BALLS; k++) { const q = fire(aim(f)); let r = -1, c = 0; while (r === -1 && c++ < 240 * 40) r = step(q, 1 / 240, f); if (r === -3) { k--; back++; } else if (r >= 0) f[r] = true; else fell++; } const l = lines(f); hist[l]++; w += PAY[l]; }
    return { rate: w / n, hist: hist.map((h) => h / n), fell: fell / n, back: back / n };
  };
  Games.smart.probe = (p, n = 60) => { const c = {}; for (let i = 0; i < n; i++) { const q = fire(p), f = new Array(9).fill(false); let r = -1, k = 0; while (r === -1 && k++ < 9600) r = step(q, 1 / 240, f); c[r] = (c[r] || 0) + 1; } return c; };   // 強さ p での、行き先の数
  Games.smart.state = S; Games.smart.press = press; Games.smart.release = release;
})();
