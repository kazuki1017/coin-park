'use strict';

/*
 * 氷上クレーン。4つのボタン（矢印キー・WASD）でアームを自由に動かし、「つかむ」でおろす。押しつづけるほど速くなる。
 *   景品には倍率の札がある。真上でつかめたときに、落とさず運べる確率は 0.95 ÷ 倍率。ずれるほど下がる。
 *   したがって、ねらいが完璧なら還元率は95%。ねらい中は、いまつかんだときの成功率を、画面に出す。
 */
(() => {
  const KIND = [['sardine', 1.5, 28], ['shell', 2, 24], ['crab', 2, 18], ['seal', 3, 12], ['snowman', 3, 8], ['otter', 5, 5], ['polar', 5, 3], ['whale', 10, 1.5], ['mammoth', 20, 0.5]];
  const NAME = { sardine: 'イワシ', shell: 'ホラガイ', crab: 'カニ', seal: 'アザラシ', snowman: '雪だるま', otter: 'ラッコ', polar: 'シロクマ', whale: 'クジラ', mammoth: 'マンモス' };
  const HOME = [-4.3, 2.7], X1 = 4.4, Z0 = -2.9, ZN = 3.0, KEEP = 0.95, TOP = 6.1, LIMIT = 30;
  const SPOT = [[-1.6, 2.3], [0.7, 2.5], [3.1, 2.2], [-3.4, -0.3], [-0.9, 0.0], [1.7, -0.1], [3.9, -0.4], [-2.4, -2.5], [0.4, -2.6], [3.0, -2.7]];
  const S = { ph: 'idle', x: HOME[0], z: HOME[1], y: TOP, open: 1, t: 0, hd: { l: false, r: false, u: false, d: false }, h: { l: 0, r: 0, u: 0, d: 0 }, left: LIMIT, sec: 0, hint: '', tgt: -1, snap: null, take: null, slip: 0, stock: SPOT.map(() => null), tr: 0 };
  let A = null;
  const pick = () => { let r = Math.random() * KIND.reduce((a, k) => a + k[2], 0); for (const k of KIND) { r -= k[2]; if (r < 0) return k; } return KIND[0]; };
  const grip = (d) => (d < 0.45 ? 1 : d > 1.4 ? 0 : 1 - (d - 0.45) / 0.95);          // ずれと、つかむ力（真上から0.45までは満点。1.4で0）

  const PAD = [['l', '左', ['ArrowLeft', 'KeyA']], ['r', '右', ['ArrowRight', 'KeyD']], ['u', '奥', ['ArrowUp', 'KeyW']], ['d', '手前', ['ArrowDown', 'KeyS']]];
  const pad = PAD.map(([k, label]) => { const e = Booth.btn('seg bt-hold', label); Object.assign(e.style, { minWidth: '0', padding: '0', height: '100%', gridArea: k }); return [k, e]; });
  const cross = Booth.mk('div'); cross.setAttribute('role', 'group'); cross.setAttribute('aria-label', 'アームを動かす');             // 十字の並び：上が奥、下が手前
  Object.assign(cross.style, { display: 'grid', gridTemplate: '"q u w" 52px "l d r" 52px / 1fr 1fr 1fr', gap: '6px', width: 'min(100%, 330px)', margin: '4px auto 0' }); cross.append(...pad.map((q) => q[1]));
  const b = Booth.open('crane', {
    lead: '4つのボタン（矢印キー・WASD）でアームを動かして、「つかむ」でおろす。押しつづけるほど速くなります。',
    w: 360, h: 380, bets: [10, 50, 100, 500], go: '入れる', hello: 'ベットを決めて、入れる。', start, keys: [cross], release,
    rules: ['「左・右・奥・手前」を押している間、アームが動きます（矢印キー、WASDも）。同時に押せば、ななめにも動きます。押しはじめはゆっくり、押しつづけると速くなるので、細かい位置合わせは、ちょん押しで。', '床の輪が、アームの真下です。輪が緑なら、真上でつかめる位置。黄色は、ずれていて成功率が下がり、赤は届きません。画面の右上に、いまつかんだときの成功率が出ます。', '「つかむ」（スペースキーでも）で、おりてつかみます。30秒たつと、そのままつかみます。', '札の数字が、ベットに対する倍率です。景品を出口まで運べたら、その枚数がもらえます。', '真上でつかんだとき、落とさず運べる確率は 0.95 ÷ 倍率（×2なら47%、×10なら約9%）。真上から少しはなれても大丈夫ですが、はなれるほど下がります。ねらいが完璧なとき、還元率は95%です。とれた景品の場所には、つぎの景品が入ります。'],
    build,
  });
  const buttons = () => { for (const [k, e] of pad) { e.disabled = S.ph !== 'move'; e.classList.toggle('active', !!S.hd[k]); } };
  buttons();
  function press(k, on) { if (S.ph !== 'move') on = false; S.hd[k] = on; if (!on) S.h[k] = 0; buttons(); }
  function release() { for (const [k] of PAD) press(k, false); }
  for (const [k, e] of pad) b.hold(e, () => press(k, true), () => press(k, false));
  for (const [k, , codes] of PAD) for (const c of codes) b.key(c, () => press(k, true), () => press(k, false));
  function start() {
    if (b.busy) { if (S.ph === 'move') grab(); return; }                          // 勝負中の大きいボタンは、「つかむ」
    if (!b.stake()) return;
    Object.assign(S, { ph: 'move', x: HOME[0], z: HOME[1], y: TOP, open: 1, take: null, snap: null, held: false, left: LIMIT, sec: 0, hint: '', tgt: -1 });
    b.lock(true, `つかむ（${LIMIT}）`, true); buttons(); b.say('動かして、「つかむ」'); Sfx.lever();
  }
  function grab() {
    if (S.ph !== 'move') return;
    release(); S.ph = 'down'; S.t = 0; aim();
    b.lock(true, 'つかみ中'); b.show('', ''); buttons();
    b.say(S.take === null ? 'おりる' : `${NAME[S.stock[S.take].id]}をねらって、おりる`); if (S.take !== null) Thrill.on(1); Sfx.reelStop(0);
  }

  // つかめるかどうかは、おりる時に決まる
  function aim() {
    let best = null, bd = 9;
    S.stock.forEach((p, i) => { const d = Math.hypot(p.x - S.x, p.z - S.z); if (d < bd) { bd = d; best = i; } });
    const g = grip(bd); S.take = g > 0 ? best : null;
    S.ok = g > 0 && Math.random() < (KEEP / S.stock[best].mult) * g;
    S.slip = S.ok ? 0 : 0.25 + Math.random() * 0.65; S.g = g;                          // 途中で落とす高さ（0〜1）
    S.snap = S.take === null ? null : [S.stock[S.take].x, S.stock[S.take].z];            // つかむときは、おりながら、景品の真上に寄る
  }
  function end(p) {
    Thrill.off();
    S.ph = 'home'; S.open = 1;
    if (p) {
      const got = b.pay(b.cost * p.mult);
      b.say(`${NAME[p.id]}　×${p.mult}　${Booth.num(got)}枚`, 'win');
      A.coins.emit(10 + Math.min(44, p.mult * 5), [HOME[0], 1.5, HOME[1] + 1.8], { spread: [1.6, 0.2, 0.6], up: 8, out: 3, dir: [1.5, 0, 1], life: 2.6 });
      if (p.mult >= 5) A.paper.emit(80, [0, 9, 1], { spread: [10, 1, 6], up: 0, out: 1, life: 4 });
      A.reveal(p);
      if (!A.sim) A.refill(p.i);
    } else { b.pay(0); b.say(S.take === null ? '空ぶり' : `${NAME[S.stock[S.take].id]}を落とした`, 'lose'); }
    S.take = null; S.snap = null; b.lock(false); b.show('', ''); buttons();
  }

  // 箱に並べる景品は小さく映るので、近い頂点をまとめて、面を減らす（約50万枚 → 数万枚）。向きと色が違う頂点は分けたまま、位置だけそろえる
  function lite(geo, cell = 0.078) {
    const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, at = geo.index, n = at ? at.count : P.count;
    const cells = new Map(), verts = new Map(), pos = [], nor = [], col = [], own = [], idx = [], q = (v) => Math.round(v / cell) + 128, tri = [0, 0, 0], ct = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const v = at ? at.getX(i) : i, x = P.getX(v), y = P.getY(v), z = P.getZ(v), ck = (q(x) * 256 + q(y)) * 256 + q(z);
      let c = cells.get(ck); if (!c) cells.set(ck, c = { x: 0, y: 0, z: 0, n: 0 }); c.x += x; c.y += y; c.z += z; c.n++;
      const nk = (Math.round(N.getX(v) * 1.5 + 2) * 5 + Math.round(N.getY(v) * 1.5 + 2)) * 5 + Math.round(N.getZ(v) * 1.5 + 2), r = C ? (Math.round(C.getX(v) * 15) * 16 + Math.round(C.getY(v) * 15)) * 16 + Math.round(C.getZ(v) * 15) : 0, k = (ck * 128 + nk) * 4096 + r;
      let id = verts.get(k); if (id === undefined) { id = own.length; verts.set(k, id); own.push(c); nor.push(0, 0, 0); if (C) col.push(C.getX(v), C.getY(v), C.getZ(v)); }
      nor[id * 3] += N.getX(v); nor[id * 3 + 1] += N.getY(v); nor[id * 3 + 2] += N.getZ(v);
      tri[i % 3] = id; ct[i % 3] = ck; if (i % 3 === 2 && ct[0] !== ct[1] && ct[1] !== ct[2] && ct[0] !== ct[2]) idx.push(...tri);
    }
    for (const c of own) pos.push(c.x / c.n, c.y / c.n, c.z / c.n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.normalizeNormals();
    return g;
  }

  function build() {
    const { scene, camera } = Booth.hall({ fov: 30, w: 360, h: 380, cam: [0, 9.6, 32.6], at: [0, 4.4, 0], r: 11, room: [-12, -7, 26], sun: [-4, 17, 13], k: 1.0, hemi: 0.42 });
    const { slab, box, cyl, ball, lathe, lin, mat, TAU, clamp01 } = Stage, P = Stage.bin(), M = Stage.bin(), I = Stage.bin(), rnd = Stage.seeded(31);
    const basic = (o) => new THREE.MeshBasicMaterial(o);
    /* ── 箱：赤い柱と屋根、緑の台、金の縁 ── */
    P.add(slab(12.6, 9, 5.2, 0.4, 0.15), 0x1f5c58, 0, -3.0, 0, Math.PI / 2); P.add(slab(12.9, 9.3, 0.5, 0.4, 0.14), 0xefe0bd, 0, -0.36, 0, Math.PI / 2);
    for (const s of [-1, 1]) for (const z of [-4.2, 4.2]) { P.add(slab(0.5, 9.4, 0.5, 0.12, 0.06), 0xb83018, s * 5.95, 4.4, z); for (const y of [0.25, 8.6]) M.add(slab(0.62, 0.34, 0.62, 0.1, 0.05), 0xffc65a, s * 5.95, y, z); }
    P.add(slab(12.9, 9.3, 0.95, 0.5, 0.16), 0xb83018, 0, 9.4, 0, Math.PI / 2); P.add(slab(12.3, 8.7, 0.12, 0.3, 0.04), 0xe9e2cf, 0, 8.9, 0, Math.PI / 2);
    M.add(box(12.2, 0.09, 0.06), 0xffc65a, 0, 9.4, 4.68);
    for (const z of [-3.9, 3.9]) { M.add(box(11.3, 0.24, 0.3), 0xc2bfb8, 0, 8.55, z); M.add(box(11.3, 0.06, 0.42), 0x8d8a84, 0, 8.42, z); }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) M.add(cyl(0.07, 0.05, 10), 0xe8d9a8, s * (1.4 + i * 1.1), 9.12, 4.69, Math.PI / 2);
    // 天井の明かり。箱の中を上から照らす
    const tubeMat = basic({ color: lin(0xe9f6ff).multiplyScalar(1.9), toneMapped: false });
    for (const z of [-3.4, 3.45]) { const t = new THREE.Mesh(cyl(0.085, 10.4, 10), tubeMat); t.rotation.z = Math.PI / 2; t.position.set(0, 8.72, z); scene.add(t); }
    Stage.lamp(scene, 0xeaf3f6, 1.35, 18, 0.4, 7.8, 1.9, 1.3);

    /* ── 奥の絵：月夜の氷山と、オーロラ ── */
    const back = Stage.paint(1160, 900, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b2140'); g.addColorStop(0.5, '#215a78'); g.addColorStop(1, '#8fbecb'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 130; i++) { x.fillStyle = `rgba(255,250,232,${0.25 + rnd() * 0.65})`; x.beginPath(); x.arc(rnd() * w, rnd() * h * 0.55, 0.8 + rnd() * 1.7, 0, TAU); x.fill(); }
      for (let k = 0; k < 3; k++) for (let i = 0; i < 150; i++) {               // オーロラ：細い縦の光を、波の線にそって並べる
        const px = (i / 150) * (w + 80) - 40, y = 170 + k * 62 + Math.sin(px * 0.006 + k * 1.7) * 60 + Math.sin(px * 0.017 + k) * 16, len = 110 + Math.sin(i * 0.7 + k) * 45, v = x.createLinearGradient(0, y - len, 0, y + 20);
        v.addColorStop(0, 'rgba(120,220,190,0)'); v.addColorStop(0.8, ['rgba(120,226,180,.20)', 'rgba(96,200,208,.18)', 'rgba(190,150,214,.15)'][k]); v.addColorStop(1, 'rgba(160,240,210,0)'); x.fillStyle = v; x.fillRect(px, y - len, 12, len + 20);
      }
      x.fillStyle = '#fbf1d2'; x.beginPath(); x.arc(w * 0.79, 150, 46, 0, TAU); x.fill(); x.fillStyle = 'rgba(214,196,150,.5)'; for (const [a, b, r] of [[-12, -10, 9], [14, 8, 12], [-6, 20, 6]]) { x.beginPath(); x.arc(w * 0.79 + a, 150 + b, r, 0, TAU); x.fill(); }
      const berg = (cx, base, bw, bh, li, sh) => {                             // 氷山：日なたと日かげの、2色の面
        const top = [cx + bw * (rnd() - 0.5) * 0.2, base - bh], l = [cx - bw / 2, base], r = [cx + bw / 2, base], a = [cx - bw * 0.27, base - bh * 0.5], b = [cx + bw * 0.24, base - bh * 0.58], m = [cx + bw * 0.03, base - bh * 0.42], f = [cx + bw * 0.1, base];
        x.fillStyle = li; x.beginPath(); for (const p of [l, a, top, m, f]) x.lineTo(...p); x.fill(); x.fillStyle = sh; x.beginPath(); for (const p of [top, b, r, f, m]) x.lineTo(...p); x.fill();
      };
      for (let i = 0; i < 6; i++) berg(90 + i * 200, h * 0.74, 330, 170 + rnd() * 120, '#6f9fb4', '#4f8199');
      for (let i = 0; i < 4; i++) berg(120 + i * 320, h * 0.86, 440, 230 + rnd() * 120, '#c7e0e6', '#8fb8c6');
      for (let i = 0; i < 26; i++) { const px = rnd() * w, by = h * (0.86 + rnd() * 0.05), s = 26 + rnd() * 26; x.fillStyle = i % 2 ? '#1d4a50' : '#28605f'; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(px, by - s * (1.7 - k * 0.42)); x.lineTo(px + s * (0.24 + k * 0.13), by - s * (0.98 - k * 0.42)); x.lineTo(px - s * (0.24 + k * 0.13), by - s * (0.98 - k * 0.42)); x.fill(); } }
      x.fillStyle = '#e6f1f2'; x.beginPath(); x.moveTo(0, h); for (let p = 0; p <= w; p += 20) x.lineTo(p, h * 0.885 + Math.sin(p * 0.008) * 14 + Math.sin(p * 0.021) * 5); x.lineTo(w, h); x.fill();
    });
    Stage.plane(11.6, 9, mat.lit(back, 0.5, { roughness: 0.6 }), scene, 0, 4.4, -4.25);

    /* ── 雪の床：1枚のなめらかな面。壁ぎわは吹きだまり、景品の下は平ら ── */
    const inHole = (x, z) => x < HOME[0] + 1.16 && z > HOME[1] - 1.1;
    const snowY = (x, z) => {
      const e = Math.max(0, Math.abs(x) - 4.5) / 1.3, k = Math.max(0, -z - 2.9) / 1.3, w = Math.sin(x * 1.3 + z * 0.7) * 0.05 + Math.sin(x * 2.9 - z * 2.1) * 0.025;
      return 0.02 + w + e * e * 0.75 + k * k * 0.85 + Math.max(0, Math.sin(x * 0.9 + 2) * 0.5) * k;
    };
    const sg = new THREE.PlaneGeometry(11.6, 8.4, 92, 66); sg.rotateX(-Math.PI / 2);
    { const a = sg.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setY(i, inHole(x, z) ? -0.4 : snowY(x, z)); } sg.computeVertexNormals(); }
    const grain = Stage.paint(512, 512, (x, w, h) => { x.fillStyle = '#e6eff1'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { x.fillStyle = i % 9 ? `rgba(${i % 2 ? '255,255,255' : '176,206,216'},${0.12 + rnd() * 0.28})` : 'rgba(255,255,255,.95)'; const s = 0.6 + rnd() * (i % 9 ? 2.6 : 1); x.fillRect(rnd() * w, rnd() * h, s, s); } });
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(3, 2.2);
    const snow = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.02, roughness: 0.82, envMapIntensity: 0.35 })); snow.receiveShadow = true; scene.add(snow);
    for (const [x, z, s, r] of [[-5.1, -3.5, 1.0, 0.2], [-4.3, -3.7, 0.6, 1.1], [5.2, -3.4, 1.15, 0.7], [4.4, -3.8, 0.7, 2.0], [5.35, 1.0, 0.55, 0.4], [5.3, 3.3, 0.6, 1.4], [0.9, -3.95, 0.5, 0.9]]) for (let i = 0; i < 4; i++) { const a = r + i * 1.7, q = s * (i ? 0.45 + rnd() * 0.3 : 1); I.add(new THREE.ConeGeometry(0.32 * q, 1.9 * q, 5), i % 2 ? 0x7fcbe2 : 0xb8e8f2, x + Math.cos(a) * 0.3 * s * (i ? 1 : 0), 0.62 * q + 0.1, z + Math.sin(a) * 0.3 * s * (i ? 1 : 0), Math.sin(a) * 0.32 * (i ? 1 : 0.2), a, -Math.cos(a) * 0.32 * (i ? 1 : 0.2)); }
    I.mesh(Booth.ice({ roughness: 0.1, flatShading: true }), scene);

    /* ── 出口：すきとおった黄色い囲い ── */
    P.add(box(2.5, 0.02, 2.4), 0x0c0806, HOME[0], -0.3, HOME[1]);
    const amber = mat.glass({ color: lin(0xffb52e), opacity: 0.42, roughness: 0.12 });
    for (const s of [-1, 1]) for (const [w, d, x, z] of [[0.1, 2.5, s * 1.28, 0], [2.6, 0.1, 0, s * 1.22]]) { const m = new THREE.Mesh(box(w, 1.2, d), amber); m.position.set(HOME[0] + x, 0.5, HOME[1] + z); m.renderOrder = 2; scene.add(m); M.add(box(w + 0.05, 0.08, d + 0.05), 0xffc65a, HOME[0] + x, 1.12, HOME[1] + z); }

    /* ── ガラス：斜めの映り込みを、うすく重ねる ── */
    const shine = Stage.paint(512, 400, (x, w, h) => { x.clearRect(0, 0, w, h); for (const [p, q, a] of [[60, 70, 0.16], [150, 22, 0.1], [392, 46, 0.09]]) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(235,246,255,${a})`); g.addColorStop(0.75, 'rgba(235,246,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(p, 0); x.lineTo(p + q, 0); x.lineTo(p + q - 130, h); x.lineTo(p - 130, h); x.fill(); } });
    const pane = Stage.plane(11.5, 8.8, basic({ map: shine, transparent: true, depthWrite: false }), scene, 0, 4.4, 4.32); pane.receiveShadow = false; pane.renderOrder = 6;
    for (const s of [-1, 1]) { const g = new THREE.Mesh(box(0.04, 8.8, 7.9), mat.glass({ opacity: 0.06 })); g.position.set(s * 5.9, 4.4, 0); scene.add(g); }

    /* ── 手前：操作盤と、とりだし口 ── */
    const con = new THREE.Group(); con.position.set(1.55, -1.42, 5.35); con.rotation.x = 0.42; scene.add(con);
    P.add(slab(7.9, 2.4, 1.5, 0.25, 0.1), 0x8f2415, 1.55, -3.1, 5.0);
    const cb = Stage.bin(), cm = Stage.bin(); cb.add(slab(8.1, 2.5, 0.34, 0.3, 0.1), 0x2b1a10, 0, 0, 0, Math.PI / 2); cb.mesh(mat.plastic(), con);
    cm.add(cyl(0.78, 0.1, 32), 0xc9c4b8, -2.3, 0.22, 0); cm.add(cyl(1.0, 0.1, 36), 0xc9c4b8, 1.9, 0.22, 0); for (const x of [-3.75, 3.75]) for (const z of [-0.95, 0.95]) cm.add(cyl(0.09, 0.08, 10), 0xe8d9a8, x, 0.2, z); cm.mesh(mat.metal(), con);
    const face = Stage.plane(7.3, 1.9, mat.print(Stage.paint(1022, 266, (x, w, h) => {
      x.fillStyle = '#efe0bd'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f5c58'; x.fillRect(0, 0, w, 16); x.fillRect(0, h - 16, w, 16);
      x.fillStyle = '#8f2415'; x.textAlign = 'center'; x.textBaseline = 'middle'; const cx = w * 0.185, cy = h / 2; for (let i = 0; i < 4; i++) { x.save(); x.translate(cx, cy); x.rotate((i * Math.PI) / 2); x.beginPath(); x.moveTo(0, -112); x.lineTo(15, -92); x.lineTo(-15, -92); x.fill(); x.restore(); }
      x.font = `900 46px ${Stage.FONT}`; x.fillText('うごかす', w * 0.385, cy); x.font = `900 40px ${Stage.FONT}`; x.fillText('つかむ', w * 0.553, cy);
    })), con, 0, 0.178, 0, -Math.PI / 2);
    face.renderOrder = 1;
    const stick = new THREE.Group(); stick.position.set(-2.3, 0.26, 0); con.add(stick);
    { const a = Stage.bin(), c = Stage.bin(); a.add(lathe([[0.55, 0], [0.5, 0.04], [0.24, 0.2], [0.12, 0.33], [0, 0.34]], 24), 0x1c1512); a.add(ball(0.36), 0xcf3f22, 0, 1.45, 0); a.mesh(Booth.vinyl(), stick); c.add(cyl(0.085, 1.2, 14), 0xd8d3c8, 0, 0.75, 0); c.mesh(mat.metal(), stick); }
    const knobMat = new THREE.MeshPhysicalMaterial({ color: lin(0xcf3f22), emissive: lin(0xff5a30), emissiveIntensity: 0.1, roughness: 0.25, clearcoat: 1 });
    const knob = new THREE.Mesh(lathe([[0.78, 0], [0.78, 0.12], [0.72, 0.26], [0.5, 0.35], [0, 0.38]], 36), knobMat); knob.position.set(1.9, 0.26, 0); knob.castShadow = true; con.add(knob);
    P.add(slab(3.1, 2.3, 0.3, 0.2, 0.08), 0x2b1a10, HOME[0], -1.95, 4.55);
    Stage.plane(2.7, 1.9, mat.print(Stage.paint(405, 285, (x, w, h) => { x.fillStyle = '#efe0bd'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 74, 0, h); g.addColorStop(0, '#050302'); g.addColorStop(1, '#3a2415'); x.fillStyle = g; x.fillRect(18, 74, w - 36, h - 92); x.fillStyle = 'rgba(220,238,245,.13)'; x.beginPath(); x.moveTo(60, 74); x.lineTo(150, 74); x.lineTo(80, h - 18); x.lineTo(18, h - 18); x.lineTo(18, 160); x.fill(); x.strokeStyle = '#c9c4b8'; x.lineWidth = 6; x.strokeRect(18, 74, w - 36, h - 92); x.fillStyle = '#8f2415'; x.font = `900 40px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('とりだし口', w / 2, 40); })), scene, HOME[0], -1.95, 4.72);
    P.mesh(mat.plastic(), scene); M.mesh(mat.metal({ metalness: 0.7, roughness: 0.34, envMapIntensity: 1.5 }), scene);
    const mq = Booth.marquee(scene, 'crane', 6.8, 0, 11.0, 3.4);

    /* ── 景品と、倍率の札（雪にさした木の札） ── */
    const tags = {}, tag = (n) => tags[n] || (tags[n] = Stage.paint(200, 110, (x, w, h) => { x.fillStyle = '#2b1a10'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, h, 16) : x.rect(0, 0, w, h); x.fill(); x.fillStyle = n >= 10 ? '#ffd46a' : n >= 5 ? '#f3b08a' : '#f4ead0'; x.fillRect(9, 9, w - 18, h - 18); x.font = `900 ${n === 1.5 ? 58 : 66}px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#8f2415'; x.fillText('×' + n, w / 2, h / 2 + 4); }));
    const models = {}, lites = {}, model = (id) => (models[id] || (models[id] = Figures.make(id).root)).clone();
    const small = (id) => { if (!lites[id]) { lites[id] = model(id); lites[id].traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.material.map) o.geometry = lite(o.geometry); }); } return lites[id].clone(); };
    const poleGeo = cyl(0.035, 2.0, 8), poleMat = new THREE.MeshStandardMaterial({ color: lin(0x9a6b3c), roughness: 0.8 });
    function refill(i, k = pick()) {
      const old = S.stock[i]; if (old) { scene.remove(old.g); scene.remove(old.tg); }
      const g = new THREE.Group(), f = small(k[0]), tg = new THREE.Group(), pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 0.95; pole.castShadow = true; tg.add(pole);
      Stage.plane(0.98, 0.54, basic({ map: tag(k[1]), toneMapped: false }), tg, 0, 2.05, 0.05, -0.16).receiveShadow = false;
      f.scale.setScalar(0.62); g.add(f); scene.add(g, tg);
      const [x, z] = SPOT[i], p = { i, id: k[0], mult: k[1], g, f, tg, x: x + (Math.random() - 0.5) * 0.5, z: z + (Math.random() - 0.5) * 0.4, y: 3, vy: 0, ry: (Math.random() - 0.5) * 1.2, squash: 0 };
      tg.position.set(p.x + 0.12, 0, p.z - 0.62);
      S.stock[i] = p; return p;
    }
    SPOT.forEach((_, i) => refill(i)); for (const p of S.stock) p.y = 0;

    /* ── アーム：ペンギンの頭の下に、3本のつめ ── */
    const steel = new THREE.MeshStandardMaterial({ color: lin(0xd8d3c8), metalness: 0.85, roughness: 0.28 });
    const rail = new THREE.Mesh(box(0.42, 0.26, 8), steel), arm = new THREE.Group(), trolley = new THREE.Group(), rods = [0.2, 0.15, 0.1].map((r) => { const m = new THREE.Mesh(cyl(r, 1, 18), steel); m.castShadow = true; scene.add(m); return m; });
    scene.add(rail, arm, trolley);
    { const a = Stage.bin(), c = Stage.bin(); a.add(slab(1.5, 0.5, 1.3, 0.12, 0.06), 0xe8a92b); a.add(box(1.52, 0.1, 1.0), 0x2b1a10, 0, -0.1, 0); a.mesh(mat.plastic(), trolley); for (const x of [-0.5, 0.5]) for (const z of [-0.68, 0.68]) c.add(cyl(0.17, 0.1, 16), 0xb9b4a8, x, 0.12, z, Math.PI / 2); c.mesh(mat.metal(), trolley); }
    const ab = Stage.bin(), am = Stage.bin();
    ab.add(ball(0.86, 32, 22), 0x22304e, 0, 0.82, 0, 0, 0, 0, [1, 0.92, 1]); for (const s of [-1, 1]) { ab.add(ball(0.36, 22, 16), 0xf4ecda, s * 0.27, 0.9, 0.58, 0, 0, 0, [1, 1.12, 0.62]); ab.add(ball(0.1, 14, 10), 0x15120f, s * 0.24, 0.94, 0.81); ab.add(ball(0.035, 8, 6), 0xffffff, s * 0.24 + 0.03, 0.98, 0.895); ab.add(ball(0.12, 12, 8), 0xe59a86, s * 0.5, 0.68, 0.6, 0, 0, 0, [1, 0.6, 0.5]); }
    ab.add(new THREE.ConeGeometry(0.17, 0.42, 14), 0xe8892a, 0, 0.72, 0.98, Math.PI / 2 + 0.12, 0, 0, [1.2, 1, 0.75]); ab.add(cyl(0.62, 0.26, 30, 0.7), 0xcf3f22, 0, 0.1, 0); ab.mesh(Booth.vinyl(), arm);
    am.add(cyl(0.72, 0.09, 32), 0xffc65a, 0, 0.24, 0); am.add(cyl(0.34, 0.34, 20), 0x8d8a84, 0, -0.16, 0); am.add(cyl(0.24, 0.24, 18), 0xd8d3c8, 0, 1.66, 0); am.mesh(mat.metal(), arm);
    const claws = [0, 1, 2].map((i) => {
      const g = new THREE.Group(), c = Stage.bin(), h = new THREE.Group();
      c.add(Stage.tube([[0, 0, 0], [0.5, -0.16, 0], [0.86, -0.62, 0], [0.88, -1.12, 0], [0.42, -1.66, 0]], 0.1, 26, 10), 0xe2ded4, 0, 0, 0, 0, 0, 0, [1, 1, 1.5]); c.add(ball(0.15, 14, 10), 0xb9b4a8, 0, 0, 0); c.add(ball(0.12, 12, 8), 0xb9b4a8, 0.86, -0.66, 0, 0, 0, 0, [1, 1, 1.8]); c.mesh(mat.metal({ roughness: 0.2 }), g);
      const r = Stage.bin(); r.add(ball(0.16, 14, 10), 0xcf3f22, 0.42, -1.66, 0, 0, 0, 0, [1, 0.8, 1.3]); r.mesh(Booth.vinyl(), g);
      h.rotation.y = (i / 3) * TAU + Math.PI / 2; h.add(g); g.position.set(0.24, -0.08, 0); arm.add(h); return g;
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.52, 40), basic({ color: lin(0xffb03a), transparent: true, opacity: 0.9, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; scene.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.46, 1, 24, 1, true), basic({ color: lin(0xffb03a), transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); beam.renderOrder = 4; scene.add(beam);

    /* ── 箱の中に舞う雪と、つめが当たったときの雪けむり ── */
    const dot = Stage.paint(32, 32, (x) => { x.clearRect(0, 0, 32, 32); const g = x.createRadialGradient(16, 16, 0, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
    const dots = (n, size, op) => { const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3).fill(-50); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size, transparent: true, opacity: op, depthWrite: false })); m.frustumCulled = false; scene.add(m); return { a, n, up: () => { g.attributes.position.needsUpdate = true; } }; };
    const flakes = dots(70, 0.13, 0.85), F = Array.from({ length: 70 }, () => [(rnd() - 0.5) * 11, rnd() * 8.4, (rnd() - 0.5) * 7.6, 0.25 + rnd() * 0.4, rnd() * 6]);
    const puff = dots(64, 0.34, 0.8), Q = []; let qh = 0;
    const poof = (x, z, n, k = 1) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (0.8 + Math.random() * 2.2) * k; Q[qh] = [x + Math.cos(a) * 0.3, 0.15, z + Math.sin(a) * 0.3, Math.cos(a) * v, (1 + Math.random() * 2.4) * k, Math.sin(a) * v, 0.75]; qh = (qh + 1) % puff.n; } };

    /* ── とれた景品のおひろめ：箱の前に大きく出て、1回転する ── */
    const show = new THREE.Group(), rays = Stage.plane(9, 9, basic({ alphaTest: 0.5, map: Stage.paint(512, 512, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); for (let i = 0; i < 16; i++) { x.rotate(TAU / 16); x.fillStyle = i % 2 ? '#e8a92b' : '#cf3f22'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-47, -236); x.lineTo(47, -236); x.fill(); }
      x.fillStyle = '#efe0bd'; x.beginPath(); x.arc(0, 0, 168, 0, TAU); x.fill(); x.lineWidth = 9; x.strokeStyle = '#2b1a10'; x.stroke();
    }) }), show, 0, 0, -1.6);
    rays.receiveShadow = false; show.position.set(0, 4.7, 9.5); show.visible = false; scene.add(show); let star = null, st = 0, big = 1;
    function reveal(p) { if (star) show.remove(star); star = model(p.id); show.add(star); st = 0; big = p.mult >= 10 ? 1 : p.mult >= 5 ? 0.85 : p.mult >= 3 ? 0.7 : 0.55; show.visible = true; }

    const coins = Stage.medalShower(scene, 0.32, 60, -5, 26), paper = Stage.paperShower(scene, 0.3, 90, 0, 8);
    A = { coins, paper, refill, reveal };
    const hold = () => (S.take === null ? null : S.stock[S.take]);
    let hit = 0, tx = 0, tz = 0;

    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        S.t += dt;
        const cl = (v) => Math.min(1, v), p = hold(), was = S.ph;
        if (S.ph === 'move') {
          const sp = (k) => { if (!S.hd[k]) { S.h[k] = 0; return 0; } S.h[k] += dt; return 0.35 + 0.65 * cl(S.h[k] / 0.5); };   // 押しはじめはゆっくり、0.5秒で全速
          const mx = sp('r') - sp('l'), mz = sp('d') - sp('u');
          S.x = Math.min(X1, Math.max(HOME[0], S.x + mx * 3.0 * dt)); S.z = Math.min(ZN, Math.max(Z0, S.z + mz * 2.6 * dt));
          if (mx || mz) { S.tr += dt; if (S.tr > 0.09) { S.tr = 0; Sfx.ball(); } }
          S.left -= dt; const sec = Math.ceil(S.left); if (sec !== S.sec) { S.sec = sec; b.label = `つかむ（${Math.max(0, sec)}）`; b.refresh(); }
          let bi = 0, bd = 99; S.stock.forEach((q, i) => { const d = Math.hypot(q.x - S.x, q.z - S.z); if (d < bd) { bd = d; bi = i; } });
          const q = S.stock[bi], g = grip(bd); S.tgt = g > 0 ? bi : -1;
          b.show(g > 0 ? `${NAME[q.id]} ×${q.mult}` : '', `成功 ${Math.round((KEEP / q.mult) * g * 100)}%`);
          const dx = q.x - S.x, dz = q.z - S.z, hint = bd < 0.45 ? 'ぴったり' : g <= 0 ? 'とどかない' : Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? `${NAME[q.id]}は、もう少し右` : `${NAME[q.id]}は、もう少し左`) : (dz < 0 ? `${NAME[q.id]}は、もう少し奥` : `${NAME[q.id]}は、もう少し手前`);
          if (hint !== S.hint) { S.hint = hint; b.say(hint); }
          ring.material.color.copy(lin(g >= 1 ? 0x5be08a : g > 0 ? 0xffb03a : 0xe0503a));
          if (S.left <= 0) { b.say('時間切れ。そのままつかみます', 'lose'); grab(); }
        }
        if (S.ph === 'down') { if (S.snap) { const k = cl(dt * 2.6); S.x += (S.snap[0] - S.x) * k; S.z += (S.snap[1] - S.z) * k; } S.y = TOP - (TOP - 1.72) * Stage.ease.inOut(cl(S.t / 1.5)); if (S.t > 1.5) { S.ph = 'grab'; S.t = 0; Sfx.thud(0.4, 1.1); } }
        else if (S.ph === 'grab') { S.open = 1 - cl(S.t / 0.45); if (S.t > 0.75) { S.ph = 'up'; S.t = 0; S.held = !!p; Sfx.clunk(0.4); } }
        else if (S.ph === 'up') { const k = cl(S.t / 1.9); S.y = 1.72 + (TOP - 1.72) * k; if (p && S.held) { p.y = S.y - 1.72; p.x += (S.x - p.x) * dt * 4; p.z += (S.z - p.z) * dt * 4; if (!S.ok && k > S.slip * (0.35 + S.g * 0.65)) { S.held = false; p.vy = 0; Sfx.tick(); } } if (k >= 1) { S.ph = 'back'; S.t = 0; S.fx = S.x; S.fz = S.z; } }
        else if (S.ph === 'back') { const k = Stage.ease.inOut(cl(S.t / 1.7)); S.x = S.fx + (HOME[0] - S.fx) * k; S.z = S.fz + (HOME[1] - S.fz) * k; if (p && S.held) { p.x = S.x; p.z = S.z; p.y = S.y - 1.72; } if (S.t > 1.8) { if (p && S.held) { S.ph = 'drop'; S.t = 0; p.vy = 0; Sfx.lever(); } else end(null); } }
        else if (S.ph === 'drop') { S.open = cl(S.t / 0.3); if (S.t > 0.15) { p.vy -= 24 * dt; p.y += p.vy * dt; } if (p.y < -2.4) { Sfx.thud(0.6, 0.9); end(p); } }
        else if (S.ph === 'home') { S.open += (1 - S.open) * dt * 4; }
        if (was === 'down' && S.ph === 'grab') { hit = 1; poof(S.x, S.z, 26); if (p) p.squash = 1; }
        for (const q of S.stock) {
          const mine = q === p && (S.ph === 'drop' || (S.held && (S.ph === 'up' || S.ph === 'back')));
          if (!mine && q.y > 0) { q.vy -= 22 * dt; q.y += q.vy * dt; if (q.y <= 0) { q.y = 0; q.squash = Math.min(1, -q.vy / 12); poof(q.x, q.z, Math.round(q.squash * 18), 0.8); if (q.vy < -5) { q.vy *= -0.3; q.y = 0.01; Sfx.thud(0.3, 1.2); } } }
          q.squash = Math.max(0, q.squash - dt * 2.4); const sq = Math.sin(q.squash * 9) * q.squash * 0.16, k = 0.62 * (S.ph === 'move' && S.tgt === q.i ? 1 + Math.sin(t * 9) * 0.04 : 1);
          q.g.position.set(q.x, q.y + 0.03, q.z); q.f.rotation.y = q.ry; q.f.rotation.z = mine ? Math.sin(t * 5) * 0.12 : 0; q.f.scale.set(k * (1 + sq), k * (1 - sq), k * (1 + sq)); q.tg.visible = !mine && q.y < 0.6;
        }
        // アーム：動く向きに、少し遅れてゆれる
        const mv = S.ph === 'move', ix = mv ? S.hd.r - S.hd.l : 0, iz = mv ? S.hd.d - S.hd.u : 0, e = cl(dt * 6);
        tx += ((mv ? -ix * 0.1 : S.ph === 'back' ? 0.09 : 0) - tx) * e; tz += ((mv ? iz * 0.1 : S.ph === 'back' ? -0.05 : 0) - tz) * e; hit = Math.max(0, hit - dt * 3);
        const top = 8.2, ay = S.y + hit * Math.sin(hit * 14) * 0.06, len = Math.max(0.3, top - ay - 1.7);
        rail.position.set(S.x, 8.5, 0); trolley.position.set(S.x, 8.32, S.z); arm.position.set(S.x, ay, S.z); arm.rotation.set(tz, 0, tx + Math.sin(t * 2) * 0.01);
        rods.forEach((m, i) => { const l = Math.max(0.2, len / 3 + 0.12); m.scale.y = l; m.position.set(S.x, top - (len / 3) * (i + 0.5), S.z); });
        for (const c of claws) c.rotation.z = 0.02 + S.open * 0.5;
        ring.visible = b.busy && S.ph !== 'home' && S.ph !== 'drop'; ring.position.set(S.x, 0.14, S.z); ring.scale.setScalar(mv && S.tgt >= 0 ? 1 + Math.sin(t * 9) * 0.05 : 1);
        beam.visible = mv; beam.material.color.copy(ring.material.color); beam.scale.y = Math.max(0.1, S.y - 1.7); beam.position.set(S.x, (S.y - 1.7) / 2 + 0.1, S.z);
        // 操作盤：レバーと押しボタンが、いっしょに動く
        stick.rotation.z += (-ix * 0.34 - stick.rotation.z) * cl(dt * 16); stick.rotation.x += (iz * 0.34 - stick.rotation.x) * cl(dt * 16);
        knob.position.y += ((b.busy && !mv ? 0.12 : 0.26) - knob.position.y) * cl(dt * 20); knobMat.emissiveIntensity = mv ? 0.75 + Math.sin(t * 6) * 0.3 : 0.1;
        // 雪
        if (!Stage.calm || t < 0.1) { F.forEach((q, i) => { q[1] -= q[3] * dt; if (q[1] < 0.1) q[1] = 8.4; flakes.a[i * 3] = q[0] + Math.sin(t * 0.6 + q[4]) * 0.3; flakes.a[i * 3 + 1] = q[1]; flakes.a[i * 3 + 2] = q[2]; }); flakes.up(); }
        Q.forEach((q, i) => { if (!q) return; q[6] -= dt; q[4] -= 6 * dt; q[0] += q[3] * dt; q[1] = Math.max(0.05, q[1] + q[4] * dt); q[2] += q[5] * dt; q[3] *= 1 - dt * 2; q[5] *= 1 - dt * 2; if (q[6] <= 0) { Q[i] = null; q[1] = -50; } puff.a[i * 3] = q[0]; puff.a[i * 3 + 1] = q[1]; puff.a[i * 3 + 2] = q[2]; }); puff.up();
        // おひろめ（次を始めたら、すぐ引っこむ）
        if (show.visible) { st += dt; const k = b.busy ? 0 : st < 0.45 ? Stage.ease.back(clamp01(st / 0.45)) : 1 - Stage.ease.inOut(clamp01((st - 2.3) / 0.35)); if (k <= 0.01 && (b.busy || st > 0.45)) show.visible = false; show.scale.setScalar(Math.max(0.001, k * big)); rays.rotation.z = t * 0.35; if (star) { star.scale.setScalar(1.25); star.position.set(0, -1.75, 0); star.rotation.y = -0.4 + Stage.ease.inOut(clamp01((st - 0.2) / 1.7)) * TAU; } }
        mq.mode = b.busy ? 'chase' : 'idle'; mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  Games.crane.sim = (n = 200000) => { let w = 0; for (let i = 0; i < n; i++) { const m = pick()[1]; if (Math.random() < KEEP / m) w += m; } return w / n; };
  Games.crane.state = S; Games.crane.press = press; Games.crane.grab = grab; Games.crane.up = release;
})();
