'use strict';

/*
 * メダルはじき（縁日）。昔の駄菓子屋の「新幹線ゲーム」。
 * レバーを引いて（長押し）はなすと、引いた分だけメダルが坂を上がる。金の駅に落とすと、つぎの坂へ。
 * 5段で1枚の盤。抜けると、もっとせまい盤になる。穴に落とすとメダルを1枚なくし、3枚で終わり。
 */
const Hajiki = (() => {
  const ROWS = 5, FILL = (n) => Math.max(0.72, 1.05 - n * 0.012);        // いっぱいまで引くのにかかる秒
  const half = (n) => Math.max(0.03, 0.082 - n * 0.0026);              // 駅の幅の半分（坂の長さを1とする）
  function board(n0, rnd = Math.random) { const g = []; for (let i = 0; i < ROWS; i++) { let v; do v = 0.24 + rnd() * 0.66; while (i && Math.abs(v - g[i - 1].g) < 0.12); g.push({ g: v, w: half(n0 + i) }); } return g; }
  // s: 止まった所（0〜1）。2: まんなか / 1: 駅に入った / 0: 穴
  const judge = (r, s) => { const e = Math.abs(s - r.g); return e <= r.w * 0.34 ? 2 : e <= r.w ? 1 : 0; };
  function sim(sd, rnd = Math.random) { const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.283); let n = 0, life = 3, pt = 0, B = board(0, rnd); while (life && n < 400) { const r = B[n % ROWS], k = judge(r, r.g + (g() * sd) / FILL(n)); if (k) { pt += k > 1 ? 20 : 10; n++; if (n % ROWS === 0) B = board(n, rnd); } else life--; } return pt; }
  return { ROWS, FILL, half, board, judge, sim };
})();

