'use strict';

/*
 * 氷山クルーンの3D表示（Three.js）。海に浮かぶ氷山の上に、乳白のアクリルの皿が3段と、天井のルーレット。
 *   ・皿は、広いみぞ（トラック）。まわりに、透明なへいと、電球。ボールは、このトラックを回る。
 *   ・穴は、内側の壁をくりぬいた、角ばった口。上の表示板は、壁に固定してあり、皿といっしょに回る（後ろの光で光る）。
 *   ・UP に入ったボールは、歯車つきのリフターで、次の段へ上がる。
 *   ・カメラは、プレイヤーの席から、少し見上げる位置。
 * ボールの行き先は、hyozan-phys.js の物理計算が決める。ここは、その位置を3D空間に描くだけ。
 */
const Hyozan3D = (() => {
  const TAU = Math.PI * 2;
  // 皿の大きさ・高さ・内側の壁の比率・回る速さ
  const TIER = {
    t1: { R: 15, y: 0, k: 0.52, spd: 0.7 },
    t2: { R: 11.2, y: 4.8, k: 0.5, spd: -0.9 },
    t3: { R: 7.8, y: 9.2, k: 0.48, spd: 1.2 },
    t4: { R: 4.8, y: 13.8, k: 0.42, spd: -1.7 },
  };
  const KEYS = ['t1', 't2', 't3', 't4'];
  const BALL_R = 0.45, TOP = 0.35;
  const WALL_H = 2.95, MOUTH = 1.62, PLATE = 1.12;      // 内側の壁の高さ／穴の口の高さ／表示板の高さ
  // ドラマチック／追尾：手前側の窓に、カメラを向ける [距離, 高さ（その段から）, 見る先の手前寄り（中心からの前方向の距離）]
  const DRAMA = { t1: [37, 8.5, 8], t2: [27.5, 4.6, 6], t3: [20.5, 3.9, 4.2], t4: [14.5, 3.4, 3] };
  // 効果のいい穴（目立たせる）：3＝ブリザードラッシュ、2＝UP・天井の×4、1＝ホールド・3段目の×3・天井の×6
  const goodLevel = (key, c) => {
    if (key === 't4') return c.t === 'END' ? 2 : 1;                   // 天井：終了＝赤い柱（強め）、継続＝青緑の柱
    if (c.t === 'RUSH') return 3;
    if (c.t === 'UP' && (key === 't1' || key === 't2')) return 2;
    if (key === 't4' && c.t === 'C' && c.m >= 4) return 2;
    if (c.t === 'H' || (key === 't3' && c.t === 'M' && c.m >= 3) || (key === 't4' && c.t === 'END')) return 1;
    return 0;
  };
  // 表示板と、穴のふちの色 [地, 文字, 文字のふち]
  const plateColor = (key, c) => {
    if (key === 't4') return c.t === 'END' ? ['#c4201c', '#ffffff', '#4a0605'] : ['#0f8f7c', '#ffffff', '#03352e'];
    if (c.t === 'UP') return key === 't1' ? ['#e6ebf2', '#1d2f66', '#ffffff'] : ['#e8488f', '#ffffff', '#5c0a33'];
    if (c.t === 'H') return ['#19a9d8', '#ffffff', '#053c55'];
    if (c.t === 'RUSH') return ['#12276e', '#ffffff', '#5cc8f2'];
    if (c.t === 'TORCH') return ['#e8621a', '#fff2c8', '#6b1f00'];
    if (c.t === 'DIA') return ['#1d4fb0', '#bfeaff', '#071d4d'];
    if (c.t === 'Q') return ['#7a3fb5', '#ffffff', '#2a0c49'];
    if (c.m >= 3) return ['#f0b51e', '#ffffff', '#6a4100'];
    if (c.m === 2) return ['#3a9a4c', '#ffffff', '#0b3a16'];
    return ['#6d7a8c', '#ffffff', '#232b36'];
  };
  const BELT_SPEED = 0.55;                               // エスカレーターの動く速さ（1秒あたりの割合）

  // 色は、画面の色（sRGB）で書いて、計算用の明るさに直して使う
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const FONT = '"Arial Black", Impact, "Hiragino Sans", "Yu Gothic UI", Meiryo, sans-serif';

  function paint(w, h, fn) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  /* 表示板の絵柄：炎・ダイヤ・雪の結晶は、図で描く */
  const ICON = {
    TORCH(x) {
      x.beginPath(); x.moveTo(4, -46);
      x.bezierCurveTo(8, -22, 34, -12, 30, 16); x.bezierCurveTo(27, 40, 8, 46, -2, 46);
      x.bezierCurveTo(-24, 46, -34, 26, -28, 6); x.bezierCurveTo(-24, -6, -16, -8, -14, -22); x.bezierCurveTo(-6, -14, 6, -24, 4, -46);
      x.closePath(); x.stroke(); x.fill();
      x.fillStyle = '#e8621a';
      x.beginPath(); x.moveTo(2, 2); x.bezierCurveTo(4, 14, 16, 18, 13, 30); x.bezierCurveTo(10, 40, -10, 42, -13, 29); x.bezierCurveTo(-15, 18, -2, 16, 2, 2); x.fill();
    },
    DIA(x) {
      const g = [[-38, -12], [-20, -36], [20, -36], [38, -12], [0, 42]];
      x.beginPath(); g.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.stroke(); x.fill();
      x.fillStyle = '#6fbff0'; x.beginPath(); x.moveTo(-38, -12); x.lineTo(-13, -12); x.lineTo(0, 42); x.fill();
      x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(-20, -36); x.lineTo(20, -36); x.lineTo(13, -12); x.lineTo(-13, -12); x.fill();
      x.fillStyle = '#3f93d8'; x.beginPath(); x.moveTo(38, -12); x.lineTo(13, -12); x.lineTo(0, 42); x.fill();
    },
    RUSH(x) {
      const arms = () => { for (let i = 0; i < 6; i++) { x.save(); x.rotate((i * Math.PI) / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -46); x.moveTo(-13, -40); x.lineTo(0, -27); x.lineTo(13, -40); x.stroke(); x.restore(); } };
      x.lineCap = 'round'; x.lineWidth = 18; arms();
      x.strokeStyle = '#ffffff'; x.lineWidth = 8; arms();
    },
  };
  const plates = new Map();
  function plateTex(key, c, w) {
    const id = `${key === 't4' || c.t === 'UP' ? key : ''}|${c.t}|${c.label}|${w.toFixed(1)}`;
    if (plates.has(id)) return plates.get(id);
    const [bg, ink, edge] = plateColor(key, c);
    const H = 128, W = Math.round((H * w) / PLATE);
    const t = paint(W, H, (x) => {
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(0,0,0,.16)'; x.beginPath(); x.moveTo(0, H); x.lineTo(W, H * 0.45); x.lineTo(W, H); x.fill();       // 斜めの、2色の塗り分け
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 6; x.strokeRect(8, 8, W - 16, H - 16);
      x.translate(W / 2, H / 2); x.lineJoin = 'round'; x.strokeStyle = edge; x.fillStyle = ink; x.lineWidth = 14;
      if (ICON[c.t]) { ICON[c.t](x); return; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const line = (s, y, px) => {
        x.font = `italic 900 ${px}px ${FONT}`;
        const k = Math.min(1, (W - 34) / x.measureText(s).width);
        x.save(); x.translate(-3, y); x.scale(k, 1); x.strokeText(s, 0, 0); x.fillText(s, 0, 0); x.restore();
      };
      if (key === 't4') { line(c.t === 'END' ? '終了' : '継続', -30, 34); line(c.label, 22, 58); }
      else line(c.label, 5, 82);
    });
    plates.set(id, t);
    return t;
  }

  // 皿の床：すりガラスのような氷。ひび、ボールの通ったすじ、穴の前の色の印刷
  function floorTex(key, cells, E, Ri, R, seed) {
    const rnd = seeded(seed), S = key === 't1' || key === 't2' ? 1024 : 512;
    return paint(S, S, (x) => {
      const u = S / 2 / R, px = S / 1024;
      x.translate(S / 2, S / 2);
      x.fillStyle = '#c3dcec'; x.fillRect(-S / 2, -S / 2, S, S);
      for (let i = 0; i < 260; i++) {                              // 氷の、にごりのむら
        const a = rnd() * TAU, r = (Ri + rnd() * (R - Ri)) * u, s = (12 + rnd() * 60) * px;
        x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(70,130,175,.08)';
        x.beginPath(); x.ellipse(Math.cos(a) * r, Math.sin(a) * r, s, s * 0.45, a + 1.2, 0, TAU); x.fill();
      }
      cells.forEach((c, i) => {                                    // 穴の前の印刷
        const a0 = E[i] - Math.PI / 2 + 0.05, a1 = E[i + 1] - Math.PI / 2 - 0.05, am = (a0 + a1) / 2, r1 = Ri + (R - Ri) * 0.3;
        x.fillStyle = plateColor(key, c)[0]; x.globalAlpha = 0.82;
        x.beginPath(); x.arc(0, 0, r1 * u, a0, a1); x.arc(0, 0, Ri * u, a1, a0, true); x.closePath(); x.fill();
        x.globalAlpha = 1; x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 4 * px; x.stroke();
        if (c.t === 'UP') {                                        // UP：穴へ向かう矢印
          x.save(); x.rotate(am); x.strokeStyle = '#ffffff'; x.lineWidth = 9 * px; x.lineJoin = 'miter';
          for (let q = 0; q < 3; q++) { const r = (r1 + 0.7 + q * 0.75) * u, h = 0.5 * u; x.beginPath(); x.moveTo(r + h, -h); x.lineTo(r, 0); x.lineTo(r + h, h); x.stroke(); }
          x.restore();
        }
      });
      for (let i = 0; i < 90; i++) {                               // ボールの通ったすじ
        const r = (Ri + 1 + rnd() * (R - Ri - 1.4)) * u, a = rnd() * TAU;
        x.strokeStyle = `rgba(255,255,255,${0.08 + rnd() * 0.22})`; x.lineWidth = (0.8 + rnd() * 1.6) * px;
        x.beginPath(); x.arc(0, 0, r, a, a + 0.3 + rnd() * 1.3); x.stroke();
      }
      const crack = (cx, cy, a, len, w) => {                       // ひび：枝分かれする
        const pts = [[cx, cy]];
        for (let q = 0; q < 6; q++) { a += (rnd() - 0.5) * 0.9; cx += Math.cos(a) * len / 6; cy += Math.sin(a) * len / 6; pts.push([cx, cy]); if (w > 1.6 * px && rnd() < 0.45) crack(cx, cy, a + (rnd() < 0.5 ? 0.8 : -0.8), len * 0.4, w * 0.6); }
        for (const [o, col] of [[1.5 * px, 'rgba(255,255,255,.75)'], [0, 'rgba(48,104,150,.5)']]) {
          x.strokeStyle = col; x.lineWidth = w; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0] + o, p[1] + o) : x.moveTo(p[0] + o, p[1] + o))); x.stroke();
        }
      };
      for (let i = 0; i < 13; i++) { const a = rnd() * TAU, r = (Ri + (0.45 + rnd() * 0.5) * (R - Ri)) * u; crack(Math.cos(a) * r, Math.sin(a) * r, rnd() * TAU, (60 + rnd() * 110) * px, 2.4 * px); }
      const g = x.createRadialGradient(0, 0, Ri * u, 0, 0, S / 2);   // 壁ぎわと、ふちの、陰
      g.addColorStop(0, 'rgba(18,48,84,.62)'); g.addColorStop(0.16, 'rgba(18,48,84,.12)'); g.addColorStop(0.3, 'rgba(18,48,84,0)');
      g.addColorStop(0.86, 'rgba(18,48,84,0)'); g.addColorStop(1, 'rgba(18,48,84,.45)');
      x.fillStyle = g; x.fillRect(-S / 2, -S / 2, S, S);
    });
  }

  // 背景：夕暮れの、氷の山なみ
  function backdropTex() {
    const rnd = seeded(41);
    return paint(2048, 1024, (x, W, H) => {
      const sky = x.createLinearGradient(0, 0, 0, H * 0.8);
      sky.addColorStop(0, '#071226'); sky.addColorStop(0.45, '#16375c'); sky.addColorStop(0.75, '#56799a'); sky.addColorStop(1, '#c99a94');
      x.fillStyle = sky; x.fillRect(0, 0, W, H);
      const range = (base, amp, step, lit, shade, snow) => {
        for (let px = -step; px < W + step; px += step * (0.55 + rnd() * 0.5)) {
          const h = amp * (0.45 + rnd() * 0.75), w = step * (0.9 + rnd() * 0.5), top = base - h, k = px + (rnd() - 0.5) * w * 0.3;
          x.fillStyle = lit; x.beginPath(); x.moveTo(px - w, base); x.lineTo(k, top); x.lineTo(k + w * 0.08, base); x.fill();
          x.fillStyle = shade; x.beginPath(); x.moveTo(k, top); x.lineTo(px + w, base); x.lineTo(k - w * 0.1, base); x.lineTo(k + w * 0.12, top + h * 0.5); x.fill();
          x.fillStyle = snow; x.beginPath(); x.moveTo(k, top); x.lineTo(k - w * 0.34, top + h * 0.36); x.lineTo(k - w * 0.17, top + h * 0.3); x.lineTo(k - w * 0.08, top + h * 0.44); x.lineTo(k + w * 0.03, top + h * 0.3); x.fill();
        }
        x.fillStyle = shade; x.fillRect(0, base - 1, W, H - base);
      };
      range(H * 0.8, 250, 210, '#6f8dab', '#40607f', '#c9b9c2');
      range(H * 0.86, 150, 130, '#4f7698', '#264766', '#a9c4d8');
    });
  }

  function ballTex() {
    return paint(256, 128, (x) => {
      x.fillStyle = '#ff7f11'; x.fillRect(0, 0, 256, 128);
      x.fillStyle = '#fff4df'; x.fillRect(0, 48, 256, 32);
      x.fillStyle = '#c9450a'; x.fillRect(0, 45, 256, 3); x.fillRect(0, 80, 256, 3);
    });
  }
  function flakeTex() {
    return paint(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 1, 16, 16, 15); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
  }
  // 段の札：割れた氷の板に、番号
  function signTex(n) {
    return paint(192, 160, (x) => {
      const sh = [[18, 30], [62, 14], [96, 24], [150, 8], [180, 52], [168, 96], [182, 138], [118, 150], [84, 140], [30, 152], [8, 104], [20, 70]];
      const path = () => { x.beginPath(); sh.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); };
      path(); x.fillStyle = '#12204a'; x.fill(); x.lineWidth = 9; x.lineJoin = 'miter'; x.strokeStyle = '#eef7fd'; x.stroke();
      x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
      x.font = `italic 900 104px ${FONT}`; x.fillText(n, 72, 118);
      x.font = `900 32px ${FONT}`; x.fillText('段目', 134, 116);
    });
  }

  function create({ canvas, W, H, tables, layout, onLost }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    const small = window.matchMedia && matchMedia('(max-width: 600px)').matches;      // スマホは、少し軽くする
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const fin = Finish3D.make(renderer, () => { dirty = true; }); fin.fresh('hyozan');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (onLost) onLost(); });

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 220), shot = { scene, camera, glow: 0.26 };
    let sized = '', dirty = false;                        // 全画面では、画面いっぱいに描く
    window.addEventListener('resize', () => { dirty = true; });
    function fitRes() {
      const on = Stage.docked(), k = `${on}|${canvas.clientWidth}x${canvas.clientHeight}`;
      if (k === sized && !dirty) return;
      sized = k; dirty = false;
      const F = on ? Stage.frame(canvas.parentElement, W / H) : null, px = on ? F.W * F.H : W * H;
      renderer.setPixelRatio(Math.min(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2) * (on ? 1 : Math.max(1, Math.min(1.6, canvas.clientWidth / W))), Math.sqrt(fin.px / px)));      // 枠が W より大きく出るときは、その分だけ細かく描く
      renderer.setSize(on ? F.W : W, on ? F.H : H, false);
      Stage.aim(camera, F, W / H);
    }
    scene.add(new THREE.HemisphereLight(lin(0xcfe6ff), lin(0x1a3a5c), 0.35));
    const sun = new THREE.DirectionalLight(lin(0xfff1e0), 1.5);
    sun.position.set(-13, 24, 36);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 5, far: 90 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
    scene.add(sun);
    const back = new THREE.DirectionalLight(lin(0xff9fb0), 0.7);        // 後ろからの、夕焼けの光（氷のりんかくが出る）
    back.position.set(20, 14, -26);
    scene.add(back);

    // 映り込み：ゲームセンターの筐体の中（縦の白い蛍光灯と、青い壁）
    {
      const es = new THREE.Scene();
      es.add(new THREE.Mesh(new THREE.BoxGeometry(40, 30, 40), new THREE.MeshBasicMaterial({ color: lin(0x24496e), side: THREE.BackSide })));
      const lamp = (w, h, x, y, z, k, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: lin(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
      lamp(2.4, 22, -17, 2, 10, 9, 0xeaf6ff); lamp(2.4, 22, 17, 2, 10, 9, 0xeaf6ff);
      lamp(20, 5, 0, 14, 4, 5, 0xffffff); lamp(14, 4, 0, 2, -19, 2.5, 0xffb7b0); lamp(30, 8, 0, -14, 0, 0.5, 0x0a2038);
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(es, 0.03).texture;
      pm.dispose();
    }

    // 形を、色つきの頂点で1つにまとめる（描画の回数を減らす）
    const dummy = new THREE.Object3D();
    const col3 = new THREE.Color();
    function bin() {
      const P = [], N = [], C = [];
      return {
        // color：1色、または (y, 三角形の番号) → 色
        add(geo, color, place) {
          const g = geo.index ? geo.toNonIndexed() : geo;
          if (place) { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); place(dummy); dummy.updateMatrix(); g.applyMatrix4(dummy.matrix); }
          const p = g.attributes.position, n = g.attributes.normal;
          for (let i = 0; i < p.count; i++) {
            P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
            const c = typeof color === 'function' ? color(p.getY(i), (i / 3) | 0) : color;
            C.push(c.r, c.g, c.b);
          }
        },
        mesh(mat, parent, cast = true) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
          g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
          g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
          const m = new THREE.Mesh(g, mat);
          m.castShadow = cast; m.receiveShadow = true; parent.add(m);
          return m;
        },
      };
    }
    const mix = (a, b, t) => col3.copy(a).lerp(b, Math.min(1, Math.max(0, t)));
    const ICE_LO = lin(0x2f7fb4), ICE_HI = lin(0xeef8ff), WHITE = lin(0xeaf0f4), SHADE = lin(0x86a9c6), NAVY = lin(0x0b1d3f), BLUE = lin(0x1f5fae), STEEL = lin(0xb9c4cf);

    // 氷の結晶：割れたような、とがった六角の柱
    function crystal(rnd, r, h) {
      const n = 5 + ((rnd() * 2) | 0), lo = [], up = [], tip = [(rnd() - 0.5) * r * 0.9, h, (rnd() - 0.5) * r * 0.9], v = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (rnd() - 0.5) * 0.5, k = 0.8 + rnd() * 0.4;
        lo.push([Math.cos(a) * r * k, 0, Math.sin(a) * r * k]);
        up.push([Math.cos(a) * r * k * 0.82, h * (0.45 + rnd() * 0.32), Math.sin(a) * r * k * 0.82]);
      }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; v.push(...lo[i], ...up[i], ...lo[j], ...lo[j], ...up[i], ...up[j], ...up[i], ...tip, ...up[j]); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      return g;
    }
    const iceShade = (rnd, y0, y1, lo = ICE_LO, hi = ICE_HI) => { const f = []; return (y, t) => { if (f[t] === undefined) f[t] = (rnd() - 0.5) * 0.34; return mix(lo, hi, (y - y0) / (y1 - y0) + f[t]); }; };

    // 壁の板を、円に沿って曲げる：形の横位置 → 角度、奥行き → 半径
    function bend(shape, depth, bevel, r, am) {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const a = am - p.getX(i) / r, rr = r - depth + p.getZ(i), c = Math.cos(a), s = Math.sin(a), nx = n.getX(i), nz = n.getZ(i);
        p.setXYZ(i, rr * c, p.getY(i), rr * s);
        n.setXYZ(i, nx * s + nz * c, n.getY(i), -nx * c + nz * s);
      }
      return g;
    }
    // 穴の口：角を落とした、氷の洞くつの形
    const mouth = (w, h, o = 0) => [[-w / 2 - o, 0], [-w / 2 - o, h * 0.62], [-w * 0.27 - o * 0.6, h + o], [w * 0.27 + o * 0.6, h + o], [w / 2 + o, h * 0.62], [w / 2 + o, 0]];
    const toShape = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    const patch = (r, h, am, half) => new THREE.CylinderGeometry(r, r, h, Math.max(3, Math.ceil(half * 16)), 1, true, Math.PI / 2 - am - half, half * 2);

    const acrylic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, envMapIntensity: 0.75 });
    const iceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.08, envMapIntensity: 1.1, emissive: lin(0x0c3350), emissiveIntensity: 0.5 });
    const peakMat = iceMat.clone(); peakMat.transparent = true;
    const steelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: lin(0xcdeaff), transparent: true, opacity: 0.14, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    const glassEdge = new THREE.MeshStandardMaterial({ color: lin(0xd8f1ff), transparent: true, opacity: 0.72, roughness: 0.15 });
    const BULB = { on: lin(0xfff0c4).multiplyScalar(1.7), gold: lin(0xffb52e).multiplyScalar(2), off: lin(0x55472e) };
    const bulbGeo = new THREE.SphereGeometry(0.19, 10, 8);
    const groups = {}, pockets = {}, bulbs = [], signs = {};

    KEYS.forEach((key, ti) => {
      const T = TIER[key], cells = tables[key], E = layout(key), Ri = T.k * T.R, rnd = seeded(101 + ti * 977);
      const g = new THREE.Group();
      g.position.y = T.y;
      scene.add(g);
      groups[key] = g;
      pockets[key] = [];
      const body = bin(), ice = bin();

      // 皿：ふちに段のある、成形したアクリル
      const prof = [[0.2, -0.62], [T.R * 0.86, -0.62], [T.R * 0.93, -0.5], [T.R * 0.97, -0.34], [T.R * 1.045, -0.3], [T.R * 1.05, -0.24], [T.R * 1.05, 0.2], [T.R * 1.04, 0.28], [T.R * 1.015, 0.5], [T.R * 0.985, 0.5], [T.R * 0.975, TOP]];
      body.add(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), 72), (y) => mix(SHADE, WHITE, (y + 0.7) / 0.8));
      body.add(new THREE.CylinderGeometry(T.R * 1.056, T.R * 1.056, 0.42, 72, 1, true), NAVY, (o) => { o.position.y = -0.02; });      // 電球の帯
      const floor = new THREE.Mesh(new THREE.RingGeometry(Ri - 0.55, T.R * 0.985, 72, 1), new THREE.MeshStandardMaterial({ map: floorTex(key, cells, E, Ri, T.R * 0.985, 13 + ti * 31), roughness: 0.2, metalness: 0, envMapIntensity: 0.55 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = TOP + 0.01; floor.receiveShadow = true;
      g.add(floor);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(Ri - 0.5, 40), new THREE.MeshBasicMaterial({ color: lin(0x050e20) }));
      inner.rotation.x = -Math.PI / 2; inner.position.y = TOP + 0.03;
      g.add(inner);
      body.add(new THREE.CircleGeometry(Ri, 48), WHITE, (o) => { o.rotation.x = -Math.PI / 2; o.position.y = TOP + WALL_H - 0.02; });      // 壁の上のふた

      cells.forEach((c, i) => {
        const a0 = E[i] - Math.PI / 2, a1 = E[i + 1] - Math.PI / 2, am = (a0 + a1) / 2, arc = Ri * (a1 - a0);
        const ow = Math.max(0.7, arc * 0.7), lvl = goodLevel(key, c), hue = lin(plateColor(key, c)[0]);
        // 壁の板（穴の口を、くりぬく）
        const hw = arc / 2 + 0.02, top = [], bn = Math.max(2, Math.ceil((a1 - a0) / 0.14));
        for (let q = 0; q <= bn; q++) top.push([hw - (2 * hw * q) / bn, WALL_H]);
        body.add(bend(toShape([[-hw, 0], ...mouth(ow, MOUTH), [hw, 0], ...top]), 0.5, 0.04, Ri, am), (y) => mix(SHADE, WHITE, 0.25 + y / 2), (o) => { o.position.y = TOP; });
        // 口のふちどり（穴の色）
        const trim = new THREE.MeshStandardMaterial({ color: hue, roughness: 0.3, emissive: hue, emissiveIntensity: 0.12 });
        const tm = new THREE.Mesh(bend(toShape([...mouth(ow, MOUTH, 0.13), ...mouth(ow, MOUTH, 0.0).reverse()]), 0.16, 0, Ri + 0.12, am), trim);
        tm.position.y = TOP; g.add(tm);
        // 穴の奥：暗がりに、穴の色の光
        const rec = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.8, emissive: hue, emissiveIntensity: 0.32, envMapIntensity: 0.2 });
        const rm = new THREE.Mesh(patch(Ri - 0.52, MOUTH + 0.2, am, (a1 - a0) / 2), rec);
        rm.position.y = TOP + MOUTH / 2; g.add(rm);
        // 表示板：壁に、枠でとめてある
        const half = ((a1 - a0) / 2) * 0.86, pw = half * 2 * (Ri + 0.16), py = TOP + MOUTH + 0.2 + PLATE / 2;
        body.add(patch(Ri + 0.1, PLATE + 0.18, am, half + 0.09 / Ri), STEEL, (o) => { o.position.y = py; });
        const tex = plateTex(key, c, pw);
        const plate = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.35, envMapIntensity: 0.5 });
        const pm = new THREE.Mesh(patch(Ri + 0.16, PLATE, am, half), plate);
        pm.position.y = py; pm.receiveShadow = true; g.add(pm);
        pockets[key].push({ rec, trim, plate, am, lvl });

        // しきり：青い仕切り板と、割れた氷の柱
        const at = (a, r, y) => (o) => { o.position.set(r * Math.cos(a), y, r * Math.sin(a)); o.rotation.y = Math.PI / 2 - a; };
        body.add(new THREE.BoxGeometry(0.2, 0.62, 0.95), BLUE, at(a0, Ri + 0.42, TOP + 0.31));
        body.add(new THREE.BoxGeometry(0.26, 0.1, 1.0), WHITE, at(a0, Ri + 0.42, TOP + 0.64));
        const ch = 1.5 + rnd() * 0.9;
        ice.add(crystal(rnd, Math.min(0.34, arc * 0.13), ch), iceShade(rnd, TOP, TOP + ch), at(a0, Ri + 0.08, TOP));
        // UP・ブリザードラッシュ：口の両わきに、高い氷の塔
        if (lvl >= 2 && key !== 't4') for (const s of [-1, 1]) {
          const aa = am + (s * (ow / 2 + 0.3)) / Ri, th = lvl >= 3 ? 3.3 : 2.7;
          ice.add(crystal(rnd, 0.3, th), key === 't2' ? iceShade(rnd, TOP, TOP + th, lin(0xc23a78), ICE_HI) : iceShade(rnd, TOP, TOP + th), at(aa, Ri + 0.36, TOP));
        }
      });

      // 壁の上：ぎざぎざの氷の冠／ふちの下：つらら
      const crownH = { t1: 0.55, t2: 0.5, t3: 0.4, t4: 1.5 }[key], nc = Math.round(Ri * 6.5);
      for (let q = 0; q < nc; q++) {
        const a = ((q + rnd() * 0.6) / nc) * TAU, h = crownH * (0.45 + rnd() * 0.75), y = TOP + WALL_H - 0.12;
        ice.add(crystal(rnd, 0.2 + rnd() * 0.22, h), iceShade(rnd, y, y + h), (o) => { o.position.set((Ri - 0.12) * Math.cos(a), y, (Ri - 0.12) * Math.sin(a)); o.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3); });
      }
      const ni = Math.round(T.R * 5);
      for (let q = 0; key !== 't1' && q < ni; q++) {
        const a = ((q + rnd() * 0.8) / ni) * TAU, h = 0.18 + rnd() * rnd() * 0.85, y = -0.36;
        ice.add(crystal(rnd, 0.1 + h * 0.13, h), iceShade(rnd, y, y - h, ICE_HI, lin(0x9fd4f0)), (o) => { o.position.set(T.R * 0.975 * Math.cos(a), y, T.R * 0.975 * Math.sin(a)); o.rotation.set(Math.PI, rnd() * 6, 0); });
      }
      if (key === 't4') {                                        // 天井の上：氷山の頂
        const pk = bin(), y = TOP + WALL_H - 0.1;
        for (const [px, pz, r, h] of [[0, 0, 1.5, 4.6], [0.9, 0.5, 0.8, 2.7], [-0.9, 0.3, 0.75, 3.1], [0.2, -0.9, 0.8, 2.9], [-0.3, 0.95, 0.6, 1.9]]) pk.add(crystal(rnd, r, h), iceShade(rnd, y, y + h * 0.9), (o) => { o.position.set(px, y, pz); });
        pk.mesh(peakMat, g);
      }
      body.mesh(acrylic, g);
      ice.mesh(iceMat, g);

      // 透明なへいと、その厚み
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(T.R * 1.005, T.R, 1.15, 64, 1, true), glassMat);
      wall.position.y = 0.5 + 0.57; g.add(wall);
      const edge = new THREE.Mesh(new THREE.LatheGeometry([[0.99, 1.62], [1.01, 1.62], [1.01, 1.7], [0.99, 1.7], [0.99, 1.62]].map((p) => new THREE.Vector2(T.R * p[0], p[1])), 72), glassEdge);
      g.add(edge);
      // 電球
      const n = Math.round(T.R * 0.9) * 4, bm = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), n);
      for (let q = 0; q < n; q++) { const a = (q / n) * TAU; dummy.position.set(T.R * 1.06 * Math.cos(a), -0.02, T.R * 1.06 * Math.sin(a)); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bm.setMatrixAt(q, dummy.matrix); bm.setColorAt(q, BULB.off); }
      g.add(bm); bulbs.push({ mesh: bm, n });

      if (key !== 't4') {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex(key.slice(1)), transparent: true, depthWrite: false }));
        s.scale.set(3.0, 2.5, 1);
        s.position.set({ t1: -9.0, t2: -10.4, t3: -8.6 }[key], T.y + { t1: 1.9, t2: 2.2, t3: 2.2 }[key], T.R * 0.62);
        s.renderOrder = 20;
        scene.add(s); signs[key] = s;
      }
    });

    /* ── 回らないもの ── */
    const still = bin(), rock = bin(), steel = bin();
    const rr = seeded(5);
    // 土台：海に浮かぶ氷山
    {
      const seg = 46, R0 = TIER.t1.R, rows = [[0.95, -0.5, 0], [1.1, -0.95, 0.35], [1.17, -1.9, 0.6], [1.3, -3.1, 0.8], [1.42, -5.6, 0.6]];
      const pt = rows.map(([k, y, j]) => Array.from({ length: seg }, (_, i) => { const a = ((i + (rr() - 0.5) * 0.7) / seg) * TAU, r = R0 * k * (1 + (rr() - 0.5) * 0.1 * j); return [Math.cos(a) * r, y + (rr() - 0.5) * 1.1 * j, Math.sin(a) * r]; }));
      const v = [];
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const q = (i + 1) % seg; v.push(...pt[j][i], ...pt[j][q], ...pt[j + 1][i], ...pt[j][q], ...pt[j + 1][q], ...pt[j + 1][i]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      rock.add(g, iceShade(rr, -4.0, -0.5, lin(0x17598f), lin(0xdcedf8)));
    }
    // 流氷：2段目のまわりの、割れた氷（正面の窓の前は、あける）と、海の氷
    for (let q = 0; q < 34; q++) {
      const a = (q / 34) * TAU + rr() * 0.12, d = Math.abs((((a - Math.PI / 2 + Math.PI) % TAU) + TAU) % TAU - Math.PI);
      if (d < 0.95) continue;
      const h = 0.7 + rr() * 2.3, r = TIER.t2.R * (1.1 + rr() * 0.06), y = TIER.t2.y - 0.7;
      rock.add(crystal(rr, 0.35 + rr() * 0.4, h), iceShade(rr, y, y + h), (o) => { o.position.set(r * Math.cos(a), y, r * Math.sin(a)); o.rotation.set((rr() - 0.5) * 0.5, rr() * 6, (rr() - 0.5) * 0.5); });
    }
    const SEA = -3.4;
    for (const [x, z, s] of [[-15, 19, 2.2], [16.5, 17, 2.6], [-23, 6, 3], [24, 2, 3.4], [-28, -14, 4], [29, -18, 4.5], [6, 23, 1.3], [-5, 24.5, 1.0]]) {
      rock.add(crystal(rr, s, s * 0.5), iceShade(rr, SEA - 0.3, SEA + s * 0.4), (o) => { o.position.set(x, SEA - 0.25, z); o.scale.y = 0.55; });
    }
    // 海：さざ波（くり返せる波の模様から、面の向きを作る）
    const waveTex = (() => {
      const n = 256, c = document.createElement('canvas'), x = c.getContext('2d'), r = seeded(9), D = new Float32Array(n * n); c.width = c.height = n;
      for (let i = 0; i < 26; i++) { const a = Math.round((r() - 0.5) * 14), b = Math.round(2 + r() * 13), p = r() * TAU, k = 1 / (1 + Math.hypot(a, b) * 0.35); for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) D[v * n + u] += Math.sin(((u * a + v * b) / n) * TAU + p) * k; }
      const im = x.createImageData(n, n), at = (u, v) => D[((v + n) % n) * n + ((u + n) % n)];
      for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const gx = (at(u - 1, v) - at(u + 1, v)) * 1.5, gy = (at(u, v - 1) - at(u, v + 1)) * 1.5, l = Math.hypot(gx, gy, 1), i = (v * n + u) * 4; im.data[i] = (gx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (gy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (0.5 / l + 0.5) * 255; im.data[i + 3] = 255; }
      x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 9); t.anisotropy = 4; return t;
    })();
    const sea = new THREE.Mesh(new THREE.CircleGeometry(64, 48), new THREE.MeshStandardMaterial({ color: lin(0x0b3a5a), roughness: 0.36, metalness: 0.1, envMapIntensity: 0.65, normalMap: waveTex, normalScale: new THREE.Vector2(0.24, 0.24) }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = SEA; sea.receiveShadow = true; scene.add(sea);
    const sky = new THREE.Mesh(new THREE.CylinderGeometry(64, 64, 74, 48, 1, true, Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ map: backdropTex(), side: THREE.BackSide, toneMapped: false }));
    sky.position.y = SEA + 74 / 2 - 14; scene.add(sky);
    // オーロラ：空の前で、ゆっくりゆれる光の幕。ブリザードラッシュの間は、明るく、速く
    const aurora = new THREE.Mesh(new THREE.CylinderGeometry(62, 62, 40, 60, 1, true, Math.PI / 2, Math.PI), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0.5 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; uniform float t, k;
        float band(float x, float y, float s, float b, float h){
          float c = b + sin(x * 9.0 + t * 0.21 * s) * 0.07 + sin(x * 21.0 - t * 0.13 * s) * 0.03, d = y - c;
          float ray = 0.62 + 0.25 * sin(x * 170.0 + sin(x * 31.0 + t * 0.5) * 3.0) + 0.13 * sin(x * 410.0 - t * 0.9);
          return smoothstep(-0.025, 0.012, d) * exp(-max(d, 0.0) / h) * ray * (0.55 + 0.45 * sin(x * 6.0 + t * 0.17 * s + b * 9.0));
        }
        void main(){
          vec3 c = vec3(0.24, 0.95, 0.62) * band(u.x, u.y, 1.0, 0.34, 0.16) + vec3(0.2, 0.68, 0.9) * band(u.x + 0.31, u.y, -1.2, 0.5, 0.14) + vec3(0.72, 0.4, 0.86) * band(u.x + 0.67, u.y, 0.8, 0.62, 0.12) * 0.7;
          gl_FragColor = vec4(c * k * smoothstep(1.0, 0.8, u.y), 1.0);
        }` }));
    aurora.position.y = SEA + 25; scene.add(aurora);
    const auroraU = aurora.material.uniforms;
    // 街灯の明かりと、その足もとの光だまり
    const lampOn = new THREE.MeshBasicMaterial({ toneMapped: false }), lampHue = lin(0xffc26a), lampGeo = new THREE.SphereGeometry(0.33, 16, 12);
    const poolMat = new THREE.MeshBasicMaterial({ map: flakeTex(), color: lin(0xffb45a), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });

    // 正面のゲートの窓：穴に落ちるのは、この窓の中だけ（目の前で、入るかどうかが決まる）。皿の外の、2本の白い柱で示す
    const WIN = HyozanPhys.WIN;
    for (const key of KEYS) {
      const T = TIER[key], Ri = T.k * T.R;
      const lit = new THREE.Mesh(new THREE.RingGeometry(Ri, T.R * 0.97, 40, 1, -(WIN.c + WIN.half), WIN.half * 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false }));
      lit.rotation.x = -Math.PI / 2; lit.position.y = T.y + TOP + 0.04;
      scene.add(lit);
      for (const s of [-1, 1]) {
        const a = WIN.c + s * WIN.half, x = T.R * 1.1 * Math.cos(a), z = T.R * 1.1 * Math.sin(a);
        steel.add(new THREE.CylinderGeometry(0.1, 0.13, 2.7, 10), STEEL, (o) => { o.position.set(x, T.y + 0.75, z); });
        still.add(new THREE.ConeGeometry(0.34, 0.62, 4), lin(0xf08a1c), (o) => { o.position.set(x, T.y + 2.35, z); o.rotation.x = Math.PI; });
        still.add(new THREE.ConeGeometry(0.4, 0.26, 12), NAVY, (o) => { o.position.set(x, T.y + 3.2, z); });
        const bulb = new THREE.Mesh(lampGeo, lampOn); bulb.position.set(x, T.y + 2.82, z); scene.add(bulb);
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), poolMat); pool.rotation.x = -Math.PI / 2; pool.position.set(x * 0.9, T.y + TOP + 0.05, z * 0.9); pool.renderOrder = 3; scene.add(pool);
      }
    }

    // リフター：1段目のUP → 2段目、2段目のUP → 3段目
    const polar = (a, r, y) => new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
    const EN = HyozanPhys.ENTRY, g12 = EN.ramp12 - 0.34, g23 = EN.ramp23 - 0.32;
    const topY = (k) => TIER[k].y + TOP + BALL_R;
    const rampCurves = {
      ramp12: new THREE.CatmullRomCurve3([
        polar(g12, TIER.t1.k * TIER.t1.R + 0.3, topY('t1') + 0.2), polar(g12 + 0.1, TIER.t1.R * 1.12, topY('t1') + 1.0),
        polar(g12 + 0.24, TIER.t2.R + 1.8, TIER.t2.y + 2.8), polar(EN.ramp12, TIER.t2.R - BALL_R * 1.1, topY('t2')),
      ]),
      ramp23: new THREE.CatmullRomCurve3([
        polar(g23, TIER.t2.k * TIER.t2.R + 0.3, topY('t2') + 0.2), polar(g23 + 0.1, TIER.t2.R * 1.12, topY('t2') + 1.0),
        polar(g23 + 0.22, TIER.t3.R + 1.8, TIER.t3.y + 2.6), polar(EN.ramp23, TIER.t3.R - BALL_R * 1.1, topY('t3')),
      ]),
    };
    // 歯車（白い樹脂。軸の穴と、肉ぬき）
    const gearShape = new THREE.Shape(), GT = 14;
    for (let i = 0; i < GT; i++) for (const [f, r] of [[0, 0.82], [0.28, 0.82], [0.4, 1.02], [0.7, 1.02], [0.85, 0.82]]) { const a = ((i + f) / GT) * TAU; gearShape[i + f ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    gearShape.closePath();
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.17, 0, TAU, true); gearShape.holes.push(h); }
    const gearGeo = new THREE.ExtrudeGeometry(gearShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 6 });
    const gearMat = new THREE.MeshStandardMaterial({ color: lin(0xe9eef2), roughness: 0.38 });
    const stepMat = new THREE.MeshStandardMaterial({ color: lin(0x2a69b8), roughness: 0.35 });
    const belts = ['ramp12', 'ramp23'].map((k) => {
      const cv = rampCurves[k], n = 20;
      const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, 0.14, 0.42), stepMat, n);
      steps.castShadow = true; steps.frustumCulled = false; scene.add(steps);
      for (const s of [-1, 1]) {                                // 側面のレール（歯つき）
        const pts = [];
        for (let i = 0; i <= 24; i++) { const u = i / 24, p = cv.getPointAt(u), t = cv.getTangentAt(u), l = Math.hypot(t.x, t.z) || 1; pts.push(new THREE.Vector3(p.x - (t.z / l) * 0.86 * s, p.y - 0.42, p.z + (t.x / l) * 0.86 * s)); }
        const rail = new THREE.CatmullRomCurve3(pts);
        still.add(new THREE.TubeGeometry(rail, 48, 0.17, 6, false), WHITE);
        for (let i = 1; i < 30; i++) { const p = rail.getPointAt(i / 30), t = rail.getTangentAt(i / 30); still.add(new THREE.BoxGeometry(0.16, 0.34, 0.16), STEEL, (o) => { o.position.set(p.x, p.y - 0.18, p.z); o.lookAt(p.x + t.x, p.y - 0.18 + t.y, p.z + t.z); }); }
      }
      const gears = [];
      for (const u of [0.42, 0.72]) for (const s of [-1, 1]) {   // 折り返しの歯車
        const p = cv.getPointAt(u), t = cv.getTangentAt(u), l = Math.hypot(t.x, t.z) || 1, w = new THREE.Mesh(gearGeo, gearMat), h = new THREE.Group();
        h.position.set(p.x - (t.z / l) * 1.12 * s, p.y - 0.75, p.z + (t.x / l) * 1.12 * s);
        h.rotation.y = Math.atan2(-t.z, t.x); h.add(w); w.castShadow = true; scene.add(h); gears.push(w);
        if (k === 'ramp12') steel.add(new THREE.CylinderGeometry(0.13, 0.13, h.position.y + 5, 10), STEEL, (o) => { o.position.set(h.position.x, (h.position.y - 5) / 2, h.position.z); });
      }
      return { cv, steps, n, gears };
    });

    rock.mesh(iceMat, scene); still.mesh(acrylic, scene); steel.mesh(steelMat, scene);

    // ペンギン：氷の上の、見物人
    const penguins = [];
    {
      const pb = bin(), ink = lin(0x18233d), belly = lin(0xf4efe2), orange = lin(0xe8892a);
      const ball = (sx, sy, sz, x, y, z, c, rz = 0) => pb.add(new THREE.SphereGeometry(1, 18, 14), c, (o) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.z = rz; });
      pb.add(new THREE.LatheGeometry([[0, 0], [0.5, 0.03], [0.68, 0.35], [0.66, 0.75], [0.52, 1.15], [0.45, 1.4], [0.47, 1.62], [0.36, 1.88], [0, 2.0]].map((p) => new THREE.Vector2(p[0], p[1])), 22), ink);
      ball(0.5, 0.62, 0.3, 0, 0.68, 0.42, belly);
      ball(0.2, 0.21, 0.12, -0.17, 1.62, 0.39, belly); ball(0.2, 0.21, 0.12, 0.17, 1.62, 0.39, belly);
      ball(0.06, 0.075, 0.05, -0.15, 1.64, 0.5, ink); ball(0.06, 0.075, 0.05, 0.15, 1.64, 0.5, ink);
      pb.add(new THREE.ConeGeometry(0.13, 0.36, 8), orange, (o) => { o.position.set(0, 1.5, 0.6); o.rotation.x = Math.PI / 2; });
      ball(0.1, 0.46, 0.22, -0.7, 0.82, 0, ink, -0.35); ball(0.1, 0.46, 0.22, 0.7, 0.82, 0, ink, 0.35);
      ball(0.24, 0.09, 0.32, -0.27, 0.04, 0.3, orange); ball(0.24, 0.09, 0.32, 0.27, 0.04, 0.3, orange);
      const first = pb.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.6 }), scene);
      for (const [x, y, z, s, ry] of [[-11.2, -1.25, 13.0, 0.95, 0.5], [11.3, -1.3, 12.6, 1.05, -0.6], [9.5, -1.25, 14.0, 0.75, -0.2], [-15, SEA + 0.35, 19, 1.0, 0.7]]) {
        const p = penguins.length ? first.clone() : first;
        p.position.set(x, y, z); p.scale.setScalar(s); p.rotation.y = ry; if (penguins.length) scene.add(p); penguins.push(p);
      }
    }
    const CENTER = { lift: [TIER.t2.y + 1.2, TIER.t3.y + 2.4], column: [TIER.t3.y + 0.9, TIER.t4.y + 3.2], center2: [TIER.t2.y + 5.2, TIER.t2.y + 5.2] };

    // ボールのまわりの光の輪：奥の壁や穴の板に隠れても、ボールの居場所が分かる（手前に重ねて描く）
    const haloTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,190,80,0.0)'); gr.addColorStop(0.45, 'rgba(255,170,50,0.0)'); gr.addColorStop(0.62, 'rgba(255,200,90,0.95)'); gr.addColorStop(0.8, 'rgba(255,150,40,0.35)'); gr.addColorStop(1, 'rgba(255,140,30,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); return t;
    })();
    // ホールドされたボール：2段目の穴の中に、そのまま残る（皿といっしょに回る）
    const E2 = layout('t2');
    const holdPos = tables.t2.map((c, i) => {
      const am = -Math.PI / 2 + (E2[i] + E2[i + 1]) / 2, r = TIER.t2.k * TIER.t2.R + 0.55;       // 穴の口（壁の外側）。ここで、ボールが埋まって、残る
      return [r * Math.cos(am), r * Math.sin(am)];
    });
    const ballGeo = new THREE.SphereGeometry(BALL_R, 32, 24);
    const ballMat = new THREE.MeshStandardMaterial({ map: ballTex(), roughness: 0.16, metalness: 0, emissive: lin(0x5a2000) });      // 帯があるので、転がっているのが分かる
    const heldBalls = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(ballGeo, ballMat);
      m.visible = false; m.castShadow = true;
      m.scale.setScalar(1.9);                                  // 動いているボールと、同じ大きさ・同じ色（同じボールが、残っている）
      const hh = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0x66e0ff, transparent: true, depthTest: false, depthWrite: false, opacity: 0.85, blending: THREE.AdditiveBlending }));
      hh.renderOrder = 49; hh.scale.setScalar(3.6); hh.visible = false; m.userData.halo = hh;
      groups.t2.add(m); groups.t2.add(hh);
      return m;
    });

    // 雪（ブリザードラッシュのときは、激しく）
    const NS = 280, sp0 = new Float32Array(NS * 3);
    for (let i = 0; i < NS; i++) sp0.set([(Math.random() - 0.5) * 44, Math.random() * 26 - 3, (Math.random() - 0.5) * 44], i * 3);
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(sp0, 3));
    const snowMat = new THREE.PointsMaterial({ size: 0.42, map: flakeTex(), color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    scene.add(new THREE.Points(snowGeo, snowMat));

    // ボール
    const halos = [0, 1, 2, 3].map(() => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthTest: false, depthWrite: false, opacity: 0.5, blending: THREE.AdditiveBlending }));
      s.visible = false; s.renderOrder = 50; scene.add(s); return s;
    });
    const ballPool = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(ballGeo, ballMat);
      m.visible = false; m.castShadow = true;
      m.scale.setScalar(1.9);                                 // 穴に入るところが見やすいように、少し大きく
      scene.add(m);
      return m;
    });

    const camPos = new THREE.Vector3(0, 10, 56), camLook = new THREE.Vector3(0, 6.5, 0);
    camera.position.copy(camPos);
    const v = new THREE.Vector3(), tmp = new THREE.Vector3(), spin = new THREE.Quaternion();

    let warm = null;
    function render(a) {
      const dt = Math.min(0.05, a.dt || 0.016);
      for (const k of KEYS) groups[k].rotation.y = -a.wheelRot * TIER[k].spd;
      scene.updateMatrixWorld();

      // 表示板の後ろの光：正面の窓の前だけ、明るい。選ばれた穴は、点滅する
      for (const k of KEYS) {
        const rotK = a.wheelRot * TIER[k].spd;
        pockets[k].forEach((p, i) => {
          const wd = Math.abs((((p.am + rotK - HyozanPhys.WIN.c + Math.PI) % TAU) + TAU) % TAU - Math.PI);
          const on = k === a.curKey && i === a.hi, blink = 0.5 + 0.5 * Math.sin(a.now / 90);
          let e = wd < HyozanPhys.WIN.half + 0.12 ? 0.74 : 0.36;
          if (p.lvl >= 2) e += 0.14 * (1 + Math.sin(a.now / 260 + i));
          if (on) e = 0.35 + 0.9 * blink;
          p.plate.emissiveIntensity += (e - p.plate.emissiveIntensity) * (on ? 1 : 0.2);
          p.rec.emissiveIntensity = on ? 0.4 + 1.6 * blink : 0.62;
          p.trim.emissiveIntensity = on ? 0.3 + 1.2 * blink : 0.12;
        });
        if (signs[k]) {                                            // 遊んでいる間は、段の札を、消す（ボールを遮らないように）
          const hide = a.playing && (a.camMode === 'drama' || a.camMode === 'follow');
          signs[k].material.opacity += ((hide ? 0 : 1) - signs[k].material.opacity) * 0.15;
        }
      }
      heldBalls.forEach((m, i) => {
        const idx = a.slots && a.slots[i];
        m.visible = idx !== undefined;
        if (m.visible) {
          m.position.set(holdPos[idx][0], TOP + BALL_R, holdPos[idx][1]);
          const hh = m.userData.halo; hh.visible = true; hh.position.copy(m.position); hh.scale.setScalar(3.4 + 0.5 * Math.sin(a.now / 220 + i));
        } else if (m.userData.halo) m.userData.halo.visible = false;
      });

      // ふちの電球：3つおきに、順に点く（ラッシュ中は、金色が混ざって、速い）
      const step = Math.floor(a.now / (a.rush ? 90 : 170));
      for (const L of bulbs) {
        for (let q = 0; q < L.n; q++) L.mesh.setColorAt(q, (((q - step) % 4) + 4) % 4 === 0 ? (a.rush && q % 2 ? BULB.gold : BULB.on) : BULB.off);
        L.mesh.instanceColor.needsUpdate = true;
      }
      // リフター：段が上へ動き、歯車が回る
      const phase = (a.now / 1000) * BELT_SPEED;
      for (const B of belts) {
        for (let q = 0; q < B.n; q++) {
          const u = (q / B.n + phase) % 1, p = B.cv.getPointAt(u), t = B.cv.getTangentAt(u);
          dummy.position.copy(p); dummy.position.y -= 0.62; dummy.up.set(0, 1, 0); dummy.scale.setScalar(1);
          dummy.lookAt(tmp.copy(dummy.position).add(t)); dummy.updateMatrix();
          B.steps.setMatrixAt(q, dummy.matrix);
        }
        B.steps.instanceMatrix.needsUpdate = true;
        for (const w of B.gears) w.rotation.z = -phase * 9;
      }
      penguins.forEach((q, i) => { q.rotation.z = 0.07 * Math.sin(a.now / 420 + i * 1.7); });
      const through = (a.balls || []).some((b) => b.kind === 'column');                       // ボールが、氷山の頂の中を通るとき：頂を、透かす
      peakMat.opacity += ((through ? 0.3 : 1) - peakMat.opacity) * 0.2;

      // 海・オーロラ・街灯
      const ts = a.now / 1000;
      waveTex.offset.set(ts * 0.006, ts * 0.011);
      auroraU.t.value = (auroraU.t.value + dt * (a.rush ? 4 : 1)); auroraU.k.value += ((a.rush ? 0.95 : 0.55) - auroraU.k.value) * 0.03;
      const flick = 1.55 + 0.1 * Math.sin(ts * 2.3) + 0.05 * Math.sin(ts * 5.1);
      lampOn.color.copy(lampHue).multiplyScalar(flick);

      // 雪
      const fall = a.rush ? 10 : 1.6;
      const p = snowGeo.attributes.position;
      for (let i = 0; i < NS; i++) {
        let y = p.getY(i) - fall * dt * (0.6 + (i % 5) * 0.2);
        if (y < -3) y = 23;
        p.setY(i, y);
        if (a.rush) p.setX(i, p.getX(i) + 4 * dt);
      }
      p.needsUpdate = true;
      snowMat.opacity = a.rush ? 1 : 0.75;

      // ボール（最大4つ。複数球抽選では、同時に皿に乗って転がる）
      const list = a.balls || (a.ball ? [a.ball] : []);
      let pos = null;
      ballPool.forEach((mesh, bi) => {
        const b = list[bi];
        if (!b) { mesh.visible = false; halos[bi].visible = false; return; }
        const T = TIER[b.tier], g = groups[b.tier];
        let bp;
        if (b.mode === 'roll') {                                   // 皿の上：物理計算で動いた位置（皿の座標）
          const settle = b.done ? Math.min(1, b.settleP * 1.4) : 0;
          bp = g.localToWorld(new THREE.Vector3(b.x, TOP + BALL_R + b.hop * 0.4 - 0.2 * settle, b.z));
        } else {                                                    // 皿のあいだ：エスカレーターや、中央の柱を通る
          const p2 = Math.min(1, Math.max(0, b.p)), s = p2 * p2 * (3 - 2 * p2);
          const rEnd = b.inner ? T.R * T.k + BALL_R * 1.1 + 0.15 : T.R - BALL_R * 1.1;
          const phiL = b.phiWorld - a.wheelRot * T.spd;
          const end = g.localToWorld(new THREE.Vector3(rEnd * Math.cos(phiL), TOP + BALL_R, rEnd * Math.sin(phiL)));
          if (b.kind === 'ramp12' || b.kind === 'ramp23') {
            bp = rampCurves[b.kind].getPointAt(Math.min(0.999, p2)).clone();   // 一定の速さで、上へ
            bp.y += 0.45;                                                       // ボールは、段の上に乗る（段に隠れない）
          } else if (b.kind === 'launch') {
            bp = new THREE.Vector3(0, 3, 24).lerp(end, s);
            bp.y += 2.6 * Math.sin(Math.PI * p2);
          } else {
            const [y0, yPeak] = CENTER[b.kind];
            if (p2 < 0.55) { const u = p2 / 0.55; bp = new THREE.Vector3(0, y0 + (yPeak - y0) * (1 - (1 - u) * (1 - u)), 0); }
            else { const u = (p2 - 0.55) / 0.45; bp = new THREE.Vector3(end.x * u, yPeak + (end.y - yPeak) * u * u, end.z * u); }
          }
        }
        if (mesh.visible) {
          const dx = bp.x - mesh.position.x, dz = bp.z - mesh.position.z, d = Math.hypot(dx, dz);
          if (d > 1e-4) mesh.quaternion.premultiply(spin.setFromAxisAngle(tmp.set(dz / d, 0, -dx / d), d / (BALL_R * 1.9)));      // 進んだ分だけ、転がる
        }
        mesh.position.copy(bp);
        mesh.visible = true;
        const hl = halos[bi];
        hl.position.copy(bp); hl.visible = true;
        hl.material.opacity += ((bp.z > 4 ? 0.22 : 0.8) - hl.material.opacity) * 0.15;          // 光の輪は、ボールが氷の陰にいるときだけ、はっきり
        hl.scale.setScalar((3.6 + 0.5 * Math.sin(a.now / 140 + bi)) * (b.mode === 'roll' && b.done ? 0.7 : 1));
        if (bi === 0) pos = bp;
      });

      // カメラ（プレイヤーの席側＝正面の外側に、固定。画面酔いしないよう、タワーの周りは回らず、ゆっくり、なめらかに動く）
      const sm = (x) => x * x * (3 - 2 * x);
      let tp, tl;
      if (a.camMode === 'top') { tp = [0, 70, 0.01]; tl = [0, 6, 0]; }
      else if ((a.camMode === 'drama' || a.camMode === 'follow') && a.playing) {
        const [dist, hgt, lz] = DRAMA[a.curKey] || DRAMA.t1;
        const Ty = TIER[a.curKey].y;
        tp = [0, Ty + hgt, dist]; tl = [0, Ty + (a.curKey === 't1' ? 0.1 : 1.2), lz];     // 1段目は、少し下を見る（皿の手前の半分も、画面に入れる）
        if (a.focus > 0.01 && pos) {                                    // ボールに寄る：正面から動かさず、ボールの左右・高さに、少しだけ合わせる
          const f = sm(Math.min(1, a.focus));
          const near = a.camMode === 'follow' ? 0.85 : 0.78;            // 寄る距離（元の距離との割合）。近づきすぎると、ボールの動きが大きく見えて酔いやすい
          tp = [tp[0] + (pos.x * 0.15 - tp[0]) * f, tp[1] + (Math.max(pos.y, TIER[a.curKey].y) + 2.8 - tp[1]) * f, tp[2] + (dist * near - tp[2]) * f];
          tl = [tl[0] + (pos.x * 0.4 - tl[0]) * f, tl[1] + (pos.y + 0.4 - tl[1]) * f, tl[2] + (Math.max(pos.z, lz * 0.6) * 0.5 + lz * 0.5 - tl[2]) * f];
          if (a.camMode === 'follow') {                                  // ボール追尾：ボールを、画面の中央付近に、ずっと入れる
            tp[0] = pos.x * 0.85; tl[0] = pos.x;
            tl[1] = Math.max(pos.y, Ty) + 0.8;
            tl[2] = tl[2] * 0.5 + pos.z * 0.5;
          }
        }
      } else { tp = [0, 10, 56]; tl = [0, 6.5, 0]; }
      // なめらかに：位置はゆっくり、見る先は少し速く。動く速さにも上限をつける
      const fl = a.camMode === 'follow';                                // 追尾モードは、強め（それでも、タワーの周りは、回らない）
      const kPos = 1 - Math.exp(-(fl ? 3.4 : 1.6) * dt), kLook = 1 - Math.exp(-(fl ? 4.6 : 1.5) * dt);
      v.set(tp[0], tp[1], tp[2]).sub(camPos).multiplyScalar(kPos);
      const maxStep = (fl ? 15 : 7) * dt;
      if (v.length() > maxStep) v.setLength(maxStep);
      camPos.add(v);
      tmp.set(tl[0], tl[1], tl[2]).sub(camLook).multiplyScalar(kLook);
      const maxLook = (fl ? 13 : 6) * dt;                       // 見る先も、動く速さに上限
      if (tmp.length() > maxLook) tmp.setLength(maxLook);
      camLook.add(tmp);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      const fovT = (a.camMode === 'drama' || a.camMode === 'follow') && a.playing ? 52 : 38;
      if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-2 * dt)); camera.updateProjectionMatrix(); }

      fitRes();
      if (!warm) warm = Pusher3D.kit.brew(renderer, scene, camera);
      if (warm()) { fin.render(shot); fin.pace(); }
      return pos ? [pos.x, pos.y, pos.z] : null;
    }

    return { render };
  }

  return { create };
})();
