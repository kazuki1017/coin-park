'use strict';

/*
 * COIN PARK のフロア（Three.js）。歩いて、台を選ぶ。単位はメートル。
 * 台の形は、どれも、このサイトのゲームの筐体をもとにした、フロア用の簡単な模型。
 * 操作と、画面の部品は hall.js。ここは、部屋・台・お客・歩き方・カメラを受け持つ。
 */
const Hall3D = (() => {
  const { INK, FONT, TAU, lin, seeded, paint } = Stage;
  const ROOM = { x: 15.5, z0: -13, z1: 9 }, WX = ROOM.x * 2, WZ = ROOM.z1 - ROOM.z0, MZ = (ROOM.z0 + ROOM.z1) / 2, EYE = 1.55, R = 0.34;
  // ry: 正面の向き（0 で手前 +z）。w・d: 床をふさぐ大きさ
  const SPOTS = [
    { id: 'pusher', name: 'コインプッシャー', x: 0, z: 1.2, ry: 0, w: 2.8, d: 2.0, h: 2.7 },
    { id: 'horse', name: 'ペンギンダービー', x: 0, z: -11.1, ry: 0, w: 6.0, d: 3.2, h: 3.6 },
    { id: 'hyozan', name: '氷山クルーン', x: -7.2, z: -10.9, ry: 0, w: 2.6, d: 2.6, h: 3.4 },
    { id: 'bingo', name: 'ボール抽選', x: 7.2, z: -11.2, ry: 0, w: 2.6, d: 2.2, h: 3.3 },
    { id: 'slot', name: 'ペンギンスロット', x: -14.5, z: -7.2, ry: Math.PI / 2, w: 3.2, d: 1.5, h: 2.6 },
    { id: 'dice', name: 'チンチロ', x: -14.0, z: 0, ry: Math.PI / 2, w: 3.0, d: 2.6, h: 2.9 },
    { id: 'yuki', name: '雪合戦', x: -14.5, z: 5.4, ry: Math.PI / 2, w: 2.6, d: 1.7, h: 2.9 },
    { id: 'sushi', name: '流氷亭', x: 14.1, z: -7.2, ry: -Math.PI / 2, w: 3.2, d: 2.2, h: 2.9 },
    { id: 'zukan', name: '図鑑・ガチャ', x: 14.6, z: 0, ry: -Math.PI / 2, w: 3.0, d: 1.4, h: 2.5 },
    { id: 'cave', name: '氷の洞くつ', x: 14.1, z: 5.0, ry: -Math.PI / 2, w: 3.2, d: 2.6, h: 3.1 },
    { id: 'roulette', name: 'オーロラルーレット', x: -6.2, z: -4.9, ry: 0, w: 3.4, d: 2.8, h: 2.9 },
    { id: 'poker', name: 'ペンギンポーカー', x: 0, z: -4.9, ry: 0, w: 3.2, d: 2.4, h: 2.8 },
    { id: 'hockey', name: 'エアホッケー', x: 6.2, z: -4.9, ry: 0, w: 2.2, d: 3.4, h: 2.8 },
    { id: 'toss', name: 'コイントス', x: -6.0, z: 1.4, ry: 0, w: 1.6, d: 1.6, h: 2.7 },
    { id: 'crane', name: '氷上クレーン', x: 6.0, z: 1.4, ry: 0, w: 2.2, d: 1.8, h: 2.9 },
    { id: 'rank', name: 'ランキング', x: -6.4, z: 8.7, ry: Math.PI, w: 3.4, d: 0.5, h: 2.6 },
    { id: 'quest', name: 'ミッション受付', x: 6.4, z: 8.0, ry: Math.PI, w: 3.4, d: 1.7, h: 2.6 },
    { id: 'lift1', name: 'エレベーター', x: -11.0, z: -12.6, ry: 0, w: 2.6, d: 0.8, h: 3.0, door: 'lift', verb: '乗る', floor: '1階' },
    { id: 'down', name: '地下メダル場', x: 10.6, z: -12.6, ry: 0, w: 2.4, d: 0.8, h: 3.0, door: 'under', at: 'up', verb: '降りる' },
    { id: 'pitin', name: 'レース場', x: -12.9, z: 8.78, ry: Math.PI, w: 2.4, d: 0.4, h: 3.0, door: 'circuit', at: 'pitout', verb: '入る' },
    { id: 'deguchi', name: '縁日', x: 0, z: 8.78, ry: Math.PI, w: 2.7, d: 0.4, h: 3.0, door: 'ennichi', at: 'modoru', verb: '出かける' },
  ];
  const front = (s, m = 1.6, side = 0) => { const f = [Math.sin(s.ry), Math.cos(s.ry)], k = s.d / 2 + m; return [s.x + f[0] * k + f[1] * side, s.z + f[1] * k - f[0] * side]; };

  /* ───── ぶつかる所と、道さがし（0.5m のます目） ───── */
  const PROPS = [[13.8, -12.2, 1.6, 0.75], [-10.4, 7.9, 1.0, 0.45], [10.4, 7.9, 1.0, 0.45], [-2.9, 8.5, 0.3, 0.3], [2.9, 8.5, 0.3, 0.3], [10.0, -1.7, 1.8, 1.8]];       // 自動販売機・ベンチ・植木・見本の車（中心と、半分の大きさ）

  /* フロアは14（hall: 1階 / under: 地下メダル場 / vip: VIPルーム / ennichi: 縁日 / okujo: 屋上 / suizoku: 水族館 / onsen: 温泉 / obake: おばけ屋敷 / circuit: レース場 / okai: お楽しみ会 / yokocho: 駄菓子屋横丁 / kissa: ゲーム喫茶 / gesen: ゲームセンター / kodomo: 子ども部屋）。
     地下とVIPは under3d.js、縁日は matsuri.js、レース場は gproom.js、お楽しみ会は partyroom.js、5〜8階は retrorooms.js、あとの4つは floors3d.js。
     A: いま居るフロア。台の id は、全部のフロアで重ならない */
  const AREAS = { hall: { id: 'hall', name: 'フロア', x0: -ROOM.x, x1: ROOM.x, z0: ROOM.z0, z1: ROOM.z1, spots: SPOTS, props: PROPS }, ...Under3D.areas, ...Matsuri.area, ...Floors3D.areas, ...GPRoom.area, ...PartyRoom.area, ...RetroRooms.area };
  let A = AREAS.hall;
  const by = {}, G = 0.5;
  const free = (x, z, r = R) => x > A.x0 + r && x < A.x1 - r && z > A.z0 + r && z < A.z1 - r && !A.boxes.some((b) => Math.abs(x - b[0]) < b[2] + r && Math.abs(z - b[1]) < b[3] + r);
  const cx = (i) => A.x0 + (i + 0.5) * G, cz = (j) => A.z0 + (j + 0.5) * G;
  for (const a of Object.values(AREAS)) {
    A = a; a.NX = (a.x1 - a.x0) / G; a.NZ = (a.z1 - a.z0) / G; a.play = a.spots.filter((s) => !s.door && s.id !== 'rank' && s.id !== 'quest');      // play: お客が遊びに行く台
    a.boxes = [...a.props, ...a.spots.map((s) => { const turn = Math.abs(Math.sin(s.ry)) > 0.5; return [s.x, s.z, (turn ? s.d : s.w) / 2, (turn ? s.w : s.d) / 2]; })];
    a.open = Array.from({ length: a.NX * a.NZ }, (_, k) => free(cx(k % a.NX), cz(Math.floor(k / a.NX))));
    for (const s of a.spots) { s.area = a.id; by[s.id] = s; }
  }
  A = AREAS.hall;
  function near(x, z) {                                    // いちばん近い、立てるます目
    const { open, NX } = A; let best = -1, bd = 1e9;
    for (let k = 0; k < open.length; k++) if (open[k]) { const d = (cx(k % NX) - x) ** 2 + (cz(Math.floor(k / NX)) - z) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12); for (let i = 0; i <= n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, R - 0.04)) return false; return true; };
  function route(from, to) {
    const { open, NX, NZ } = A;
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
  const me = { x: 0, z: 7.4, yaw: 0, pitch: -0.05, path: [], goal: null, step: 0, fx: 0, fz: 0, vx: 0, vz: 0 };
  const key = { f: 0, s: 0, t: 0, tilt: 0, run: false };
  let stage = null, V = null, zoom = null, back = 0, onEnter = () => {}, onTalk = () => {}, onLeave = () => {}, onDoor = () => {}, onRide = () => {}, def = null, ride = null;       // ride: 乗っているもの { id, t, d, lx, ly }
  let talk = null, chase = null;                                // 話している相手 / 話しかけに歩いている相手

  /* ───── 絵 ───── */
  const sign = (id) => paint(720, 208, (x) => { x.scale(2, 2); Decor.signs[id](x, 360, 104); });
  const panel = (s, a, b, size = 66) => paint(720, 208, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 8; x.strokeRect(12, 12, w - 24, h - 24); Stage.letters(x, s, w / 2, h * 0.54, size * 1.5, INK.cream, INK.brown, b); });

  /* ───── 台の模型。g の正面が +z。ticks: 動きを足す先 ───── */
  function kit(ticks, rnd) {
    const { slab, box, cyl, ball, lathe, mat } = Stage;
    const WD = lin(0x6a4026), DK = lin(0x2b1a10), RD = lin(0xb83018), GD = lin(0xc79a45), CR = lin(0xe9dfc6), TL = lin(0x1f5c58), ST = lin(0xc2bfb8), BL = lin(0x27476b);
    const plasM = mat.plastic(), metM = mat.metal(), glass = mat.glass({ side: THREE.DoubleSide, opacity: 0.13 });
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
      seal(g, b, m) {
        b.add(slab(2.3, 0.9, 1.9, 0.1, 0.05), TL, 0, 0.45, 0); b.add(slab(2.36, 1.96, 0.14, 0.1, 0.04), RD, 0, 0.95, 0, Math.PI / 2); b.add(box(2.1, 0.03, 1.7), lin(0xe6eff0), 0, 1.03, 0);
        const at = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [j * 0.62, i * 0.5])); for (const [x, z] of at) { b.add(cyl(0.21, 0.02, 26), lin(0x123247), x, 1.045, z); for (let i = 0; i < 6; i++) b.add(new THREE.DodecahedronGeometry(0.045, 0), CR, x + Math.cos(i * 1.05) * 0.24, 1.05, z + Math.sin(i * 1.05) * 0.24, rnd() * 3, rnd() * 3, 0); }
        const list = at.map(([x, z], i) => { const k = new THREE.Group(), q = Stage.bin(), C = lin(i % 4 === 1 ? 0xe0a93a : 0xaab3b8), K = lin(0x15100d); q.add(lathe([[0.001, 0], [0.17, 0], [0.17, 0.14], [0.13, 0.27], [0.001, 0.33]], 24), C); for (const s of [-1, 1]) { q.add(ball(0.055, 12, 8), CR, s * 0.045, 0.19, 0.13); q.add(ball(0.02, 8, 6), K, s * 0.07, 0.25, 0.125); } q.add(ball(0.025, 8, 6), K, 0, 0.22, 0.175); q.mesh(plasM, k); k.position.set(x, 1, z); g.add(k); return k; });
        ticks.push((t) => list.forEach((k, i) => { const w = Math.sin(t * 1.5 + i * 2.7), y = w > 0.35 ? Math.min(1, (w - 0.35) * 3) : 0; k.position.y = 0.7 + y * 0.35; k.visible = y > 0.02; }));
        for (const s of [-1, 1]) { b.add(cyl(0.05, 1.8, 10), DK, s * 1.0, 1.8, -0.85); b.add(cyl(0.09, 0.24, 18), RD, s * 0.7 + 0.3, 1.13, 0.86, 0, 0, Math.PI / 2); b.add(cyl(0.02, 0.5, 8), WD, s * 0.7 + 0.3, 1.13, 1.05, 1.3); } head(g, b, 'seal', 2.1, 2.55, -0.65); lit(g, sign('seal'), 1.7, 0.49, 0, 0.5, 0.96, 0.4);
      },
      crane(g, b, m) {
        b.add(slab(2.1, 0.85, 1.7, 0.08, 0.04), TL, 0, 0.42, 0); b.add(slab(2.14, 1.74, 0.1, 0.08, 0.03), CR, 0, 0.87, 0, Math.PI / 2); for (const s of [-1, 1]) for (const z of [-0.78, 0.78]) b.add(slab(0.09, 1.45, 0.09, 0.02, 0.01), RD, s * 0.98, 1.62, z); b.add(slab(2.14, 1.74, 0.16, 0.08, 0.03), RD, 0, 2.38, 0, Math.PI / 2); b.add(box(1.96, 0.08, 1.56), lin(0xe9f3f4), 0, 0.95, 0); b.add(box(0.5, 0.22, 0.46), GD, -0.68, 1.02, 0.5);
        ['crab', 'seal', 'snowman', 'otter', 'sardine', 'octo', 'polar'].forEach((id, i) => { const f = Figures.make(id).root; f.scale.setScalar(0.17); f.position.set(-0.6 + (i % 4) * 0.42 + (i > 3 ? 0.2 : 0), 0.99, i > 3 ? 0.42 : -0.35); f.rotation.y = (i % 3) * 0.5 - 0.5; g.add(f); });
        const pane = new THREE.Mesh(box(1.94, 1.4, 1.54), glass); pane.position.set(0, 1.63, 0); g.add(pane); const arm = new THREE.Group(), q = Stage.bin(); q.add(cyl(0.13, 0.12, 18), GD, 0, 0, 0); q.add(cyl(0.015, 0.7, 6), DK, 0, 0.4, 0); for (let i = 0; i < 3; i++) q.add(Stage.tube([[0.04, 0, 0], [0.16, -0.1, 0], [0.1, -0.3, 0]], 0.018, 12, 6), ST, 0, -0.02, 0, 0, (i / 3) * TAU, 0); q.mesh(plasM, arm); g.add(arm); ticks.push((t) => arm.position.set(Math.sin(t * 0.6) * 0.6, 1.72 - Math.max(0, Math.sin(t * 0.9)) * 0.22, Math.cos(t * 0.43) * 0.35));
        head(g, b, 'crane', 1.9, 2.72, 0.6); lit(g, sign('crane'), 1.5, 0.43, 0, 0.42, 0.86, 0.4); for (const s of [-1, 1]) b.add(cyl(0.07, 0.05, 16), s < 0 ? RD : GD, s * 0.16 + 0.6, 0.9, 0.84, 0.5);
      },
      roulette(g, b, m) {
        b.add(cyl(1.55, 0.12, 48), WD, 0, 0.84, 0, 0, 0, 0, [1.08, 1, 0.9]); b.add(cyl(1.42, 0.13, 48), lin(0x1b3a5c), 0, 0.845, 0, 0, 0, 0, [1.08, 1, 0.9]); b.add(cyl(0.34, 0.8, 24, 0.6), DK, 0, 0.4, 0);
        b.add(lathe([[0.66, 0], [0.8, 0.12], [0.92, 0.2], [0.98, 0.18], [0.96, 0]], 60), WD, 0, 0.91, 0); m.add(new THREE.TorusGeometry(0.93, 0.018, 8, 60), GD, 0, 1.11, 0, Math.PI / 2);
        const T = paint(512, 512, (x, w) => { x.translate(w / 2, w / 2); for (let i = 0; i < 25; i++) { x.fillStyle = i ? ['#2a63a6', '#2f8a5f', '#7a4fa3'][i % 3] : INK.gold; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, w / 2, (i / 25) * TAU, ((i + 1) / 25) * TAU); x.fill(); } x.fillStyle = '#5a3218'; x.beginPath(); x.arc(0, 0, w * 0.27, 0, TAU); x.fill(); }), d = Stage.plane(1.4, 1.4, new THREE.MeshStandardMaterial({ map: T, roughness: 0.3 }), g, 0, 0.93, 0, -Math.PI / 2); d.geometry = new THREE.CircleGeometry(0.72, 48);
        const bl = new THREE.Mesh(ball(0.035, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })); g.add(bl); m.add(lathe([[0.12, 0], [0.05, 0.1], [0.04, 0.24], [0.07, 0.27], [0.001, 0.32]], 20), GD, 0, 0.94, 0); ticks.push((t) => { d.rotation.z = t * 0.6; const a = -t * 1.9; bl.position.set(Math.cos(a) * 0.78, 1.06, Math.sin(a) * 0.78); });
        for (const s of [-1, 1]) { b.add(cyl(0.045, 2.6, 10), DK, s * 1.15, 1.3, -1.25); stool(b, m, s * 0.75, 1.62); } head(g, b, 'roulette', 2.4, 2.6, -1.1);
      },
      poker(g, b, m) {
        b.add(slab(3.1, 1.9, 0.14, 0.7, 0.04), WD, 0, 0.84, 0.15, Math.PI / 2); b.add(slab(2.86, 1.66, 0.15, 0.6, 0.02), lin(0x7a2436), 0, 0.848, 0.15, Math.PI / 2); b.add(slab(1.8, 0.78, 0.7, 0.1, 0.04), DK, 0, 0.4, 0.1);
        const c = ['fish', 'shell', 'berg', 'peng', 'seven'].map((id) => paint(150, 210, (x, w, h) => { x.fillStyle = '#f7f0dd'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b8402a'; x.lineWidth = 5; x.strokeRect(6, 6, w - 12, h - 12); x.translate(w / 2, h / 2); Slot3D.sym(x, id, 92); })); c.forEach((q, i) => Stage.plane(0.36, 0.5, mat.print(q, { roughness: 0.4 }), g, (i - 2) * 0.44, 0.935, 0.5, -Math.PI / 2)); b.add(box(0.34, 0.1, 0.48), BL, -1.0, 0.97, -0.2, 0, 0.2, 0); for (let i = 0; i < 12; i++) m.add(cyl(0.07, 0.02, 16), GD, 0.95 + (i % 3) * 0.17, 0.94 + Math.floor(i / 3) * 0.021, -0.15);
        const p = Figures.penguin({ body: 0x1c2740, color: 0xb8402a }); p.root.scale.setScalar(0.5); p.root.position.set(0, 0.2, -0.95); g.add(p.root); ticks.push((t, dt) => p.pose(t % 8 < 1.3 ? 'throw' : 'watch', t, dt)); for (const s of [-1, 1]) { b.add(cyl(0.045, 2.5, 10), DK, s * 1.2, 1.25, -1.1); stool(b, m, s * 0.7, 1.45); } head(g, b, 'poker', 2.3, 2.5, -0.95);
      },
      gp(g, b) {                                          // 乗りこむ筐体：赤い車と、道の映った画面
        const W = Stage.bin(); W.add(slab(2.5, 0.16, 3.5, 0.06, 0.02), 0x2b1a14, 0, 0.08, 0); W.add(slab(2.4, 2.1, 0.5, 0.08, 0.03), 0x8f2415, 0, 1.15, -1.45); for (const s of [-1, 1]) W.add(slab(0.1, 1.7, 0.9, 0.06, 0.02), 0x5a1a10, s * 1.2, 1.0, -1.1); W.add(cyl(0.2, 0.1, 20), 0x4a4038, 0, 0.2, 0.55); W.mesh(Craft.mat('paint'), g);
        const c = Race3D.car(Race3D.CARS[7]); c.root.scale.setScalar(0.62); c.flat(0, 0.24, 0.42, Math.PI); c.blob.visible = false; g.add(c.root); const scr = paint(640, 400, (x, w, h) => { const q = Craft.seeded(9), s = x.createLinearGradient(0, 0, 0, h * 0.5); s.addColorStop(0, '#3f86bd'); s.addColorStop(1, '#f0d8ae'); x.fillStyle = s; x.fillRect(0, 0, w, h); Craft.cut(x, [[0, 180], [120, 130], [230, 176], [380, 120], [520, 170], [640, 140], [640, 220], [0, 220]], '#7f9ca0', q, 4); Craft.wash(x, 0, 205, w, h - 205, ['#7d9a45', '#6f8c3e'], q, 26); Craft.cut(x, [[312, 205], [336, 205], [600, 400], [40, 400]], '#5d5a57', q, 1); for (let i = 0; i < 6; i++) { const k = i / 6, y = 214 + k * k * 186, d = 4 + k * 26; for (const e of [-1, 1]) { x.fillStyle = i % 2 ? '#efe6d2' : '#c0301f'; x.fillRect(324 + e * (14 + k * k * 262) - d / 2, y, d, d * 0.7); } } });
        const lit2 = Stage.plane(2.1, 1.3, mat.lit(scr, 0.75), g, 0, 1.42, -1.18, -0.08); lit2.receiveShadow = false; ticks.push((t, dt) => { c.root.rotation.z = Math.sin(t * 1.3) * 0.045; c.root.rotation.x = Math.sin(t * 1.9 + 1) * 0.018; c.wave(t, 9 + Math.sin(t) * 4); }); head(g, b, 'gp', 2.4, 2.62, -1.2); const bk = lit(g, sign('gp'), 2.4, 0.693, 0, 2.62, -1.71, 0.8); bk.rotation.y = Math.PI;
      },
      hockey(g, b, m) {
        b.add(slab(2.0, 3.3, 0.3, 0.2, 0.05), BL, 0, 0.72, 0, Math.PI / 2); for (const s of [-1, 1]) { b.add(slab(0.17, 3.3, 0.16, 0.06, 0.03), RD, s * 0.93, 0.92, 0, Math.PI / 2); b.add(slab(0.3, 0.6, 0.5, 0.05, 0.03), DK, s * 0.65, 0.3, 1.1); b.add(slab(0.3, 0.6, 0.5, 0.05, 0.03), DK, s * 0.65, 0.3, -1.1); for (const z of [-1, 1]) b.add(slab(0.6, 0.17, 0.16, 0.06, 0.03), RD, s * 0.62, 0.92, z * 1.57, Math.PI / 2); }
        Stage.plane(1.7, 3.0, mat.print(paint(340, 600, (x, w, h) => { x.fillStyle = '#e9f1f1'; x.fillRect(0, 0, w, h); x.lineWidth = 7; x.strokeStyle = '#c4391f'; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); x.strokeStyle = '#27476b'; for (const [y, r] of [[h / 2, 55], [0, 90], [h, 90]]) { x.beginPath(); x.arc(w / 2, y, r, 0, TAU); x.stroke(); } }), { roughness: 0.15 }), g, 0, 0.885, 0, -Math.PI / 2);
        const mk = (r, h, c) => { const q = new THREE.Mesh(cyl(r, h, 28), new THREE.MeshStandardMaterial({ color: lin(c), roughness: 0.35 })); q.castShadow = true; g.add(q); return q; }, pk = mk(0.1, 0.05, 0xf0b93a), a = mk(0.15, 0.12, 0xcf3f22), c = mk(0.15, 0.12, 0x2f7f86); ticks.push((t) => { const z = Math.asin(Math.sin(t * 2.2)) / 1.571, x = Math.asin(Math.sin(t * 1.7 + 1)) * 0.4; pk.position.set(x, 0.92, z * 1.05); a.position.set(x * Math.max(0, z), 0.96, 1.25); c.position.set(x * Math.max(0, -z), 0.96, -1.25); });
        for (const s of [-1, 1]) b.add(cyl(0.045, 2.6, 10), DK, s * 1.02, 1.3, 0); b.add(cyl(0.04, 2.1, 10), DK, 0, 2.55, 0, 0, 0, Math.PI / 2); head(g, b, 'hockey', 1.9, 2.4, 0.06); const bk = lit(g, sign('hockey'), 1.9, 0.55, 0, 2.4, -0.16, 0.8); bk.rotation.y = Math.PI;
        const p = Figures.penguin({ body: 0x22304e, color: 0x2f7f86, band: 'hachimaki' }); p.root.scale.setScalar(0.4); p.root.position.set(0, 0, -1.98); g.add(p.root); ticks.push((t, dt) => p.pose('watch', t, dt));
      },
      smart(g, b, m) {
        const T = paint(400, 560, (x, w, h) => { Stage.wood(x, w, h, 9, '#a5713c'); x.fillStyle = '#cf3f22'; x.beginPath(); x.arc(w / 2, 200, 190, Math.PI, 0); x.fill(); x.fillStyle = INK.gold; x.beginPath(); x.arc(w / 2, 200, 130, Math.PI, 0); x.fill(); x.fillStyle = '#1f5c58'; x.fillRect(20, 210, 310, 320); for (let i = 0; i < 9; i++) { x.fillStyle = [INK.red, INK.gold, INK.cream][i % 3]; x.beginPath(); x.arc(75 + (i % 3) * 100, 265 + Math.floor(i / 3) * 100, 36, 0, TAU); x.fill(); x.fillStyle = '#0c0806'; x.beginPath(); x.arc(75 + (i % 3) * 100, 265 + Math.floor(i / 3) * 100, 20, 0, TAU); x.fill(); } });
        const L = []; for (const i of [-1, 0, 1]) { const x = i * 1.1; b.add(slab(1.0, 0.72, 1.5, 0.05, 0.03), WD, x, 0.38, 0.1); b.add(slab(1.0, 1.56, 0.12, 0.05, 0.03), RD, x, 0.86, 0.1, Math.PI / 2 + 0.16); Stage.plane(0.86, 1.4, mat.print(T, { roughness: 0.4 }), g, x, 0.935, 0.1, -Math.PI / 2 + 0.16); m.add(cyl(0.02, 0.2, 8), ST, x + 0.38, 0.8, 0.95, Math.PI / 2); b.add(ball(0.045, 12, 8), DK, x + 0.38, 0.8, 1.06); stool(b, m, x, 1.35); for (let k = 0; k < 4; k++) L.push([x, k, rnd()]); }
        const put = hop(ball(0.04, 14, 10), new THREE.MeshPhysicalMaterial({ color: lin(0x2f6fa8), roughness: 0.1, clearcoat: 1 }), L, g); ticks.push((t) => put((d, v) => { const k = (t * 0.22 + v[2] + v[1] * 0.25) % 1; d.position.set(v[0] + Math.sin(k * 17 + v[1]) * 0.26 * (1 - k * 0.4), 1.09 - k * 0.2, -0.55 + k * 1.25); }));
        b.add(slab(3.4, 0.1, 0.3, 0.03, 0.02), DK, 0, 2.1, -0.8); for (const s of [-1, 1]) b.add(cyl(0.05, 2.7, 10), DK, s * 1.5, 1.35, -0.85); head(g, b, 'smart', 2.4, 2.45, -0.65);
      },
      cave(g, b, m) {
        const D = Stage.bin(), I = Stage.bin(); for (let i = 0; i < 26; i++) { const a = (i / 25) * Math.PI, r = 1.32 + rnd() * 0.16; D.add(new THREE.DodecahedronGeometry(0.34 + rnd() * 0.14, 0), i % 2 ? 0x2a5870 : 0x3b7288, Math.cos(a) * r, 0.25 + Math.sin(a) * 1.75, 0.35 - (i % 3) * 0.6, rnd() * 3, rnd() * 3, 0); } for (let i = 0; i < 11; i++) I.add(new THREE.ConeGeometry(0.07 + rnd() * 0.06, 0.35 + rnd() * 0.4, 6), i % 2 ? 0xd9f0f4 : 0x86c8da, -1 + i * 0.2, 1.72 - Math.abs(i - 5) * 0.09, 0.5 - rnd() * 0.4, Math.PI, 0, 0);
        D.mesh(mat.matte({ roughness: 0.7 }), g); b.add(box(2.9, 0.12, 2.4), lin(0x0f3850), 0, 0.06, 0); b.add(box(2.6, 2.1, 0.1), lin(0x071826), 0, 1.05, -1.1); for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) I.add(cyl(0.25 - r * 0.025, 0.08, 8), 0xe6f4f6, c * (0.62 - r * 0.07), 0.16 + r * 0.05, 0.85 - r * 0.52); I.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.15, clearcoat: 1, emissive: lin(0x2a7fa0), emissiveIntensity: 0.3 }), g);
        for (const s of [-1, 1]) { b.add(cyl(0.03, 1.1, 8), WD, s * 1.12, 0.6, 0.95); const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), new THREE.MeshBasicMaterial({ color: lin(0xffb04a).multiplyScalar(1.8), toneMapped: false })); f.position.set(s * 1.12, 1.26, 0.95); g.add(f); ticks.push((t) => { f.scale.y = 1 + Math.sin(t * 12 + s) * 0.18; }); } b.add(slab(0.5, 0.28, 0.3, 0.03, 0.02), GD, 0, 0.5, -0.85); m.add(slab(0.54, 0.05, 0.34, 0.02, 0.01), ST, 0, 0.62, -0.85);
        const p = Figures.penguin({ body: 0x22304e, color: 0xe8a92b }); p.root.scale.setScalar(0.3); g.add(p.root); p.root.rotation.y = Math.PI; ticks.push((t, dt) => { const q = (t * 0.7) % 4, r = Math.floor(q), k = Math.min(1, (q - r) * 2.4), c = [0, 1, -1, 0, 0][r], n = [1, -1, 0, 0][r]; p.root.position.set((c + (n - c) * k) * 0.5, 0.2 + r * 0.05 + Math.sin(k * Math.PI) * 0.22, 0.85 - (r + k) * 0.5 + 0.5); p.pose('idle', t, dt); }); head(g, b, 'cave', 2.3, 2.75, 0.75);
      },
      /* 腕前の5台。つやのない、手作りの屋台ふう */
      stack(g, b) {                                       // 荷車に積んだ角氷。上の1つが、ゆれている
        const W = Stage.bin(), I = Stage.bin(); W.add(slab(2.3, 0.12, 1.3, 0.03, 0.02), 0x9a7048, 0, 0.6, 0); for (const s of [-1, 1]) { W.add(slab(2.6, 0.12, 0.12, 0.03, 0.02), 0x5b3c26, 0, 0.5, s * 0.6); W.add(new THREE.TorusGeometry(0.42, 0.05, 8, 26), 0x5b3c26, s * 0.62, 0.44, 0.74); for (let i = 0; i < 6; i++) W.add(cyl(0.022, 0.8, 6), 0x7a5638, s * 0.62, 0.44, 0.74, 0, 0, (i / 6) * Math.PI); W.add(cyl(0.045, 2.3, 8), 0x6b4a30, s * 1.15, 1.75, -0.55); } W.mesh(Craft.mat('wood'), g);
        const im = Craft.mat('ice'); [[0, 1.0], [0.05, 0.9], [-0.02, 0.84], [0.04, 0.74]].forEach(([x, w], i) => I.add(slab(w, 0.27, 0.7, 0.02, 0.01), 0x9cc6cb, x, 0.8 + i * 0.28, 0)); I.mesh(im, g); const top = Stage.bin().add(slab(0.74, 0.27, 0.7, 0.02, 0.01), 0x9cc6cb).mesh(im, g); ticks.push((t) => top.position.set(Math.sin(t * 1.4) * 0.55, 2.08 + Math.abs(Math.cos(t * 1.4)) * 0.03, 0));
        head(g, b, 'stack', 2.2, 2.72, 0.05); const bk = lit(g, sign('stack'), 2.2, 0.636, 0, 2.72, -0.17, 0.8); bk.rotation.y = Math.PI;
      },
      daruma(g, b) {                                      // 台の上の、だるま落とし
        const W = Stage.bin(), P = Stage.bin(); W.add(slab(2.2, 0.14, 1.3, 0.05, 0.03), 0x7a4a2c, 0, 0.72, 0); for (const x of [-0.9, 0.9]) for (const z of [-0.45, 0.45]) W.add(box(0.13, 0.7, 0.13), 0x5b3520, x, 0.35, z); for (const s of [-1, 1]) W.add(cyl(0.04, 2.5, 8), 0x5b3520, s * 1.08, 1.4, -0.55); W.mesh(Craft.mat('wood'), g);
        const CS = [0xd2a02f, 0x4d7a4a, 0x2f5f86, 0xe4d8ba]; CS.forEach((c, i) => P.add(cyl(0.36, 0.21, 30), c, 0, 0.9 + i * 0.215, 0)); P.mesh(Craft.mat('paint'), g);
        const D = new THREE.Group(), q = Stage.bin(); q.add(lathe([[0.001, 0], [0.26, 0.01], [0.37, 0.12], [0.4, 0.26], [0.35, 0.44], [0.2, 0.62], [0.001, 0.66]], 32), 0xab3320); q.add(ball(1, 20, 14), 0xefe0c2, 0, 0.38, 0.2, 0, 0, 0, [0.24, 0.17, 0.17]); for (const s of [-1, 1]) { q.add(ball(1, 12, 8), 0xf7f0de, s * 0.1, 0.4, 0.34, 0, 0, 0, [0.07, 0.07, 0.03]); q.add(box(0.15, 0.03, 0.02), 0x1c1512, s * 0.11, 0.5, 0.33, 0, 0, s * 0.35); } q.add(ball(0.026, 8, 6), 0x1c1512, -0.1, 0.4, 0.375); q.mesh(Craft.mat('paint'), D); D.position.y = 1.755; g.add(D); ticks.push((t) => { D.rotation.z = Math.sin(t * 2.2) * 0.05; });
        const h = new THREE.Group(), hb = Stage.bin(); hb.add(cyl(0.025, 0.7, 8), 0xc9a05e, 0, 0.3, 0); hb.add(cyl(0.12, 0.34, 18), 0x9a6a3e, 0, 0.66, 0, 0, 0, Math.PI / 2); hb.mesh(Craft.mat('wood', { axis: 'y' }), h); h.position.set(0.95, 0.84, 0.25); g.add(h); ticks.push((t) => { const k = (t * 0.6) % 1; h.rotation.z = -0.25 + (k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.12) * 4)) * 0.75; });
        head(g, b, 'daruma', 2.1, 2.72, 0.0); const bk = lit(g, sign('daruma'), 2.1, 0.607, 0, 2.72, -0.22, 0.8); bk.rotation.y = Math.PI;
      },
      shoot(g, b) {                                       // 赤い毛せんの棚に、景品が並ぶ
        const F = Stage.bin(), W = Stage.bin(), P = Stage.bin(); [[0.95, 0.35], [1.4, -0.05], [1.85, -0.45]].forEach(([y, z]) => { F.add(box(2.7, y, 0.42), 0x7c2a20, 0, y / 2, z); W.add(box(2.7, 0.04, 0.03), 0xc9a05e, 0, y - 0.02, z + 0.22); }); F.mesh(Craft.mat('cloth'), g); W.add(slab(2.9, 0.09, 0.4, 0.03, 0.02), 0x8a5f3a, 0, 0.86, 0.82); for (const s of [-1, 1]) { W.add(cyl(0.05, 2.7, 8), 0x6b4a30, s * 1.42, 1.35, 0.85); W.add(cyl(0.05, 2.7, 8), 0x6b4a30, s * 1.42, 1.35, -0.7); W.add(box(0.09, 0.86, 0.3), 0x6b4a30, s * 1.3, 0.43, 0.82); } W.add(box(3.0, 0.06, 1.7), 0x5b3c26, 0, 2.36, 0.1); W.mesh(Craft.mat('wood'), g);
        for (const [i, y, z] of [[0, 0.95, 0.35], [1, 1.4, -0.05], [2, 1.85, -0.45]]) for (let k = 0; k < 6; k++) { const x = -1.08 + k * 0.43 + (i % 2) * 0.1, t = (i * 2 + k * 5) % 4; if (t === 0) { P.add(box(0.2, 0.2, 0.1), 0xd2a02f, x, y + 0.1, z); P.add(box(0.205, 0.07, 0.105), 0x6b3a22, x, y + 0.1, z); } else if (t === 1) { P.add(cyl(0.06, 0.2, 14), 0x8fbfae, x, y + 0.1, z); P.add(cyl(0.035, 0.1, 12), 0x8fbfae, x, y + 0.24, z); P.add(cyl(0.04, 0.03, 12), 0x2f5f86, x, y + 0.3, z); } else if (t === 2) { P.add(cyl(0.05, 0.2, 14, 0.065), 0xe4cf9f, x, y + 0.1, z); P.add(ball(0.078, 14, 10), 0xe9d6aa, x, y + 0.26, z); P.add(ball(1, 12, 8), 0x1c1512, x, y + 0.29, z - 0.012, 0, 0, 0, [0.08, 0.058, 0.076]); P.add(cyl(0.066, 0.03, 14), 0xa83a26, x, y + 0.03, z); } else { P.add(ball(1, 14, 10), 0xeee6d2, x, y + 0.09, z, 0, 0, 0, [0.095, 0.1, 0.085]); P.add(ball(0.078, 14, 10), 0xeee6d2, x, y + 0.23, z + 0.01); P.add(cyl(0.076, 0.02, 14), 0xa83a26, x, y + 0.165, z); P.add(ball(1, 8, 6), 0xeee6d2, x + 0.09, y + 0.28, z + 0.03, 0, 0, 0, [0.025, 0.07, 0.03]); for (const s of [-1, 1]) P.add(new THREE.ConeGeometry(0.03, 0.06, 6), 0xeee6d2, x + s * 0.045, y + 0.31, z); } } P.mesh(Craft.mat('paint', { size: 0.4 }), g);
        const G2 = Stage.bin(); for (const s of [-1, 1]) { G2.add(cyl(0.025, 0.7, 10), 0x4a4d50, s * 0.7, 0.96, 0.8, 0, 0, Math.PI / 2); G2.add(slab(0.42, 0.1, 0.06, 0.02, 0.01), 0x7a4a2c, s * 0.7 + 0.4, 0.94, 0.8, 0, 0, -0.12); } G2.mesh(Craft.mat('paint'), g);
        head(g, b, 'shoot', 2.3, 2.62, 0.96); const bk = lit(g, sign('shoot'), 2.3, 0.665, 0, 2.62, 0.7, 0.8); bk.rotation.y = Math.PI;
      },
      curl(g, b) {                                        // 細長い氷の上を、やかんが滑る
        const W = Stage.bin(); W.add(box(1.7, 0.7, 3.1), 0x7d5a3a, 0, 0.35, 0); for (const s of [-1, 1]) W.add(slab(0.1, 0.2, 3.1, 0.03, 0.02), 0x9a7048, s * 0.82, 0.78, 0); W.add(slab(1.7, 0.2, 0.1, 0.03, 0.02), 0x9a7048, 0, 0.78, -1.52); for (const s of [-1, 1]) W.add(cyl(0.045, 2.6, 8), 0x5b3c26, s * 0.86, 1.3, -1.4); W.mesh(Craft.mat('wood', { axis: 'z' }), g);
        Stage.plane(1.56, 3.04, mat.print(paint(312, 608, (x, w, h) => { const q = Craft.seeded(5); Craft.wash(x, 0, 0, w, h, ['#9dbcc2', '#a9c6c9', '#90b1b9'], q, 40); for (const [r, c] of [[112, '#2f5f86'], [82, '#d9e2dc'], [50, '#a83a26'], [18, '#e6e8dc']]) { x.fillStyle = c; x.beginPath(); x.arc(w / 2, 150, r, 0, TAU); x.fill(); } Craft.brush(x, w / 2, 0, w / 2, h, 3, 'rgba(47,95,134,.4)', q, 0.3); Craft.tooth(x, w, h, q); }), { roughness: 0.6 }), g, 0, 0.71, 0, -Math.PI / 2);
        const k = new THREE.Group(), kb = Stage.bin(), ko = Stage.bin(); kb.add(lathe([[0.001, 0], [0.17, 0], [0.19, 0.03], [0.185, 0.1], [0.14, 0.19], [0.08, 0.225], [0.001, 0.23]], 28), 0xd0a03a); kb.add(Stage.tube([[0.15, 0.08, 0], [0.24, 0.12, 0], [0.28, 0.2, 0], [0.32, 0.22, 0]], 0.028, 12, 8), 0xd0a03a); kb.mesh(Craft.mat('tin'), k); ko.add(ball(0.026, 8, 6), 0x1c1512, 0, 0.255, 0); ko.add(Stage.tube([[-0.14, 0.18, 0], [-0.13, 0.33, 0], [0, 0.4, 0], [0.13, 0.33, 0], [0.14, 0.18, 0]], 0.012, 18, 6), 0x5b3520); ko.mesh(Craft.mat('paint'), k); g.add(k); ticks.push((t) => { const c = (t % 6) / 3.4, q = Math.min(1, c); k.position.set(Math.sin(Math.floor(t / 6) * 2.3) * 0.22 * q, 0.715, 1.3 - 2.06 * (1 - (1 - q) * (1 - q))); k.rotation.y = 0.8 + q * 2.4; });
        head(g, b, 'curl', 1.9, 2.38, -1.3); const bk = lit(g, sign('curl'), 1.9, 0.549, 0, 2.38, -1.53, 0.8); bk.rotation.y = Math.PI;
      },
      mochi(g, b) {                                       // うすと、きね。ペンギンが、ついている
        const W = Stage.bin(), wy = Craft.mat('wood', { axis: 'y' }); W.add(lathe([[0.001, 0], [0.4, 0], [0.42, 0.04], [0.35, 0.22], [0.39, 0.38], [0.5, 0.62], [0.5, 0.67], [0.42, 0.67], [0.33, 0.52], [0.001, 0.5]], 32), 0xa67c50, 0, 0.1, 0.1); for (const s of [-1, 1]) W.add(cyl(0.05, 2.5, 8), 0x6b4a30, s * 1.36, 1.25, -0.6); W.mesh(wy, g); Stage.bin().add(slab(2.8, 0.1, 1.6, 0.03, 0.02), 0x9a7048, 0, 0.05, 0).mesh(Craft.mat('wood'), g); Stage.bin().add(cyl(0.392, 0.035, 32), 0x3e3a36, 0, 0.47, 0.1).add(ball(1, 26, 14), 0xf0eadb, 0, 0.7, 0.1, 0, 0, 0, [0.4, 0.13, 0.4]).mesh(Craft.mat('snow'), g);
        const pen = (o, x, ry) => { const p = Figures.penguin(o); Craft.hariko(p.root); p.root.scale.setScalar(0.46); p.root.position.set(x, 0.1, 0.1); p.root.rotation.y = ry; g.add(p.root); return p; }, A = pen({ body: 0x2a3550, band: true, color: 0xb23a26 }, -1.02, 1.2), B = pen({ body: 0x4a3428, color: 0x2f5f86 }, 1.0, -1.2), kn = new THREE.Group(), kb = Stage.bin(); kb.add(cyl(0.028, 1.05, 8), 0xc7a068, 0.4, 0, 0, 0, 0, Math.PI / 2); kb.add(cyl(0.095, 0.5, 16, 0.11), 0xb98a56, 0.86, -0.1, 0); kb.mesh(wy, kn); kn.position.set(-0.86, 1.02, 0.2); g.add(kn);
        ticks.push((t, dt) => { const c = (t * 0.9) % 1, l = c < 0.1 ? 1 - c / 0.1 : c < 0.2 ? 0 : Math.min(1, (c - 0.2) / 0.35), h = c > 0.4 && c < 0.85 ? 1 : 0; kn.rotation.z = -0.04 + l * 0.85; A.pose('idle', t, dt); B.pose('idle', t, dt); A.tilt.rotation.x = 0.26 - l * 0.36; A.L.rotation.x = A.R.rotation.x = -1.5 - l * 0.4; B.lean = (B.lean || 0) + (h - (B.lean || 0)) * Math.min(1, dt * 12); B.tilt.rotation.x = 0.08 + B.lean * 0.45; B.L.rotation.x = B.R.rotation.x = -0.4 - B.lean * 1.1; });
        head(g, b, 'mochi', 2.2, 2.42, -0.45); const bk = lit(g, sign('mochi'), 2.2, 0.636, 0, 2.42, -0.68, 0.8); bk.rotation.y = Math.PI;
      },
      iai(g, b) {                                         // 雪の庭で、青竹を斬る
        const W = Stage.bin(), P = Stage.bin(), wy = Craft.mat('wood', { axis: 'y' }), pt = Craft.mat('paint'); W.add(slab(2.5, 0.2, 1.6, 0.04, 0.02), 0x6b4a30, 0, 0.1, 0); for (const s of [-1, 1]) W.add(cyl(0.05, 2.6, 8), 0x4a3428, s * 1.18, 1.3, -0.62); W.add(cyl(0.26, 0.12, 18), 0x8a6a44, 0.62, 0.28, 0.1); W.mesh(Craft.mat('wood'), g); Stage.bin().add(slab(2.4, 0.06, 1.5, 0.04, 0.02), 0xd6cec2, 0, 0.22, 0).mesh(Craft.mat('snow'), g);
        for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) { const x = -1.0 + i * 0.4, c = i % 2 ? 0x5d7a4c : 0x4c6442; P.add(cyl(0.05, 0.5, 10), c, x, 0.5 + k * 0.52, -0.52); P.add(cyl(0.06, 0.025, 10), 0x34482c, x, 0.76 + k * 0.52, -0.52); } P.add(cyl(0.085, 0.8, 14), 0x7fa060, 0.62, 0.72, 0.1); P.add(cyl(0.095, 0.03, 14), 0x4a6239, 0.62, 0.8, 0.1); P.mesh(pt, g);
        const top = Stage.bin().add(cyl(0.085, 0.5, 14), 0x7fa060, 0, 0.25, 0).add(cyl(0.095, 0.03, 14), 0x4a6239, 0, 0.3, 0).add(cyl(0.075, 0.01, 14), 0xd9d3a2, 0, 0.503, 0).mesh(pt, g), p = Figures.penguin({ body: 0x2a3550, band: true, color: 0xb23a26 }); Craft.hariko(p.root); p.root.scale.setScalar(0.5); p.root.position.set(-0.35, 0.25, 0.1); p.root.rotation.y = 1.0; g.add(p.root);
        const sw = new THREE.Group(); Stage.bin().add(cyl(0.026, 0.24, 8), 0x2b2320).add(cyl(0.065, 0.02, 12), 0x8a6a34, 0, 0.13, 0).mesh(pt, sw); Stage.bin().add(box(0.035, 0.72, 0.014), 0xc9cbc6, 0, 0.5, 0).mesh(Craft.mat('tin'), sw); g.add(sw);
        ticks.push((t, dt) => { const c = t % 4.2, k = c < 0.1 ? c / 0.1 : 1, f = Math.max(0, c - 0.7), up = c > 3.5; p.pose('idle', t, dt); if (c < 2.6) p.R.rotation.x = p.L.rotation.x = -1.1; sw.position.set(0.0, 0.85, 0.46); sw.rotation.z = c < 2.4 ? -(20 + k * 95) * Math.PI / 180 : -(20 + 95 * Math.max(0, 1 - (c - 2.4) * 2.5)) * Math.PI / 180; top.visible = !up && f < 1.2; top.position.set(0.62 + f * 0.5, Math.max(0.3, 1.12 + f * 0.1 - f * f * 3), 0.1 + f * 0.3); top.rotation.z = -f * 2.4; if (c > 3.5) { top.visible = true; top.position.set(0.62, 1.12, 0.1); top.rotation.z = 0; } });
        head(g, b, 'iai', 2.2, 2.52, -0.45); const bk = lit(g, sign('iai'), 2.2, 0.636, 0, 2.52, -0.68, 0.8); bk.rotation.y = Math.PI;
      },
      yuki(g, b) {                                        // 雪の壁をはさんで、投げ合う
        const pt = Craft.mat('paint'), sn = Craft.mat('snow'), W = Stage.bin(), S = Stage.bin(); W.add(slab(2.5, 0.2, 1.6, 0.04, 0.02), 0x6b4a30, 0, 0.1, 0); for (const s of [-1, 1]) W.add(cyl(0.05, 2.6, 8), 0x4a3428, s * 1.18, 1.3, -0.62); W.mesh(Craft.mat('wood'), g); S.add(slab(2.4, 0.06, 1.5, 0.04, 0.02), 0xe4e2d8, 0, 0.22, 0);
        for (const s of [-1, 1]) for (let j = 0; j < 2; j++) for (let i = 0; i < 3 - j; i++) S.add(slab(0.2, 0.17, 0.27, 0.03, 0.02), (i + j) % 2 ? 0xeeebe0 : 0xd0d8d7, s * 0.4, 0.33 + j * 0.17, 0.12 + (i - (2 - j) / 2) * 0.28); for (let i = 0; i < 4; i++) S.add(ball(0.07, 12, 8), 0xf2f0e8, -1.02 + (i % 2) * 0.14, 0.31 + (i > 2 ? 0.1 : 0), 0.5 + Math.floor(i / 2) * 0.12); S.mesh(sn, g);
        const cap = (p, c, c2) => { const n = Stage.bin(); n.add(Stage.lathe([[0.7, 0.1], [0.72, 0.24], [0.6, 0.5], [0.38, 0.68], [0.001, 0.76]], 20), c).add(cyl(0.735, 0.2, 20), c2, 0, 0.16, 0).add(ball(0.17, 12, 8), c2, 0, 0.84, 0).mesh(Craft.mat('cloth', { size: 1 }), p.head); };
        const pair = [[-1, 0x2a3550, 0xe8ddc2, 0xa83a26], [1, 0x4a5a52, 0xb23a26, 0xe8ddc2]].map(([s, body, c, c2]) => { const p = Figures.penguin({ body, color: c2 }); Craft.hariko(p.root); cap(p, c, c2); p.root.scale.setScalar(0.44); p.root.position.set(s * 0.8, 0.25, 0.12); p.root.rotation.y = -s * 1.15; g.add(p.root); return { s, p }; });
        const ballM = Stage.bin().add(ball(0.075, 14, 10), 0xf2f0e8).mesh(sn, g);
        ticks.push((t, dt) => { const c = t % 3, from = c < 1.5 ? -1 : 1, u = c % 1.5, k = (u - 0.45) / 0.5; for (const { s, p } of pair) { const me = s === from, up = me ? (u < 1.0 ? 1 : 0) : u < 0.55 ? 1 : u > 1.3 ? 1 : 0; p.pose('idle', t + s, dt); p.root.position.y += ((up ? 0.25 : 0.02) - p.root.position.y) * Math.min(1, dt * 14); if (me) p.R.rotation.x = u < 0.45 ? -2.7 * Math.min(1, u / 0.2) : -2.7 + Math.min(1, (u - 0.45) / 0.12) * 2.2; } ballM.visible = k > 0 && k < 1; ballM.position.set(from * (0.62 - k * 1.05), 0.98 + Math.sin(k * Math.PI) * 0.3 - k * 0.34, 0.24); });
        head(g, b, 'yuki', 2.2, 2.52, -0.45); const bk = lit(g, sign('yuki'), 2.2, 0.636, 0, 2.52, -0.68, 0.8); bk.rotation.y = Math.PI;
      },
      jump(g, b, m) {                                      // 横長のジオラマ。氷が流れて、ペンギンが跳ぶ
        b.add(slab(2.7, 0.86, 1.5, 0.08, 0.04), BL, 0, 0.43, -0.05); m.add(slab(2.74, 0.05, 1.54, 0.03, 0.02), GD, 0, 0.87, -0.05); b.add(slab(1.5, 0.12, 0.5, 0.05, 0.03), DK, 0, 0.84, 0.72, 0.25); m.add(cyl(0.17, 0.05, 28), ST, 0, 0.92, 0.74, 0.25); b.add(cyl(0.13, 0.09, 28), RD, 0, 0.96, 0.75, 0.25);
        for (const s of [-1, 1]) b.add(slab(0.1, 1.15, 1.3, 0.04, 0.03), WD, s * 1.3, 1.45, -0.1); b.add(slab(2.7, 0.12, 1.4, 0.05, 0.03), DK, 0, 2.06, -0.1); b.add(box(2.5, 0.03, 1.1), lin(0x14506b), 0, 0.92, -0.12); b.add(box(2.6, 1.1, 0.05), DK, 0, 1.45, -0.72);
        const sky = Stage.plane(2.5, 1.1, mat.lit(paint(640, 280, (x, w, h) => { const q = x.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#12305c'); q.addColorStop(1, '#6fa9b6'); x.fillStyle = q; x.fillRect(0, 0, w, h); x.fillStyle = '#cfe6ea'; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(i * 80 - 40, h); x.lineTo(i * 80 + 10, h - 50 - ((i * 37) % 70)); x.lineTo(i * 80 + 60, h); x.fill(); } }), 0.7), g, 0, 1.46, -0.69); sky.receiveShadow = false;
        const im = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, envMapIntensity: 0.8 }), ib = Stage.bin(); ib.add(slab(0.92, 0.6, 0.12, 0.08, 0.03), 0xeaf4f5, 0, 0, 0, Math.PI / 2); const IG = ib.geo(), sb = Stage.bin(); sb.add(ball(1, 16, 10), 0xaab3b8, 0, 0.06, 0, 0, 0, 0.1, [0.13, 0.065, 0.07]); sb.add(ball(0.06, 14, 10), 0xaab3b8, -0.07, 0.13, 0); for (const s of [-1, 1]) sb.add(ball(0.01, 8, 6), 0x15100d, -0.115, 0.145, s * 0.03); const SG = sb.geo();
        const ices = [0, 1, 2, 3].map(() => { const k = new THREE.Mesh(IG, im); k.castShadow = k.receiveShadow = true; g.add(k); return k; }), sl = [0, 1].map(() => { const k = new THREE.Mesh(SG, plasM); g.add(k); return k; });
        const p = Figures.penguin({ body: 0x22304e, color: 0xc4391f }); p.root.scale.setScalar(0.16); p.root.rotation.y = 1.1; g.add(p.root); const P = 1.1, wrap = (v) => ((v + 1.7) % 4.4 + 4.4) % 4.4 - 2.2;
        ticks.push((t, dt) => { const o = t * 0.75; ices.forEach((k, i) => { const x = wrap(i * P - o); k.position.set(x, 0.97, -0.12); k.visible = Math.abs(x) < 0.8 + 0.06; }); sl.forEach((k, i) => { const x = wrap(i * 2 * P - o + 0.02); k.position.set(x, 1.03, -0.12); k.visible = Math.abs(x) < 1.12; }); const at = ((o - 0.42 + 0.5) % (P / 2) + P / 2) % (P / 2), h = at < 0.4 ? Math.sin((at / 0.4) * Math.PI) * 0.26 : 0; p.root.position.set(-0.42, 1.03 + h, -0.12); p.pose(h > 0.05 ? 'win' : 'idle', t, dt); });
        const pane = new THREE.Mesh(box(2.5, 1.08, 0.02), glass); pane.position.set(0, 1.46, 0.5); g.add(pane); head(g, b, 'jump', 2.1, 2.42, 0.5); const bk = lit(g, sign('jump'), 2.1, 0.607, 0, 2.42, 0.29, 0.8); bk.rotation.y = Math.PI;
      },
      fish(g, b, m) {
        const I = Stage.bin(); I.add(cyl(1.5, 0.3, 36), 0xe6f0f2, 0, 0.15, 0, 0, 0, 0, [1, 1, 0.82]); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; I.add(new THREE.DodecahedronGeometry(0.09 + rnd() * 0.05, 0), i % 2 ? 0xffffff : 0xa9d3de, -0.35 + Math.cos(a) * 0.5, 0.33, 0.35 + Math.sin(a) * 0.45, rnd() * 3, 0, 0); } for (let i = 0; i < 6; i++) I.add(new THREE.ConeGeometry(0.16 + rnd() * 0.12, 0.6 + rnd() * 0.8, 6), i % 2 ? 0xdcedf0 : 0x8fc3d2, -1.2 + i * 0.45, 0.65, -0.95, 0, rnd() * 3, 0); I.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 1, emissive: lin(0x2a7fa0), emissiveIntensity: 0.15 }), g);
        b.add(cyl(0.44, 0.02, 32), lin(0x0c3247), -0.35, 0.305, 0.35, 0, 0, 0, [1, 1, 0.9]); b.add(slab(0.5, 0.34, 0.45, 0.04, 0.02), WD, 0.85, 0.47, 0.1); b.add(cyl(0.17, 0.28, 18, 0.13), TL, 1.05, 0.44, 0.75); b.add(new THREE.ConeGeometry(0.55, 0.95, 5), RD, -1.0, 0.75, -0.55); b.add(new THREE.ConeGeometry(0.2, 0.5, 3), DK, -0.8, 0.54, -0.22, 0.15);
        const p = Figures.penguin({ body: 0x22304e, color: 0xc4391f }); p.root.scale.setScalar(0.38); p.root.position.set(0.85, 0.62, 0.12); p.root.rotation.y = -1; g.add(p.root); ticks.push((t, dt) => p.pose(t % 10 < 1.4 ? 'win' : 'idle', t, dt)); b.add(Stage.tube([[0.55, 1.15, 0.35], [0.1, 1.55, 0.38], [-0.32, 1.6, 0.36]], 0.018, 20, 6), WD); m.add(cyl(0.004, 1.2, 5), ST, -0.33, 1.0, 0.36);
        const u = new THREE.Mesh(ball(0.055, 14, 10), new THREE.MeshStandardMaterial({ color: lin(0xd23a22), roughness: 0.3 })); g.add(u); ticks.push((t) => u.position.set(-0.33, 0.34 + Math.sin(t * 2.4) * 0.025 - (t % 7 < 0.5 ? 0.1 : 0), 0.36)); for (const s of [-1, 1]) b.add(cyl(0.045, 2.7, 10), DK, s * 1.2, 1.5, -1.0); head(g, b, 'fish', 2.2, 2.62, -0.85);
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
    return { slab, box, cyl, ball, lathe, mat, WD, DK, RD, GD, CR, TL, ST, BL, plasM, metM, glass, stool, lit, head, hop, MODEL };
  }

  function build() {
    const scene = new THREE.Scene(); scene.background = lin(0x120b0a); scene.environment = Stage.env('hall'); scene.fog = new THREE.Fog(lin(0x2a1712), 20, 52);
    const camera = new THREE.PerspectiveCamera(64, def.w / def.h, 0.05, 60); camera.rotation.order = 'YXZ';
    const ticks = [], rnd = seeded(41), K = kit(ticks, rnd), { slab, box, cyl, ball, mat, DK, ST, TL, RD, plasM, lit } = K;
    scene.add(new THREE.HemisphereLight(lin(0xffeed6), lin(0x7a4a34), 1.0));
    Stage.sun(scene, { pos: [3, 16, 5], at: [0, 0, 0], r: 23, far: 50, k: 1.0, color: 0xfff0d8, nb: 0.03 });
    [[0xffb468, 0, 2.9, 3.4], [0x79c8ff, -8, 3.0, -8.4], [0xff8a5a, 8, 3.0, -8.6], [0xffcf90, 0, 3.1, -8.4]].forEach(([c, x, y, z]) => Stage.lamp(scene, c, 0.8, 8, x, y - 0.5, z + 0.9));

    /* 部屋 */
    const floorT = paint(560, 560, Decor.carpet); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(9, 7);
    Stage.plane(WX, WZ, mat.print(floorT, { roughness: 0.95 }), scene, 0, 0, MZ, -Math.PI / 2);
    const wallT = paint(1024, 512, (x, w, h) => {
      x.fillStyle = '#5a2b22'; x.fillRect(0, 0, w, h);
      [INK.cream, INK.red, INK.gold, '#2f7f86'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, h * 0.34 + i * 19, w, 15); });
      x.save(); x.beginPath(); x.rect(0, h * 0.66, w, h); x.clip(); x.translate(0, h * 0.66); Stage.wood(x, w, h * 0.34, 23, '#4a2a17'); x.restore(); x.fillStyle = '#c79a45'; x.fillRect(0, h * 0.655, w, 6);
    }); wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.set(4, 1);
    const wm = mat.print(wallT, { roughness: 0.85 });
    Stage.plane(WX, 4, wm, scene, 0, 2, ROOM.z0); Stage.plane(WX, 4, wm, scene, 0, 2, ROOM.z1, 0, Math.PI);
    Stage.plane(WZ, 4, wm, scene, -ROOM.x, 2, MZ, 0, Math.PI / 2); Stage.plane(WZ, 4, wm, scene, ROOM.x, 2, MZ, 0, -Math.PI / 2);
    Stage.plane(WX, WZ, new THREE.MeshBasicMaterial({ map: paint(512, 512, (x, w, h) => { x.fillStyle = '#4a352a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#33231b'; x.lineWidth = 3; for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo((i * w) / 12, 0); x.lineTo((i * w) / 12, h); x.moveTo(0, (i * h) / 12); x.lineTo(w, (i * h) / 12); x.stroke(); } }) }), scene, 0, 4, MZ, Math.PI / 2);
    const tubes = Stage.bin(); for (const x of [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5]) for (const z of [-9.5, -4.5, 0, 4.5]) tubes.add(box(0.3, 0.06, 2.4), 0xffffff, x, 3.95, z);
    const tm = new THREE.Mesh(tubes.geo(), new THREE.MeshBasicMaterial({ color: lin(0xfff0d2).multiplyScalar(1.5), toneMapped: false })); scene.add(tm);
    // 入口のガラス戸と、マット
    Stage.plane(3.2, 2.7, mat.lit(paint(512, 432, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2f55'); g.addColorStop(1, '#5a4a6a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.8})`; x.beginPath(); x.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 0, TAU); x.fill(); } x.fillStyle = '#c9c4ba'; for (const a of [0, w / 2 - 7, w - 14]) x.fillRect(a, 0, 14, h); x.fillRect(0, 0, w, 14); }), 0.7), scene, 0, 1.36, ROOM.z1 - 0.02, 0, Math.PI);
    Stage.plane(1.3, 0.38, mat.lit(paint(520, 152, (x, w, h) => { x.fillStyle = '#1f6b4a'; x.fillRect(0, 0, w, h); x.font = `900 88px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f4ecda'; x.fillText('出入口', w / 2, h * 0.54); }), 0.8), scene, 0, 2.98, ROOM.z1 - 0.03, 0, Math.PI);
    Stage.plane(3, 1.3, mat.print(paint(600, 260, (x, w, h) => { x.fillStyle = '#7d1b10'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28); Stage.letters(x, 'COIN PARK', w / 2, h / 2, 84, INK.cream, null, INK.brown); }), { roughness: 0.95 }), scene, 0, 0.012, 7.9, -Math.PI / 2);
    // 天井からの、共通ジャックポットの表示
    const jp = Stage.screen(1024, 256, (x, w, h, n) => { x.fillStyle = '#120a06'; x.fillRect(0, 0, w, h); x.strokeStyle = INK.gold; x.lineWidth = 12; x.strokeRect(8, 8, w - 16, h - 16); x.font = `900 46px ${FONT}`; x.textAlign = 'center'; x.fillStyle = INK.gold; x.fillText('ジャックポット', w / 2, 66); const s = String(n).padStart(7, ' '); Stage.seg(x, s, w / 2 - s.length * 47, 98, 60, 118, '#ff6a3a', '#2c130b'); });
    for (const s of [0, 1]) { const p = Stage.plane(3, 0.75, mat.lit(jp.tex, 0.9), scene, 0, 3.42, 3.3 + (s ? -0.07 : 0.07), 0, s * Math.PI); p.receiveShadow = false; }
    { const b = Stage.bin(); b.add(slab(3.14, 0.88, 0.12, 0.06, 0.03), DK, 0, 3.42, 3.3); for (const s of [-1, 1]) b.add(cyl(0.02, 0.3, 8), ST, s * 1.2, 3.9, 3.3); b.mesh(plasM, scene); }

    // 壁のポスターと、天井ぎわの電球
    const poster = (a, b, id, s1, s2) => paint(360, 500, (x, w, h) => {
      x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let i = 0; i < 16; i += 2) { const p = (i / 16) * TAU, q = ((i + 1) / 16) * TAU; x.beginPath(); x.moveTo(w / 2, h * 0.42); x.lineTo(w / 2 + Math.cos(p) * 600, h * 0.42 + Math.sin(p) * 600); x.lineTo(w / 2 + Math.cos(q) * 600, h * 0.42 + Math.sin(q) * 600); x.fill(); }
      x.save(); x.translate(w / 2, h * 0.42); Slot3D.sym(x, id, 240); x.restore(); x.fillStyle = INK.brown; x.fillRect(0, h * 0.72, w, h);
      Stage.letters(x, s1, w / 2, h * 0.81, 48, INK.cream, null, INK.red); x.font = `900 27px ${FONT}`; x.fillStyle = INK.gold; x.fillText(s2, w / 2, h * 0.92); x.strokeStyle = INK.cream; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12);
    });
    [['#1f5c58', '#2f7f86', 'peng', '足もと注意', 'ペンギンが通ります', -ROOM.x + 0.03, -3.55, 1], ['#8f2415', '#b5321a', 'seven', '7がそろう日', 'スロットは左のかべ', -ROOM.x + 0.03, 2.8, 1], ['#27476b', '#35608c', 'berg', '氷山クルーン', 'つめたくて、あつい', ROOM.x - 0.03, -3.55, -1], ['#7d5a22', '#96702f', 'fish', '本日の入荷', '流氷亭でどうぞ', ROOM.x - 0.03, 2.45, -1]]
      .forEach(([a, b, id, s1, s2, x, z, s]) => Stage.plane(1.05, 1.46, mat.print(poster(a, b, id, s1, s2), { roughness: 0.4 }), scene, x, 1.95, z, 0, s * Math.PI / 2));
    [[-4.6, 'peng', '#8f2415', '#a93420', '拾ったメダルは', '受付へ'], [4.6, 'shell', '#1f5c58', '#2a706a', '図鑑 20種', 'ガチャは右のかべ']].forEach(([x, id, a, b, s1, s2]) => Stage.plane(1.05, 1.46, mat.print(poster(a, b, id, s1, s2), { roughness: 0.4 }), scene, x, 1.95, ROOM.z0 + 0.03));
    { const L = []; for (let x = -15.2; x <= 15.3; x += 0.6) L.push([x, 3.72, ROOM.z0 + 0.1], [x, 3.72, ROOM.z1 - 0.1]); for (let z = -12.6; z <= 8.6; z += 0.6) L.push([-ROOM.x + 0.1, 3.72, z], [ROOM.x - 0.1, 3.72, z]); const bb = Stage.bulbs(scene, L, 0.05); ticks.push((t) => bb.tick(t)); }

    /* 自動販売機・ベンチ・植木 */
    {
      const b = Stage.bin(), can = paint(256, 380, (x, w, h) => { x.fillStyle = '#f3efe2'; x.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { const px = 28 + (i % 6) * 40, py = 34 + Math.floor(i / 6) * 96; x.fillStyle = [INK.red, '#2f7f86', INK.gold, '#3f8a5c', '#27476b', '#7a5a92'][(i * 5) % 6]; x.fillRect(px - 13, py, 26, 58); x.fillStyle = '#f7f1df'; x.fillRect(px - 13, py + 20, 26, 12); x.fillStyle = '#2b1a10'; x.fillRect(px - 13, py + 66, 26, 9); } x.fillStyle = INK.brown; x.fillRect(0, 316, w, 64); Stage.letters(x, 'つめた〜い', w / 2, 350, 34, INK.cream, null, '#27476b'); });
      [[13.05, 0x27476b], [14.55, 0xb83018]].forEach(([x, c]) => { b.add(slab(1.15, 2.1, 0.9, 0.06, 0.03), lin(c), x, 1.08, -12.35); lit(scene, can, 0.95, 1.4, x, 1.3, -11.88, 0.75); b.add(box(0.8, 0.22, 0.06), DK, x, 0.32, -11.9); });
      for (const s of [-1, 1]) { b.add(slab(1.9, 0.12, 0.55, 0.05, 0.03), TL, s * 10.4, 0.46, 7.9); b.add(slab(1.9, 0.5, 0.1, 0.05, 0.03), TL, s * 10.4, 0.82, 8.2, -0.12); for (const q of [-1, 1]) b.add(box(0.08, 0.42, 0.5), DK, s * 10.4 + q * 0.75, 0.21, 7.9); b.add(cyl(0.26, 0.46, 20, 0.19), RD, s * 2.9, 0.23, 8.5); for (let i = 0; i < 13; i++) { const a = i * 2.4; b.add(ball(0.12, 8, 6), i % 2 ? lin(0x2f6e4c) : lin(0x3f8a5c), s * 2.9 + Math.cos(a) * 0.17, 0.62 + i * 0.055, 8.5 + Math.sin(a) * 0.17, 0.5, a, 0.4, [0.5, 2.1, 0.9]); } }
      b.mesh(plasM, scene);
    }
    GPRoom.show(scene, ticks, 10.0, -1.7);
    let jpT = 0; ticks.push((t) => { if (t > jpT) { jpT = t + 0.5; jp.set($('#pjpAmt').textContent.replace(/\D/g, '')); } });
    const people = [[0x22304e, 0xc4391f], [0x3a2f4e, 0xe0a93a], [0x22304e, 0x2f7f86], [0x4a3428, 0x3f8a5c], [0x2f4a5a, 0xe8872e], [0x3a3f4e, 0x7a5a92]].slice(0, Stage.small ? 3 : 6).map(([body, color]) => ({ body, color }));
    return finish({ scene, camera, K, MODEL: { ...K.MODEL, down: Under3D.down(K, ticks), deguchi: Matsuri.deguchi(K) }, ticks, people });
  }
  // 1階のほかのフロア
  function buildUnder() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, def.w / def.h, 0.05, 60), ticks = [], K = kit(ticks, seeded(41)); camera.rotation.order = 'YXZ';
    return finish({ scene, camera, K, ticks, ...(A.id === 'ennichi' ? Matsuri : A.id === 'circuit' ? GPRoom : A.id === 'okai' ? PartyRoom : RetroRooms.area[A.id] ? RetroRooms : Floors3D.areas[A.id] ? Floors3D : Under3D).build(A, scene, K, ticks) });
  }

  // 台・床・お客を置いて、カメラを動かす。どのフロアも同じ
  function finish({ scene, camera, K, MODEL, ticks, people, exposure = 1.1, rides = {} }) {
    const DOOR = { ...Floors3D.doors(K, ticks), ...GPRoom.doors(K, ticks) };
    const hits = A.spots.map((s) => {
      const g = new THREE.Group(), b = Stage.bin(), m = Stage.bin(); g.position.set(s.x, 0, s.z); g.rotation.y = s.ry; scene.add(g);
      m.add(Stage.box(0.01, 0.01, 0.01), K.ST); b.add(Stage.box(0.01, 0.01, 0.01), K.ST); (DOOR[s.id] || MODEL[s.id] || MODEL[s.like])(g, b, m); b.mesh(K.plasM, g); m.mesh(K.metM, g);
      const h = new THREE.Mesh(Stage.box(s.w, s.h, s.d), new THREE.MeshBasicMaterial()); h.visible = false; h.position.y = s.h / 2; h.userData.id = s.id; g.add(h); return h;
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(A.x1 - A.x0, A.z1 - A.z0), new THREE.MeshBasicMaterial()); ground.rotation.x = -Math.PI / 2; ground.position.set((A.x0 + A.x1) / 2, 0, (A.z0 + A.z1) / 2); ground.visible = false; ground.userData.floor = true; scene.add(ground);
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 36), new THREE.MeshBasicMaterial({ color: lin(0xffd46a), transparent: true, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = 0.02; scene.add(mark);

    /* お客のペンギン：台から台へ歩いて、しばらく遊ぶ */
    const PLAY = A.play, guests = people.map((o, k) => {
      const i = o.i === undefined ? k : o.i, p = Figures.penguin(o), s = PLAY[(k * (PLAY.length > 6 ? 5 : 1) + 1) % PLAY.length], [x, z] = front(s, 0.75, k % 2 ? 0.75 : -0.75); if (o.wear) Ura.dress(p, o.wear);
      p.root.scale.setScalar(0.4 + k * 0.02); scene.add(p.root); const h = new THREE.Mesh(Stage.box(1.9, 2.7, 1.9), new THREE.MeshBasicMaterial()); h.visible = false; h.position.y = 1.35; h.userData.guest = k; p.root.add(h); hits.push(h); return { p, i, x, z, yaw: s.ry + Math.PI, path: [], wait: 4 + k * 5, s, side: k % 2 ? 0.75 : -0.75, look: 'watch', ph: k };
    });
    function guestTick(n, t, dt) {
      if (talk && talk.n === n || chase === n) {                // 話しているとき・話しかけに来るのを待っているとき：こちらを向く
        const a = Math.atan2(me.x - n.x, me.z - n.z); n.yaw += Math.atan2(Math.sin(a - n.yaw), Math.cos(a - n.yaw)) * Math.min(1, dt * 7); n.p.root.rotation.z = talk ? Math.sin(t * 2.6) * 0.03 : 0; n.p.pose(talk && talk.mood && t < talk.until ? talk.mood : 'idle', t, dt); if (talk && !talk.until) talk.until = t + 1.5; if (talk) n.p.head.rotation.x += (-0.12 - n.p.head.rotation.x) * Math.min(1, dt * 14);
        n.p.root.position.set(n.x, 0, n.z); n.p.root.rotation.y = n.yaw; return;
      }
      if (n.path.length) {
        const [gx, gz] = n.path[0], dx = gx - n.x, dz = gz - n.z, L = Math.hypot(dx, dz), v = 0.85 * dt;
        const hold = Math.hypot(me.x - n.x, me.z - n.z) < 0.9 && dx * (me.x - n.x) + dz * (me.z - n.z) > 0;   // 自分が前にいるときは、待つ
        if (L <= v) { n.x = gx; n.z = gz; n.path.shift(); if (!n.path.length) { n.wait = 7 + Math.random() * 12; n.look = 'watch'; } } else if (!hold) { n.x += (dx / L) * v; n.z += (dz / L) * v; }
        const a = Math.atan2(dx, dz); n.yaw += Math.atan2(Math.sin(a - n.yaw), Math.cos(a - n.yaw)) * Math.min(1, dt * 6); n.p.root.rotation.z = hold ? 0 : Math.sin(t * 9 + n.ph) * 0.09; n.p.pose('idle', t, dt);
      } else {
        const a = n.s.ry + Math.PI; n.yaw += Math.atan2(Math.sin(a - n.yaw), Math.cos(a - n.yaw)) * Math.min(1, dt * 5); n.p.root.rotation.z = 0; n.wait -= dt; n.p.pose(n.wait < 2 ? n.look : 'watch', t + n.ph, dt);
        if (n.wait < 2 && n.look === 'watch') n.look = Math.random() < 0.5 ? 'win' : 'lose';
        if (n.wait <= 0) { n.s = PLAY[Math.floor(Math.random() * PLAY.length)]; n.path = route([n.x, n.z], front(n.s, 0.75, n.side)); }
      }
      n.p.root.position.set(n.x, 0, n.z); n.p.root.rotation.y = n.yaw;
    }

    V = A.V = { hits, ground, guests, rides };
    let bob = 0;
    return {
      scene, camera, exposure, shade: 2,
      update(dt, t) {
        move(dt);
        for (const f of ticks) f(t, dt);
        for (const n of guests) guestTick(n, t, dt);
        const g = me.path.length ? me.path[me.path.length - 1] : null; mark.visible = !!g; if (g) { mark.position.set(g[0], 0.02, g[1]); mark.scale.setScalar(1 + Math.sin(t * 6) * 0.12); }
        bob += ((me.moving && !Stage.calm ? 1 : 0) - bob) * Math.min(1, dt * 8);
        let x = me.x, z = me.z, y = EYE + Math.sin(me.step * TAU) * 0.022 * bob, yaw = me.yaw, pitch = me.pitch;
        if (zoom || back > 0) {                               // 台へ寄る・台から離れる
          const s = by[zoom ? zoom.id : back.id || me.last], k = zoom ? Stage.ease.inOut(Math.min(1, (zoom.t += dt / 0.75))) : Stage.ease.inOut(Math.max(0, (back -= dt / 0.6)));
          if (s) { const c = front(s, 0.22); x += (c[0] - x) * k; z += (c[1] - z) * k; y += (1.42 - y) * k; yaw += Math.atan2(Math.sin(s.ry - yaw), Math.cos(s.ry - yaw)) * k; pitch *= 1 - k; }
          if (zoom && zoom.t >= 1) { const s2 = by[zoom.id], id = s2.like || s2.id; me.via = s2.id; zoom = null; setTimeout(() => (s2.door ? onDoor(s2) : s2.ride ? onRide(s2) : onEnter(id, !!s2.vip, s2.mini)), 0); }
        }
        if (ride) { ride.t += dt; const [a, b, c, d, e] = ride.d.at(Math.min(1, ride.t / ride.d.sec), dt); camera.position.set(a, b, c); camera.rotation.set(e + ride.ly, d + ride.lx, 0); mark.visible = false; if (ride.t >= ride.d.sec && ride.end) { const f = ride.end; ride.end = null; setTimeout(f, 0); } return; }
        camera.position.set(x, y, z); camera.rotation.set(pitch, yaw, 0);
      },
    };
  }

  /* ───── 歩く。壁や台には、すべるように沿う ───── */
  function move(dt) {
    me.moving = false;
    if (zoom || ride) { me.vx = me.vz = 0; return; }
    if (talk) {                                                 // 話しているあいだは、相手を見る。歩き出したら、おわり
      if (key.f || key.s) { onLeave(); } else {
        const [x, y, z] = talk.eye(), dx = x - me.x, dz = z - me.z, a = Math.atan2(-dx, -dz), q = Math.min(1, dt * 6); me.vx = me.vz = 0; me.yaw += Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw)) * q; me.pitch += (Math.atan2(y - EYE, Math.hypot(dx, dz)) - 0.2 - me.pitch) * q; return;
      }
    }
    me.yaw += key.t * 2.0 * dt;
    let vx = 0, vz = 0, sp = 1;
    const go = key.f || key.s;
    if (go) { me.path = []; me.goal = null; chase = null; }
    if (!me.path.length) {                                      // キーとスティック：なめらかに歩き出し、なめらかに止まる
      const L = Math.hypot(key.f, key.s) || 1, s = Math.sin(me.yaw), c = Math.cos(me.yaw);
      const top = !go ? 0 : key.tilt ? 4.6 * Math.pow(key.tilt, 1.35) : key.run ? 5 : 3.1;      // スティックは、倒した分だけ速い
      const q = 1 - Math.exp(-dt * (go ? 11 : 15));
      me.vx += (((-s * key.f + c * key.s) / L) * top - me.vx) * q; me.vz += (((-c * key.f - s * key.s) / L) * top - me.vz) * q;
      if (!go && Math.hypot(me.vx, me.vz) < 0.06) { me.vx = me.vz = 0; return; }
      vx = me.vx; vz = me.vz;
    } else {
      me.vx = me.vz = 0;
      const [gx, gz] = me.path[0], dx = gx - me.x, dz = gz - me.z, L = Math.hypot(dx, dz); sp = 3.6;
      if (L <= sp * dt + 0.02) { me.x = gx; me.z = gz; me.path.shift(); if (!me.path.length && me.goal) { const id = me.goal; me.goal = null; enter(id); } else if (!me.path.length && chase) { const n = chase; chase = null; onTalk(n); } return; }
      vx = dx / L; vz = dz / L;
      if (!me.look) {                                         // 歩くあいだに見回したら、向きはまかせる
        const a = Math.atan2(-dx, -dz); me.yaw += Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw)) * Math.min(1, dt * 5);
        me.pitch += (-0.05 - me.pitch) * Math.min(1, dt * 3);
      }
    }
    const nx = me.x + vx * sp * dt, nz = me.z + vz * sp * dt, r = me.path.length ? R - 0.06 : R;
    if (free(nx, me.z, r)) { me.x = nx; me.moving = true; } else me.vx = 0; if (free(me.x, nz, r)) { me.z = nz; me.moving = true; } else me.vz = 0;
    if (me.moving) { const o = me.step; me.step += Math.hypot(vx, vz) * sp * dt * 0.72; if (Math.floor(o * 2) !== Math.floor(me.step * 2)) Sfx.step(); }
  }
  function enter(id) { if (!zoom && !ride && by[id] && by[id].area === A.id) { if (talk) onLeave(); chase = null; me.path = []; me.goal = null; back = 0; zoom = { id, t: Stage.calm ? 1 : 0 }; } }
  // 目の前の台（近くて、だいたい前を向いているもの）
  function facing() {
    if (zoom || ride) return null;
    let best = null, bs = 0;
    for (const s of A.spots) {
      const turn = Math.abs(Math.sin(s.ry)) > 0.5, hw = (turn ? s.d : s.w) / 2, hd = (turn ? s.w : s.d) / 2;
      const px = Math.max(s.x - hw, Math.min(s.x + hw, me.x)) - me.x, pz = Math.max(s.z - hd, Math.min(s.z + hd, me.z)) - me.z, L = Math.hypot(px, pz) || 0.01;
      const dot = (-Math.sin(me.yaw) * px - Math.cos(me.yaw) * pz) / L, k = L < 2.1 && dot > 0.45 ? dot / (0.6 + L) : 0;
      if (k > bs) { bs = k; best = s; }
    }
    return best;
  }

  /* ───── ペンギンと話す ───── */
  // 目の前にいるお客（近くて、だいたい前を向いているもの）
  function guestNear() {
    if (zoom || ride || !V) return null; let best = null, bs = 0;
    for (const n of V.guests) { const dx = n.x - me.x, dz = n.z - me.z, L = Math.hypot(dx, dz) || 0.01, dot = (-Math.sin(me.yaw) * dx - Math.cos(me.yaw) * dz) / L, k = L < 2.4 && dot > 0.72 ? dot / (0.4 + L) : 0; if (k > bs) { bs = k; best = n; } }
    return best;
  }
  // n のところまで歩いて、話しかける。もう近くなら、その場で
  function meet(n) {
    if (zoom) return; me.look = false; me.goal = null; const dx = me.x - n.x, dz = me.z - n.z, L = Math.hypot(dx, dz) || 0.01;
    if (L < 2.4) { me.path = []; chase = null; onTalk(n); return; }
    me.path = route([me.x, me.z], [n.x + (dx / L) * 1.35, n.z + (dz / L) * 1.35]); chase = n; if (!me.path.length) { chase = null; onTalk(n); }
  }
  // 話しはじめる。n: お客 / id: 台にいるペンギン
  function talkTo(n, id) {
    me.path = []; me.goal = null; chase = null; const s = by[id];
    talk = n ? { n, eye: () => [n.x, 0.95, n.z] } : { eye: () => s.face || [s.x, 1.2, s.z] };
  }

  // 画面の形に合わせた、上下の画角。横長すぎても縦長すぎても、左右の見え方がなるべく変わらないように
  const deg = (v) => (Math.atan(v) * 360) / Math.PI;
  const fov = (a) => (a >= 1 ? Math.min(64, deg(1.111 / a)) : Math.max(74, Math.min(88, deg(0.603 / a))));

  const to = (id) => { A = AREAS[id]; stage = A.stage; def = A.def; V = A.V || null; };

  return {
    get SPOTS() { return A.spots; }, get area() { return A; }, areas: AREAS, me, key, facing, enter, guestNear, meet, talkTo,
    mood(m) { if (talk) { talk.mood = m; talk.until = 0; } },
    endTalk() { if (!talk) return; if (talk.n) talk.n.wait = Math.max(talk.n.wait, 3); talk = null; },
    init(o) {
      for (const a of Object.values(AREAS)) { a.def = { host: '#hallBox', w: o.w, h: o.h, build: a.id === 'hall' ? build : buildUnder }; a.stage = Stage.define(a.def); }
      onEnter = o.enter; onTalk = o.talk; onLeave = o.leave; onDoor = o.door; onRide = o.ride; to('hall');
    },
    shape(w, h) { for (const a of Object.values(AREAS)) { a.def.w = w; a.def.h = h; if (a.stage.view) { const c = a.stage.view.camera; c.aspect = w / h; c.fov = fov(w / h); c.updateProjectionMatrix(); } } },
    show() { zoom = null; chase = null; return stage.show(); },
    // 扉の前で止められた：その場に戻る
    stay(id, soft) { me.last = id; back = soft && !Stage.calm ? 1 : 0; },
    // 乗りもの（観覧車・お風呂・大水槽・井戸）。end: 時間が来たときに呼ぶ
    startRide(id, end) { const d = V.rides[id]; if (!d) return false; ride = { id, t: 0, d, lx: 0, ly: 0, end }; d.start(); return d; },
    endRide() { if (!ride) return; const s = by[ride.id]; ride.d.stop(); ride = null; [me.x, me.z] = front(s); me.yaw = s.ry; me.pitch = -0.05; },
    get riding() { return !!ride; },
    get ready() { return !stage.ok || stage.ready; },
    // ほかのフロアへ。at: 出てくる扉
    travel(id, at) { stage.hide(); to(id); const s = by[at]; [me.x, me.z] = front(s, 0.9); me.yaw = s.ry + Math.PI; me.pitch = -0.05; me.path = []; me.goal = null; me.vx = me.vz = back = 0; const { w, h } = def, ok = this.show(); this.shape(w, h); return ok; },
    hide() { if (ride) this.endRide(); key.f = key.s = key.t = key.tilt = me.vx = me.vz = 0; key.run = false; me.path = []; me.goal = null; stage.hide(); },
    get ok() { return !!stage && stage.ok; },
    // 台から戻る：その台の前に立って、台を見ている
    from(id) { const v = by[me.via], s = v && (v.like === id || v.id === id) ? v : by[id] || Object.values(by).find((q) => q.like === id); me.via = null; if (!s) return; if (s.area !== A.id) { stage.hide(); to(s.area); } [me.x, me.z] = front(s); me.yaw = s.ry; me.pitch = -0.05; me.last = s.id; back = Stage.calm ? 0 : 1; },
    goTo(id) { const s = A.spots.find((q) => q.id === id || q.like === id) || by[id]; if (!s || zoom || ride) return; if (s.area !== A.id) { onEnter(id, false); return; } id = s.id; chase = null; const n = facing(); if (n && n.id === id) { enter(id); return; } me.look = false; me.path = route([me.x, me.z], front(s)); me.goal = id; if (!me.path.length) enter(id); },
    tap(e) {
      const h = stage.hit(e, [...V.hits, V.ground]);
      if (ride) return true;
      if (!h || zoom) return !!zoom;
      if (h.object.userData.guest !== undefined) { this.meet(V.guests[h.object.userData.guest]); return true; }
      chase = null;
      if (h.object.userData.id) this.goTo(h.object.userData.id);
      else { me.look = false; me.goal = null; me.path = route([me.x, me.z], [h.point.x, h.point.z]); }
      return true;
    },
    turn(dx, dy) { if (ride) { ride.lx = Math.max(-2.4, Math.min(2.4, ride.lx + dx)); ride.ly = Math.max(-0.7, Math.min(0.7, ride.ly + dy)); return; } if (zoom) return; me.look = true; me.yaw += dx; me.pitch = Math.max(-0.9, Math.min(0.7, me.pitch + dy)); },
    get guests() { return V ? V.guests : []; },
    route, front, free,
  };
})();
