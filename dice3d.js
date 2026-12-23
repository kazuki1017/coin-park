'use strict';

/*
 * チンチロの座敷（Three.js）。出目は dice.js が先に決め、ここは、その目になるように、サイコロを転がして見せる。
 * 転がり方は、立方体の物理計算（丼の内側の曲面・サイコロどうしの衝突・摩擦）。
 *   1. 投げてから止まるまでを、先に計算して、動きを記録する
 *   2. 止まったとき上を向いた面が、決まった目になるように、はじめの向きの目の付け方を変える
 *   3. 記録を再生する
 */
const Dice3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint, wood } = Stage;
  const S = 0.92, H = S / 2;                                 // サイコロの一辺
  const RIM = 4.1, FLAT = 1.75, DEPTH = 1.75;                // 丼：ふちの半径・底の平らな部分・深さ
  const G = 34, STEP = 1 / 240;

  /* ───── 丼の内側の高さと、面の向き ───── */
  const bowlY = (r) => { const k = Math.max(0, (r - FLAT) / (RIM - FLAT)); return DEPTH * k * k; };
  const slope = (r) => (r <= FLAT ? 0 : (2 * DEPTH * (r - FLAT)) / ((RIM - FLAT) * (RIM - FLAT)));

  /* ───── 物理 ───── */
  const CORNERS = [];
  for (const x of [-H, H]) for (const y of [-H, H]) for (const z of [-H, H]) CORNERS.push([x, y, z]);

  function simulate() {
    const V = THREE.Vector3, Q = THREE.Quaternion;
    const side = Math.random() * 0.8 - 0.4;
    const dice = [0, 1, 2].map((i) => ({
      p: new V((i - 1) * 0.9 + side, 5 + i * 0.5, 2.9 + Math.random() * 0.5),
      q: new Q().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
      v: new V((1 - i) * 1.4 - side * 3 + (Math.random() - 0.5) * 3, -7 - Math.random() * 3, -8 - Math.random() * 3.5),
      w: new V((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 30),
    }));
    const rec = [], hits = [];
    const im = 1, ii = 6 / (S * S);                          // 質量の逆数・慣性の逆数（立方体は、どの向きも同じ）
    const r = new V(), n = new V(), vel = new V(), t = new V(), tmp = new V(), dq = new Q();
    const push = (d, at, nn, jn) => { d.v.addScaledVector(nn, jn * im); tmp.crossVectors(at, nn); d.w.addScaledVector(tmp, jn * ii); };
    let calm = 0, T = 0;
    for (let k = 0; k < 240 * 3.2; k++) {
      T = k * STEP;
      let energy = 0;
      for (const d of dice) {
        d.v.y -= G * STEP;
        for (const c of CORNERS) {
          r.set(...c).applyQuaternion(d.q);
          const x = d.p.x + r.x, z = d.p.z + r.z, R = Math.hypot(x, z), y = d.p.y + r.y, fl = bowlY(Math.min(R, RIM + 0.6)), pen = fl - y;
          if (pen <= 0) continue;
          const s = slope(R);
          n.set(R > 0.001 ? (-s * x) / R : 0, 1, R > 0.001 ? (-s * z) / R : 0).normalize();
          vel.crossVectors(d.w, r).add(d.v);
          const vn = vel.dot(n);
          d.p.addScaledVector(n, pen * n.y * 0.35);
          if (vn < 0) {
            tmp.crossVectors(r, n);
            const e = vn < -2.2 ? 0.34 : 0, jn = (-(1 + e) * vn) / (im + tmp.lengthSq() * ii);
            if (vn < -2.4) hits.push([T, Math.min(1, -vn / 14)]);
            push(d, r, n, jn);
            t.copy(vel).addScaledVector(n, -vn);
            const tl = t.length();
            if (tl > 0.001) { t.multiplyScalar(-1 / tl); tmp.crossVectors(r, t); push(d, r, t, Math.min(0.32 * jn, tl / (im + tmp.lengthSq() * ii))); }
          }
        }
        // ふちの外へは、出さない（「ションベン」は、なし）
        const R = Math.hypot(d.p.x, d.p.z);
        if (R > RIM - 0.45 && d.p.y < DEPTH + 1.4) { const o = (d.v.x * d.p.x + d.v.z * d.p.z) / R; if (o > 0) { d.v.x -= (1.5 * o * d.p.x) / R; d.v.z -= (1.5 * o * d.p.z) / R; } }
      }
      for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
        const A = dice[a], B = dice[b];
        n.subVectors(B.p, A.p); const L = n.length(), min = S * 1.2;
        if (L >= min || L < 0.001) continue;
        n.multiplyScalar(1 / L);
        A.p.addScaledVector(n, -(min - L) * 0.3); B.p.addScaledVector(n, (min - L) * 0.3);
        const vn = B.v.dot(n) - A.v.dot(n);
        if (vn < 0) { if (vn < -3) hits.push([T, 0.5]); A.v.addScaledVector(n, vn * 0.62); B.v.addScaledVector(n, -vn * 0.62); A.w.multiplyScalar(0.94); B.w.multiplyScalar(0.94); }
      }
      for (const d of dice) {
        const low = d.p.y < bowlY(Math.hypot(d.p.x, d.p.z)) + S;
        d.v.multiplyScalar(low ? 0.9965 : 1); d.w.multiplyScalar(low ? 0.991 : 0.9995);
        d.p.addScaledVector(d.v, STEP);
        const wl = d.w.length();
        if (wl > 0.0001) { dq.setFromAxisAngle(tmp.copy(d.w).multiplyScalar(1 / wl), wl * STEP); d.q.premultiply(dq).normalize(); }
        energy += d.v.lengthSq() + d.w.lengthSq() * 0.1;
      }
      if (k % 4 === 0) rec.push(dice.map((d) => [d.p.clone(), d.q.clone()]));
      calm = energy < 0.5 ? calm + 1 : 0;
      if (calm > 24 && T > 0.7) break;
    }
    return { rec, hits };
  }

  // いちばん近い「平らに置いた向き」。むき（たて軸まわり）は、そのまま残す
  const FACES = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  function flatten(q) {
    let best = 0, by = -2;
    FACES.forEach((f, i) => { const y = new THREE.Vector3(...f).applyQuaternion(q).y; if (y > by) { by = y; best = i; } });
    const up = new THREE.Vector3(...FACES[best]).applyQuaternion(q);
    return { face: best, q: new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(0, 1, 0)).multiply(q) };
  }

  /* ───── サイコロの形：角の丸い立方体に、目を1つずつ描く（1は、赤くて大きい） ───── */
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  function pipMats() {
    const out = [null];
    for (let v = 1; v <= 6; v++) {
      const draw = (x, bump) => {
        x.fillStyle = bump ? '#fff' : '#f2ecda'; x.fillRect(0, 0, 256, 256);
        for (const [a, b] of PIPS[v]) {
          const cx = 128 + a * 62, cy = 128 + b * 62, r = v === 1 ? 46 : 24;
          if (bump) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, '#000'); g.addColorStop(0.75, '#555'); g.addColorStop(1, '#fff'); x.fillStyle = g; } else x.fillStyle = v === 1 ? '#b3221a' : '#1c1512';
          x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
        }
      };
      out.push(new THREE.MeshStandardMaterial({ map: paint(256, 256, (x) => draw(x, false)), bumpMap: paint(256, 256, (x) => draw(x, true), false), bumpScale: 0.03, roughness: 0.28, metalness: 0, envMapIntensity: 0.5 }));
    }
    return out;
  }
  function dieGeo() {                                        // 立方体を細かく割り、角を球に寄せる
    const g = new THREE.BoxGeometry(S, S, S, 10, 10, 10), p = g.attributes.position, nn = g.attributes.normal, r = S * 0.16, c = H - r, v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      q.set(Math.max(-c, Math.min(c, v.x)), Math.max(-c, Math.min(c, v.y)), Math.max(-c, Math.min(c, v.z)));
      v.sub(q); if (v.lengthSq() > 1e-8) { v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(q); p.setXYZ(i, v.x, v.y, v.z); }
    }
    return g;
  }
  // BoxGeometry の面の順（+x,-x,+y,-y,+z,-z）に、向かい合わせが7になるよう、目を割り当てる
  function layout(upFace, value) {
    const slot = [2, 3, 0, 1, 4, 5][upFace];                 // FACES の番号 → BoxGeometry の番号
    const val = new Array(6), opp = (i) => i ^ 1;
    val[slot] = value; val[opp(slot)] = 7 - value;
    const rest = [0, 2, 4].filter((i) => i !== slot && i !== opp(slot)), left = [1, 2, 3].filter((x) => x !== value && x !== 7 - value);
    if (Math.random() < 0.5) left.reverse();
    rest.forEach((i, k) => { const flip = Math.random() < 0.5; val[i] = flip ? left[k] : 7 - left[k]; val[opp(i)] = 7 - val[i]; });
    return val;
  }

  /* ───── 絵付け ───── */
  // 丼の外側と内側：染付の青。ふちに雷文、胴に青海波
  const BLUE = '#27477e', PORC = '#ece7d8';
  function meander(x, x0, y, w, n) {
    const s = w / n; x.strokeStyle = BLUE; x.lineWidth = s * 0.1; x.lineJoin = 'miter';
    for (let i = 0; i < n; i++) { const a = x0 + i * s, u = s * 0.14; x.beginPath(); x.moveTo(a, y + s * 0.86); x.lineTo(a, y); x.lineTo(a + s * 0.82, y); x.lineTo(a + s * 0.82, y + s * 0.7); x.lineTo(a + u * 1.6, y + s * 0.7); x.lineTo(a + u * 1.6, y + s * 0.26); x.lineTo(a + s * 0.56, y + s * 0.26); x.lineTo(a + s * 0.56, y + s * 0.48); x.lineTo(a + u * 2.9, y + s * 0.48); x.stroke(); }
  }
  const inTex = () => paint(2048, 512, (x, w, h) => {          // 上がふち、下が底
    x.fillStyle = PORC; x.fillRect(0, 0, w, h);
    x.fillStyle = BLUE; x.fillRect(0, 6, w, 12); x.fillRect(0, 100, w, 6); x.fillRect(0, 112, w, 3);
    meander(x, 0, 28, w, 30);
    const rnd = seeded(3);
    for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(110,90,60,${rnd() * 0.05})`; x.beginPath(); x.ellipse(rnd() * w, 130 + rnd() * 380, 30 + rnd() * 120, 6 + rnd() * 30, 0, 0, TAU); x.fill(); }
  });
  const floorTex = () => paint(512, 512, (x, w) => {           // 底の丸の中：寿
    x.fillStyle = PORC; x.fillRect(0, 0, w, w); x.strokeStyle = BLUE;
    x.lineWidth = 7; x.beginPath(); x.arc(256, 256, 178, 0, TAU); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(256, 256, 164, 0, TAU); x.stroke();
    x.save(); x.translate(256, 262); x.font = '900 190px "Hiragino Mincho ProN", "Yu Mincho", "MS PMincho", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = BLUE; x.globalAlpha = 0.85; x.fillText('寿', 0, 0); x.restore();
  });
  const outTex = () => paint(2048, 300, (x, w, h) => {
    x.fillStyle = PORC; x.fillRect(0, 0, w, h); x.fillStyle = BLUE; x.fillRect(0, 0, w, 10);
    const r = 46;
    for (let row = 0; row < 6; row++) for (let i = -1; i < w / (r * 2) + 1; i++) { const cx = i * r * 2 + (row % 2) * r, cy = 96 + row * r * 0.62; for (const [q, c] of [[r, BLUE], [r * 0.86, PORC], [r * 0.64, BLUE], [r * 0.5, PORC], [r * 0.28, BLUE]]) { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, q, Math.PI, 0); x.fill(); } }
  });
  const tatami = () => paint(1024, 1024, (x, w, h) => {
    const rnd = seeded(15); x.fillStyle = '#8c8a52'; x.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 5) { for (let i = 0; i < w; i += 40 + rnd() * 60) { x.fillStyle = rnd() < 0.5 ? `rgba(60,58,24,${rnd() * 0.32})` : `rgba(214,206,140,${rnd() * 0.22})`; x.fillRect(i, y, 60 + rnd() * 60, 3.4); } }
    for (const px of [0, w / 2]) { x.fillStyle = '#1d2b26'; x.fillRect(px - 22, 0, 44, h); for (let y = 0; y < h; y += 40) { x.fillStyle = '#7d6f35'; x.beginPath(); x.moveTo(px, y + 4); x.lineTo(px + 13, y + 20); x.lineTo(px, y + 36); x.lineTo(px - 13, y + 20); x.fill(); } }
  });
  const table = () => paint(2048, 1024, (x, w, h) => {
    wood(x, w, h, 41, '#4c2f1c'); x.fillStyle = 'rgba(40,30,22,.28)'; x.fillRect(0, 0, w, h);
    const g = x.createRadialGradient(w / 2, h * 0.5, 120, w / 2, h * 0.5, 460); g.addColorStop(0, 'rgba(255,196,120,.2)'); g.addColorStop(1, 'rgba(255,196,120,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(240,220,180,.16)'; x.lineWidth = 7;    // コップの輪じみ
    for (const [a, b, r] of [[330, 300, 74], [372, 340, 74], [1690, 720, 60]]) { x.beginPath(); x.arc(a, b, r, 0.4, 5.6); x.stroke(); }
    const rnd = seeded(2); for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(20,8,2,${0.1 + rnd() * 0.25})`; x.lineWidth = 1 + rnd() * 2; const px = rnd() * w, py = rnd() * h, a = rnd() * 6, l = 20 + rnd() * 100; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  });
  const shoji = () => paint(1024, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8a6a3c'); g.addColorStop(1, '#5c4022'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#2a170b'; for (let i = 0; i <= 8; i++) x.fillRect(i * 128 - (i % 4 ? 4 : 12), 0, i % 4 ? 8 : 24, h); for (let i = 0; i < 5; i++) x.fillRect(0, i * 112, w, 7);
  });

  /* ───── 相手をする親：ねじり鉢巻と、腹巻のペンギン ───── */
  function dealer(scene) {
    const g = Figures.penguin({ body: 0x1c2740, belly: 0xefe6d0, band: 'hachimaki', haramaki: true });
    g.root.scale.setScalar(1.75); g.root.position.set(-0.4, -1.5, -7.9); scene.add(g.root);
    return g;
  }

  let stage = null, A = null;
  const st = { play: null, look: 'idle', lookT: 0, warm: 1, big: 0, reach: 0 };

  function build() {
    const scene = new THREE.Scene();
    scene.background = lin(0x140b06); scene.environment = Stage.env('zashiki'); scene.fog = new THREE.Fog(lin(0x140b06), 22, 46);
    const camera = new THREE.PerspectiveCamera(36, 360 / 330, 0.5, 90);
    scene.add(new THREE.HemisphereLight(lin(0xffd9a0), lin(0x2c1608), 0.32));
    const key = Stage.sun(scene, { pos: [2.2, 17, 4.5], at: [0, 0, 0], r: 11, far: 34, k: 1.45, color: 0xffd6a0, nb: 0.02 });
    const bulb = Stage.lamp(scene, 0xffb45e, 1.5, 34, 0, 10.5, -1.5, 1.4);
    const { slab, box, cyl, lathe } = Stage;

    Stage.plane(46, 46, Stage.mat.print(tatami(), { roughness: 0.95 }), scene, 0, -5.4, -6, -Math.PI / 2);
    Stage.plane(38, 17, Stage.mat.lit(shoji(), 0.16, { roughness: 0.9 }), scene, 0, 3, -20);
    // ちゃぶ台
    const top = new THREE.Mesh(new THREE.CylinderGeometry(10.4, 10.2, 0.7, 72), [Stage.mat.print(table(), { roughness: 0.32, envMapIntensity: 0.7 }), Stage.mat.print(table(), { roughness: 0.32, envMapIntensity: 0.7 }), Stage.mat.print(table())]);
    { const uv = top.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) if (top.geometry.attributes.normal.getY(i) > 0.9) uv.setXY(i, uv.getX(i), uv.getY(i)); }
    top.position.y = -1.17; top.receiveShadow = top.castShadow = true; scene.add(top);

    // 丼
    const pin = [], pout = [];
    for (let i = 0; i <= 26; i++) { const r = FLAT * 0.98 + ((RIM - FLAT * 0.98) * i) / 26; pin.push([r, bowlY(r)]); }
    for (let i = 0; i <= 22; i++) { const k = i / 22, r = 1.55 + (RIM + 0.14 - 1.55) * Math.pow(k, 0.72); pout.push([r, -0.62 + (DEPTH + 0.62) * Math.pow(k, 1.55)]); }
    const glaze = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.16, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.55, side: THREE.DoubleSide });
    const inner = new THREE.Mesh(lathe(pin, 96), glaze(inTex())); const outer = new THREE.Mesh(lathe(pout, 96), glaze(outTex()));
    const base = new THREE.Mesh(new THREE.CircleGeometry(FLAT, 64), glaze(floorTex())); base.rotation.x = -Math.PI / 2; base.position.y = 0.004;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM + 0.07, 0.085, 12, 96), new THREE.MeshPhysicalMaterial({ color: lin(0x27477e), roughness: 0.15, clearcoat: 0.8 })); rim.rotation.x = Math.PI / 2; rim.position.y = DEPTH;
    const foot = new THREE.Mesh(cyl(1.6, 0.4, 48, 1.7), new THREE.MeshStandardMaterial({ color: lin(0xb9ab8a), roughness: 0.8 })); foot.position.y = -0.63;
    for (const m of [inner, outer, base, rim, foot]) { m.castShadow = m !== inner && m !== base; m.receiveShadow = true; scene.add(m); }

    // 台の上の小物：湯のみ、裏返した札、メダルの山
    const plas = Stage.bin();
    plas.add(slab(1.5, 2.3, 0.05, 0.12, 0.02), lin(0x7c1f16), -6.7, -0.76, 1.5, -Math.PI / 2, 0, 0.5); plas.add(slab(1.5, 2.3, 0.05, 0.12, 0.02), lin(0x15120f), -6.2, -0.7, 2.1, -Math.PI / 2, 0, 0.15);
    plas.mesh(Stage.mat.plastic({ roughness: 0.6 }), scene);
    const cup = new THREE.Mesh(lathe([[0.001, 0], [0.72, 0], [0.8, 0.12], [0.86, 1.5], [0.78, 1.52], [0.72, 1.2], [0.001, 1.18]], 40), new THREE.MeshPhysicalMaterial({ color: lin(0x3d5a4c), roughness: 0.4, clearcoat: 0.5 })); cup.position.set(-6.4, -0.82, -3); cup.castShadow = true; scene.add(cup);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.74, 32), new THREE.MeshStandardMaterial({ color: lin(0x8a8a2e), roughness: 0.1 })); tea.rotation.x = -Math.PI / 2; tea.position.set(-6.4, 0.42, -3); scene.add(tea);

    // 賭けたメダル（手前）と、親のメダル（奥）。高さは、賭けた額と勝ち負けで変わる
    const mg = Stage.medalGeo(0.62, 0.13, 26), rnd = seeded(4);
    const pile = (x, z, max) => { const m = new THREE.InstancedMesh(mg, Stage.medalMat(1), max), d = new THREE.Object3D(); for (let i = 0; i < max; i++) { const col = i % 3; d.position.set(x + (col - 1) * 1.36 + (rnd() - 0.5) * 0.1, -0.75 + Math.floor(i / 3) * 0.135, z + (col === 1 ? 0.55 : 0) + (rnd() - 0.5) * 0.1); d.rotation.set(0, rnd() * 6, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); } m.castShadow = m.receiveShadow = true; m.count = 0; scene.add(m); return m; };
    const mine = pile(5.6, 4.0, 90), his = pile(4.6, -5.2, 90); his.count = 42;

    // 裸電球の笠
    const shade = new THREE.Mesh(lathe([[2.6, 0], [1.4, 1.1], [0.35, 1.5], [0.3, 1.9]], 40), new THREE.MeshStandardMaterial({ color: lin(0xd8cfb4), roughness: 0.5, side: THREE.DoubleSide })); shade.position.set(0, 11.6, -2); scene.add(shade);

    const mats = pipMats(), geo = dieGeo();
    const dice = [0, 1, 2].map((i) => { const m = new THREE.Mesh(geo, [1, 6, 2, 5, 3, 4].map((v) => mats[v])); m.castShadow = m.receiveShadow = true; m.position.set((i - 1) * 1.1, H, i === 1 ? -0.5 : 0.35); m.rotation.y = i * 0.7; scene.add(m); return m; });
    const boss = dealer(scene);
    const paper = Stage.paperShower(scene, 0.34, Stage.small ? 90 : 170, -0.8, 8);
    const coins = Stage.medalShower(scene, 0.5, 60, -0.74, 30);
    A = { dice, mats, boss, mine, his, paper, coins };

    let zoom = 0, sx = 0, sz = 0;
    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        const p = st.play;
        if (p) {
          // 2つがそろっていて、残り1つが転がっている間は、ゆっくり見せる
          const left = p.dur - p.t, slow = p.reach && p.t > p.dur * 0.52 ? 0.42 : 1;
          p.t += dt * slow;
          while (p.h < p.hits.length && p.hits[p.h][0] <= p.t) { Sfx.dieHit(p.hits[p.h][1]); p.h++; }
          if (p.reach && !p.said && p.t > p.dur * 0.52) { p.said = true; Sfx.reach(); }
          const f = Math.min(p.rec.length - 1, p.t * 60), i0 = Math.floor(f), i1 = Math.min(p.rec.length - 1, i0 + 1), k = f - i0;
          const settle = Stage.clamp01((p.t - p.dur) / 0.16);
          dice.forEach((m, i) => {
            const a = p.rec[i0][i], b = p.rec[i1][i];
            m.position.lerpVectors(a[0], b[0], k); m.quaternion.slerpQuaternions(a[1], b[1], k);
            if (settle > 0) { m.quaternion.slerp(p.end[i].q, settle); m.position.lerp(p.end[i].p, settle); }
          });
          if (left <= -0.17) { st.play = null; const cb = p.done; cb(); }
        }
        for (const k of ['big', 'lookT', 'reach']) st[k] = Math.max(0, st[k] - dt);
        const want = p && p.t > 0.45 ? (p.reach ? 0.85 : 0.5) : st.big > 0 ? 0.4 : 0;
        zoom += (want - zoom) * Math.min(1, dt * (p ? 3 : 1.8));
        const tx = p ? dice[p.last].position.x * 0.35 : 0, tz = p ? dice[p.last].position.z * 0.35 : 0;
        sx += (tx - sx) * Math.min(1, dt * 4); sz += (tz - sz) * Math.min(1, dt * 4);
        camera.position.set(Math.sin(t * 0.22) * 0.35 + sx * zoom, 10.9 - zoom * 1.0, 15.6 - zoom * 5);
        camera.lookAt(sx * zoom, 1.0 - zoom * 0.8, -2.0 + zoom * 1.9 + sz * zoom);
        bulb.intensity = 1.5 + Math.sin(t * 13) * 0.02 + (st.big > 0 ? 0.6 : 0);
        shade.rotation.z = Math.sin(t * 0.9) * 0.015;
        boss.pose(st.look, t, dt, dice);
        paper.tick(dt); coins.tick(dt);
        key.intensity = 1.45;
      },
    };
  }

  return {
    init() { stage = Stage.define({ host: '#dcBox', w: 360, h: 330, build }); },
    show: () => stage.show(),
    hide: () => stage.hide(),
    get ok() { return !!stage && stage.ok; },
    stake(bet) { if (A) A.mine.count = Math.min(90, Math.max(3, Math.round(3 + Math.log10(bet) * 11))); },
    // values の目が出るように、転がす。終わったら done。おおよその長さ（秒）を返す
    roll(values, who, done) {
      let sim = simulate();
      for (let k = 0; k < 4 && sim.rec.length > 60 * 2.6; k++) sim = simulate();          // 長引いたら、投げ直す
      const lastPose = sim.rec[sim.rec.length - 1], end = lastPose.map(([p, q]) => { const f = flatten(q); return { face: f.face, q: f.q, p: p.clone() }; });
      // 止まる場所：重ならないように離し、底の平らなところへ
      for (let k = 0; k < 30; k++) {
        for (const e of end) { const r = Math.hypot(e.p.x, e.p.z), m = FLAT - H * 0.7; if (r > m) { e.p.x *= m / r; e.p.z *= m / r; } }
        for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) { const dx = end[b].p.x - end[a].p.x, dz = end[b].p.z - end[a].p.z, L = Math.hypot(dx, dz) || 0.01, m = S * 1.32; if (L < m) { const o = (m - L) / 2 / L; end[a].p.x -= dx * o; end[a].p.z -= dz * o; end[b].p.x += dx * o; end[b].p.z += dz * o; } }
      }
      end.forEach((e, i) => { e.p.y = H + 0.005; A.dice[i].material = layout(e.face, values[i]).map((v) => A.mats[v]); });
      const dur = (sim.rec.length - 1) / 60;
      // 最後まで動いているサイコロと、先に止まった2つ
      const lastMove = [0, 1, 2].map((i) => { let f = sim.rec.length - 1; while (f > 0 && sim.rec[f][i][0].distanceTo(end[i].p) < 0.25 && sim.rec[f][i][1].angleTo(end[i].q) < 0.3) f--; return f; });
      const lastDie = lastMove.indexOf(Math.max(...lastMove)), two = values.filter((_, i) => i !== lastDie);
      const reach = who === 'player' && (two[0] === two[1] || [...two].sort().join() === '4,5' || [...two].sort().join() === '5,6' || [...two].sort().join() === '4,6');
      st.play = { ...sim, t: 0, h: 0, dur, end, done, last: lastDie, reach };
      st.look = who === 'dealer' ? 'throw' : 'watch';
      return dur * (reach ? 1.7 : 1) + 0.2;
    },
    cancel() { st.play = null; },
    look(m) { st.look = m; },
    win(mult) {
      st.look = 'lose'; if (!A) return;
      A.his.count = Math.max(6, A.his.count - 4 * mult); A.mine.count = Math.min(90, A.mine.count + 6 * mult);
      A.coins.emit(8 + mult * 8, [4.6, 1.5, -4.6], { spread: [1.5, 0.4, 0.6], up: 10, out: 1.5, dir: [0.8, 0, 9], every: 0.03, life: 2.6 });
      if (mult >= 3) { st.big = 5; A.paper.emit(mult >= 5 ? 165 : 90, [0, 11, 0], { spread: [15, 1, 11], up: 0, out: 2, every: 0.02, life: 6 }); }
    },
    lose() { st.look = 'win'; if (A) { A.mine.count = 0; A.his.count = Math.min(90, A.his.count + 6); } },
  };
})();
