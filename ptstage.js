'use strict';

/*
 * お楽しみ会の会場（3D）。どの種目も、同じ体育館の中に、手作りの書き割りと道具を並べて遊ぶ。
 *   PartyStage.set(id, 種目の絵) : ptset1.js〜ptset4.js が登録する。
 *     { one: ひとことの遊び方, how: [遊び方], ctl: 操作, icon(x), build(S) → { root, cam, fresh(R), ev(種類, …), draw(R, dt, t), top: 真上に近い所から見る } }
 *     ctl: { stick: スティックを使う, btn: [[k, 文字], …], pick: [文字, …] }。役で変わるときは R から返す関数
 *   PartyStage.open(b) : 会場を作って、{ scene, camera, use(id), … } を返す（partyui.js が使う）
 */
const PartyStage = (() => {
  const { lin, paint, TAU, box, cyl, ball, slab, plane } = Stage, { mat, wash, cut, brush, tooth, kanban, seeded } = Craft, PI = Math.PI, SETS = {};
  const BODY = [0xa83a26, 0x2b6098, 0xbd8620, 0x35794a], CAP = [0xe04a30, 0x3a80c4, 0xf0b832, 0x449a5c], INK = '#2b1a10';
  const M = {}, once = (k, f) => M[k] || (M[k] = f()), std = (o) => new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.25, ...o });
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');

  /* ───── 選手 ───── */
  // 体育の帽子。つばは前
  function cap(p, c) { const b = Stage.bin(); b.add(new THREE.SphereGeometry(0.665, 26, 12, 0, TAU, 0, PI * 0.44), c, 0, 0.03, 0.0, -0.1); b.add(ball(0.42, 20, 10), c, 0, 0.2, 0.44, 0.16, 0, 0, [1.05, 0.12, 0.86]); b.add(ball(0.07, 10, 8), 0xf5ecd8, 0, 0.68, -0.07); const m = b.mesh(mat('cloth'), p.head); m.castShadow = true; return m; }
  function pen(i, parent, s = 0.5) { const p = Figures.penguin({ body: BODY[i] }); Craft.hariko(p.root); cap(p, CAP[i]); p.root.scale.setScalar(s); if (parent) parent.add(p.root); p.i = i; p.st = 0; return p; }
  function extra(parent, o, s, x, y, z, ry = 0, wear) { return Matsuri.pen(parent, o, s, x, y, z, ry, wear); }
  // 走る・歩く：体をゆらし、足を交互に出す。sp: 1秒あたりの歩数
  function walk(p, sp, dt, k = 1) { const was = p.st || 0; p.st = was + sp * dt; const a = p.st * PI, on = Math.min(1, sp / 2) * k; p.fl.rotation.x = Math.sin(a) * 0.9 * on; p.fr.rotation.x = -Math.sin(a) * 0.9 * on; p.tilt.rotation.z = Math.sin(a) * 0.13 * on; p.tilt.position.y = Math.abs(Math.sin(a)) * 0.16 * on; return Math.floor(was) !== Math.floor(p.st); }
  const face = (p, a, dt, k = 12) => { let d = (a - p.root.rotation.y) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; p.root.rotation.y += d * Math.min(1, dt * k); };
  const still = (p) => { p.root.rotation.set(0, 0, 0); p.root.scale.setScalar(0.5); p.tilt.rotation.z = 0; p.tilt.position.set(0, 0, 0); p.fl.rotation.x = p.fr.rotation.x = 0; p.root.visible = true; };
  const horns = (p) => { const b = Stage.bin(); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.13, 0.5, 12), 0xf2c23a, s * 0.32, 0.78, 0.1, 0.1, 0, -s * 0.3); const m = b.mesh(mat('paint'), p.head); m.visible = false; return m; };

  /* ───── 絵と部品 ───── */
  const tex = (w, h, seed, draw) => paint(w, h, (x) => { const q = seeded(seed); draw(x, w, h, q); tooth(x, w, h, q); });
  // 書き割り：板に描いた絵を、木の足で立てる
  function flat(parent, w, h, y, z, draw, o = {}) {
    const W = o.px || 1400, p = plane(w, h, std({ map: tex(W, Math.round((W * h) / w), o.seed || 5, draw), envMapIntensity: 0.12, emissive: lin(0xffffff), emissiveIntensity: 0 }), parent, 0, y, z), b = Stage.bin(); p.castShadow = true;
    b.add(box(w + 0.2, 0.16, 0.12), 0xb98a54, 0, y + h / 2 + 0.04, z - 0.03); for (const s of [-1, 1]) { b.add(box(0.16, h + 0.2, 0.12), 0xb98a54, s * (w / 2 + 0.04), y, z - 0.03); b.add(box(0.12, h * 0.8, 0.12), 0x9a6f40, s * w * 0.36, Math.cos(0.42) * h * 0.4, z - 0.16 - Math.sin(0.42) * h * 0.4, 0.42); } b.mesh(mat('wood'), parent); return p;
  }
  const sky = (x, w, h, q, G, cs = [['#7fb9cf', '#8ac3d6', '#74aec6'], ['#a6d3d8', '#b0dadc', '#9ac9d0'], ['#cfe4d2', '#d8ead8', '#c4dbc8']]) => { const H = (h * G) / cs.length; cs.forEach((c, i) => wash(x, 0, i * H, w, H + 3, c, q, 54)); };
  const cloud = (x, cx, cy, r, q) => { for (let j = 0; j < 10; j++) { x.fillStyle = j < 4 ? '#dbe6e2' : '#fbf6e8'; x.beginPath(); x.ellipse(cx + (j % 5 - 2) * r * 0.7 + q() * r * 0.3, cy - (j > 3 ? r * 0.28 : 0) - Math.sin(((j % 5) / 4) * PI) * r * 0.55, r * (0.6 + q() * 0.3), r * 0.5, 0, 0, TAU); x.fill(); } };
  const mat2 = (parent, w, d, x, y, z, cs, o = {}) => { const p = plane(w, d, std({ map: tex(o.px || 700, Math.round(((o.px || 700) * d) / w), o.seed || 3, o.draw || ((c, a, b, q) => { wash(c, 0, 0, a, b, cs, q, 46); c.strokeStyle = o.line || 'rgba(255,250,230,.8)'; c.lineWidth = 9; c.strokeRect(14, 14, a - 28, b - 28); })) }), parent, x, y, z, -PI / 2); return p; };
  // 書きかえられる札
  function label(parent, w, h, o = {}) { const W = 512, Hh = Math.round((W * h) / w), s = Stage.screen(W, Hh, (x, a, b, text, c, bg) => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, a, b); x.strokeStyle = INK; x.lineWidth = 10; x.strokeRect(5, 5, a - 10, b - 10); } x.textAlign = 'center'; x.textBaseline = 'middle'; const L = String(text), size = Math.min(b * 0.84, (a * 0.94) / Math.max(1, [...L].reduce((n, ch) => n + (ch.charCodeAt(0) < 128 ? 0.62 : 1), 0))); x.font = `900 ${size}px ${Type.sign}`; if (!bg) { x.lineJoin = 'round'; x.lineWidth = size * 0.15; x.strokeStyle = '#1c1410'; x.strokeText(L, a / 2, b * 0.54); } x.fillStyle = c; x.fillText(L, a / 2, b * 0.54); }); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: s.tex, transparent: true, depthTest: !o.top, toneMapped: false, fog: false })); if (o.top) p.renderOrder = 6; p.visible = false; parent.add(p); p.put = (t, c = '#fff6dc', bg = '') => { p.visible = t !== ''; if (t !== '') s.set(t, c, bg); }; return p; }
  const shade = (parent, r, c, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.74, r, 34), new THREE.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: o, depthWrite: false, toneMapped: false })); m.rotation.x = -PI / 2; parent.add(m); return m; };

  /* ───── 体育館 ───── */
  function gym(scene) {
    const up = new THREE.Group(); scene.add(up);                       // 天井まわり。上から見る種目では、かくす
    const small = Stage.small, P = Stage.bin(), W = Stage.bin(), T = Stage.bin(), Z0 = -31, Z1 = 19, X = 17, H = 11.5, D = Z1 - Z0, MZ = (Z0 + Z1) / 2;
    const fl = tex(small ? 1024 : 2048, small ? 1024 : 2048, 4, (x, w, h, q) => {
      const n = 30, s = w / n; for (let i = 0; i < n; i++) { let y = -q() * 300; while (y < h) { const l = h * (0.14 + q() * 0.12), c = ['#c8935a', '#d09c63', '#bf8950', '#c99058', '#d6a46c'][Math.floor(q() * 5)]; x.fillStyle = c; x.fillRect(i * s, y, s, l); brush(x, i * s + s / 2, y, i * s + s / 2, y + l, s * 0.8, 'rgba(120,70,30,.13)', q, 0.7); x.fillStyle = 'rgba(80,44,20,.5)'; x.fillRect(i * s, y, s, 2); y += l; } x.fillStyle = 'rgba(80,44,20,.42)'; x.fillRect(i * s, 0, 2, h); }
      const line = (c, l, f) => { x.strokeStyle = c; x.lineWidth = l * (w / 2048); x.beginPath(); f(); x.stroke(); }; line('#f3ead2', 14, () => { x.rect(w * 0.07, h * 0.05, w * 0.86, h * 0.9); x.moveTo(w * 0.07, h * 0.5); x.lineTo(w * 0.93, h * 0.5); x.moveTo(w * 0.5 + w * 0.13, h * 0.5); x.ellipse(w * 0.5, h * 0.5, w * 0.13, h * 0.09, 0, 0, TAU); }); line('#b8402a', 11, () => { x.rect(w * 0.19, h * 0.17, w * 0.62, h * 0.66); }); line('#2f6f86', 11, () => { x.rect(w * 0.36, h * 0.05, w * 0.28, h * 0.19); x.rect(w * 0.36, h * 0.76, w * 0.28, h * 0.19); });
    });
    plane(X * 2, D, new THREE.MeshStandardMaterial({ map: fl, roughness: 0.5, envMapIntensity: 0.45 }), scene, 0, 0, MZ, -PI / 2);
    // 壁：下は板、上はクリーム色と、高い窓
    const wt = tex(1024, 420, 9, (x, w, h, q) => { wash(x, 0, 0, w, h, ['#e6dcc2', '#ece3cb', '#ded3b7'], q, 50); for (let i = 0; i < 4; i++) { const a = i * 256 + 26; x.fillStyle = '#5d6f74'; x.fillRect(a, 26, 204, 116); for (let k = 0; k < 3; k++) { wash(x, a + 8 + k * 65, 34, 58, 100, ['#cfe6ea', '#dbeef0', '#c2dde4'], q, 24); } x.fillStyle = '#5d6f74'; x.fillRect(a, 80, 204, 7); } wash(x, 0, h * 0.66, w, h * 0.34, ['#b67f48', '#c08a52', '#ab7540'], q, 26); for (let i = 0; i < 32; i++) { x.fillStyle = 'rgba(84,48,20,.5)'; x.fillRect(i * 32, h * 0.66, 2.5, h * 0.34); } x.fillStyle = '#8a5a30'; x.fillRect(0, h * 0.65, w, 9); });
    const wall = (len, x, z, r) => { const t = wt.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.round(len / 15), 1); plane(len, H, std({ map: t }), scene, x, H / 2, z, 0, r); }; wall(X * 2, 0, Z0, 0); wall(X * 2, 0, Z1, PI); wall(D, -X, MZ, PI / 2); wall(D, X, MZ, -PI / 2);
    plane(X * 2, D, new THREE.MeshLambertMaterial({ color: lin(0x8f7a5c), emissive: lin(0x4a3c2a), emissiveIntensity: 0.6 }), up, 0, H, MZ, PI / 2); for (let i = 0; i < 7; i++) { const z = Z0 + 4 + i * 7; T.add(box(X * 2, 0.22, 0.24), 0x5f7d78, 0, H - 0.9, z); T.add(box(X * 2, 0.16, 0.2), 0x5f7d78, 0, H - 0.1, z); for (let k = 0; k < 17; k++) T.add(box(0.1, 1.25, 0.1), 0x6b8a84, -X + 1 + k * 2, H - 0.5, z, 0, 0, k % 2 ? 1.05 : -1.05); }
    { const L = []; for (const x of [-10, -3.4, 3.4, 10]) for (const z of [-22, -12, -2, 8]) { T.add(cyl(0.75, 0.42, 20, 0.35), 0x5a6a66, x, H - 1.35, z); L.push([x, H - 1.58, z]); } const m = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 20), new THREE.MeshBasicMaterial({ color: lin(0xfff2d4).multiplyScalar(1.5), toneMapped: false }), L.length), d = new THREE.Object3D(); L.forEach((p, i) => { d.position.set(...p); d.rotation.set(PI / 2, 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); up.add(m); }
    T.mesh(mat('tin'), up); const Q = Stage.bin();
    // 紅白の幕。奥と左右の壁の下半分
    const mk = tex(1024, 320, 12, (x, w, h, q) => Matsuri.maku(x, 0, 0, w, h * 0.96, q, 14)); const maku = (len, x, z, r) => { const t = mk.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.round(len / 9), 1); plane(len, 3.1, std({ map: t }), scene, x, 2.0, z, 0, r); }; maku(X * 2, 0, Z0 + 0.12, 0); maku(D, -X + 0.12, MZ, PI / 2); maku(D, X - 0.12, MZ, -PI / 2);
    // バスケットのゴール
    for (const s of [-1, 1]) { const z = MZ + s * (D / 2 - 1.1), f = -s; Q.add(cyl(0.12, 2.2, 12), 0x5f7d78, 0, 6.2, z - f * 0.3, PI / 2); P.add(box(3.0, 1.9, 0.1), 0xf4ecd8, 0, 6.3, z + f * 0.8); for (const [w, h, x, y] of [[1.1, 0.07, 0, 6.55], [1.1, 0.07, 0, 5.8], [0.07, 0.8, -0.55, 6.17], [0.07, 0.8, 0.55, 6.17]]) P.add(box(w, h, 0.04), 0xc4402a, x, y, z + f * 0.87); P.add(new THREE.TorusGeometry(0.42, 0.045, 8, 26), 0xd8602a, 0, 5.6, z + f * 1.35, PI / 2); }
    // 折り紙の輪かざりと、三角の旗
    { const L = [], C = [0xd8482e, 0xf0b832, 0x4a90b8, 0x5aa06a, 0xe88aa0, 0xf4ecd8]; const chain = (a, b, sag, n) => { for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; L.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * PI) * sag, a[2] + (b[2] - a[2]) * k, i]); } }; for (const [z, y] of [[-14, 9.2], [-4, 8.7], [6, 9.2]]) { chain([-X, y, z], [0, y - 0.3, z + 2], 1.2, 44); chain([0, y - 0.3, z + 2], [X, y, z], 1.2, 44); } const g = new THREE.TorusGeometry(0.24, 0.07, 6, 16), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.2 }), L.length), d = new THREE.Object3D(); L.forEach(([x, y, z, i], n) => { d.position.set(x, y, z); d.rotation.set(i % 2 ? 0 : PI / 2, i % 2 ? PI / 2 * 0 : 0, 0.2); d.scale.set(1, 1, 1.7); d.updateMatrix(); m.setMatrixAt(n, d.matrix); m.setColorAt(n, lin(C[i % 6])); }); up.add(m); }
    // ろくぼく・とびばこ・マットの山・パイプいす
    for (const s of [-1, 1]) for (const z of [-20, -16, 10]) { for (const e of [-1, 0, 1]) W.add(box(0.14, 5, 0.12), 0xb07c44, s * (X - 0.4), 2.7, z + e * 1.4); for (let i = 0; i < 12; i++) W.add(cyl(0.045, 2.8, 8), 0xd0a064, s * (X - 0.5), 0.5 + i * 0.4, z, PI / 2); }
    for (const [x, z, n] of [[-13.6, -8, 5], [13.4, -9, 4]]) for (let i = 0; i < n; i++) W.add(box(2.6 - i * 0.16, 0.42, 1.3 - i * 0.08), i === n - 1 ? 0xe9e0c8 : 0xc79458, x, 0.22 + i * 0.44, z); for (let i = 0; i < 6; i++) { P.add(slab(3.2, 2.0, 0.24, 0.08, 0.05), [0x3f8a7a, 0x4b9484, 0xc05a3a][i % 3], 13.2, 0.14 + i * 0.25, 3, PI / 2, 0, 0.03 * i); P.add(slab(3.2, 2.0, 0.24, 0.08, 0.05), [0x3f6f9a, 0x4b7ba6][i % 2], -13.4, 0.14 + i * 0.25, 5, PI / 2, 0, -0.03 * i); }
    P.mesh(mat('paint'), scene); W.mesh(mat('wood'), scene); Q.mesh(mat('tin'), scene);
    // 横だんまく
    const bn = plane(13, 1.9, std({ map: tex(1400, 205, 7, (x, w, h, q) => { wash(x, 0, 0, w, h, ['#f6efdc', '#efe6cf'], q, 40); [...'お楽しみ会'].forEach((c, i) => kanban(x, c, 250 + i * 225, h * 0.52, 176, ['#c8402a', '#2f6ea8', '#d08a18', '#3b8f52', '#c8402a'][i], '#f6efdc', q)); }) }), up, 0, 8.0, -9.6); bn.castShadow = false;
    up.traverse((o) => { o.castShadow = false; });      // 天井の明かりの影が、書き割りに落ちないように
    return { up };
  }

  function open(b, camera0) {
    const scene = new THREE.Scene(), camera = camera0 || new THREE.PerspectiveCamera(42, 400 / 310, 0.5, 120); scene.background = lin(0x6a553c); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0xb79c74), 34, 92);
    const hemi = new THREE.HemisphereLight(lin(0xfff6e4), lin(0x9a6f42), 0.9); scene.add(hemi); const sun = Stage.sun(scene, { pos: [-6, 17, 10], at: [0, 0, 0], r: 11, far: 48, k: 1.15, nb: 0.03 }), lamp = Stage.lamp(scene, 0xffe0b0, 0.7, 26, 0, 7, 6), G = gym(scene);
    const pens = [0, 1, 2, 3].map((i) => pen(i, null)), hs = pens.map(horns), tag = label(scene, 1.5, 0.72, { top: true }), dust = Craft.bits(scene, new THREE.DodecahedronGeometry(0.07, 0), std({ color: lin(0xe6cfa0) }), 70, 7), paper = Stage.paperShower(scene, 0.24, 90, 0.02, 5);
    const S = { scene, camera, pens, horns: hs, tag, dust, paper, b, cur: null, id: '', shake: 0, light: (h = 1, s = 1, l = 1) => { S.want = [0.9 * h, 1.15 * s, 0.7 * l]; }, want: [0.9, 1.15, 0.7], pop: (t, x, y, z, c = '') => { b.pop(t, x, y, z, c); const e = b.hud.lastElementChild; if (e && e.classList.contains('bt-pop')) { const h = Math.min(46, [...t].length * 5.5); e.style.left = `${Math.max(h, Math.min(100 - h, parseFloat(e.style.left)))}%`; } } };
    tag.put('きみ', '#fff6dc'); const made = {}, near = [], cp = new THREE.Vector3(), ca = new THREE.Vector3(), wp = new THREE.Vector3(), wa = new THREE.Vector3(); let first = true;
    S.use = (id) => {
      if (S.id === id) return; if (S.cur) S.cur.root.visible = false; if (!made[id]) { const v = SETS[id].build(S); scene.add(v.root); made[id] = v; } S.id = id; S.cur = made[id]; const w = near.indexOf(id); if (w >= 0) near.splice(w, 1); near.push(id); while (near.length > (Stage.small ? 3 : 5)) Stage.chill(made[near.shift()].root);      // 遊んでいない会場は、GPU から外す
      S.cur.root.visible = true; G.up.visible = !S.cur.top; S.light(); for (const p of pens) { still(p); hs[p.i].visible = false; if (p.root.parent !== S.cur.root) S.cur.root.add(p.root); } first = true;
    };
    S.frame = (dt, t, R) => {
      const v = S.cur; if (!v) return; v.draw(R, dt, t); const c = v.cam(R, t); wp.set(...c.p); wa.set(...c.a); const k = first ? 1 : Math.min(1, dt * (c.k || 6)); cp.lerp(wp, k); ca.lerp(wa, k); first = false; camera.position.copy(cp); if (S.shake > 0.002 && !Stage.calm) { camera.position.x += Math.sin(t * 61) * S.shake; camera.position.y += Math.sin(t * 47) * S.shake * 0.7; } S.shake *= Math.exp(-7 * dt); camera.lookAt(ca); if (camera.fov !== c.f) { camera.fov = c.f; camera.updateProjectionMatrix(); }
      const q = Math.min(1, dt * 5); hemi.intensity += (S.want[0] - hemi.intensity) * q; sun.intensity += (S.want[1] - sun.intensity) * q; lamp.intensity += (S.want[2] - lamp.intensity) * q;
      const m = pens[0]; if (tag.visible) { m.head.getWorldPosition(tag.position); tag.position.y += 0.86 + Math.sin(t * 5) * 0.05; tag.quaternion.copy(camera.quaternion); tag.scale.setScalar(Math.max(0.4, tag.position.distanceTo(camera.position) / 13)); } dust.tick(dt, 0.02); paper.tick(dt);
    };
    S.snap = () => { first = true; };
    return S;
  }

  return { SETS, set: (id, o) => { SETS[id] = o; }, open, pen, extra, walk, face, still, flat, sky, cloud, mat2, label, shade, tex, once, std, hex, cap, BODY, CAP, INK };
})();
