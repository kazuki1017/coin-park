'use strict';

/*
 * COIN PARK のフロア（Three.js）。歩いて、台を選ぶ。単位はメートル。
 * 台の形は、どれも、このサイトのゲームの筐体をもとにした、フロア用の簡単な模型。
 * 操作と、画面の部品は hall.js。ここは、部屋・台・お客・歩き方・カメラを受け持つ。
 */
const Hall3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint } = Stage;
  const ROOM = { x: 12, z0: -9.5, z1: 9 }, EYE = 1.55, R = 0.34;
  // ry: 正面の向き（0 で手前 +z）。w・d: 床をふさぐ大きさ
  const SPOTS = [
    { id: 'pusher', name: 'コインプッシャー', x: 0, z: 1.2, ry: 0, w: 2.8, d: 2.0, h: 2.7 },
    { id: 'horse', name: 'ペンギンダービー', x: 0, z: -7.6, ry: 0, w: 6.0, d: 3.2, h: 3.6 },
    { id: 'hyozan', name: '氷山クルーン', x: -7.4, z: -6.6, ry: 0, w: 2.6, d: 2.6, h: 3.4 },
    { id: 'bingo', name: 'ボール抽選', x: 7.4, z: -6.8, ry: 0, w: 2.6, d: 2.2, h: 3.3 },
    { id: 'slot', name: 'ペンギンスロット', x: -10.9, z: -1.2, ry: Math.PI / 2, w: 3.2, d: 1.5, h: 2.6 },
    { id: 'dice', name: 'チンチロ', x: -10.4, z: 4.6, ry: Math.PI / 2, w: 3.0, d: 2.6, h: 2.9 },
    { id: 'sushi', name: '流氷亭', x: 10.5, z: -1.2, ry: -Math.PI / 2, w: 3.2, d: 2.2, h: 2.9 },
    { id: 'zukan', name: '図鑑・ガチャ', x: 11.0, z: 4.6, ry: -Math.PI / 2, w: 3.0, d: 1.4, h: 2.5 },
    { id: 'toss', name: 'コイントス', x: -4.8, z: -1.6, ry: 0, w: 1.6, d: 1.6, h: 2.7 },
    { id: 'catch', name: 'メダルキャッチ', x: 4.8, z: -1.6, ry: 0, w: 1.8, d: 1.4, h: 2.7 },
    { id: 'rank', name: 'ランキング', x: -5.6, z: 8.7, ry: Math.PI, w: 3.4, d: 0.5, h: 2.6 },
    { id: 'quest', name: 'ミッション受付', x: 5.6, z: 8.0, ry: Math.PI, w: 3.4, d: 1.7, h: 2.6 },
  ];
  const by = Object.fromEntries(SPOTS.map((s) => [s.id, s]));
  const front = (s, m = 1.6, side = 0) => { const f = [Math.sin(s.ry), Math.cos(s.ry)], k = s.d / 2 + m; return [s.x + f[0] * k + f[1] * side, s.z + f[1] * k - f[0] * side]; };

  /* ───── ぶつかる所と、道さがし（0.5m のます目） ───── */
  const boxes = SPOTS.map((s) => { const turn = Math.abs(Math.sin(s.ry)) > 0.5; return [s.x, s.z, (turn ? s.d : s.w) / 2, (turn ? s.w : s.d) / 2]; });
  const free = (x, z, r = R) => Math.abs(x) < ROOM.x - r && z > ROOM.z0 + r && z < ROOM.z1 - r && !boxes.some((b) => Math.abs(x - b[0]) < b[2] + r && Math.abs(z - b[1]) < b[3] + r);
  const G = 0.5, NX = 48, NZ = 37, cx = (i) => -ROOM.x + (i + 0.5) * G, cz = (j) => ROOM.z0 + (j + 0.5) * G;
  const open = Array.from({ length: NX * NZ }, (_, k) => free(cx(k % NX), cz(Math.floor(k / NX))));
  function near(x, z) {                                    // いちばん近い、立てるます目
    let best = -1, bd = 1e9;
    for (let k = 0; k < open.length; k++) if (open[k]) { const d = (cx(k % NX) - x) ** 2 + (cz(Math.floor(k / NX)) - z) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12); for (let i = 0; i <= n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, R - 0.04)) return false; return true; };
  function route(from, to) {
    const goal = free(to[0], to[1]) ? to : (() => { const k = near(to[0], to[1]); return [cx(k % NX), cz(Math.floor(k / NX))]; })();
    if (clear(from, goal)) return [goal];
    const s = near(...from), e = near(...goal), prev = new Int32Array(open.length).fill(-1), q = [s];
    prev[s] = s;
    for (let h = 0; h < q.length && prev[e] < 0; h++) {
      const k = q[h], i = k % NX, j = Math.floor(k / NX);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = i + a, v = j + b, m = v * NX + u;
        if (u < 0 || v < 0 || u >= NX || v >= NZ || !open[m] || prev[m] >= 0) continue;
        if (a && b && (!open[j * NX + u] || !open[v * NX + i])) continue;
        prev[m] = k; q.push(m);
      }
    }
    if (prev[e] < 0) return [];
    const pts = [goal];
    for (let k = e; k !== s; k = prev[k]) pts.push([cx(k % NX), cz(Math.floor(k / NX))]);
    pts.reverse();
    const out = []; let at = from;                         // まっすぐ行ける所は、まとめる
    for (let i = 0; i < pts.length;) { let j = pts.length - 1; while (j > i && !clear(at, pts[j])) j--; out.push(pts[j]); at = pts[j]; i = j + 1; }
    return out;
  }

  /* ───── 自分の位置 ───── */
  const me = { x: 0, z: 7.4, yaw: 0, pitch: -0.05, path: [], goal: null, step: 0, fx: 0, fz: 0 };
  const key = { f: 0, s: 0, t: 0, run: false };
  let stage = null, V = null, zoom = null, back = 0, onEnter = () => {}, def = null;

  /* ───── 絵 ───── */
  const sign = (id) => paint(720, 208, (x) => { x.scale(2, 2); Decor.signs[id](x, 360, 104); });
  const panel = (s, a, b, size = 66) => paint(720, 208, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 8; x.strokeRect(12, 12, w - 24, h - 24); Stage.letters(x, s, w / 2, h * 0.54, size * 1.5, INK.cream, INK.brown, b); });

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0x120b0a); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0x2a1712), 18, 44);
    const camera = new THREE.PerspectiveCamera(64, def.w / def.h, 0.05, 60); camera.rotation.order = 'YXZ';
    const { slab, box, cyl, ball, lathe, mat } = Stage, rnd = seeded(41);
    const WD = lin(0x6a4026), DK = lin(0x2b1a10), RD = lin(0xb83018), GD = lin(0xc79a45), CR = lin(0xe9dfc6), TL = lin(0x1f5c58), ST = lin(0xc2bfb8), BL = lin(0x27476b);
    const plasM = mat.plastic(), metM = mat.metal(), glass = mat.glass({ side: THREE.DoubleSide, opacity: 0.13 }), ticks = [];

    scene.add(new THREE.HemisphereLight(lin(0xffeed6), lin(0x7a4a34), 1.0));
    Stage.sun(scene, { pos: [3, 16, 5], at: [0, 0, 0], r: 14, far: 40, k: 1.0, color: 0xfff0d8, nb: 0.03 });
    [[0xffb468, 0, 2.9, 3.4], [0x79c8ff, -7, 3.0, -4.2], [0xff8a5a, 7, 3.0, -4.4], [0xffcf90, 0, 3.1, -4.6]].forEach(([c, x, y, z]) => Stage.lamp(scene, c, 0.8, 8, x, y - 0.5, z + 0.9));

    /* 部屋 */
    const floorT = paint(560, 560, Decor.carpet); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(9, 7);
    Stage.plane(ROOM.x * 2, 18.5, mat.print(floorT, { roughness: 0.95 }), scene, 0, 0, -0.25, -Math.PI / 2);
    const wallT = paint(1024, 512, (x, w, h) => {
      x.fillStyle = '#5a2b22'; x.fillRect(0, 0, w, h);
      [INK.cream, INK.red, INK.gold, '#2f7f86'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, h * 0.34 + i * 19, w, 15); });
      x.save(); x.beginPath(); x.rect(0, h * 0.66, w, h); x.clip(); x.translate(0, h * 0.66); Stage.wood(x, w, h * 0.34, 23, '#4a2a17'); x.restore(); x.fillStyle = '#c79a45'; x.fillRect(0, h * 0.655, w, 6);
    }); wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.set(4, 1);
    const wm = mat.print(wallT, { roughness: 0.85 });
    Stage.plane(24, 4, wm, scene, 0, 2, ROOM.z0); Stage.plane(24, 4, wm, scene, 0, 2, ROOM.z1, 0, Math.PI);
    Stage.plane(18.5, 4, wm, scene, -ROOM.x, 2, -0.25, 0, Math.PI / 2); Stage.plane(18.5, 4, wm, scene, ROOM.x, 2, -0.25, 0, -Math.PI / 2);
    Stage.plane(24, 18.5, new THREE.MeshBasicMaterial({ map: paint(512, 512, (x, w, h) => { x.fillStyle = '#4a352a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#33231b'; x.lineWidth = 3; for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo((i * w) / 12, 0); x.lineTo((i * w) / 12, h); x.moveTo(0, (i * h) / 12); x.lineTo(w, (i * h) / 12); x.stroke(); } }) }), scene, 0, 4, -0.25, Math.PI / 2);
    const tubes = Stage.bin(); for (const x of [-7.5, -2.5, 2.5, 7.5]) for (const z of [-6, -1, 4]) tubes.add(box(0.3, 0.06, 2.4), 0xffffff, x, 3.95, z);
    const tm = new THREE.Mesh(tubes.geo(), new THREE.MeshBasicMaterial({ color: lin(0xfff0d2).multiplyScalar(1.5), toneMapped: false })); scene.add(tm);
    // 入口のガラス戸と、マット
    Stage.plane(3.2, 2.7, mat.lit(paint(512, 432, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2f55'); g.addColorStop(1, '#5a4a6a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.8})`; x.beginPath(); x.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 0, TAU); x.fill(); } x.fillStyle = '#c9c4ba'; for (const a of [0, w / 2 - 7, w - 14]) x.fillRect(a, 0, 14, h); x.fillRect(0, 0, w, 14); }), 0.7), scene, 0, 1.36, ROOM.z1 - 0.02, 0, Math.PI);
    Stage.plane(1.3, 0.38, mat.lit(paint(520, 152, (x, w, h) => { x.fillStyle = '#1f6b4a'; x.fillRect(0, 0, w, h); x.font = `900 88px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f4ecda'; x.fillText('出入口', w / 2, h * 0.54); }), 0.8), scene, 0, 2.98, ROOM.z1 - 0.03, 0, Math.PI);
    Stage.plane(3, 1.3, mat.print(paint(600, 260, (x, w, h) => { x.fillStyle = '#7d1b10'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28); Stage.letters(x, 'COIN PARK', w / 2, h / 2, 84, INK.cream, null, INK.brown); }), { roughness: 0.95 }), scene, 0, 0.012, 7.9, -Math.PI / 2);
    // 天井からの、共通ジャックポットの表示
    const jp = Stage.screen(1024, 256, (x, w, h, n) => { x.fillStyle = '#120a06'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 12; x.strokeRect(8, 8, w - 16, h - 16); x.font = `900 46px ${FONT}`; x.textAlign = 'center'; x.fillStyle = INK.gold; x.fillText('PARK JACKPOT', w / 2, 66); const s = String(n).padStart(7, ' '); Stage.seg(x, s, w / 2 - s.length * 47, 98, 60, 118, '#ff6a3a', '#2c130b'); });
    for (const s of [0, 1]) { const p = Stage.plane(3, 0.75, mat.lit(jp.tex, 0.9), scene, 0, 3.42, 3.3 + (s ? -0.07 : 0.07), 0, s * Math.PI); p.receiveShadow = false; }
    { const b = Stage.bin(); b.add(slab(3.14, 0.88, 0.12, 0.06, 0.03), DK, 0, 3.42, 3.3); for (const s of [-1, 1]) b.add(cyl(0.02, 0.3, 8), ST, s * 1.2, 3.9, 3.3); b.mesh(plasM, scene); }

    // 壁のポスターと、天井ぎわの電球
    const poster = (a, b, id, s1, s2) => paint(360, 500, (x, w, h) => {
      x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let i = 0; i < 16; i += 2) { const p = (i / 16) * TAU, q = ((i + 1) / 16) * TAU; x.beginPath(); x.moveTo(w / 2, h * 0.42); x.lineTo(w / 2 + Math.cos(p) * 600, h * 0.42 + Math.sin(p) * 600); x.lineTo(w / 2 + Math.cos(q) * 600, h * 0.42 + Math.sin(q) * 600); x.fill(); }
      x.save(); x.translate(w / 2, h * 0.42); Slot3D.sym(x, id, 240); x.restore(); x.fillStyle = INK.brown; x.fillRect(0, h * 0.72, w, h);
      Stage.letters(x, s1, w / 2, h * 0.81, 48, INK.cream, null, INK.red); x.font = `900 27px ${FONT}`; x.fillStyle = INK.gold; x.fillText(s2, w / 2, h * 0.92); x.strokeStyle = INK.cream; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12);
    });
    [['#1f5c58', '#2f7f86', 'peng', '足もと注意', 'ペンギンが通ります', -11.97, -4.4, 1], ['#8f2415', '#b5321a', 'seven', '7がそろう日', 'スロットは左のかべ', -11.97, 1.8, 1], ['#27476b', '#35608c', 'berg', '氷山クルーン', 'つめたくて、あつい', 11.97, -4.4, -1], ['#7d5a22', '#96702f', 'fish', '本日の入荷', '流氷亭でどうぞ', 11.97, 1.8, -1]]
      .forEach(([a, b, id, s1, s2, x, z, s]) => Stage.plane(1.05, 1.46, mat.print(poster(a, b, id, s1, s2), { roughness: 0.4 }), scene, x, 1.95, z, 0, s * Math.PI / 2));
    [[-3.9, 'peng', '#8f2415', '#a93420', '拾ったメダルは', '受付へ'], [3.9, 'shell', '#1f5c58', '#2a706a', '図鑑 20種', 'ガチャは右のかべ']].forEach(([x, id, a, b, s1, s2]) => Stage.plane(1.05, 1.46, mat.print(poster(a, b, id, s1, s2), { roughness: 0.4 }), scene, x, 1.95, ROOM.z0 + 0.03));
    { const L = []; for (let x = -11.6; x <= 11.7; x += 0.55) L.push([x, 3.72, ROOM.z0 + 0.1], [x, 3.72, ROOM.z1 - 0.1]); for (let z = -9; z <= 8.6; z += 0.55) L.push([-11.9, 3.72, z], [11.9, 3.72, z]); const bb = Stage.bulbs(scene, L, 0.05); ticks.push((t) => bb.tick(t)); }

    /* 台：g の正面が +z */
    const stool = (b, m, x, z) => { m.add(cyl(0.035, 0.5, 10), ST, x, 0.26, z); m.add(cyl(0.2, 0.03, 20), ST, x, 0.02, z); b.add(cyl(0.2, 0.09, 22), RD, x, 0.54, z); };
    const lit = (g, tex, w, h, x, y, z, k = 0.75, rx = 0) => { const p = Stage.plane(w, h, mat.lit(tex, k), g, x, y, z, rx); p.receiveShadow = false; return p; };
    const head = (g, b, id, w, y, z) => { const h = w * 0.289; b.add(slab(w + 0.14, h + 0.14, 0.18, 0.05, 0.03), DK, 0, y, z - 0.11); lit(g, sign(id), w, h, 0, y, z, 0.85); };
    const hop = (geo, material, list, g) => { const m = new THREE.InstancedMesh(geo, material, list.length), d = new THREE.Object3D(); m.castShadow = true; g.add(m); return (fn) => { list.forEach((v, i) => { fn(d, v, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; }; };

    const MODEL = {
      pusher(g, b, m) {
        b.add(slab(2.7, 0.92, 1.9, 0.08, 0.04), RD, 0, 0.46, 0); m.add(slab(2.74, 0.06, 1.94, 0.03, 0.02), GD, 0, 0.93, 0);
        for (const s of [-1, 1]) b.add(slab(0.12, 1.3, 1.8, 0.04, 0.03), WD, s * 1.28, 1.55, 0);
        b.add(box(2.5, 1.3, 0.08), TL, 0, 1.55, -0.88); m.add(box(2.44, 0.05, 1.7), ST, 0, 0.97, 0);
        b.add(slab(2.8, 0.16, 1.95, 0.05, 0.03), DK, 0, 2.24, 0); head(g, b, 'pusher', 2.3, 2.58, 0.8);
        const shelf = new THREE.Mesh(box(2.4, 0.16, 0.8), new THREE.MeshStandardMaterial({ color: ST, metalness: 0.9, roughness: 0.3 })); shelf.castShadow = true; g.add(shelf);
        const pane = new THREE.Mesh(box(2.42, 1.2, 0.02), glass); pane.position.set(0, 1.58, 0.86); g.add(pane);
        const L = Array.from({ length: 90 }, (_, i) => ({ up: i < 34, x: (rnd() - 0.5) * 2.2, z: rnd(), y: rnd(), r: rnd() * 6 })), put = hop(Stage.medalGeo(0.095, 0.02, 16), Stage.medalMat(1), L, g);
        ticks.push((t) => { const k = Math.sin(t * 1.1) * 0.17; shelf.position.set(0, 1.08, -0.5 + k); put((d, v) => { d.position.set(v.x, v.up ? 1.175 + v.y * 0.03 : 1.01 + v.y * 0.05, v.up ? -0.62 + k + v.z * 0.45 : 0.12 + v.z * 0.66); d.rotation.set(v.y * 0.12, v.r, 0); }); });
        lit(g, sign('pusher'), 1.9, 0.55, 0, 0.5, 0.96, 0.4); stool(b, m, -0.7, 1.3); stool(b, m, 0.7, 1.3);
      },
      horse(g, b, m) {
        b.add(slab(5.9, 2.9, 0.4, 0.08, 0.04), DK, 0, 1.75, -1.35); head(g, b, 'horse', 3.4, 3.1, -0.95);
        const scr = Stage.screen(1024, 420, (x, w, h, k) => {
          const s = x.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0b1c33'); s.addColorStop(0.55, '#1d5a62'); x.fillStyle = s; x.fillRect(0, 0, w, h);
          ['#2f7f86', '#5aa58f', '#8fc7a0'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 15; x.globalAlpha = 0.6; x.beginPath(); for (let p = -10; p < w + 30; p += 24) x.lineTo(p, 44 + i * 25 + Math.sin(p * 0.009 + i + k * 0.05) * 20); x.stroke(); }); x.globalAlpha = 1;
          x.fillStyle = '#dbe8ea'; x.fillRect(0, h * 0.5, w, h); x.fillStyle = '#b7cdd3'; for (let i = 0; i < 5; i++) x.fillRect(0, h * (0.58 + i * 0.09), w, 3); x.fillStyle = INK.red; for (let i = -1; i < 9; i++) x.fillRect(((i * 140 - k * 26) % 1260 + 1260) % 1260 - 130, h * 0.47, 70, 13);
          for (let i = 0; i < 6; i++) { x.save(); x.translate(w * (0.24 + i * 0.105) + Math.sin(k * 0.13 + i * 2.1) * 52, h * (0.56 + i * 0.063) + Math.abs(Math.sin(k * 0.8 + i)) * -9); Slot3D.sym(x, 'peng', 96 + i * 9); x.restore(); }
        });
        lit(g, scr.tex, 5.4, 2.1, 0, 1.68, -1.13, 0.95); ticks.push((t) => scr.set(Math.floor(t * 9)));
        for (let i = -2; i <= 2; i++) { b.add(slab(0.92, 0.8, 0.5, 0.06, 0.03), i % 2 ? TL : RD, i * 1.12, 0.42, 0.75); b.add(slab(0.8, 0.05, 0.42, 0.03, 0.02), CR, i * 1.12, 0.86, 0.74, 0.25); m.add(cyl(0.05, 0.05, 14), GD, i * 1.12 + 0.25, 0.9, 0.82); stool(b, m, i * 1.12, 1.35); }
      },
      hyozan(g, b, m) {
        b.add(lathe([[1.2, 0], [1.2, 0.75], [1.28, 0.88], [1.05, 0.95], [0.001, 0.95]], 48), BL); m.add(new THREE.TorusGeometry(1.24, 0.04, 8, 48), ST, 0, 0.88, 0, Math.PI / 2);
        const ice = Stage.bin(), I = lin(0xd9eef2), J = lin(0x8fc9da);
        [[0.98, 1.2], [0.72, 1.68], [0.47, 2.12]].forEach(([r, y]) => { ice.add(lathe([[r * 0.18, 0], [r * 0.7, 0.06], [r, 0.24], [r * 0.97, 0.25], [r * 0.66, 0.1], [r * 0.16, 0.04]], 40), I, 0, y, 0); ice.add(cyl(r * 0.2, 0.32, 16, r * 0.36), J, 0, y - 0.14, 0); });
        ice.add(new THREE.ConeGeometry(0.36, 0.75, 7), I, 0, 2.7, 0); ice.add(new THREE.ConeGeometry(0.2, 0.4, 6), J, 0.24, 2.5, 0.1);
        ice.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, envMapIntensity: 1, emissive: lin(0x2a7fa0), emissiveIntensity: 0.25 }), g);
        const put = hop(ball(0.055, 14, 10), new THREE.MeshStandardMaterial({ color: lin(0xf2b134), roughness: 0.2, metalness: 0.3 }), [[0.98, 1.2, 0], [0.72, 1.68, 2], [0.47, 2.12, 4], [0.98, 1.2, 3.4]], g);
        ticks.push((t) => put((d, v) => { const a = v[2] + t * (2.6 / Math.sqrt(v[0])), k = 0.62 + 0.16 * Math.sin(t * 0.5 + v[2]); d.position.set(Math.cos(a) * v[0] * k, v[1] + 0.17 + (k - 0.62) * 0.4, Math.sin(a) * v[0] * k); }));
        for (const s of [-1, 1]) b.add(cyl(0.04, 3.2, 10), DK, s * 1.05, 1.6, -0.95); head(g, b, 'hyozan', 2.2, 3.15, -0.8); lit(g, sign('hyozan'), 1.3, 0.376, 0, 0.45, 1.22, 0.4);
      },
      bingo(g, b, m) {
        b.add(slab(2.4, 0.95, 1.6, 0.1, 0.04), RD, 0, 0.48, -0.1); m.add(slab(2.46, 0.06, 1.66, 0.03, 0.02), GD, 0, 0.96, -0.1); lit(g, sign('bingo'), 1.9, 0.55, 0, 0.5, 0.72, 0.45); m.add(cyl(0.42, 0.14, 30, 0.5), ST, 0, 1.04, -0.1);
        const dome = new THREE.Mesh(ball(0.74, 36, 24), glass); dome.position.set(0, 1.8, -0.1); g.add(dome);
        for (const s of [-1, 1]) b.add(cyl(0.05, 2.2, 12), RD, s * 1.1, 2.0, -0.7); head(g, b, 'bingo', 2.2, 3.05, -0.55);
        const cs = [0xc8432a, 0x2f6fa8, 0x3f8a5c, 0xd9a02c];
        cs.forEach((c, k) => { const put = hop(ball(0.085, 16, 12), new THREE.MeshPhysicalMaterial({ color: lin(c), roughness: 0.25, clearcoat: 0.7 }), Array.from({ length: 5 }, () => [rnd() * TAU, 0.15 + rnd() * 0.36, 0.8 + rnd() * 1.4, rnd() * 9]), g); ticks.push((t) => put((d, v) => { const a = v[0] + t * v[2]; d.position.set(Math.cos(a) * v[1], 1.42 + Math.abs(Math.sin(t * v[2] * 1.1 + v[3])) * 0.72, -0.1 + Math.sin(a) * v[1]); })); });
      },
      slot(g, b, m) {
        const reel = paint(512, 300, (x, w, h) => { x.fillStyle = '#f4efdf'; x.fillRect(0, 0, w, h); const S = ['peng', 'seven', 'berg', 'fish', 'shell', 'seven', 'bar', 'peng', 'berg']; for (let i = 0; i < 9; i++) { x.save(); x.translate(w * (1 / 6 + (i % 3) / 3), h * (1 / 6 + Math.floor(i / 3) / 3)); Slot3D.sym(x, S[i], 92); x.restore(); } x.fillStyle = '#2b1a10'; x.fillRect(w / 3 - 5, 0, 10, h); x.fillRect((w * 2) / 3 - 5, 0, 10, h); });
        for (const i of [-1, 0, 1]) { const x = i * 1.02; b.add(slab(0.9, 1.85, 0.7, 0.06, 0.03), RD, x, 0.93, -0.35); b.add(slab(0.92, 0.1, 0.4, 0.04, 0.02), CR, x, 0.9, 0.08, 0.15); lit(g, reel, 0.68, 0.4, x, 1.24, 0.012, 0.5); lit(g, sign('slot'), 0.74, 0.214, x, 1.63, 0.012, 0.8); for (const k of [-1, 0, 1]) b.add(cyl(0.05, 0.04, 14), lin(0xe0452c), x + k * 0.15, 0.97, 0.13, 0.15); m.add(cyl(0.018, 0.22, 8), ST, x - 0.34, 1.03, 0.1); b.add(ball(0.045), DK, x - 0.34, 1.15, 0.1); stool(b, m, x, 0.62); }
        head(g, b, 'slot', 2.2, 2.28, -0.15);
      },
      dice(g, b, m) {
        b.add(slab(2.9, 0.26, 2.4, 0.04, 0.02), WD, 0, 0.13, 0); b.add(slab(2.7, 0.05, 2.2, 0.02, 0.01), lin(0xa9a266), 0, 0.28, 0); b.add(cyl(0.72, 0.09, 40), WD, 0, 0.72, 0.15); b.add(cyl(0.2, 0.42, 18), DK, 0, 0.48, 0.15);
        b.add(lathe([[0.001, 0], [0.16, 0], [0.34, 0.12], [0.44, 0.26], [0.42, 0.26], [0.32, 0.14], [0.001, 0.04]], 40), CR, 0, 0.77, 0.2); m.add(new THREE.TorusGeometry(0.43, 0.014, 8, 40), BL, 0, 1.03, 0.2, Math.PI / 2);
        for (const [x, z, r] of [[-0.09, 0.16, 0.3], [0.1, 0.2, 1.1], [0, 0.32, 0.7]]) b.add(slab(0.1, 0.1, 0.1, 0.02, 0.012), CR, x, 0.88, z, 0, r, 0);
        for (const s of [-1, 1]) { b.add(slab(0.12, 2.5, 0.12, 0.02, 0.01), DK, s * 1.38, 1.4, -1.05); b.add(slab(0.5, 0.1, 0.5, 0.05, 0.02), lin(0x8a3040), s * 0.72, 0.36, 0.85); } b.add(slab(3.0, 0.12, 0.16, 0.02, 0.01), DK, 0, 2.62, -1.05); b.add(box(2.7, 1.9, 0.04), lin(0xe4d6b2), 0, 1.35, -1.1); for (let i = -3; i <= 3; i++) b.add(box(0.03, 1.9, 0.06), DK, i * 0.43, 1.35, -1.09);
        head(g, b, 'dice', 2.1, 2.34, -0.92);
        const p = Figures.penguin({ body: 0x22304e, band: 'hachimaki', haramaki: true }); p.root.scale.setScalar(0.42); p.root.position.set(0, 0.32, -0.62); g.add(p.root); ticks.push((t, dt) => p.pose('idle', t, dt));
      },
      sushi(g, b, m) {
        b.add(slab(3.0, 0.9, 0.7, 0.05, 0.03), WD, 0, 0.45, 0.6); b.add(slab(3.1, 0.07, 0.86, 0.03, 0.02), lin(0xd3a870), 0, 0.93, 0.6); for (const s of [-1, 1]) b.add(cyl(0.05, 2.6, 10), DK, s * 1.45, 1.3, 0.15); b.add(slab(3.3, 0.1, 1.5, 0.03, 0.02), BL, 0, 2.72, 0.1, 0.18); head(g, b, 'sushi', 2.1, 2.3, 0.35); b.add(box(3.1, 2.4, 0.06), TL, 0, 1.2, -1.02);
        ['egg', 'salmon', 'roe', 'shrimp', 'urchin'].forEach((id, i) => { b.add(slab(0.44, 0.05, 0.26, 0.02, 0.01), DK, (i - 2) * 0.56, 0.99, 0.66); const s = Sushi3D.piece(id, true); s.scale.setScalar(0.27); s.position.set((i - 2) * 0.56, 1.01, 0.66); s.rotation.y = 0.2; g.add(s); });
        const p = Figures.penguin({ body: 0x24365c, band: 'hachimaki', color: 0xb8402a }); p.root.scale.setScalar(0.5); p.root.position.set(0, 0.25, -0.25); g.add(p.root); ticks.push((t, dt) => p.pose(t % 9 < 1.4 ? 'throw' : 'idle', t, dt)); for (const s of [-1, 0, 1]) stool(b, m, s * 0.95, 1.3);
      },
      zukan(g, b, m) {
        const cs = [0xc8432a, 0x2f6fa8, 0xe0a93a, 0x3f8a5c, 0xe6dcc2];
        for (const s of [-1, 0, 1]) { const x = s * 0.95; b.add(slab(0.8, 0.95, 0.7, 0.06, 0.03), s ? TL : RD, x, 0.48, -0.1); m.add(cyl(0.11, 0.06, 20), ST, x, 0.62, 0.28, Math.PI / 2); m.add(slab(0.2, 0.045, 0.05, 0.01, 0.005), GD, x, 0.62, 0.33); b.add(slab(0.28, 0.2, 0.05, 0.03, 0.01), DK, x, 0.26, 0.26); b.add(slab(0.8, 0.1, 0.7, 0.05, 0.03), s ? TL : RD, x, 1.72, -0.1); const c = new THREE.Mesh(box(0.72, 0.7, 0.62), glass); c.position.set(x, 1.32, -0.1); g.add(c); for (let i = 0; i < 26; i++) b.add(ball(0.085, 12, 8), lin(cs[Math.floor(rnd() * 5)]), x + (rnd() - 0.5) * 0.52, 1.05 + (i / 26) * 0.4, -0.1 + (rnd() - 0.5) * 0.42); }
        b.add(slab(2.44, 0.68, 0.16, 0.05, 0.03), DK, 0, 2.16, -0.2); lit(g, panel('図鑑・ガチャ', '#1f5c58', INK.red, 62), 2.3, 0.6, 0, 2.16, -0.1, 0.8);
      },
      toss(g, b, m) {
        b.add(lathe([[0.72, 0], [0.72, 0.12], [0.5, 0.2], [0.42, 0.85], [0.6, 0.98], [0.001, 1.0]], 40), TL); m.add(new THREE.TorusGeometry(0.6, 0.03, 8, 40), GD, 0, 0.97, 0, Math.PI / 2);
        const c = new THREE.Mesh(Stage.medalGeo(0.42, 0.07, 48), Stage.medalMat(1)); c.castShadow = true; const h = new THREE.Group(); h.add(c); c.rotation.x = Math.PI / 2; h.position.set(0, 1.55, 0); g.add(h); ticks.push((t) => { h.rotation.y = t * 1.3; h.position.y = 1.55 + Math.sin(t * 1.8) * 0.05; });
        for (const s of [-1, 1]) b.add(cyl(0.04, 2.3, 10), DK, s * 0.66, 1.2, -0.4); head(g, b, 'toss', 1.6, 2.42, -0.25);
      },
      catch(g, b, m) {
        const C = lin(0x7e9a8c); b.add(slab(1.7, 0.8, 1.2, 0.05, 0.03), C, 0, 0.4, 0); for (const s of [-1, 1]) b.add(slab(0.09, 1.35, 1.2, 0.03, 0.02), C, s * 0.8, 1.45, 0); b.add(box(1.6, 1.35, 0.05), lin(0x5b776b), 0, 1.45, -0.55); b.add(slab(1.75, 0.16, 1.24, 0.04, 0.02), C, 0, 2.18, 0); for (const s of [-1, 0, 1]) m.add(cyl(0.11, 0.16, 18, 0.15), ST, s * 0.45, 2.04, 0); head(g, b, 'catch', 1.6, 2.5, 0.4);
        const pane = new THREE.Mesh(box(1.52, 1.3, 0.02), glass); pane.position.set(0, 1.45, 0.56); g.add(pane); const cup = new THREE.Mesh(cyl(0.2, 0.24, 26, 0.15), new THREE.MeshStandardMaterial({ color: RD, roughness: 0.4 })); cup.castShadow = true; g.add(cup);
        const put = hop(Stage.medalGeo(0.07, 0.015, 16), Stage.medalMat(1), Array.from({ length: 9 }, (_, i) => [(i % 3) - 1, rnd()]), g); ticks.push((t) => { cup.position.set(Math.sin(t * 0.9) * 0.45, 0.95, 0); put((d, v, i) => { const k = (t * 0.55 + v[1] + i * 0.11) % 1; d.position.set(v[0] * 0.45, 1.95 - k * k * 1.05, 0); d.rotation.set(t * 5 + i, i, 0); }); }); m.add(slab(0.5, 0.06, 0.2, 0.03, 0.02), ST, 0, 0.84, 0.55, 0.3);
      },
      rank(g, b) {
        b.add(slab(3.3, 2.2, 0.16, 0.06, 0.03), DK, 0, 1.6, -0.1);
        const s = Stage.screen(960, 620, (x, w, h, ...rows) => { x.fillStyle = '#0f1a16'; x.fillRect(0, 0, w, h); Stage.letters(x, '一撃ランキング', w / 2, 62, 62, INK.cream, INK.brown, INK.red); x.textBaseline = 'middle'; rows.forEach((r, i) => { const y = 160 + i * 88, [amt, name] = r.split('/'); x.textAlign = 'left'; x.font = `900 42px ${FONT}`; x.fillStyle = i ? '#d8c5a0' : INK.gold; x.fillText(`${i + 1}`, 60, y); x.fillText(name || '―', 130, y); x.textAlign = 'right'; x.fillStyle = '#ffb03a'; x.fillText(amt || '', w - 50, y); }); });
        lit(g, s.tex, 3.05, 1.97, 0, 1.6, 0.0, 0.85); let next = 0;
        ticks.push((t) => { if (t < next) return; next = t + 2; const li = $$('#rkHit .rk-row').slice(0, 5); s.set(...Array.from({ length: 5 }, (_, i) => (li[i] ? `${li[i].querySelector('.rk-amt').textContent}/${li[i].querySelector('.rk-game').textContent}` : '/'))); });
      },
      quest(g, b, m) {
        b.add(slab(3.2, 1.0, 0.7, 0.06, 0.03), WD, 0, 0.5, 0.3); b.add(slab(3.35, 0.07, 0.85, 0.03, 0.02), CR, 0, 1.03, 0.3); for (const [x, n] of [[-1.1, 5], [-0.85, 3], [1.1, 6]]) for (let i = 0; i < n; i++) m.add(cyl(0.075, 0.02, 18), GD, x, 1.08 + i * 0.022, 0.35); for (const s of [-1, 1]) b.add(cyl(0.04, 1.6, 10), DK, s * 1.5, 1.75, 0.3); b.add(slab(2.7, 0.76, 0.16, 0.05, 0.03), DK, 0, 2.3, 0.28); lit(g, panel('ミッション受付', '#8f2415', INK.brown, 58), 2.5, 0.65, 0, 2.3, 0.38, 0.8);
        const p = Figures.penguin({ body: 0x2f5f5a, color: 0xe8a92b }); p.root.scale.setScalar(0.52); p.root.position.set(0, 0.2, -0.3); g.add(p.root); ticks.push((t, dt) => p.pose(t % 11 < 1.6 ? 'win' : 'idle', t, dt));
      },
    };
    const hits = SPOTS.map((s) => {
      const g = new THREE.Group(), b = Stage.bin(), m = Stage.bin(); g.position.set(s.x, 0, s.z); g.rotation.y = s.ry; scene.add(g);
      m.add(box(0.01, 0.01, 0.01), ST); MODEL[s.id](g, b, m); b.mesh(plasM, g); m.mesh(metM, g);
      const h = new THREE.Mesh(box(s.w, s.h, s.d), new THREE.MeshBasicMaterial()); h.visible = false; h.position.y = s.h / 2; h.userData.id = s.id; g.add(h); return h;
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 18.5), new THREE.MeshBasicMaterial()); ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -0.25); ground.visible = false; ground.userData.floor = true; scene.add(ground);
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 36), new THREE.MeshBasicMaterial({ color: lin(0xffd46a), transparent: true, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = 0.02; scene.add(mark);

    /* お客のペンギン：台から台へ歩いて、しばらく遊ぶ */
    const guests = [[0x22304e, 0xc4391f], [0x3a2f4e, 0xe0a93a], [0x22304e, 0x2f7f86], [0x4a3428, 0x3f8a5c]].slice(0, Stage.small ? 2 : 4).map(([body, color], i) => {
      const p = Figures.penguin({ body, color }), spots = SPOTS.slice(0, 10), s = spots[(i * 3 + 1) % spots.length], [x, z] = front(s, 0.75, i % 2 ? 0.75 : -0.75);
      p.root.scale.setScalar(0.4 + i * 0.02); scene.add(p.root); return { p, x, z, yaw: s.ry + Math.PI, path: [], wait: 4 + i * 5, s, side: i % 2 ? 0.75 : -0.75, look: 'watch', ph: i };
    });
    function guestTick(n, t, dt) {
      if (n.path.length) {
        const [gx, gz] = n.path[0], dx = gx - n.x, dz = gz - n.z, L = Math.hypot(dx, dz), v = 0.85 * dt;
        const hold = Math.hypot(me.x - n.x, me.z - n.z) < 0.9 && dx * (me.x - n.x) + dz * (me.z - n.z) > 0;   // 自分が前にいるときは、待つ
        if (L <= v) { n.x = gx; n.z = gz; n.path.shift(); if (!n.path.length) { n.wait = 7 + Math.random() * 12; n.look = 'watch'; } } else if (!hold) { n.x += (dx / L) * v; n.z += (dz / L) * v; }
        const a = Math.atan2(dx, dz); n.yaw += Math.atan2(Math.sin(a - n.yaw), Math.cos(a - n.yaw)) * Math.min(1, dt * 6); n.p.root.rotation.z = hold ? 0 : Math.sin(t * 9 + n.ph) * 0.09; n.p.pose('idle', t, dt);
      } else {
        const a = n.s.ry + Math.PI; n.yaw += Math.atan2(Math.sin(a - n.yaw), Math.cos(a - n.yaw)) * Math.min(1, dt * 5); n.p.root.rotation.z = 0; n.wait -= dt; n.p.pose(n.wait < 2 ? n.look : 'watch', t + n.ph, dt);
        if (n.wait < 2 && n.look === 'watch') n.look = Math.random() < 0.5 ? 'win' : 'lose';
        if (n.wait <= 0) { n.s = SPOTS[Math.floor(Math.random() * 10)]; n.path = route([n.x, n.z], front(n.s, 0.75, n.side)); }
      }
      n.p.root.position.set(n.x, 0, n.z); n.p.root.rotation.y = n.yaw;
    }

    V = { hits, ground, guests };
    let jpT = 0, bob = 0;
    return {
      scene, camera, exposure: 1.1,
      update(dt, t) {
        move(dt);
        for (const f of ticks) f(t, dt);
        for (const n of guests) guestTick(n, t, dt);
        if (t > jpT) { jpT = t + 0.5; jp.set($('#pjpAmt').textContent.replace(/\D/g, '')); }
        const g = me.path.length ? me.path[me.path.length - 1] : null; mark.visible = !!g; if (g) { mark.position.set(g[0], 0.02, g[1]); mark.scale.setScalar(1 + Math.sin(t * 6) * 0.12); }
        bob += ((me.moving && !Stage.calm ? 1 : 0) - bob) * Math.min(1, dt * 8);
        let x = me.x, z = me.z, y = EYE + Math.sin(me.step * TAU) * 0.022 * bob, yaw = me.yaw, pitch = me.pitch;
        if (zoom || back > 0) {                               // 台へ寄る・台から離れる
          const s = by[zoom ? zoom.id : back.id || me.last], k = zoom ? Stage.ease.inOut(Math.min(1, (zoom.t += dt / 0.75))) : Stage.ease.inOut(Math.max(0, (back -= dt / 0.6)));
          if (s) { const c = front(s, 0.22); x += (c[0] - x) * k; z += (c[1] - z) * k; y += (1.42 - y) * k; yaw += Math.atan2(Math.sin(s.ry - yaw), Math.cos(s.ry - yaw)) * k; pitch *= 1 - k; }
          if (zoom && zoom.t >= 1) { const id = zoom.id; zoom = null; setTimeout(() => onEnter(id), 0); }
        }
        camera.position.set(x, y, z); camera.rotation.set(pitch, yaw, 0);
      },
    };
  }

  /* ───── 歩く。壁や台には、すべるように沿う ───── */
  function move(dt) {
    me.moving = false;
    if (zoom) return;
    me.yaw += key.t * 2.0 * dt;
    let vx = 0, vz = 0, sp = key.run ? 5 : 3.1;
    if (key.f || key.s) {
      me.path = []; me.goal = null;
      const L = Math.hypot(key.f, key.s), s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      vx = (-s * key.f + c * key.s) / L; vz = (-c * key.f - s * key.s) / L;
    } else if (me.path.length) {
      const [gx, gz] = me.path[0], dx = gx - me.x, dz = gz - me.z, L = Math.hypot(dx, dz); sp = 3.6;
      if (L <= sp * dt + 0.02) { me.x = gx; me.z = gz; me.path.shift(); if (!me.path.length && me.goal) { const id = me.goal; me.goal = null; enter(id); } return; }
      vx = dx / L; vz = dz / L;
      if (!me.look) {                                         // 歩くあいだに見回したら、向きはまかせる
        const a = Math.atan2(-dx, -dz); me.yaw += Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw)) * Math.min(1, dt * 5);
        me.pitch += (-0.05 - me.pitch) * Math.min(1, dt * 3);
      }
    } else return;
    const nx = me.x + vx * sp * dt, nz = me.z + vz * sp * dt, r = me.path.length ? R - 0.06 : R;
    if (free(nx, me.z, r)) { me.x = nx; me.moving = true; } if (free(me.x, nz, r)) { me.z = nz; me.moving = true; }
    if (me.moving) { const o = me.step; me.step += sp * dt * 0.72; if (Math.floor(o * 2) !== Math.floor(me.step * 2)) Sfx.step(); }
  }
  function enter(id) { if (!zoom && by[id]) { me.path = []; me.goal = null; back = 0; zoom = { id, t: Stage.calm ? 1 : 0 }; } }
  // 目の前の台（近くて、だいたい前を向いているもの）
  function facing() {
    if (zoom) return null;
    let best = null, bs = 0;
    for (const s of SPOTS) {
      const turn = Math.abs(Math.sin(s.ry)) > 0.5, hw = (turn ? s.d : s.w) / 2, hd = (turn ? s.w : s.d) / 2;
      const px = Math.max(s.x - hw, Math.min(s.x + hw, me.x)) - me.x, pz = Math.max(s.z - hd, Math.min(s.z + hd, me.z)) - me.z, L = Math.hypot(px, pz) || 0.01;
      const dot = (-Math.sin(me.yaw) * px - Math.cos(me.yaw) * pz) / L, k = L < 2.1 && dot > 0.45 ? dot / (0.6 + L) : 0;
      if (k > bs) { bs = k; best = s; }
    }
    return best;
  }

  // 画面の形に合わせた、上下の画角。横長すぎても縦長すぎても、左右の見え方がなるべく変わらないように
  const deg = (v) => (Math.atan(v) * 360) / Math.PI;
  const fov = (a) => (a >= 1 ? Math.min(64, deg(1.111 / a)) : Math.max(74, Math.min(88, deg(0.603 / a))));

  return {
    SPOTS, ROOM, me, key, facing, enter,
    init(o) { def = { host: '#hallBox', w: o.w, h: o.h, build }; onEnter = o.enter; stage = Stage.define(def); },
    shape(w, h) { def.w = w; def.h = h; if (stage.view) { stage.view.camera.aspect = w / h; stage.view.camera.fov = fov(w / h); stage.view.camera.updateProjectionMatrix(); } },
    show() { zoom = null; return stage.show(); },
    hide() { key.f = key.s = key.t = 0; key.run = false; me.path = []; me.goal = null; stage.hide(); },
    get ok() { return !!stage && stage.ok; },
    // 台から戻る：その台の前に立って、台を見ている
    from(id) { const s = by[id]; if (!s) return; [me.x, me.z] = front(s); me.yaw = s.ry; me.pitch = -0.05; me.last = id; back = Stage.calm ? 0 : 1; },
    goTo(id) { const s = by[id]; if (!s || zoom) return; const n = facing(); if (n && n.id === id) { enter(id); return; } me.look = false; me.path = route([me.x, me.z], front(s)); me.goal = id; if (!me.path.length) enter(id); },
    tap(e) {
      const h = stage.hit(e, [...V.hits, V.ground]);
      if (!h || zoom) return !!zoom;
      if (h.object.userData.id) this.goTo(h.object.userData.id);
      else { me.look = false; me.goal = null; me.path = route([me.x, me.z], [h.point.x, h.point.z]); }
      return true;
    },
    turn(dx, dy) { if (zoom) return; me.look = true; me.yaw += dx; me.pitch = Math.max(-0.9, Math.min(0.7, me.pitch + dy)); },
    get guests() { return V ? V.guests : []; },
    route, front, free,
  };
})();
