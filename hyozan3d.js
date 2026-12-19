'use strict';

/*
 * 氷山クルーンの3D表示（Three.js）。実機の映像を見て作った、氷の3段のクルーンと、天井のルーレット。
 *   ・皿は、手前に青いLEDのふちがある、広いみぞ（トラック）。ボールは、このトラックを回る。
 *   ・穴は、奥（内側）の壁に開いていて、氷のブロックで仕切られている。穴の上に、表示板（HOLD×3、OUT など）。
 *   ・UP は、氷の塔が両側に立つゲート。入ったボールは、エスカレーター（スロープ）で次の段へ上がる。
 *   ・カメラは、プレイヤーの席から、少し見上げる位置。
 * ボールの行き先は、hyozan-phys.js の物理計算が決める。ここは、その位置を3D空間に描くだけ。
 */
const Hyozan3D = (() => {
  const TAU = Math.PI * 2;
  // 皿の大きさ・高さ・内側の壁の比率・回る速さ
  const TIER = {
    t1: { R: 15, y: 0, k: 0.52, wall: 3.2, spd: 0.7 },
    t2: { R: 11.2, y: 4.8, k: 0.5, wall: 3.0, spd: -0.9 },
    t3: { R: 7.8, y: 9.2, k: 0.48, wall: 2.8, spd: 1.2 },
    t4: { R: 4.8, y: 13.2, k: 0.42, wall: 2.2, spd: -1.7 },
  };
  const KEYS = ['t1', 't2', 't3', 't4'];
  // 段ごとの色（実機は、どの段も、氷の青白。派手な色分けはしない）
  const THEME = {
    t1: { floor: 0xcfeaff, emis: 0x0a2a55, rim: 0xa8e8f6, led: [0.3, 0.8, 1.0], wall: 0xbfeaff, inner: 0xdff3ff },
    t2: { floor: 0xcfeaff, emis: 0x0a2a55, rim: 0xa8e8f6, led: [0.3, 0.8, 1.0], wall: 0xbfeaff, inner: 0xdff3ff },
    t3: { floor: 0xcfeaff, emis: 0x0a2a55, rim: 0xa8e8f6, led: [0.3, 0.8, 1.0], wall: 0xbfeaff, inner: 0xdff3ff },
    t4: { floor: 0xcfeaff, emis: 0x0a2a55, rim: 0xa8e8f6, led: [0.3, 0.8, 1.0], wall: 0xbfeaff, inner: 0xdff3ff },
  };
  const BALL_R = 0.45, TOP = 0.35, WALL_H = 1.5;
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
  // 穴の色（公式の遊びかたの色）：UP＝1段目は銀、2段目は桃／HOLD＝水色／ブリザードラッシュ＝銀の氷柱
  const holeColor = (key, c, lvl, fill) => {
    if (c.t === 'UP') return key === 't1' ? 0xdfe9f7 : 0xff7ac8;
    if (c.t === 'H') return 0x4fd8ff;
    if (c.t === 'RUSH') return 0xe8fbff;
    if (key === 't4') return c.t === 'END' ? 0xe24a2c : 0x2fd6b0;
    return lvl >= 1 ? 0xffd040 : null;
  };
  const BELT_SPEED = 0.55;                               // エスカレーターの動く速さ（1秒あたりの割合）

  const texCache = new Map();
  function plateTex(text, accent, tag) {
    const key = `${text}|${accent}|${tag || ''}`;
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas');
    c.width = 192; c.height = 112;
    const x = c.getContext('2d');
    x.beginPath(); x.roundRect(8, 8, 176, 96, 18);
    x.fillStyle = tag === '終了' ? 'rgba(120,20,32,.97)' : 'rgba(244,252,255,.95)'; x.fill();
    x.lineWidth = 10; x.strokeStyle = accent; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (tag) {                                                    // 天井：上に小さく「継続／終了」、下に、倍率
      x.font = '900 30px system-ui, sans-serif';
      x.fillStyle = tag === '終了' ? '#ffd0d6' : '#0a7a66'; x.fillText(tag, 96, 36);
      x.font = `900 ${text.length > 2 ? 40 : 50}px system-ui, sans-serif`;
      x.fillStyle = tag === '終了' ? '#ffffff' : '#12306a'; x.fillText(text, 96, 76);
    } else {
      x.font = `900 ${text.length > 2 ? 46 : 60}px system-ui, sans-serif`;
      x.fillStyle = '#12306a'; x.fillText(text, 96, 60);
    }
    const t = new THREE.CanvasTexture(c);
    texCache.set(key, t);
    return t;
  }

  function emojiTex(ch) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '96px system-ui, sans-serif';
    x.fillText(ch, 64, 70);
    return new THREE.CanvasTexture(c);
  }

  function bubbleTex(text) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 112;
    const x = c.getContext('2d');
    x.lineJoin = 'round';
    x.beginPath(); x.roundRect(10, 8, 236, 70, 20);
    x.fillStyle = '#ffd84d'; x.fill();
    x.lineWidth = 8; x.strokeStyle = '#1559d8'; x.stroke();
    x.beginPath(); x.moveTo(40, 76); x.lineTo(70, 106); x.lineTo(96, 76); x.closePath();
    x.fillStyle = '#ffd84d'; x.fill(); x.stroke();
    x.fillStyle = '#14307a'; x.font = '900 44px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 44);
    return new THREE.CanvasTexture(c);
  }

  function create({ canvas, W, H, tables, cellStyle, layout, onLost }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (onLost) onLost(); });

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 220);
    scene.add(new THREE.AmbientLight(0x8fb4ff, 0.7));
    const sun = new THREE.DirectionalLight(0xffffff, 0.6);
    sun.position.set(6, 28, 30);
    scene.add(sun);
    const glow = new THREE.PointLight(0x4fe6ff, 1.3, 90);
    glow.position.set(0, 12, 10);
    scene.add(glow);

    const iceMat = new THREE.MeshStandardMaterial({ color: 0xdff3ff, roughness: 0.35, metalness: 0.05 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xcfeaff, roughness: 0.3, metalness: 0.1, emissive: 0x0a2a55 });
    const wallMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0a1c44, roughness: 0.7, emissive: 0x04102a });
    const groups = {}, pockets = {}, leds = [], bubbles = {};

    for (const key of KEYS) {
      const T = TIER[key], cells = tables[key], n = cells.length, E = layout(key);
      const Ri = T.k * T.R;
      const g = new THREE.Group();
      g.position.y = T.y;
      scene.add(g);
      groups[key] = g;
      pockets[key] = [];

      const TH = THEME[key];
      const tIce = iceMat.clone(); tIce.color.set(TH.inner);
      const tFloor = floorMat.clone(); tFloor.color.set(TH.floor); tFloor.emissive.set(TH.emis);
      const tWall = wallMat.clone(); tWall.color.set(TH.wall);
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(T.R, T.R * 1.04, 0.7, 64), tIce));        // 皿の土台（氷）
      const floor = new THREE.Mesh(new THREE.RingGeometry(Ri, T.R * 0.99, 64, 1), tFloor);        // トラック（ボールが回る床）
      floor.rotation.x = -Math.PI / 2; floor.position.y = TOP + 0.01;
      g.add(floor);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(Ri, 48), darkMat);                       // 内側の暗がり
      hole.rotation.x = -Math.PI / 2; hole.position.y = TOP + 0.02;
      g.add(hole);
      // 内側の壁（穴が開いている）と、上のふち
      const iw = new THREE.Mesh(new THREE.CylinderGeometry(Ri, Ri, WALL_H, 64, 1, true), iceMat);
      iw.material = tIce.clone(); iw.material.side = THREE.DoubleSide;
      iw.position.y = TOP + WALL_H / 2;
      g.add(iw);
      const cap = new THREE.Mesh(new THREE.TorusGeometry(Ri, 0.16, 8, 64), new THREE.MeshBasicMaterial({ color: TH.rim }));
      cap.rotation.x = Math.PI / 2; cap.position.y = TOP + WALL_H;
      g.add(cap);

      cells.forEach((c, i) => {
        const a0 = E[i] - Math.PI / 2, a1 = E[i + 1] - Math.PI / 2, am = (a0 + a1) / 2;
        const arc = Ri * (a1 - a0);
        const [fill] = cellStyle(c);
        const ow = Math.max(0.7, arc * 0.7);
        const yawOf = (a) => Math.PI / 2 - a;
        // 穴（暗いくぼみ）
        const rec = new THREE.Mesh(new THREE.BoxGeometry(ow, WALL_H * 0.7, 1.1), darkMat.clone());
        rec.position.set((Ri - 0.05) * Math.cos(am), TOP + WALL_H * 0.35, (Ri - 0.05) * Math.sin(am));
        rec.rotation.y = yawOf(am);
        g.add(rec);
        // 穴の前の、色のしるし
        const accMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(fill) });
        const acc = new THREE.Mesh(new THREE.BoxGeometry(ow, 0.1, 0.34), accMat);
        acc.position.set((Ri + 0.42) * Math.cos(am), TOP + 0.06, (Ri + 0.42) * Math.sin(am));
        acc.rotation.y = yawOf(am);
        g.add(acc);
        pockets[key].push({ rec: rec.material, acc: accMat, base: new THREE.Color(fill) });
        // 氷のブロック（穴と穴のしきり）
        const bw = Math.max(0.4, arc * 0.26);
        const blk = new THREE.Mesh(new THREE.BoxGeometry(bw, WALL_H * 1.05, 1.15), tIce);
        blk.position.set(Ri * Math.cos(a0), TOP + WALL_H * 0.52, Ri * Math.sin(a0));
        blk.rotation.y = yawOf(a0);
        g.add(blk);
        // 表示板（HOLD ×3、OUT など。いつもカメラの方を向く）
        const lvl = goodLevel(key, c);
        const hc = holeColor(key, c, lvl, fill);
        const accent = hc !== null ? '#' + new THREE.Color(hc).getHexString() : '#' + new THREE.Color(fill).getHexString();
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: plateTex(c.label, accent, key === 't4' ? (c.t === 'END' ? '終了' : '継続') : null), transparent: true, depthWrite: false }));
        const ps = Math.max(1.0, Math.min(2.3, ow * 1.15)) * (lvl >= 3 ? 1.35 : lvl === 2 ? 1.12 : 1);
        sp.scale.set(ps, ps * 0.58, 1);
        sp.position.set((Ri + 0.15) * Math.cos(am), TOP + WALL_H + 0.7, (Ri + 0.15) * Math.sin(am));
        g.add(sp);
        const pk = pockets[key][pockets[key].length - 1];
        pk.sp = sp; pk.am = am; pk.lvl = lvl;
        if (lvl >= 1) {                                          // 効果のいい穴：光の柱と、光る足もと
          const bh = lvl >= 3 ? 7.5 : lvl === 2 ? 5 : 3.6;
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, lvl >= 3 ? 1.0 : 0.75, bh, 16, 1, true),
            new THREE.MeshBasicMaterial({ color: hc, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
          beam.position.set((Ri + 0.15) * Math.cos(am), TOP + WALL_H + 0.3 + bh / 2, (Ri + 0.15) * Math.sin(am));
          g.add(beam);
          pk.beam = beam;
          pk.acc.color.set(hc); pk.base = new THREE.Color(hc);
        }
        if (key === 't2' && c.t === 'H') {                       // ホールドの穴：ガラスのかご（ボールが残る）。屋根と、むらさきの光る柱
          const cage = new THREE.Mesh(new THREE.BoxGeometry(ow * 1.02, 1.5, 1.7), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
          cage.position.set((Ri - 0.5) * Math.cos(am), TOP + 0.95, (Ri - 0.5) * Math.sin(am));
          cage.rotation.y = yawOf(am);
          g.add(cage);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(ow * 1.1, 0.14, 1.9), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }));
          roof.position.set((Ri - 0.4) * Math.cos(am), TOP + 1.78, (Ri - 0.4) * Math.sin(am));
          roof.rotation.y = yawOf(am);
          g.add(roof);
        }
        // UP のゲート：両側に氷の塔
        if (c.t === 'UP' && (key === 't1' || key === 't2')) {
          for (const s of [-1, 1]) {
            const aa = am + s * (a1 - a0) * 0.62;
            const tw = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0xe8f6ff, roughness: 0.2, metalness: 0.3, emissive: 0x1a3a66 }));
            tw.position.set((Ri + 0.2) * Math.cos(aa), TOP + 1.4, (Ri + 0.2) * Math.sin(aa));
            g.add(tw);
          }
          const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(1.5, ow * 0.62), 0.09, 8, 28), new THREE.MeshBasicMaterial({ color: key === 't1' ? 0xdfe9f7 : 0xff7ac8 }));
          ring.rotation.x = Math.PI / 2;
          ring.position.set((Ri + 1.1) * Math.cos(am), TOP + 0.35, (Ri + 1.1) * Math.sin(am));
          g.add(ring);
        }
      });

      if (key === 't2') {                                       // 2段目は「流氷型」：皿のまわりに、ぎざぎざの氷の塊と、浮かぶ氷
        let sd = 7;
        const fg = new THREE.Group(); fg.position.y = T.y; scene.add(fg);        // 皿といっしょには回らない（正面の窓をふさがない）
        const rnd2 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        const shardMat = new THREE.MeshStandardMaterial({ color: 0xdff3ff, roughness: 0.3, metalness: 0.1, emissive: 0x0a2a55, transparent: true, opacity: 0.85 });
        for (let q = 0; q < 26; q++) {
          const a0 = (q / 26) * TAU + rnd2() * 0.15, rr = T.R * (1.0 + rnd2() * 0.1), hh = 0.8 + rnd2() * 2.2;
          if (Math.abs(((a0 - Math.PI / 2 + Math.PI) % TAU + TAU) % TAU - Math.PI) < 0.8) continue;     // 正面の窓の前は、あける（ボールが見える）
          const sh = new THREE.Mesh(new THREE.ConeGeometry(0.35 + rnd2() * 0.5, hh, 5), shardMat);
          sh.position.set(rr * Math.cos(a0), TOP + hh / 2 - 0.1, rr * Math.sin(a0));
          sh.rotation.set((rnd2() - 0.5) * 0.5, rnd2() * 3, (rnd2() - 0.5) * 0.5);
          fg.add(sh);
        }
        for (let q = 0; q < 9; q++) {                           // 皿のふちから、はみ出す、平たい氷
          const a0 = rnd2() * TAU, rr = T.R * (1.02 + rnd2() * 0.18);
          if (Math.sin(a0) > 0.1) continue;                      // 手前側には、置かない（ボールと穴が、見える）
          const fl = new THREE.Mesh(new THREE.BoxGeometry(1.4 + rnd2() * 2.2, 0.5, 1.2 + rnd2() * 1.8), tIce);
          fl.position.set(rr * Math.cos(a0), -0.05 - rnd2() * 0.5, rr * Math.sin(a0));
          fl.rotation.y = rnd2() * 3;
          fg.add(fl);
        }
      }
      // ガラスの外壁と、手前の青いLED（流れるように光る）
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(T.R, T.R, T.wall, 64, 1, true), tWall);
      wall.position.y = TOP + T.wall / 2;
      g.add(wall);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(T.R, 0.1, 8, 80), new THREE.MeshBasicMaterial({ color: TH.rim }));
      rim.rotation.x = Math.PI / 2; rim.position.y = TOP + T.wall;
      g.add(rim);
      const nl = Math.round(T.R * 3.6), pos = new Float32Array(nl * 3), cc = new Float32Array(nl * 3);
      for (let k = 0; k < nl; k++) { const a = (k / nl) * TAU; pos.set([T.R * 1.07 * Math.cos(a), 0.1, T.R * 1.07 * Math.sin(a)], k * 3); }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      lg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      g.add(new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      leds.push({ geo: lg, n: nl, col: TH.led });

      if (key !== 't4') {
        const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(`${key.slice(1)}段目`), transparent: true, depthWrite: false }));
        b.scale.set(5.2, 2.27, 1);
        b.position.set(-T.R * 0.86, T.y + 3.4, T.R * 0.55);
        scene.add(b);
        bubbles[key] = b;
      }
    }

    // 正面のゲートの窓：穴に落ちるのは、この窓の中だけ（目の前で、入るかどうかが決まる）
    const WIN = HyozanPhys.WIN;
    for (const key of KEYS) {
      const T = TIER[key], Ri = T.k * T.R;
      const decal = new THREE.Mesh(new THREE.RingGeometry(Ri, T.R * 0.99, 40, 1, -(WIN.c + WIN.half), WIN.half * 2), new THREE.MeshBasicMaterial({ color: 0x66f0ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      decal.rotation.x = -Math.PI / 2; decal.position.y = T.y + TOP + 0.04;
      scene.add(decal);
      for (const s of [-1, 1]) {
        const a = WIN.c + s * WIN.half, post = new THREE.Mesh(new THREE.BoxGeometry(0.2, WALL_H + 1.6, 0.2), new THREE.MeshBasicMaterial({ color: 0x8ff6ff }));
        post.position.set((Ri + 0.7) * Math.cos(a), T.y + TOP + (WALL_H + 1.6) / 2, (Ri + 0.7) * Math.sin(a));
        scene.add(post);
      }
    }

    // ゲート：1段目のUP → スロープ（エスカレーター）→ 2段目、2段目のUP → リフター → 3段目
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
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.07, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.25, metalness: 0.3 });
    const cleatMat = new THREE.MeshStandardMaterial({ color: 0xffe9a0, roughness: 0.4, emissive: 0x4a3a10 });
    const belts = [];
    for (const k of ['ramp12', 'ramp23']) {
      const cv = rampCurves[k];
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 40, 1.05, 10, false), tubeMat));
      // ベルト（エスカレーターの段）：ボールといっしょに、上へ動く
      const cleats = [];
      for (let i = 0; i < 22; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.26), cleatMat);
        scene.add(m); cleats.push(m);
      }
      // 手すり
      for (const s of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 24; i++) { const u = i / 24, p = cv.getPointAt(u), t = cv.getTangentAt(u); pts.push(new THREE.Vector3(p.x - t.z * 0.8 * s, p.y + 0.2, p.z + t.x * 0.8 * s)); }
        scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.07, 6, false), railMat));
      }
      belts.push({ cv, cleats });
    }
    // 発射口
    const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6, 12, 1, true), tubeMat);
    chute.rotation.x = Math.PI / 2 - 0.2; chute.position.set(0, 2.2, 21.5);
    scene.add(chute);
    const CENTER = { lift: [TIER.t2.y + 1.2, TIER.t3.y + 2.4], column: [TIER.t3.y + 0.9, TIER.t4.y + 3.2], center2: [TIER.t2.y + 5.2, TIER.t2.y + 5.2] };

    // 中央の氷の柱、天井の氷柱、ペンギン
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 17, 16), new THREE.MeshStandardMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.3, roughness: 0.2 }));
    col.position.y = 7.5; scene.add(col);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    spire.position.y = TIER.t4.y + 5.2; scene.add(spire);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(TIER.t1.R * 1.05, TIER.t1.R * 1.3, 2.4, 48), new THREE.MeshStandardMaterial({ color: 0xa9ddf5, roughness: 0.5 }));
    base.position.y = -1.5; scene.add(base);
    const pen = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex('🐧'), transparent: true, depthWrite: false }));
    pen.scale.set(2.2, 2.2, 1);
    pen.position.set(0, TIER.t2.y + TOP + 1.5, 0);
    scene.add(pen);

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
    const heldBalls = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 28, 20), new THREE.MeshStandardMaterial({ color: 0xff9a1a, metalness: 0.45, roughness: 0.28, emissive: 0x8a3c00 }));
      m.visible = false;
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
    const snowMat = new THREE.PointsMaterial({ size: 0.2, color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    scene.add(new THREE.Points(snowGeo, snowMat));

    // ボール
    const halos = [0, 1, 2, 3].map(() => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthTest: false, depthWrite: false, opacity: 0.7, blending: THREE.AdditiveBlending }));
      s.visible = false; s.renderOrder = 50; scene.add(s); return s;
    });
    const ballPool = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 28, 20), new THREE.MeshStandardMaterial({ color: 0xff9a1a, metalness: 0.45, roughness: 0.28, emissive: 0x8a3c00 }));     // 暗い背景にも、明るい氷の床にも、はっきり見える色
      m.visible = false;
      m.scale.setScalar(1.9);                                 // 穴に入るところが見やすいように、少し大きく
      scene.add(m);
      return m;
    });

    const camPos = new THREE.Vector3(0, 10, 56), camLook = new THREE.Vector3(0, 6.5, 0);
    camera.position.copy(camPos);
    const v = new THREE.Vector3(), tmp = new THREE.Vector3();

    function render(a) {
      const dt = Math.min(0.05, a.dt || 0.016);
      for (const k of KEYS) groups[k].rotation.y = -a.wheelRot * TIER[k].spd;
      scene.updateMatrixWorld();

      // 選ばれた穴を光らせる／いまの段の吹き出しを大きく
      for (const k of KEYS) {
        const rotK = a.wheelRot * TIER[k].spd;
        pockets[k].forEach((p, i) => {
          const wd = Math.abs((((p.am + rotK - HyozanPhys.WIN.c + Math.PI) % TAU) + TAU) % TAU - Math.PI);
          const inW = wd < HyozanPhys.WIN.half + 0.12;
          const op = inW ? 1 : (p.lvl ? 0.75 : 0.28);                              // 正面の窓の外の表示板は、暗く（効果のいい穴は、見える）
          if (p.beam) p.beam.material.opacity = (p.lvl >= 3 ? 0.34 : p.lvl === 2 ? 0.2 : 0.12) * (0.75 + 0.25 * Math.sin(a.now / 260 + i)) * (inW ? 1 : 0.6);
          p.sp.material.opacity += (op - p.sp.material.opacity) * 0.2;
          const on = k === a.curKey && i === a.hi;
          const f = on ? 0.5 + 0.4 * Math.sin(a.now / 90) : 0;
          p.rec.emissive.setRGB(f * 0.6, f * 0.8, f);
          p.acc.color.copy(p.base); if (on) p.acc.color.lerp(new THREE.Color(0xffffff), 0.5 + 0.4 * Math.sin(a.now / 90));
        });
        if (bubbles[k]) {
          const s = k === a.curKey ? 1.15 : 1; bubbles[k].scale.set(5.2 * s, 2.27 * s, 1);
          const hide = a.playing && (a.camMode === 'drama' || a.camMode === 'follow');          // 遊んでいる間は、吹き出しを薄く（ボールを遮らないように）
          bubbles[k].material.opacity += ((hide ? 0.12 : 1) - bubbles[k].material.opacity) * 0.15;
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

      // 縁を流れる青いLED
      for (const L of leds) {
        const c = L.geo.attributes.color;
        for (let k = 0; k < L.n; k++) {
          const br = 0.25 + 0.75 * Math.max(0, Math.sin(k * 0.55 - a.now / 130));
          c.setXYZ(k, L.col[0] * br, L.col[1] * br, L.col[2] * br);
        }
        c.needsUpdate = true;
      }
      // エスカレーターの段が、上へ動く
      const phase = (a.now / 1000) * BELT_SPEED;
      for (const B of belts) {
        B.cleats.forEach((m, i) => {
          const u = (i / B.cleats.length + phase) % 1;
          const p = B.cv.getPointAt(u), t = B.cv.getTangentAt(u);
          m.position.copy(p); m.position.y -= 0.62;
          m.lookAt(tmp.copy(m.position).add(t));
        });
      }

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
          const dx = bp.x - mesh.position.x, dz = bp.z - mesh.position.z;
          mesh.rotation.z -= dx / BALL_R * 0.6; mesh.rotation.x += dz / BALL_R * 0.6;
        }
        mesh.position.copy(bp);
        mesh.visible = true;
        const hl = halos[bi];
        hl.position.copy(bp); hl.visible = true;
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

      renderer.render(scene, camera);
      return pos ? [pos.x, pos.y, pos.z] : null;
    }

    return { render };
  }

  return { create };
})();
