'use strict';

/*
 * オーロラルーレット。25のポケット（星1つと、1〜24。色は青・緑・紫が8つずつ）。
 * どのポケットにも同じ確率で入る。配当：数字と星 ×23 / 色と範囲（8つ）×2.8 / 奇数・偶数（12）×1.9。還元率は 90〜92%。
 */
(() => {
  const COLOR = [['青', '#2a63a6'], ['緑', '#2f8a5f'], ['紫', '#7a4fa3']], colorOf = (n) => (n ? (n - 1) % 3 : -1);
  const ORDER = [0, 14, 24, 1, 11, 6, 19, 17, 3, 22, 5, 12, 10, 20, 15, 4, 8, 21, 13, 23, 9, 16, 2, 18, 7], N = 25;
  const KIND = {
    c0: ['青', 2.8, (n) => colorOf(n) === 0], c1: ['緑', 2.8, (n) => colorOf(n) === 1], c2: ['紫', 2.8, (n) => colorOf(n) === 2],
    r0: ['1–8', 2.8, (n) => n >= 1 && n <= 8], r1: ['9–16', 2.8, (n) => n >= 9 && n <= 16], r2: ['17–24', 2.8, (n) => n >= 17],
    odd: ['奇数', 1.9, (n) => n % 2 === 1], even: ['偶数', 1.9, (n) => n > 0 && n % 2 === 0],
  };
  for (let i = 0; i < N; i++) KIND['n' + i] = [i ? String(i) : '★', 23, (n) => n === i];
  let bets = {}, last = {}, A = null;
  const total = () => Object.values(bets).reduce((a, v) => a + v, 0), S = { t: -1, to: 0, hist: [], dur: 6.6 }, sum = (o) => Object.values(o).reduce((a, v) => a + v, 0);
  let ops = [];                                              // 置いた順（1つ戻す、のため）

  const cells = {}, cell = (id, cls = '') => { const e = Booth.btn('rl-c ' + cls, KIND[id][0]), n = Booth.mk('i'); e.append(n); n.hidden = true; e.addEventListener('click', () => put(id)); cells[id] = [e, n]; return e; };
  const grid = Booth.mk('div', 'rl-nums'); grid.append(cell('n0', 'star')); for (let i = 1; i < N; i++) grid.append(cell('n' + i, 'c' + colorOf(i)));
  const side = Booth.mk('div', 'rl-side'); for (const k of ['c0', 'c1', 'c2', 'r0', 'r1', 'r2', 'odd', 'even']) side.append(cell(k, k[0] === 'c' ? k : ''));
  const undo = Booth.btn('seg', '1つ戻す'), wipe = Booth.btn('seg', '全部消す');
  const b = Booth.open('roulette', {
    lead: '数字、色、奇数・偶数に、チップを置いて回す。',
    w: 360, h: 300, bets: [10, 50, 100, 500], high: [1000, 5000, 10000, 50000], onTier: () => { bets = {}; last = {}; ops = []; clearWin(); render(); }, go: '回す', cost: () => total() || sum(last), text: () => (total() ? `回す（${Booth.num(total())}）` : sum(last) ? `前と同じ賭けで回す（${Booth.num(sum(last))}）` : '数字や色を選ぶ'), hello: '枚数を選んで、数字や色を押す。', start, keys: [undo, wipe], panel: [grid, side],
    rules: ['ベットの枚数を選んでから、マスを押すと、その枚数のチップが置かれます。何か所でも置けます。', 'ポケットは25。1〜24と、星（★）です。色は、青・緑・紫が8つずつ。', '配当（置いた枚数に対する倍率）：数字・★ ×23 ／ 色 ×2.8 ／ 1–8・9–16・17–24 ×2.8 ／ 奇数・偶数 ×1.9。', '★に入ると、★に置いたチップだけが当たりです。', 'どのポケットにも同じ確率で入ります。還元率は、置く場所により90〜92%です。'],
    build,
  });
  function render() { for (const [id, [e, n]] of Object.entries(cells)) { n.hidden = !bets[id]; n.textContent = bets[id] ? Booth.num(bets[id]) : ''; e.classList.toggle('on', !!bets[id]); e.disabled = b.busy; } wipe.disabled = undo.disabled = b.busy || !total(); b.refresh(); }
  function put(id) { if (b.busy) return; if (total() + b.bet > Wallet.get()) { b.say('コインが足りません。', 'lose'); return; } bets[id] = (bets[id] || 0) + b.bet; ops.push([id, b.bet]); Sfx.coin(); clearWin(); render(); }
  const clearWin = () => { for (const [e] of Object.values(cells)) e.classList.remove('win'); };
  wipe.addEventListener('click', () => { bets = {}; ops = []; clearWin(); render(); });
  undo.addEventListener('click', () => { const q = ops.pop(); if (!q || b.busy) return; bets[q[0]] -= q[1]; if (bets[q[0]] < 1) delete bets[q[0]]; Sfx.tick(); render(); });
  const settle = (n, put2) => Object.entries(put2).reduce((a, [id, v]) => a + (KIND[id][2](n) ? Math.floor(v * KIND[id][1] + 1e-6) : 0), 0);
  function start() {
    if (b.busy) return;
    if (!total()) bets = { ...last };
    if (!total()) return;
    if (!b.stake(total())) return;
    last = { ...bets }; S.to = Math.floor(Math.random() * N); clearWin();
    b.lock(true, '回転中'); render(); b.say('回った'); A.spin();
  }
  function done() {
    const n = ORDER[S.to], got = b.pay(settle(n, bets)), nm = n ? `${n}　${COLOR[colorOf(n)][0]}` : '★';
    S.hist.unshift(n); S.hist.length = Math.min(9, S.hist.length);
    for (const [id, [e]] of Object.entries(cells)) if (KIND[id][2](n)) e.classList.add('win');
    b.say(got ? `${nm}　${Booth.num(got)}枚` : `${nm}　ハズレ`, got > b.cost ? 'win' : got ? '' : 'lose');
    if (got > b.cost) { A.coins.emit(Math.min(60, 12 + (got / b.cost) * 4), [0, 1, 4.5], { spread: [7, 0.3, 1], up: 10, out: 3, life: 2.4 }); if (got >= b.cost * 8) A.paper.emit(90, [0, 9, 0], { spread: [12, 1, 6], up: 0, out: 1, life: 4 }); }
    bets = {}; ops = []; Thrill.off(); b.lock(false); render();
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 33, w: 360, h: 300, cam: [0, 14.6, 13.4], at: [0, 0.35, -1.5], r: 11, sun: [-6, 17, 5], k: 1.5, room: [-17, -4, 26] });
    const { slab, box, cyl, ball, lathe, lin, mat, TAU, INK } = Stage, P = Stage.bin(), M = Stage.bin();
    const top = Stage.paint(1600, 1100, (x, w, h) => { x.fillStyle = '#152c49'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.09)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } ['#2f7f86', '#4fa58c', '#7a5a92'].forEach((c, i) => { x.strokeStyle = c; x.globalAlpha = 0.5; x.lineWidth = 26; x.beginPath(); for (let p = -20; p < w + 30; p += 20) x.lineTo(p, 70 + i * 34 + Math.sin(p * 0.006 + i) * 30); x.stroke(); }); x.globalAlpha = 1; x.strokeStyle = INK.gold; x.lineWidth = 7; x.strokeRect(26, 26, w - 52, h - 52); });
    P.add(slab(19, 13, 0.9, 1.2, 0.2), 0x5a3218, 0, -0.75, 0, Math.PI / 2); P.add(cyl(3.4, 3.4, 36, 4.6), 0x3b2114, 0, -2.9, 0);
    Stage.plane(18, 12, mat.print(top, { roughness: 0.92 }), scene, 0, -0.28, 0, -Math.PI / 2);
    // 器：動かない外側
    const bowl = Stage.bin().add(lathe([[4.35, 0.0], [4.6, 0.42], [5.3, 0.85], [5.75, 1.15], [6.0, 1.2], [6.15, 1.0], [6.1, 0], [5.9, -0.3]], 96), 0x6b3a1c); bowl.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.22, clearcoat: 0.8, envMapIntensity: 0.8, side: THREE.DoubleSide }), scene);
    M.add(new THREE.TorusGeometry(5.9, 0.07, 10, 90), 0xd9ad58, 0, 1.2, 0, Math.PI / 2); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; M.add(new THREE.OctahedronGeometry(0.2), 0xe6c678, Math.cos(a) * 5.05, 0.78, Math.sin(a) * 5.05, 0, -a, 0, [1.7, 0.6, 0.7]); }
    // 回る皿
    const rot = new THREE.Group(); scene.add(rot);
    const face = Stage.paint(1024, 1024, (x, w) => {
      const c = w / 2; x.fillStyle = '#2b1a10'; x.fillRect(0, 0, w, w); x.translate(c, c);
      ORDER.forEach((n, i) => { const a = (i / N) * TAU, d = TAU / N; x.fillStyle = n ? COLOR[colorOf(n)][1] : '#e8a92b'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, c, a - d / 2, a + d / 2); x.fill(); x.save(); x.rotate(a); x.translate(c * 0.89, 0); x.rotate(Math.PI / 2); x.font = `900 58px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = n ? '#f7f1df' : '#2b1a10'; x.fillText(n || '★', 0, 0); x.restore(); });
      x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.arc(0, 0, c * 0.76, 0, TAU); x.fill(); x.strokeStyle = '#e6c678'; x.lineWidth = 7; for (const r of [0.995, 0.775, 0.53]) { x.beginPath(); x.arc(0, 0, c * r, 0, TAU); x.stroke(); }
    });
    const dg = new THREE.CircleGeometry(4.4, 100), disc = new THREE.Mesh(dg, mat.print(face, { color: Stage.lin(0xb4b4b4), roughness: 0.45, envMapIntensity: 0.3 })); disc.rotation.x = -Math.PI / 2; disc.receiveShadow = true; rot.add(disc);
    const rm = Stage.bin(), rp = Stage.bin();
    for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * TAU; rm.add(box(1.02, 0.28, 0.05), 0xe6c678, Math.cos(a) * 2.88, 0.13, -Math.sin(a) * 2.88, 0, a, 0); }
    rp.add(lathe([[2.33, 0], [2.3, 0.14], [1.5, 0.42], [0.7, 0.75], [0.001, 0.8]], 60), 0x6b3a1c); rm.add(lathe([[0.55, 0.7], [0.5, 0.95], [0.2, 1.1], [0.16, 1.7], [0.3, 1.85], [0.001, 2.05]], 32), 0xd9ad58); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; rm.add(cyl(0.07, 1.1, 10), 0xd9ad58, Math.cos(a) * 0.6, 1.25, Math.sin(a) * 0.6, 0, -a, Math.PI / 2); rm.add(ball(0.17), 0xe6c678, Math.cos(a) * 1.15, 1.25, Math.sin(a) * 1.15); }
    rp.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 0.8, envMapIntensity: 0.8 }), rot); rm.mesh(mat.metal(), rot);
    P.mesh(mat.plastic({ roughness: 0.4 }), scene); M.mesh(mat.metal(), scene);
    const bl = new THREE.Mesh(ball(0.24, 24, 18), new THREE.MeshPhysicalMaterial({ color: lin(0xfbf6e8), roughness: 0.12, clearcoat: 1 })); bl.castShadow = true; scene.add(bl);
    // 出た目の表示
    const brd = Stage.screen(1024, 230, (x, w, h, ...ns) => { x.fillStyle = '#120a06'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 9; x.strokeRect(8, 8, w - 16, h - 16); x.textAlign = 'center'; x.textBaseline = 'middle'; ns.forEach((n, i) => { const r = i ? 42 : 82, px = i ? 210 + i * 94 : 116; if (n === '') { x.strokeStyle = '#4a3420'; x.lineWidth = 6; x.beginPath(); x.arc(px, h / 2, r - 4, 0, TAU); x.stroke(); return; } x.fillStyle = +n ? COLOR[colorOf(+n)][1] : INK.gold; x.beginPath(); x.arc(px, h / 2, r, 0, TAU); x.fill(); x.fillStyle = +n ? '#fff6e0' : INK.brown; x.font = `900 ${i ? 46 : 92}px ${Stage.FONT}`; x.fillText(+n ? n : '★', px, h / 2 + 4); }); });
    Stage.plane(8.2, 1.84, mat.lit(brd.tex, 0.85), scene, 0, 1.9, -6.9, -0.6).receiveShadow = false;
    const mq = Booth.marquee(scene, 'roulette', 6.6, 0, 3.6, -7.7, -0.5);
    const L = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; L.push([Math.cos(a) * 6.45, -0.16, Math.sin(a) * 6.45]); } const rb = Stage.bulbs(scene, L, 0.09);
    const coins = Stage.medalShower(scene, 0.36, 70, -0.2, 26), paper = Stage.paperShower(scene, 0.3, 90, -0.2, 8);
    let ang = 0, sp = 0.5, tick = 0, off = 0, fz = 0;
    A = { coins, paper, spin() { S.t = 0; off = -TAU * 8 - Math.random() * TAU; tick = 0; } };
    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        sp += ((S.t >= 0 && S.t < S.dur - 1 ? 1.5 : 0.35) - sp) * Math.min(1, dt * 1.2); ang += sp * dt; rot.rotation.y = ang;
        const pa = (S.to / N) * TAU + ang; let r = 2.88, y = 0.27, a = pa;
        if (S.t >= 0) {
          S.t += dt;
          const k = Math.min(1, S.t / S.dur), q = Math.pow(1 - k, 2.5); if (k > 0.5 && !Thrill.level) Thrill.on(1); if (k > 0.78) Thrill.on(2); a = pa + off * q;
          const d = Math.max(0, Math.min(1, (k - 0.55) / 0.3)); r = 5.35 - (5.35 - 2.88) * Stage.ease.inOut(d); y = 1.13 - 0.86 * Stage.ease.inOut(d) + Math.abs(Math.sin(d * 13)) * 0.7 * d * (1 - d) * 2;
          const v = Math.abs(off * q); tick += dt * (2 + v * 0.7); if (k < 0.92 && tick > 0.8) { tick = 0; if (d > 0.1) Sfx.clink(0.3, 1.4, 0, true); else Sfx.ball(); }
          if (S.t >= S.dur + 0.35) { S.t = -1; done(); }
        }
        bl.position.set(Math.cos(a) * r, y, -Math.sin(a) * r);
        brd.set(...Array.from({ length: 9 }, (_, i) => (S.hist[i] === undefined ? '' : S.hist[i])));
        rb.mode = mq.mode = S.t >= 0 ? 'chase' : 'idle'; rb.tick(t); mq.tick(t); coins.tick(dt); paper.tick(dt);
        // 玉が落ちるころ、カメラが玉へ寄る
        fz += ((S.t > S.dur * 0.5 && !Stage.calm ? 1 : 0) - fz) * Math.min(1, dt * (S.t >= 0 ? 1.1 : 2.2));
        const f = Stage.ease.inOut(Math.max(0, Math.min(1, fz))), mix = (u, w) => u + (w - u) * f;
        camera.position.set(mix(Math.sin(t * 0.2) * 0.4, bl.position.x * 0.35), mix(14.6, 10.2), mix(13.4, 9 + bl.position.z * 0.35)); camera.lookAt(mix(0, bl.position.x * 0.5), 0.35, mix(-1.5, bl.position.z * 0.55));
      },
    };
  }
  render();
  Games.roulette.sim = (id, n = 400000) => { let w = 0; for (let i = 0; i < n; i++) w += settle(ORDER[Math.floor(Math.random() * N)], { [id]: 10 }); return w / n / 10; };
  Games.roulette.put = put;
})();
