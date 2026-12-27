'use strict';

/*
 * レトロゲームの台の、共通のところ。
 *   ドット絵（spr）、点の数字（txt）、ブラウン管の画面（crt）、機械の外側（front: 遊ぶとき / body: フロアに置くとき）、指とキーの操作、見本の自動プレイ。
 *   ゲームは Retro.game({ id, name, …, make(), step(R, I, snd), draw(x, R, t), bot(R, I) }) で登録する（rgame1.js〜rgame3.js）。
 *   画面は 240×256 の点。上の16点は、点数の行。計算は、いつも 1/60 秒ずつ。
 *   I: { dx, dy: なぞった量（点） / x, y: 押している向き（−1〜1） / a: 押した瞬間 / hold: 押している / dir: はじいた向き 'l' 'r' 'u' 'd' }
 *   R.pt: 点 / R.life: 残り / R.over: 終わりのことば（入れると終わる） / R.good: うれしい終わり方
 */
const Retro = (() => {
  const { lin, paint, TAU } = Stage, PI = Math.PI, W = 240, H = 256, S = 2, GAMES = {}, now = () => performance.now();
  const C = { k: '#120f18', w: '#f6f1e0', r: '#d9402a', R: '#8e2320', o: '#ef8b2c', y: '#f7cf4b', g: '#53b35c', G: '#1f6a4c', b: '#3f82d2', B: '#213f80', c: '#86d9e4', p: '#ee94ae', P: '#7d4a86', n: '#9a6238', N: '#593520', s: '#bdbcb4', S: '#6d7078', d: '#33343f', e: '#e8b98a' };

  /* ───── ドット絵と、点の字 ───── */
  function spr(rows, pal = {}) {
    if (typeof rows === 'string') rows = rows.trim().split(/\s+/);
    const w = Math.max(...rows.map((r) => r.length)), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = rows.length;
    rows.forEach((r, j) => [...r].forEach((k, i) => { const q = pal[k] || C[k]; if (q && k !== '.') { x.fillStyle = q; x.fillRect(i, j, 1, 1); } })); return c;
  }
  // まん中を (px, py) に置く。o: { s: 大きさ, f: 左右を返す, v: 上下を返す, r: 回す, a: 濃さ, sx, sy }
  function put(x, s, px, py, o) {
    if (!o) { x.drawImage(s, Math.round(px - s.width / 2), Math.round(py - s.height / 2)); return; }
    x.save(); x.translate(Math.round(px * S) / S, Math.round(py * S) / S); if (o.r) x.rotate(o.r); x.scale((o.f ? -1 : 1) * (o.s || 1) * (o.sx || 1), (o.v ? -1 : 1) * (o.s || 1) * (o.sy || 1)); if (o.a !== undefined) x.globalAlpha = o.a; x.drawImage(s, -s.width / 2, -s.height / 2); x.restore();
  }
  // 白く光らせた絵（当たったとき）
  const lit = new Map(), flash = (s, c = '#fff') => { const k = lit.get(s) || lit.set(s, {}).get(s); if (!k[c]) { const q = document.createElement('canvas'), x = q.getContext('2d', { willReadFrequently: true }); q.width = s.width; q.height = s.height; x.drawImage(s, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = c; x.fillRect(0, 0, 99, 99); k[c] = q; } return k[c]; };
  const F5 = {}; { const K = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-!.:×+/%?=>', V = '3E5149453E00427F400042615149462141454B311814127F1027454545393C4A49493001710905033649494936064949291E7E1111117E7F494949363E414141227F4141221C7F494949417F090909013E4149497A7F0808087F00417F41002040413F017F081422417F404040407F020C027F7F0408107F3E4141413E7F090909063E4151215E7F0919294646494949310101 7F01013F4040403F1F2040201F3F4038403F63140814630708700807615149454308080808080000 5F0000006060000000363600002214081422 08083E08082010080402231308646202015109061414141414 4122140800'.replace(/ /g, ''); [...K].forEach((c, i) => { F5[c] = [0, 1, 2, 3, 4].map((j) => parseInt(V.substr(i * 10 + j * 2, 2), 16)); }); }
  // 点の数字・英字。al: 0 左 / 0.5 まん中 / 1 右
  const GL = new Map(), glyph = (h, f, c) => { const k = h + c; let q = GL.get(k); if (!q) { q = document.createElement('canvas'); q.width = 5; q.height = 7; const x = q.getContext('2d', { willReadFrequently: true }); x.fillStyle = c; for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) if ((f[i] >> j) & 1) x.fillRect(i, j, 1, 1); GL.set(k, q); } return q; };
  function txt(x, s, px, py, c = C.w, k = 1, al = 0) { s = String(s); px = Math.round(px - s.length * 6 * k * al + (al ? k * al : 0)); x.imageSmoothingEnabled = false; for (const h of s) { const f = F5[h]; if (f) x.drawImage(glyph(h, f, c), px, py, 5 * k, 7 * k); px += 6 * k; } }
  // 日本語。まん中そろえ。ふちつき
  function jp(x, s, px, py, size, c = C.w, edge = C.k, al = 'center') { x.font = `900 ${size}px ${Type.pop || Stage.FONT}`; x.textAlign = al; x.textBaseline = 'middle'; if (edge) { x.lineJoin = 'round'; x.strokeStyle = edge; x.lineWidth = Math.max(2, size * 0.2); x.strokeText(s, px, py); } x.fillStyle = c; x.fillText(s, px, py); }
  const box = (x, px, py, w, h, c) => { x.fillStyle = c; x.fillRect(Math.round(px), Math.round(py), Math.round(w), Math.round(h)); };
  const rng = (n) => { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // みんなに出てくるペンギン（正面・横・歩き）
  const PEN = {
    front: spr('....kkkkkk.... ...kkkkkkkk... ..kkkkkkkkkk.. ..kkwwkkwwkk.. ..kwwwwwwwwk.. ..kwkwwwwkwk.. ..kwwwoowwwk.. ..kkwwoowwkk.. .krrrrrrrrrrk. kkkrrwwwwrrkkk kkkwwwwwwwwkkk kk.wwwwwwww.kk .k.kwwwwwwk.k. ...kwwwwwwk... ...kkwwwwkk... ...ooo..ooo...'.split(' ')),
    side: spr('....kkkkk..... ...kkkkkkk.... ..kkkkkkkkk... ..kkkkkwwwk... ..kkkkwwkww... ..kkkkwwwwooo. ..kkkkkwwwoo.. ..krrrrrrrr... .kkkrrrwwww... .kkkkkwwwwww.. .kkkkkwwwwww.. ..kkkkwwwwww.. ..kkkkwwwwww.. ...kkkkwwww... ....kkkkww.... ....ooo.ooo...'.split(' ')),
    side2: spr('....kkkkk..... ...kkkkkkk.... ..kkkkkkkkk... ..kkkkkwwwk... ..kkkkwwkww... ..kkkkwwwwooo. ..kkkkkwwwoo.. ..krrrrrrrr... .kkkrrrwwww... kkkkkkwwwwww.. kkkkkkwwwwww.. .kkkkkwwwwww.. ..kkkkwwwwww.. ...kkkkwwww... ...ookkkwwoo.. ...oo.....oo..'.split(' ')),
    back: spr('....kkkkkk.... ...kkkkkkkk... ..kkkkkkkkkk.. ..kkkkkkkkkk.. ..kkkkkkkkkk.. ..kkkkkkkkkk.. ..kkkkkkkkkk.. ..kkkkkkkkkk.. .krrrrrrrrrrk. kkkkkkkkrrkkkk kkkkkkkkrrkkkk kk.kkkkkkkk.kk .k.kkkkkkkk.k. ...kkkkkkkk... ...kkkkkkkk... ...ooo..ooo...'.split(' ')),
    win: spr('k...kkkkkk...k kk.kkkkkkkk.kk kkkkkkkkkkkkkk .kkkwwkkwwkkk. ..kwwwwwwwwk.. ..kkkwwwwkkk.. ..kwwwoowwwk.. ..kkwooookkk.. ..rrrrrrrrrr.. ..krrwwwwrrk.. ..kwwwwwwwwk.. ..kwwwwwwwwk.. ...kwwwwwwk... ...kwwwwwwk... ...kkwwwwkk... ...ooo..ooo...'.split(' ')),
  };
  const FISH = spr('.......kkkk..... k....kkbbbbkk... bk..kbbccbbbbk.. bbkkbbbbbbbbkbk. bbbbbbccbbbbbbbk .bbbbbbbbbbwwwwk bbbbwwwwwwwwwkk. bbkkkwwwwwwkk... kk...kkkkkk.....'.split(' '));

  /* ───── 音 ───── */
  const snd = (n, v = 0) => {
    const c = Sfx.chip; switch (n) {
      case 'hit': c('square', 420 + v * 46, 420 + v * 46, 0.06, 0.045); break; case 'wall': c('square', 260, 260, 0.04, 0.03); break;
      case 'shot': c('square', 1500, 320, 0.13, 0.03); break; case 'boom': c('noise', 1300, 180, 0.32, 0.1); c('square', 180, 50, 0.25, 0.05); break;
      case 'pop': c('noise', 2600, 700, 0.12, 0.06); c('square', 700, 160, 0.12, 0.04); break; case 'eat': c('square', v ? 620 : 480, v ? 480 : 620, 0.05, 0.03); break;
      case 'item': [523, 659, 784, 1047].forEach((f, i) => c('square', f, f, 0.07, 0.045, i * 0.055)); break; case 'up': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => c('square', f, f, 0.1, 0.05, i * 0.08)); break;
      case 'die': [523, 494, 440, 392, 330, 262, 196].forEach((f, i) => c('square', f, f * 0.94, 0.1, 0.055, i * 0.085)); Haptics.buzz([50, 30, 80]); break;
      case 'start': [523, 0, 659, 784, 0, 1047].forEach((f, i) => f && c('square', f, f, 0.11, 0.05, i * 0.1)); break; case 'bass': c('triangle', v, v, 0.1, 0.12); break; case 'step': c('square', 330 + v * 20, 330 + v * 20, 0.03, 0.025); break;
      case 'jump': c('square', 330, 880, 0.13, 0.04); break; case 'warn': c('square', 880, 880, 0.08, 0.05); c('square', 660, 660, 0.08, 0.05, 0.1); break; case 'gas': c('noise', 420, 300, 0.09, 0.05); break; case 'tick': c('square', 1900, 1900, 0.018, 0.03); break; case 'turn': c('square', 880, 1100, 0.03, 0.025); break;
      case 'lock': c('square', 200, 130, 0.07, 0.05); break; case 'screech': c('noise', 2400, 1900, 0.2, 0.07); break; case 'lcd': c('square', v || 1200, v || 1200, 0.03, 0.04); break; case 'low': c('square', 220, 90, 0.4, 0.06); break;
      default: }
  };
  const mute = () => {};

  /* ───── ブラウン管。丸み・走査線・光の三つぶ・にじみ ───── */
  function crt(tex, o = {}) {
    const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }), un = { crtT: { value: 0 } };
    m.onBeforeCompile = (s) => {
      s.uniforms.crtT = un.crtT; s.fragmentShader = 'uniform float crtT;\n' + s.fragmentShader.replace('#include <map_fragment>', `
        vec2 q = vUv * 2.0 - 1.0; q *= 1.0 + ${(o.curve ?? 0.035).toFixed(3)} * q.yx * q.yx; vec2 p = q * 0.5 + 0.5;
        vec2 e = smoothstep(vec2(-0.004), vec2(0.004), p) * smoothstep(vec2(-0.004), vec2(0.004), 1.0 - p);
        vec2 f = vec2(${o.vec ? '0.0004' : '0.0011'}, 0.0); vec3 c = vec3(texture2D(map, p - f).r, texture2D(map, p).g, texture2D(map, p + f).b);
        vec3 b = texture2D(map, p, 3.0).rgb * 0.55 + texture2D(map, p, 5.0).rgb * 0.45;
        float L = p.y * ${H}.0, w = fwidth(L), k = 1.0 - smoothstep(0.35, 0.8, w); c *= mix(1.0, ${o.vec ? '1.0' : '0.80 + 0.40 * pow(abs(sin(L * 3.14159)), 1.4)'}, k);
        float X = p.x * ${W}.0 * 1.5, kx = 1.0 - smoothstep(0.2, 0.5, fwidth(X)); vec3 t = 0.86 + 0.24 * cos((X + vec3(0.0, 0.333, 0.667)) * 6.28318); c *= mix(vec3(1.0), t, kx * ${o.vec ? '0.0' : '0.8'});
        c = c * ${(o.gain || 1.16).toFixed(2)} + b * ${(o.glow || 0.3).toFixed(2)} + vec3(0.0025, 0.003, 0.004);
        c *= 1.0 + 0.025 * sin(p.y * 3.0 - crtT * 2.4); float v = 1.0 - 0.30 * dot(q * q, q * q) * 0.6; diffuseColor.rgb *= c * v * e.x * e.y;`);
    };
    m.customProgramCacheKey = () => `crt-${o.vec ? 1 : 0}-${o.curve}-${o.gain}-${o.glow}`; m.tick = (t) => { un.crtT.value = t; }; return m;
  }
  function tube(w, h, m, bulge = 0.06) { const g = new THREE.PlaneGeometry(w, h, 24, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / w * 2, b = p.getY(i) / h * 2; p.setZ(i, -bulge * (a * a + b * b) * 0.5); } g.computeVertexNormals(); return new THREE.Mesh(g, m); }

  /* ───── 画面1枚ぶんの、進行と絵 ───── */
  const fresh = () => ({ dx: 0, dy: 0, x: 0, y: 0, a: false, hold: false, dir: '' });
  const sheet = (w, h) => { const buf = new Uint8Array(w * h * 4), tex = new THREE.DataTexture(buf, w, h, THREE.RGBAFormat); tex.encoding = THREE.sRGBEncoding; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; return { buf, tex }; };
  function unit(g) {
    const c = document.createElement('canvas'), big = c.getContext('2d', { willReadFrequently: true }), { buf, tex } = sheet(W * S, H * S); let x = big; c.width = W * S; c.height = H * S;
    const u = { g, tex, cv: c, R: null, I: fresh(), acc: 0, t: 0, demo: true, mult: 0, face: 0, hi: 0, note: null };
    let sm = null; u.half = () => { if (!sm) { const q = document.createElement('canvas'); q.width = W; q.height = H; sm = { x: q.getContext('2d', { willReadFrequently: true }), ...sheet(W, H) }; } return sm; };      // 部屋で遠くから見る、小さい絵
    u.reset = (demo) => { u.demo = demo; u.R = g.make(demo); u.R.f = 0; Object.assign(u.I, fresh()); u.acc = 0; };
    // dt 秒すすめる。見本のときは、店の機械が自分で遊ぶ
    u.run = (dt, s = mute) => { u.acc = Math.min(0.2, u.acc + dt); while (u.acc >= 1 / 60 - 1e-6 && !u.R.over) { u.acc -= 1 / 60; if (u.demo) { Object.assign(u.I, fresh()); g.bot(u.R, u.I); } g.step(u.R, u.I, s); u.R.f++; Object.assign(u.I, { dx: 0, dy: 0, a: false, dir: '' }); } };
    u.tables = () => { x.fillStyle = 'rgba(8,8,16,.86)'; x.fillRect(0, 16, W, H); txt(x, 'BEST 5', 120, 40, C.y, 2, 0.5); Ranking.top(g.id, 5).forEach((e, i) => { const y = 82 + i * 26; txt(x, String(i + 1), 34, y, [C.y, C.s, C.n, C.w, C.w][i], 2); jp(x, e.n, 62, y + 8, 15, e.mine ? C.y : C.w, null, 'left'); txt(x, e.v, 214, y, e.mine ? C.y : C.w, 2, 1); }); };
    u.draw = () => {
      const z = u.mini ? 1 : S; x = u.mini ? u.half().x : big; x.setTransform(z, 0, 0, z, 0, 0); x.imageSmoothingEnabled = false; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      x.save(); g.draw(x, u.R, u.t); x.restore(); x.globalAlpha = 1;
      if (u.face === 1) { x.fillStyle = 'rgba(6,6,14,.58)'; x.fillRect(0, 16, W, H); const n = [...g.name], z = Math.min(46, 216 / n.length), y = 92 + Math.sin(u.t * 2) * 2; jp(x, g.name, 120, y, z, g.ink || C.y, g.edge || C.R); if (Math.floor(u.t * 1.7) % 2) txt(x, 'PUSH START', 120, 156, C.w, 1.5, 0.5); txt(x, g.year, 120, 226, C.s, 1, 0.5); }
      else if (u.face === 2) u.tables();
      if (!g.nohead || u.face) { x.fillStyle = '#000'; x.fillRect(0, 0, W, 16); txt(x, String(u.R.pt).padStart(5, '0'), 6, 5, C.w); if (u.demo) { if (Math.floor(u.t * 2) % 2) txt(x, 'DEMO', 120, 5, C.r, 1, 0.5); } else txt(x, '×' + Arcade.x100(u.mult), 120, 5, u.mult >= 1 ? C.y : C.s, 1, 0.5); txt(x, 'HI ' + u.hi, 234, 5, C.r, 1, 1); }
      if (u.note) u.note(x); if (u.mini) { const m = u.half(); send(x, m.buf, m.tex, W, H); } else send(x, buf, tex, W * S, H * S);
    };
    u.reset(true); return u;
  }
  const UN = {}, of = (id) => UN[id] || (UN[id] = (() => { const u = unit(GAMES[id]); u.hi = GAMES[id].house[0]; return u; })());
  // 待っている間：見本 → 題字 → 記録
  // 絵を GPU へ送る。canvas のまま渡すと、送るたびに引っかかる端末があるので、点のならびにしてから渡す
  function send(x, buf, tex, w, h) { const px = x.getImageData(0, 0, w, h).data, L = w * 4; for (let j = 0; j < h; j++) buf.set(px.subarray(j * L, j * L + L), (h - 1 - j) * L); tex.needsUpdate = true; }
  function idle(u, dt, fps = 60, mini = false) { u.mini = mini; u.t += dt; u.wait = (u.wait || 0) - dt; if (u.R.over) { u.dead = (u.dead || 0) + dt; if (u.dead > 1.6) { u.dead = 0; u.reset(true); } } else u.run(dt); u.cy = ((u.cy || 0) + dt) % 21; u.face = u.cy < 4.5 ? 1 : u.cy > 17 ? 2 : 0; if (u.wait <= 0) { u.wait = 1 / fps; u.draw(); } }

  /* ───── 機械の外側。遊ぶときに見える、画面のまわり ───── */
  const rbox = (w, h, r) => { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; };
  function ring(ow, oh, iw, ih, r, d, bev) { const s = rbox(ow, oh, r), h = rbox(iw, ih, 0.12); s.holes.push(new THREE.Path(h.getPoints(6).reverse())); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 6 }); }
  // 画面のまわりの、刷り物
  function print(w, h, k, draw) { return paint(Math.round(w * k), Math.round(h * k), (x, a, b) => { x.scale(k, k); draw(x, w, h, Craft.seeded(7)); }); }
  const BACK = {
    // うしろの店の中。ぼかして、灯りの丸だけが見える
    cafe: ['#3a2114', [['#f2a23c', 26, 0.55], ['#ffe2a8', 14, 0.5], ['#b8562a', 30, 0.4]]], game: ['#1b1a2a', [['#f05a3a', 20, 0.5], ['#5fc4d8', 18, 0.45], ['#f7cf4b', 16, 0.5], ['#e88aa8', 14, 0.35]]], room: ['#6a5238', [['#fbe7b8', 40, 0.4], ['#d98a4a', 24, 0.3], ['#7fa0a0', 26, 0.25]]],
  };
  function front(u, kind) {
    const g = u.g, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.3, 60), th = { table: 'cafe', up: 'game', tv: 'room', lcd: 'room' }[kind], [bg, dots] = BACK[th], P = Stage.bin(), T = Stage.bin(), [c1, c2, c3] = g.art; scene.background = lin(bg); scene.environment = Stage.env('hall'); scene.add(new THREE.HemisphereLight(lin(0xfff0da), lin(0x4a3424), kind === 'tv' ? 0.95 : 0.6)); Stage.sun(scene, { pos: [-4, 7, 8], at: [0, 0, 0], r: 5, far: 24, k: kind === 'tv' ? 1.2 : 0.8, nb: 0.02 });
    const wall = Stage.plane(20, 10, new THREE.MeshBasicMaterial({ map: paint(1024, 512, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); const q = Craft.seeded(g.id.length * 7); for (const [c, r, a] of dots) for (let i = 0; i < 16; i++) { const px = q() * w, py = q() * h, z = r * (0.6 + q()), s = x.createRadialGradient(px, py, 0, px, py, z); s.addColorStop(0, c); s.addColorStop(0.7, c); s.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = a * (0.3 + q() * 0.6); x.fillStyle = s; x.fillRect(px - z, py - z, z * 2, z * 2); } }), fog: false }), scene, 0, 0, -5); wall.receiveShadow = false;
    const m = kind === 'lcd' ? Object.assign(new THREE.MeshBasicMaterial({ map: u.tex, toneMapped: false, fog: false, color: 0xe8e8e4 }), { tick() {} }) : crt(u.tex, g.crt), scr = tube(2.4, 2.56, m, kind === 'lcd' ? 0 : 0.06); scene.add(scr);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.66), Stage.mat.glass({ opacity: 0.012, roughness: 0.02, envMapIntensity: 0.5 })); glass.position.z = 0.1; scene.add(glass);
    // ふち：黒いつや消しの樹脂
    const rim = new THREE.Mesh(ring(2.78, 2.94, 2.37, 2.53, 0.16, 0.12, 0.03), new THREE.MeshStandardMaterial({ color: lin(kind === 'tv' ? 0x2a2624 : 0x17161a), roughness: 0.55, envMapIntensity: 0.5 })); rim.position.z = -0.02; rim.castShadow = rim.receiveShadow = true; scene.add(rim);
    const card = (w, h, x, y, z, draw, k = 220, o = {}) => { const p = Stage.plane(w, h, Stage.mat.print(print(w, h, k, draw), { roughness: 0.45, ...o }), scene, x, y, z); return p; };
    const knobs = [];
    if (kind === 'up') {
      const O = 5.2; const art = Stage.plane(O, 3.3, Stage.mat.print(print(O, 3.3, 200, (x, w, h, q) => { x.fillStyle = c1; x.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? c2 : c1; x.beginPath(); x.moveTo(w / 2, h * 1.2); x.lineTo((i / 9) * w * 1.8 - w * 0.4, -0.4); x.lineTo(((i + 0.55) / 9) * w * 1.8 - w * 0.4, -0.4); x.fill(); } x.strokeStyle = c3; x.lineWidth = 0.05; x.strokeRect(0.08, 0.08, w - 0.16, h - 0.16); if (g.side) for (const s of [-1, 1]) { x.save(); x.translate(w / 2 + s * 2.0, h * 0.5); x.scale(s * 0.036, 0.036); x.imageSmoothingEnabled = false; const p = g.side(s); x.drawImage(p, -p.width / 2, -p.height / 2); x.restore(); } }), { roughness: 0.3, envMapIntensity: 0.6 }), scene, 0, 0, -0.1);
      P.add(Stage.slab(0.3, 5.6, 1.4, 0.05, 0.03), lin(c3), -2.72, 0, 0.2).add(Stage.slab(0.3, 5.6, 1.4, 0.05, 0.03), lin(c3), 2.72, 0, 0.2);
      const mq = Stage.plane(5.1, 1.0, Stage.mat.lit(sign(g, 1020, 200), 0.95), scene, 0, 2.18, 0.3, -0.12); mq.receiveShadow = false; P.add(Stage.box(5.3, 0.1, 0.9), 0x1a181c, 0, 1.62, 0.12).add(Stage.box(5.3, 0.12, 0.9), 0x1a181c, 0, 2.76, 0.12);
      P.add(Stage.slab(5.3, 1.3, 0.16, 0.06, 0.04), lin(c1), 0, -2.2, 0.75, -1.12).add(Stage.box(5.3, 0.16, 0.2), 0x1a181c, 0, -2.42, 1.36);
      const st = new THREE.Group(), sb = Stage.bin(); sb.add(Stage.cyl(0.035, 0.42, 12), 0xb8b8b4, 0, 0.21, 0).add(Stage.ball(0.13, 20, 14), 0xd23a22, 0, 0.48, 0).mesh(Stage.mat.plastic(), st); st.position.set(-1.0, -2.06, 0.9); st.rotation.x = 0.45; scene.add(st); knobs.push(st); T.add(Stage.cyl(0.24, 0.03, 24), 0x8d8f92, -1.0, -2.08, 0.88, 0.45);
      [[0.8, C.y], [1.3, C.b]].forEach(([x, c]) => { P.add(Stage.cyl(0.15, 0.08, 22), 0x1a181c, x, -2.08, 0.88, 0.45); P.add(Stage.cyl(0.115, 0.12, 22), lin(c), x, -2.05, 0.9, 0.45); });
    } else if (kind === 'table') {      // テーブル筐体：木のふち、ガラスの天板、遊び方の札
      P.add(Stage.box(6.4, 5.4, 0.1), 0x0e0c0c, 0, 0, -0.16); const wd = Stage.bin(); for (const s of [-1, 1]) wd.add(Stage.slab(0.42, 5.2, 0.4, 0.08, 0.05), 0x7a4524, s * 2.9, 0, 0.02).add(Stage.slab(6.2, 0.42, 0.4, 0.08, 0.05), 0x7a4524, 0, s * 2.5, 0.02); wd.mesh(Craft.mat('wood', { axis: 'y' }), scene);
      for (const s of [-1, 1]) card(1.0, 2.7, s * 2.08, 0, -0.06, (x, w, h, q) => { x.fillStyle = c1; x.fillRect(0, 0, w, h); x.fillStyle = c2; for (let i = 0; i < 6; i++) x.fillRect(0, h * (0.62 + i * 0.066), w, 0.045 * (6 - i) * 0.4); x.strokeStyle = c3; x.lineWidth = 0.03; x.strokeRect(0.06, 0.06, w - 0.12, h - 0.12); x.save(); x.translate(w / 2, h * 0.34); [...g.name].slice(0, 6).forEach((c, i, l) => { x.font = `900 ${Math.min(0.42, 1.6 / l.length)}px ${Type.sign || Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c3; x.fillText(c, 0, (i - (l.length - 1) / 2) * Math.min(0.44, 1.7 / l.length)); }); x.restore(); if (g.side) { const p = g.side(s); x.imageSmoothingEnabled = false; const k = 0.62 / Math.max(p.width, p.height); x.drawImage(p, w / 2 - p.width * k / 2, h * 0.84 - p.height * k / 2, p.width * k, p.height * k); } }, 260);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.7), Stage.mat.glass({ opacity: 0.012, roughness: 0.02, envMapIntensity: 0.6 })); top.position.z = 0.16; scene.add(top);
      const cup = new THREE.Group(), gl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.9, 28, 1, true), Stage.mat.glass({ opacity: 0.3, side: THREE.DoubleSide })); gl.position.y = 0.5; const sd = Stage.bin(); sd.add(Stage.cyl(0.385, 0.66, 28, 0.3), 0x35b070, 0, 0.42, 0).mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.88 }), cup); const ic = Stage.bin(); ic.add(Stage.ball(0.26, 20, 14), 0xfaf0d6, 0, 0.84, 0).add(Stage.ball(0.09, 14, 10), 0xc9202a, 0.16, 1.04, 0.1).mesh(Craft.mat('snow'), cup); cup.add(gl); cup.rotation.x = PI / 2; cup.position.set(2.2, 1.95, 0.18); cup.scale.setScalar(0.72); scene.add(cup);
      T.add(Stage.cyl(0.3, 0.06, 26), 0xb9b4a8, -2.2, -2.0, 0.12, PI / 2);
    } else if (kind === 'lcd') {      // 手のひらの液晶ゲーム：金属の板と、まるいボタン
      P.add(Stage.slab(6.0, 4.6, 0.5, 0.34, 0.08), lin(c1), 0, -0.1, -0.36); T.add(ring(4.6, 3.6, 2.6, 2.76, 0.16, 0.05, 0.015), lin(c2), 0, 0, -0.06);
      for (const s of [-1, 1]) { P.add(Stage.cyl(0.4, 0.1, 36), 0x2a1a1c, s * 2.42, -1.5, -0.04, PI / 2).add(Stage.ball(0.33, 28, 18), 0xd8452e, s * 2.42, -1.5, 0.02, 0, 0, 0, [1, 1, 0.5]); }
      card(0.86, 0.3, -1.8, 1.32, 0.02, (x, w, h) => { x.fillStyle = c1; x.fillRect(0, 0, w, h); x.fillStyle = c3; x.font = `900 0.15px ${Type.pop}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(g.name, w / 2, h / 2); }, 320); card(0.7, 0.16, 1.82, 1.38, 0.02, (x, w, h) => { x.fillStyle = c1; x.fillRect(0, 0, w, h); x.fillStyle = c3; x.font = '900 0.11px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('QUARTZ', w / 2, h / 2); }, 320);
    } else {      // 茶の間のテレビ：木目の箱、つまみ
      const wd = Stage.bin(); wd.add(ring(4.9, 3.9, 2.72, 2.88, 0.12, 0.3, 0.04), 0x8a5a34, 0, 0, -0.16).mesh(Craft.mat('wood'), scene); P.add(Stage.slab(0.78, 2.9, 0.1, 0.05, 0.02), 0x2a2624, 1.88, 0, 0.12); for (const y of [0.95, 0.25]) { const k = new THREE.Group(), kb = Stage.bin(); kb.add(Stage.cyl(0.26, 0.14, 30), 0xcfcac0, 0, 0, 0.07, PI / 2).add(Stage.box(0.07, 0.46, 0.1), 0x8d8a84, 0, 0, 0.17).mesh(Stage.mat.metal(), k); k.position.set(1.88, y, 0.18); k.rotation.z = y * 2; scene.add(k); knobs.push(k); } for (let i = 0; i < 9; i++) P.add(Stage.box(0.52, 0.035, 0.03), 0x0f0d0d, 1.88, -0.35 - i * 0.1, 0.19);
      card(0.62, 0.16, 1.88, 1.32, 0.18, (x, w, h) => { x.fillStyle = '#cfcac0'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2624'; x.font = '900 0.11px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PENTRON', w / 2, h / 2); });
      P.add(Stage.slab(1.7, 0.7, 0.24, 0.1, 0.05), 0xe6ded0, -1.2, -2.35, 0.7, -0.9).add(Stage.box(0.5, 0.14, 0.06), 0x2a2624, -1.62, -2.22, 0.86, -0.9).add(Stage.box(0.14, 0.44, 0.06), 0x2a2624, -1.62, -2.22, 0.86, -0.9); for (const x of [-0.78, -0.48]) P.add(Stage.cyl(0.1, 0.08, 20), 0xb03a2a, x, -2.24, 0.86, 0.66);
    }
    P.mesh(Stage.mat.plastic(), scene); T.mesh(Stage.mat.metal(), scene);
    let z = 1.2; camera.position.set(0, 0, 6);
    return { scene, camera, glow: 0.34, ao: 0.8, vig: 0.2, tick(dt, t, play, I) {
      m.tick(t); const F = Stage.F, wide = F && F.vw > F.vh * 1.15 && F.vh > 480, k = play ? (wide ? 1.13 : 0.96) : wide ? 1.4 : 1.08; z += (k - z) * Math.min(1, dt * 3.5); const d = (1.36 / Math.tan(PI / 12)) * z; camera.position.set(0, (z - 1) * -0.1, d + 0.04); camera.lookAt(0, (z - 1) * -0.1, 0);
      if (kind === 'up') { knobs[0].rotation.z += (-I.x * 0.4 - knobs[0].rotation.z) * 0.3; knobs[0].rotation.x += (0.45 - I.y * 0.3 - knobs[0].rotation.x) * 0.3; }
    } };
  }
  // 光る看板（横長）
  function sign(g, w, h) { return paint(w, h, (x) => { const [a, b, c] = g.art, q = Craft.seeded(5); x.fillStyle = a; x.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(0, h * (0.62 + i * 0.08), w, h * 0.05); } if (g.side) { x.imageSmoothingEnabled = false; const p = g.side(1), k = (h * 0.72) / p.height; x.drawImage(p, h * 0.2, h * 0.14, p.width * k, p.height * k); x.save(); x.scale(-1, 1); x.drawImage(p, -w + h * 0.2, h * 0.14, p.width * k, p.height * k); x.restore(); } const n = [...g.name], z = Math.min(h * 0.62, (w * 0.66) / n.length); x.font = `900 ${z}px ${Type.sign || Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = '#1a1216'; x.lineWidth = z * 0.2; x.strokeText(g.name, w / 2, h * 0.52); x.fillStyle = c; x.fillText(g.name, w / 2, h * 0.52); Craft.tooth(x, w, h, q, 0.5); }); }

  /* ───── 操作 ───── */
  // ctl: 'drag' なぞって動かす / 'dir' はじいて向きを変える / [[字, 'l' | 'r' | 'u' | 'd' | 'a'], …] ボタン
  // 矢印は図形で描く（文字の◀▶は、iPhone では青い絵文字に置きかわる）
  const TRI = { '◀': ['l', '左'], '▶': ['r', '右'], '▼': ['d', '下'] };
  function key(cls, s) { const q = TRI[s], e = Booth.btn(cls, q ? '' : s); if (q) { e.append(Booth.mk('i', 'rt-tri ' + q[0])); e.setAttribute('aria-label', q[1]); } return e; }
  function controls(u, live) {
    const g = u.g, I = u.I, held = new Set(), row = Booth.mk('div', 'mt-pads rt-pads'), sync = () => { I.x = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0); I.y = (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0); I.hold = held.has('a'); };
    const press = (k) => { if (!live()) return; held.add(k); sync(); if (k === 'a') I.a = true; else I.dir = k; }, rel = (k) => { held.delete(k); sync(); }, D = new Map();
    let scale = 1; const px = () => { const F = Stage.F; scale = F ? W / (F.h * (2.4 / 2.72)) : W / 300; };
    const down = (e) => { if (!live()) return; e.preventDefault(); px(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ } D.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now(), far: 0, sent: '' }); if (g.ctl === 'drag') { held.add('a'); I.a = true; sync(); } };
    const move = (e) => { const p = D.get(e.pointerId); if (!p || !live()) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; I.dx += dx * scale * 1.25; I.dy += dy * scale * 1.25; p.far = Math.max(p.far, Math.hypot(p.x - p.sx, p.y - p.sy)); if (g.flick || g.ctl === 'dir') { const ax = p.x - p.sx, ay = p.y - p.sy; if (Math.max(Math.abs(ax), Math.abs(ay)) > (g.flick ? 24 : 15)) { const k = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'r' : 'l') : ay > 0 ? 'd' : 'u'; if (!g.flick) I.dir = k; else if (k === 'd' && !p.sent) I.dir = 'D'; p.sent = k; p.sx = p.x; p.sy = p.y; } } };
    const up = (e) => { const p = D.get(e.pointerId); if (!p) return; D.delete(e.pointerId); if (g.ctl === 'drag') { held.delete('a'); sync(); } if (g.tap && !p.sent && p.far < 14 && now() - p.t < 350 && live()) { if (g.tap === 'a') I.a = true; else I.dir = g.tap; } };
    const bind = (el) => { el.addEventListener('pointerdown', (e) => { if (el !== e.currentTarget || (e.target.closest('button') && el === u.b.box)) return; down(e); }); el.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, up); el.addEventListener('contextmenu', (e) => e.preventDefault()); };
    if (Array.isArray(g.ctl)) for (const [s, k, c] of g.ctl) { const e = key('primary mt-pad rt-key' + (c ? ' ' + c : ''), s); e.dataset.k = k; e.addEventListener('pointerdown', (v) => { if (e.disabled) return; v.preventDefault(); try { e.setPointerCapture(v.pointerId); } catch { /* 合成した操作 */ } e.classList.add('on'); press(k); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(n, () => { e.classList.remove('on'); rel(k); }); e.addEventListener('contextmenu', (v) => v.preventDefault()); row.append(e); }
    else { const s = Booth.mk('div', 'rt-strip'); s.append(Booth.mk('i', g.ctl === 'dir' ? '' : 'rt-tri l', g.ctl === 'dir' ? '✥' : ''), Booth.mk('b', '', matchMedia('(hover: hover) and (pointer: fine)').matches ? (g.ctl === 'dir' ? '矢印キーで進む' : '←→キーか、ドラッグ') : g.hint || 'ここをなぞる'), Booth.mk('i', g.ctl === 'dir' ? '' : 'rt-tri r', g.ctl === 'dir' ? '✥' : '')); row.append(s); row.strip = s; }
    return { row, bind, press, rel, clear() { held.clear(); D.clear(); sync(); } };
  }

  /* ───── 台にする ───── */
  function game(g) { GAMES[g.id] = g; }
  function open(id) {
    const g = GAMES[id], u = of(id); let v = null, ended = false;
    const ct = controls(u, () => a.live()), a = Arcade.open(id, {
      lead: g.lead, w: 240, h: 254, go: g.go || 'はじめる', swap: ct.row, space: false, unit: g.unit || '点', at: [0, 0.4, 0.3], table: g.table, house: g.house, rules: g.rules, release: ct.clear,
      begin() { u.reset(false); u.face = 0; u.mult = 0; ended = false; ct.clear(); b.sec.classList.add('rt-on'); u.hi = Math.max(g.house[0], (Ranking.top(id, 1)[0] || { v: 0 }).v); snd('start'); },
      ready() { b.sec.classList.remove('rt-on'); u.reset(true); u.cy = 17.1; u.note = null; u.hi = (Ranking.top(id, 1)[0] || { v: 0 }).v; }, live() { u.note = null; },
      build() { v = front(u, g.kind); return { scene: v.scene, camera: v.camera, glow: v.glow, ao: v.ao, vig: v.vig, exposure: 1.0, update(dt0, t) {
        const dt = a.step(dt0); u.t = t;
        u.mini = false; if (a.ph === 'idle') idle(u, dt0); else {
          if (dt && !u.R.over) u.run(dt, snd);
          if (!ended) { if (u.R.pt !== a.score) { a.set(u.R.pt); u.mult = a.mult(); } if (u.R.over) { ended = true; Progress.event('retroPlay'); Progress.event(g.id + 'Play'); a.finish(u.R.over, u.R.good ? 'win' : 'lose', 1.3); } }
          u.note = a.ph === 'play' && a.wait > 0 ? (x) => { jp(x, 'よーい', 120, 128, 30, C.y); } : a.ph === 'end' ? panel : null; u.draw();
        }
        v.tick(dt0, t, a.ph !== 'idle', u.I);
      } }; },
    }), b = a.b; u.b = b; u.hi = Math.max(u.hi, (Ranking.top(id, 1)[0] || { v: 0 }).v);
    const panel = (x) => { if (a.end < 0.5) return; const k = Math.min(1, (a.end - 0.5) * 5); x.fillStyle = 'rgba(8,8,16,.88)'; x.fillRect(120 - 92 * k, 84, 184 * k, 96); x.strokeStyle = C.y; x.lineWidth = 2; x.strokeRect(120 - 92 * k, 84, 184 * k, 96); if (k < 1) return; const l = $('.bt-l', b.hud).textContent, m = $('.bt-r', b.hud).textContent; const why = u.R.over || 'おしまい'; jp(x, why, 120, 102, Math.min(17, 166 / why.length), C.w); if (a.end > a.gap) { txt(x, parseInt(l, 10) || 0, 120, 120, C.y, 3, 0.5); txt(x, m, 120, 154, C.w, 2, 0.5); } };
    b.sec.classList.add('rt'); b.hud.classList.add('rt-hud'); ct.bind(b.box); if (ct.row.strip) ct.bind(ct.row.strip);
    for (const [c, k] of [['ArrowLeft', 'l'], ['ArrowRight', 'r'], ['ArrowUp', 'u'], ['ArrowDown', 'd'], ['KeyA', 'l'], ['KeyD', 'r'], ['KeyW', 'u'], ['KeyS', 'd'], ['Space', 'a']]) a.keys(c, () => ct.press(k), () => ct.rel(k));
    Object.assign(Games[id], { a, u, run: () => u.R });
    return a;
  }
  // 画面を見ずに、最後まで遊ばせる（確認用）。sk: うまさ 0〜1
  function sim(id, sk = 0.5, max = 60 * 600) { const g = GAMES[id], R = g.make(false), I = fresh(); R.sk = sk; R.f = 0; while (!R.over && R.f < max) { Object.assign(I, fresh()); g.bot(R, I); g.step(R, I, mute); R.f++; } return [R.pt, Math.round(R.f / 60), R.over || '']; }
  return { W, H, S, C, spr, put, flash, txt, jp, box, rng, PEN, FISH, snd, crt, tube, of, idle, front, sign, print, ring, rbox, controls, game, open, sim, GAMES, fresh };
})();