(() => {
  const HOLES = 9; let V = null, R = null, pull = 0, held = false, roll = null;
  const lever = Booth.btn('primary bt-hold', '引く');
  const a = Arcade.open('hajiki', {
    lead: 'レバーを引いて、はなす。金の駅にメダルを落とす。', w: 400, h: 310, go: 'はじく', swap: lever, space: false, unit: '点', at: [0, 5, 1],
    table: [[20, 0.2], [50, 0.5], [90, 1], [140, 1.6], [200, 2.5], [280, 4], [380, 8]], house: [310, 220, 150, 90, 40],
    rules: ['「引く」か盤を長押しすると、レバーが下がります。はなすと、引いた分だけメダルが坂を上がります（スペースキーでも）。', '金色の駅に落ちると10点、まんなかなら20点。つぎの坂へ進みます。', '黒い穴に落ちると、メダルを1枚なくします。3枚なくすと終わりです。', '5段ぜんぶ抜けると、つぎの盤。駅がだんだんせまくなります。'],
    begin() { reset(); }, ready() { reset(); }, release() { held = false; pull = 0; }, build,
  }), b = a.b;
  function reset() { R = { n: 0, life: 3, pt: 0, B: Hajiki.board(0) }; pull = 0; held = false; roll = null; if (V) V.fresh(); }
  const down = () => { if (a.live() && !roll && !held) { held = true; pull = 0; Sfx.clunk(0.2); } };
  function up() {
    if (!held) return; held = false; if (!a.live() || roll) { pull = 0; return; } const s = Math.min(1.03, pull); if (s < 0.07) { pull = 0; b.say('もうすこし引いて'); return; }
    const i = R.n % Hajiki.ROWS, k = Hajiki.judge(R.B[i], s); roll = { i, s, k, t: 0, T: 0.42 + s * 0.42, ph: 0 }; pull = 0; Sfx.clink(0.8, 0.9); Sfx.flip(false); Haptics.buzz(16); if (k === 0 && Math.abs(s - R.B[i].g) < R.B[i].w * 1.8) roll.close = true;
  }
  function land() {
    const r = roll, x = V.x(r.i, r.s), y = V.y(r.i, r.s);
    if (r.k) { R.pt += r.k > 1 ? 20 : 10; R.n++; Sfx.ka(0.9); Sfx.clink(0.6, 1.3); Haptics.buzz(r.k > 1 ? 28 : 14); if (r.k > 1) { b.pop('まんなか', x, y + 0.7, 1, 'big'); Sfx.lamp(0.8); } a.set(R.pt); r.ph = 2; r.t = 0; r.T = 0.75; if (R.n % Hajiki.ROWS === 0) { r.clear = true; b.say('抜けた！　つぎの盤', 'win'); Sfx.gold(); V.cheer(); } }
    else { R.life--; V.lives(R.life); Sfx.wood(0.7, 0.45); Haptics.buzz([40, 30, 70]); b.pop(r.close ? 'おしい' : 'あな', x, y + 0.6, 1, 'bad'); r.ph = 3; r.t = 0; r.T = 0.6; if (R.life < 1) a.finish('メダルがなくなった', 'lose', 1.0); else b.say(`あと${R.life}枚`, 'lose'); }
  }
  b.hold(lever, down, up); b.box.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) down(); }); for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, up); a.keys('Space', down, up);

  function build() {
    const { box, cyl } = Stage, { mat, wash, brush, cut, tooth, kanban, seeded } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 4.5, 15.6], at: [0, 3.5, 0], warm: 0.8 });
    // 駄菓子屋の棚
    Matsuri.back(scene, 34, 17, 5.4, -4.2, (x, w, h, q) => {
      wash(x, 0, 0, w, h, ['#7d5a3c', '#876344', '#735235'], q, 50); for (let j = 0; j < 4; j++) { const y = h * (0.2 + j * 0.21); for (let i = 0; i < 30; i++) { const X = (i + 0.2 + q() * 0.3) * (w / 30), H = h * (0.07 + q() * 0.07), W = w * 0.022, c = ['#c4492c', '#e0a93a', '#3f7f7a', '#d88a92', '#e6dcc6', '#6a8f4e', '#35608c'][Math.floor(q() * 7)]; if ((i + j) % 4 === 0) { x.fillStyle = 'rgba(226,236,228,.55)'; x.beginPath(); x.roundRect(X - W * 0.2, y - H, W * 1.4, H, 12); x.fill(); for (let k = 0; k < 14; k++) { x.fillStyle = [c, '#e6dcc6', '#e0a93a'][k % 3]; x.beginPath(); x.arc(X + q() * W, y - 8 - q() * H * 0.7, 8, 0, 7); x.fill(); } cut(x, [[X, y - H - 14], [X + W, y - H - 14], [X + W, y - H], [X, y - H]], '#a83a26', q, 2); } else { cut(x, [[X, y - H], [X + W, y - H], [X + W, y], [X, y]], c, q, 3); cut(x, [[X + 3, y - H * 0.7], [X + W - 3, y - H * 0.7], [X + W - 3, y - H * 0.36], [X + 3, y - H * 0.36]], '#f0e6cc', q, 2); } } brush(x, 0, y + 9, w, y + 9, 24, '#5b3c26', q, 0); }
      [['くじ', 0.05], ['10円', 0.17], ['ラムネ', 0.8], ['あたり', 0.93]].forEach(([s, u], i) => { const X = w * u, Y = h * (0.24 + (i % 2) * 0.2); x.save(); x.translate(X, Y); x.rotate((i - 1.5) * 0.05); cut(x, [[-96, -48], [96, -48], [96, 48], [-96, 48]], ['#f0ead8', '#e6c25a'][i % 2], q, 4); kanban(x, s, 0, 4, 60, '#a83a26', '#f0ead8', q); x.restore(); });
    });
    const W = Stage.bin(); W.add(box(26, 0.4, 5), 0x9a7048, 0, -0.55, 1); W.add(box(9.0, 8.3, 0.5), 0x7a4a2c, 0, 3.75, -0.15); for (const s of [-1, 1]) W.add(box(0.36, 8.5, 1.0), 0x5b3420, s * 4.55, 3.75, 0.1); for (const y of [-0.42, 7.95]) W.add(box(9.4, 0.36, 1.0), 0x5b3420, 0, y, 0.1); W.mesh(mat('wood'), scene);
    const L = 6.3, X0 = 3.35, Y = (i) => 6.55 - i * 1.36, dir = (i) => (i % 2 ? -1 : 1), px = (i, s) => dir(i) * (X0 - s * L) , py = (i, s) => Y(i) + s * 0.34;      // 坂は、レバーの側が低い
    // 盤の絵。坂・穴・駅
    const cv = document.createElement('canvas'); cv.width = 1160; cv.height = 1080; const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4; const PW = 8.7, PH = 8.1, U = (x) => ((x + PW / 2) / PW) * cv.width, T = (y) => cv.height - ((y - 3.75 + PH / 2) / PH) * cv.height;
    const NAMES = ['しおのえき', 'かもめ', 'ひもの町', 'とうだい', '流氷口', 'ゆきみ', 'にしん', 'おんせん', 'みさき', 'うみどり', 'すなはま', 'くじら岬'];
    function draw() {
      const x = cv.getContext('2d'), w = cv.width, h = cv.height, q = seeded(R.n + 5), bg = [['#d6dfc4', '#dee6ce', '#cbd5b8'], ['#e6d5ad', '#ecdcb8', '#dccaa0'], ['#c5d8dc', '#cfe0e2', '#b9ced4']][Math.floor(R.n / Hajiki.ROWS) % 3]; wash(x, 0, 0, w, h, bg, q, 60);
      cut(x, [[0, h * 0.2], [w * 0.2, h * 0.07], [w * 0.36, h * 0.17], [w * 0.6, h * 0.04], [w * 0.84, h * 0.16], [w, h * 0.09], [w, h * 0.32], [0, h * 0.32]], '#8fae9c', q, 9); for (let i = 0; i < 12; i++) brush(x, q() * w, h * (0.4 + q() * 0.58), q() * w, h * (0.4 + q() * 0.58), 20, 'rgba(255,255,250,.35)', q, 0.7);
      for (let i = 0; i < Hajiki.ROWS; i++) {
        const r = R.B[i], P = (s) => [U(px(i, s)), T(py(i, s))], [ax, ay] = P(-0.06), [bx, by] = P(1.09); brush(x, ax, ay + 40, bx, by + 40, 21, i < R.n % Hajiki.ROWS ? '#4f7f52' : '#8f2415', q, 0); brush(x, ax, ay + 29, bx, by + 29, 5, '#f0e6cc', q, 0);
        for (let k = 0; k < HOLES; k++) { const s = 0.13 + k * 0.108; if (Math.abs(s - r.g) < r.w + 0.055) continue; const [hx, hy] = P(s); x.fillStyle = '#2b201b'; x.beginPath(); x.ellipse(hx, hy + 22, 27, 18, 0, 0, 7); x.fill(); x.strokeStyle = '#a08a66'; x.lineWidth = 4; x.stroke(); }
        const [gx, gy] = P(r.g), hw = (r.w * L / PW) * w; cut(x, [[gx - hw, gy + 2], [gx + hw, gy + 2], [gx + hw, gy + 44], [gx - hw, gy + 44]], '#e6ac34', q, 1.5); x.fillStyle = '#a83a26'; x.fillRect(gx - hw * 0.34, gy + 2, hw * 0.68, 42); const nm = NAMES[(R.n - (R.n % Hajiki.ROWS) + i) % NAMES.length], nw = nm.length * 21 + 18; x.fillStyle = '#f6f0de'; x.fillRect(gx - nw / 2, gy - 66, nw, 32); x.fillStyle = '#35608c'; x.fillRect(gx - nw / 2, gy - 38, nw, 6); x.fillStyle = '#3b2a22'; x.font = `21px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(nm, gx, gy - 52);
      }
      tooth(x, w, h, q); tex.needsUpdate = true;
    }
    const face = Stage.plane(PW, PH, new THREE.MeshStandardMaterial({ map: tex, roughness: 1, envMapIntensity: 0.3 }), scene, 0, 3.75, 0.12); const pins = Stage.bin(); for (let i = 0; i < Hajiki.ROWS; i++) for (const s of [0, 1.08]) pins.add(cyl(0.05, 0.34, 10), 0xb98a3c, px(i, s), py(i, s) - 0.32, 0.26, Math.PI / 2); pins.mesh(mat('tin'), scene); face.receiveShadow = true;
    // レバー：各段の、低いほうの端
    const lev = Array.from({ length: Hajiki.ROWS }, (_, i) => { const g = new THREE.Group(); Stage.bin().add(box(0.13, 0.62, 0.13), 0xc79a45, 0, 0.1, 0).add(Stage.ball(0.17, 16, 12), 0xc4391f, 0, -0.26, 0.05).mesh(mat('tin'), g); g.position.set(px(i, -0.075), py(i, 0) + 0.02, 0.42); scene.add(g); return g; });
    const coin = new THREE.Mesh(Stage.medalGeo(0.25, 0.09, 26), Stage.medalMat(1)); coin.castShadow = true; scene.add(coin); const spare = [0, 1, 2].map((i) => { const m = new THREE.Mesh(coin.geometry, coin.material); m.position.set(-3.9 + i * 0.62, -0.02, 1.9); m.rotation.x = 0.5; scene.add(m); return m; }), coins = Stage.medalShower(scene, 0.2, 60, -0.3, 22);
    V = { x: px, y: py, fresh() { draw(); V.lives(3); }, lives(n) { spare.forEach((m, i) => { m.visible = i < n; }); }, cheer() { coins.emit(24, [0, 8, 1], { spread: [6, 0.3, 0.4], up: 3, out: 2, life: 1.8 }); }, draw }; V.fresh();
    return {
      scene, camera, exposure: 1.02,
      update(dt0, t) {
        const dt = a.step(dt0); if (held && dt) pull = Math.min(1.03, pull + dt / Hajiki.FILL(R.n)); const cur = R.n % Hajiki.ROWS;
        if (roll) {
          const r = roll; r.t += dt0; const k = Math.min(1, r.t / r.T);
          if (!r.ph) { const s = r.s * (1 - Math.pow(1 - k, 2.1)); coin.position.set(px(r.i, s), py(r.i, s) + 0.02, 0.36); coin.rotation.set(Math.PI / 2, -dir(r.i) * s * -24, 0); if (k >= 1) { r.ph = 1; r.t = 0; r.T = r.close || r.k ? 0.26 : 0.14; } }
          else if (r.ph === 1) { coin.position.x = px(r.i, r.s) + Math.sin(r.t * 40) * 0.035; if (k >= 1) land(); }      // 落ちる前に、ふちでゆれる
          else if (r.ph === 2) { const j = r.i + 1; if (r.clear) { coin.position.y -= dt0 * 7; } else if (k < 0.34) coin.position.y = py(r.i, r.s) - (k / 0.34) ** 2 * (py(r.i, r.s) - py(j, 1 - r.s + 0.0)); else { const u = (k - 0.34) / 0.66, x0 = px(r.i, r.s), s0 = Stage.clamp01((X0 - dir(j) * x0) / L), s = s0 * (1 - u * u); coin.position.set(px(j, s), py(j, s) + 0.02, 0.36); coin.rotation.y += dir(j) * dt0 * 14; } if (k >= 1) { if (r.clear) R.B = Hajiki.board(R.n); draw(); if (!r.clear) Sfx.clink(0.35, 1.1); roll = null; } }
          else { coin.position.z = 0.36 - k * 0.7; coin.scale.setScalar(1 - k * 0.8); if (k >= 1) { coin.scale.setScalar(1); roll = null; } }
        }
        if (!roll) { coin.position.set(px(cur, 0), py(cur, 0) + 0.02, 0.36); coin.rotation.set(Math.PI / 2, 0, 0); } coin.visible = !(a.ph === 'end' && !roll);
        lev.forEach((g, i) => { const p = i === cur && !roll ? pull : 0; g.rotation.z += (-dir(i) * p * 1.15 - g.rotation.z) * Math.min(1, dt0 * (p ? 40 : 26)); g.scale.setScalar(i === cur && a.ph === 'play' && !roll && !held ? 1.08 + Math.sin(t * 7) * 0.08 : 1); }); coins.tick(dt0);
      },
    };
  }
  reset(); Object.assign(Games.hajiki, { a, run: () => R, down, up, pull: () => pull, sim: Hajiki.sim });
})();
