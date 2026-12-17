'use strict';

/*
 * コインプッシャーの3D表示（Three.js）。
 * コインの動きの計算は pusher.js が受け持ち、ここは「見た目」だけを担当する。
 * 世界の座標系: pusher.js の (x, y) → 3D の (X = x - W/2, Z = y)。高さが Y。
 */
const Pusher3D = (() => {
  function create(o) {
    const THREE = window.THREE;
    if (!THREE) return null;
    const { canvas, W, H, R, ZD, GUTTER_Y, SW, SH } = o;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    if (!renderer.getContext()) return null;

    let lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; if (o.onLost) o.onLost(); });

    const small = window.matchMedia && matchMedia('(max-width: 600px)').matches;   // スマホは少し軽くする
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.setSize(SW, SH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x081247);

    // カメラの位置は、ここだけ変えれば調整できる
    // 視点のプリセット。pos=カメラの位置 / look=見る先 / sway=ゆらぎの強さ
    const VIEWS = {
      angle: { label: '斜め', fov: 44, pos: [0, 410, 900], look: [0, 40, 232], sway: 1 },
      top: { label: '真上', fov: 44, pos: [0, 830, 290], look: [0, 0, 250], sway: 0.15 },
      front: { label: '手前', fov: 52, pos: [0, 170, 760], look: [0, 22, 210], sway: 1 },
      side: { label: '横', fov: 44, pos: [-660, 310, 300], look: [0, 10, 250], sway: 0.5 },
    };
    let viewName = 'angle';
    const cur = { fov: VIEWS.angle.fov, pos: [...VIEWS.angle.pos], look: [...VIEWS.angle.look], sway: 1 };
    const camera = new THREE.PerspectiveCamera(cur.fov, SW / SH, 20, 4000);
    camera.position.set(...cur.pos);
    camera.lookAt(...cur.look);
    camera.updateMatrixWorld();
    let lastT = 0;

    /* ───── テクスチャ（すべて canvas で生成。画像ファイルは使わない） ───── */
    const mkCanvas = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      return [c, c.getContext('2d')];
    };
    const aniso = renderer.capabilities.getMaxAnisotropy();
    const tex = (c, rep) => {
      const t = new THREE.CanvasTexture(c);
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = aniso;
      if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
      return t;
    };

    // 青い六角パネル（継ぎ目なく並べられる）
    function hexTexture(rep) {
      const hs = 64, hh = hs * Math.sqrt(3) / 2;
      const [c, g] = mkCanvas(Math.round(hs * 9), Math.round(hh * 6));
      const sx = c.width / (hs * 3 * 3), sy = c.height / (hh * 2 * 3);
      g.scale(sx, sy);
      const grad = g.createLinearGradient(0, 0, 0, hh * 6);
      grad.addColorStop(0, '#1d54e0'); grad.addColorStop(1, '#0f2f9e');
      g.fillStyle = grad;
      g.fillRect(0, 0, hs * 9, hh * 6);
      for (let q = -1; q < 7; q++) {
        for (let r = -1; r < 4; r++) {
          const cx = q * hs * 1.5, cy = r * hh * 2 + (q % 2 ? hh : 0);
          g.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k;
            const px = cx + hs * 0.92 * Math.cos(a), py = cy + hs * 0.92 * Math.sin(a);
            if (k) g.lineTo(px, py); else g.moveTo(px, py);
          }
          g.closePath();
          g.fillStyle = (q + r) % 3 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,40,.14)';
          g.fill();
          g.strokeStyle = 'rgba(160,200,255,.45)';
          g.lineWidth = 3;
          g.stroke();
        }
      }
      return tex(c, rep);
    }

    // 下段の台の床：格子と OUT ポケット
    function floorTexture() {
      const k = 2;
      const [c, g] = mkCanvas(W * k, H * k);
      g.scale(k, k);
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#431060'); grad.addColorStop(1, '#1b0838');
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,120,220,.16)';
      g.lineWidth = 1;
      for (let y = 40; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (const x of [W / 3, (2 * W) / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (const [xa, xb] of [[0, 16], [W - 16, W]]) {
        g.fillStyle = 'rgba(255,70,110,.4)';
        g.fillRect(xa, GUTTER_Y, xb - xa, H - GUTTER_Y);
        g.fillStyle = 'rgba(255,200,210,.95)';
        g.font = '800 11px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        ['O', 'U', 'T'].forEach((ch, i) => g.fillText(ch, (xa + xb) / 2, GUTTER_Y + 24 + i * 16));
      }
      return tex(c);
    }

    function labelTexture(text, color, w = 512, h = 96, font = 900) {
      const [c, g] = mkCanvas(w, h);
      g.font = `${font} ${Math.round(h * 0.62)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(text, w / 2, h / 2 + 2);
      return tex(c);
    }

    function glowTexture() {
      const [c, g] = mkCanvas(8, 64);
      const gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 8, 64);
      return tex(c);
    }

    // コインの表面（銀緑の市松模様。3 は緑、10 はピンクのチップ）
    const PAL = {
      1: { t0: '#f2fffb', t1: '#a8e0d4', t2: '#5aa39a', edge: '#2e7a74', label: '', th: 4.5 },
      3: { t0: '#d4ffdb', t1: '#4fd36b', t2: '#1f8a3a', edge: '#12702a', label: '3', th: 7 },
      10: { t0: '#ffd6f0', t1: '#ff5fc4', t2: '#b0207f', edge: '#8a1a62', label: '10', th: 7 },
    };
    function coinFaceTexture(v) {
      const p = PAL[v];
      const [c, g] = mkCanvas(256, 256);
      g.fillStyle = p.t2;
      g.fillRect(0, 0, 256, 256);
      const gr = g.createRadialGradient(100, 100, 10, 128, 128, 128);
      gr.addColorStop(0, p.t0); gr.addColorStop(0.55, p.t1); gr.addColorStop(1, p.t2);
      g.fillStyle = gr;
      g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
      g.save();
      g.beginPath(); g.arc(128, 128, 122, 0, Math.PI * 2); g.clip();
      g.fillStyle = 'rgba(255,255,255,.22)';
      g.fillRect(0, 0, 128, 128);
      g.fillRect(128, 128, 128, 128);
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,.3)';
      g.lineWidth = 5;
      g.beginPath(); g.arc(128, 128, 94, 0, Math.PI * 2); g.stroke();
      if (p.label) {
        if (v >= 3) {
          g.strokeStyle = 'rgba(255,255,255,.85)';
          g.lineWidth = 14;
          g.setLineDash([26, 20]);
          g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]);
        }
        g.fillStyle = 'rgba(0,0,0,.6)';
        g.font = '800 96px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(p.label, 128, 136);
      }
      return tex(c);
    }

    /* ───── 環境マップ（金属に青とピンクの光を映す） ───── */
    {
      const pm = new THREE.PMREMGenerator(renderer);
      const env = new THREE.Scene();
      const dg = new THREE.SphereGeometry(50, 32, 16);
      const pos = dg.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const top = new THREE.Color(0xb8d4ff), mid = new THREE.Color(0x2a58e0), bot = new THREE.Color(0xc03a9c);
      const tmp = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) / 50 + 1) / 2;
        if (t > 0.5) tmp.copy(mid).lerp(top, (t - 0.5) * 2); else tmp.copy(bot).lerp(mid, t * 2);
        cols.set([tmp.r, tmp.g, tmp.b], i * 3);
      }
      dg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      env.add(new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const box = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), side: THREE.DoubleSide });
      for (const [x, y, z, w, h] of [[0, 40, -10, 40, 8], [-30, 20, 20, 8, 30], [30, 20, 20, 8, 30], [0, 10, 40, 30, 6]]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), box);
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        env.add(m);
      }
      scene.environment = pm.fromScene(env, 0.03).texture;
      pm.dispose();
    }

    /* ───── 照明 ───── */
    const ambient = new THREE.AmbientLight(0x6a78ff, 0.28);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0x9ab8ff, 0x40104a, 0.5);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-140, 420, 320);
    sun.target.position.set(0, 0, 230);
    sun.castShadow = true;
    sun.shadow.mapSize.set(small ? 1024 : 1536, small ? 1024 : 1536);
    sun.shadow.camera.left = -240; sun.shadow.camera.right = 240;
    sun.shadow.camera.top = 420; sun.shadow.camera.bottom = -300;
    sun.shadow.camera.near = 50; sun.shadow.camera.far = 1000;
    sun.shadow.bias = -0.0006;
    scene.add(sun, sun.target);
    const rimFront = new THREE.PointLight(0x7ff3ff, 1.1, 520, 1.6);
    rimFront.position.set(0, 50, H + 20);
    scene.add(rimFront);
    const rimBack = new THREE.PointLight(0xff4fc4, 0.9, 560, 1.6);
    rimBack.position.set(0, 140, 20);
    scene.add(rimBack);

    /* ───── 筐体（壁・枠・床） ───── */
    const hexBack = hexTexture([5.2, 3.4]);
    const wallMat = new THREE.MeshStandardMaterial({ map: hexBack, metalness: 0.2, roughness: 0.6, envMapIntensity: 0.35 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1040, 680), wallMat);
    back.position.set(0, 200, -52);
    back.receiveShadow = true;
    scene.add(back);
    for (const s of [-1, 1]) {
      const sideTex = hexTexture([6.2, 3.4]);
      const side = new THREE.Mesh(new THREE.PlaneGeometry(1240, 680),
        new THREE.MeshStandardMaterial({ map: sideTex, metalness: 0.2, roughness: 0.6, envMapIntensity: 0.35 }));
      side.position.set(s * (W / 2 + 70), 200, 160);
      side.rotation.y = -s * Math.PI / 2;
      side.receiveShadow = true;
      scene.add(side);
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshStandardMaterial({ color: 0x10073a, metalness: 0.5, roughness: 0.5 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -30;
    ground.receiveShadow = true;
    scene.add(ground);

    const pink = new THREE.MeshStandardMaterial({ color: 0xf0309e, metalness: 0.45, roughness: 0.4, envMapIntensity: 0.55 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(W + 190, 36, 30), pink);
    topBar.position.set(0, 268, -40);
    topBar.castShadow = true;
    scene.add(topBar);
    const rivetGeo = new THREE.SphereGeometry(3, 12, 8);
    const rivetMat = new THREE.MeshStandardMaterial({ color: 0xdfe6f5, metalness: 0.9, roughness: 0.25 });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(34, 330, 30), pink);
      post.position.set(s * (W / 2 + 88), 110, -40);
      post.rotation.z = s * 0.1;
      post.castShadow = true;
      scene.add(post);
      for (let i = 0; i < 9; i++) {          // 柱の前面に並べる（柱の傾きについていく）
        const r = new THREE.Mesh(rivetGeo, rivetMat);
        r.position.set(0, (i - 4) * 34, 15.5);
        post.add(r);
      }
    }
    for (let i = 0; i < 14; i++) {
      const r = new THREE.Mesh(rivetGeo, rivetMat);
      r.position.set(-W / 2 - 60 + i * ((W + 120) / 13), 268, -24);
      scene.add(r);
    }
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(280, 6, 34),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3.4) }));
    lamp.position.set(0, 246, -24);
    scene.add(lamp);

    // 下段の台
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(), metalness: 0.35, roughness: 0.5, envMapIntensity: 0.3 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, H / 2);
    floor.receiveShadow = true;
    scene.add(floor);

    const wallBlue = new THREE.MeshStandardMaterial({ color: 0x2250d8, metalness: 0.4, roughness: 0.4, envMapIntensity: 0.5 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 2.6) });
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 28, GUTTER_Y), wallBlue);
      wall.position.set(s * (W / 2 + 4), 14, GUTTER_Y / 2);
      wall.castShadow = true; wall.receiveShadow = true;
      scene.add(wall);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(10, 4, GUTTER_Y), pink);
      rail.position.set(s * (W / 2 + 4), 30, GUTTER_Y / 2);
      scene.add(rail);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, GUTTER_Y), neonCyan);
      strip.position.set(s * (W / 2 - 0.4), 4, GUTTER_Y / 2);
      scene.add(strip);
    }

    // 前のふちと受け皿
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd45a, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.3 });
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W + 24, 7, 8), gold);
    lip.position.set(0, 3, H + 4);
    lip.castShadow = true;
    scene.add(lip);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(W + 24, 6, 110),
      new THREE.MeshStandardMaterial({ color: 0x0a0622, metalness: 0.6, roughness: 0.4 }));
    tray.position.set(0, -26, H + 62);
    tray.receiveShadow = true;
    scene.add(tray);
    const trayLabel = new THREE.Mesh(new THREE.PlaneGeometry(150, 26),
      new THREE.MeshBasicMaterial({ map: labelTexture('P A Y O U T', 'rgba(190,200,255,.75)'), transparent: true }));
    trayLabel.rotation.x = -Math.PI / 2;
    trayLabel.position.set(0, -22.8, H + 60);
    scene.add(trayLabel);
    const trayStrip = new THREE.Mesh(new THREE.BoxGeometry(W + 24, 2.4, 2.4), neonCyan);
    trayStrip.position.set(0, -22, H + 8);
    scene.add(trayStrip);

    // ジャックポットポケット（前の縁の中央）
    const glowTex = glowTexture();
    const jpMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd65a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending });
    const jp = new THREE.Mesh(new THREE.PlaneGeometry(1, 34), jpMat);
    jp.rotation.x = -Math.PI / 2;
    jp.position.set(0, 0.6, H - 17);
    scene.add(jp);
    const jpTexNormal = labelTexture('JACKPOT', 'rgba(255,244,190,.95)');
    const jpTexLucky = labelTexture('LUCKY JACKPOT', 'rgba(200,255,230,.95)');
    const jpLabel = new THREE.Mesh(new THREE.PlaneGeometry(100, 19), new THREE.MeshBasicMaterial({ map: jpTexNormal, transparent: true, depthWrite: false }));
    jpLabel.rotation.x = -Math.PI / 2;
    jpLabel.position.set(0, 0.9, H - 11);
    scene.add(jpLabel);

    /* ───── デッキ（動く板） ───── */
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x2243c4, metalness: 0.3, roughness: 0.5, envMapIntensity: 0.3 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W, ZD, 1), deckMat);
    deck.castShadow = true; deck.receiveShadow = true;
    scene.add(deck);
    const deckNeonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 2.6) });
    const deckNeon = new THREE.Mesh(new THREE.BoxGeometry(W, 3, 3), deckNeonMat);
    scene.add(deckNeon);
    const deckPink = new THREE.Mesh(new THREE.BoxGeometry(W - 2, 2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.5, 1.8) }));
    scene.add(deckPink);
    const bulbs = [];
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8), new THREE.MeshBasicMaterial({ color: 0x555a88 }));
      b.position.set(-W / 2 + 14 + i * 26, ZD + 2, 5);
      scene.add(b);
      bulbs.push(b);
    }

    // 投入口（上の台の奥。左右に動く）
    const slot = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(44, 18, 16),
      new THREE.MeshStandardMaterial({ color: 0x0a1448, metalness: 0.7, roughness: 0.3, envMapIntensity: 1.2 }));
    housing.castShadow = true;
    slot.add(housing);
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(44.6, 18.6, 16.6)),
      new THREE.LineBasicMaterial({ color: 0x7ff3ff }));
    slot.add(frame);
    const slotHole = new THREE.Mesh(new THREE.PlaneGeometry(30, 6), new THREE.MeshBasicMaterial({ color: 0x02040f }));
    slotHole.position.set(0, -2, 8.2);
    slot.add(slotHole);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(5, 9, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 2.6) }));
    arrow.rotation.x = Math.PI;
    arrow.position.set(0, -14, 8);
    slot.add(arrow);
    slot.position.set(0, ZD + 22, 4);
    scene.add(slot);
    const guideGeo = new THREE.BufferGeometry();
    const guidePos = new Float32Array(6);
    guideGeo.setAttribute('position', new THREE.BufferAttribute(guidePos, 3));
    const guide = new THREE.Line(guideGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 3, gapSize: 3, transparent: true, opacity: 0.6 }));
    scene.add(guide);

    /* ───── コイン（種類ごとに1つのメッシュで、まとめて描く） ───── */
    const CAP = 560;
    const K = {};
    for (const v of [1, 3, 10]) {
      const p = PAL[v];
      const faceMat = new THREE.MeshStandardMaterial({ map: coinFaceTexture(v), metalness: 0.5, roughness: 0.4, envMapIntensity: 0.9 });
      const sideMat = new THREE.MeshStandardMaterial({ color: p.edge, metalness: 0.6, roughness: 0.45, envMapIntensity: 0.8 });
      const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(R, R, p.th, 30, 1), [sideMat, faceMat, faceMat], CAP);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0;
      scene.add(mesh);
      K[v] = { mesh, th: p.th, n: 0 };
    }
    const dummy = new THREE.Object3D();

    // 傾けて置く（重なって乗り上げたコイン用）。tilt は水平の向き (dx, dz) へ θ だけ持ち上げる
    const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), upY = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();
    function putTilt(v, x, y, z, ry, dx, dz, theta) {
      const k = K[v === 10 ? 10 : v === 3 ? 3 : 1];
      if (k.n >= CAP) return;
      qYaw.setFromAxisAngle(upY, ry);
      axis.set(-dz, 0, dx).normalize();
      qTilt.setFromAxisAngle(axis, theta);
      dummy.position.set(x, y + k.th / 2, z);
      dummy.quaternion.copy(qTilt).multiply(qYaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      k.mesh.setMatrixAt(k.n++, dummy.matrix);
    }

    function put(v, x, y, z, ry, scale = 1, tx = 0, tz = 0) {
      const k = K[v === 10 ? 10 : v === 3 ? 3 : 1];
      if (k.n >= CAP) return;
      dummy.position.set(x, y + k.th / 2, z);
      dummy.rotation.set(tx, ry, tz);
      dummy.scale.set(scale, 1, scale);
      dummy.updateMatrix();
      k.mesh.setMatrixAt(k.n++, dummy.matrix);
    }

    /* ───── 外から使う関数 ───── */
    const tv = new THREE.Vector3();
    function project(x, y, z = 0) {
      tv.set(x - W / 2, z, y).project(camera);
      return { x: (tv.x * 0.5 + 0.5) * SW, y: (-tv.y * 0.5 + 0.5) * SH, s: 1 };
    }

    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ZD);
    const hit = new THREE.Vector3();
    function pick(clientX, clientY, rect) {
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(plane, hit) ? hit.x + W / 2 : null;
    }

    let parallax = 0, parallaxTarget = 0;
    const white = new THREE.Color(0xffffff);
    const cyan = new THREE.Color(0.5, 2.4, 2.6);
    const green = new THREE.Color(0.8, 2.6, 1.4);
    const feverPink = new THREE.Color(2.6, 0.6, 1.6);
    let jpLucky = null;

    function render(s) {
      if (lost) return;
      const t = s.clock;
      parallax += (parallaxTarget - parallax) * 0.06;
      const sh = s.shake > 0 ? s.shake * 14 : 0;

      // 視点の切り替えは、なめらかに動かす
      const dtv = Math.min(0.1, Math.max(0.001, t - lastT));
      lastT = t;
      const kv = 1 - Math.exp(-dtv * 5.5);
      const tgt = VIEWS[viewName];
      for (let i = 0; i < 3; i++) {
        cur.pos[i] += (tgt.pos[i] - cur.pos[i]) * kv;
        cur.look[i] += (tgt.look[i] - cur.look[i]) * kv;
      }
      cur.sway += (tgt.sway - cur.sway) * kv;
      cur.fov += (tgt.fov - cur.fov) * kv;
      if (Math.abs(camera.fov - cur.fov) > 0.005) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }

      camera.position.set(
        cur.pos[0] + (Math.sin(t * 0.45) * 9 + parallax * 34) * cur.sway + (sh ? (Math.random() - 0.5) * sh : 0),
        cur.pos[1] + Math.sin(t * 0.33) * 4 * cur.sway + (sh ? (Math.random() - 0.5) * sh : 0),
        cur.pos[2]);
      camera.lookAt(cur.look[0] + parallax * 10 * cur.sway, cur.look[1], cur.look[2]);
      camera.updateMatrixWorld();

      // デッキ
      const f = s.front;
      deck.scale.z = f;
      deck.position.set(0, ZD / 2, f / 2);
      deckNeon.position.set(0, 3, f + 1.4);
      deckPink.position.set(0, ZD * 0.62, f + 1.2);
      const neon = s.feverT > 0 ? feverPink.clone().multiplyScalar(0.8 + 0.2 * Math.sin(t * 10)) : s.power.stroke > 0 ? green : cyan;
      deckNeonMat.color.copy(neon);
      const speed = s.feverT > 0 ? 12 : 3;
      bulbs.forEach((b, i) => {
        const on = (i + Math.floor(t * speed)) % 3 === 0;
        b.material.color.set(on ? (s.feverT > 0 ? 0xff7ac8 : 0xfff1a0) : 0x555a88);
        if (on) b.material.color.multiplyScalar(2);
      });

      // 投入口
      slot.position.x = s.dropX - W / 2;
      const lit = s.slotGlow > 0;
      frame.material.color.set(lit ? 0xffffff : 0x7ff3ff);
      slotHole.material.color.set(lit ? 0xfff7c2 : 0x02040f);
      guidePos.set([slot.position.x, ZD + 12, 8, slot.position.x, ZD + 3, R + 8]);
      guideGeo.attributes.position.needsUpdate = true;
      guide.computeLineDistances();

      // ジャックポットポケット
      const lucky = s.power.lucky > 0;
      const glow = 0.55 + 0.25 * Math.sin(t * 4) + (s.feverT > 0 || lucky ? 0.25 : 0);
      jp.scale.x = s.jpX1 - s.jpX0;
      jp.position.x = (s.jpX0 + s.jpX1) / 2 - W / 2;
      jpMat.color.set(lucky ? 0x3dffaa : 0xffd65a);
      jpMat.opacity = Math.min(1, glow);
      jpLabel.position.x = jp.position.x;
      if (jpLucky !== lucky) { jpLucky = lucky; jpLabel.material.map = lucky ? jpTexLucky : jpTexNormal; jpLabel.material.needsUpdate = true; jpLabel.scale.x = lucky ? 1.5 : 1; }

      // 照明
      const fever = s.feverT > 0;
      hemi.color.set(fever ? 0xff9ad8 : 0x9ab8ff);
      rimFront.color.set(fever ? 0xff5fb0 : lucky ? 0x5dffb0 : 0x7ff3ff);
      rimFront.intensity = 1.1 + (fever ? 0.5 * Math.sin(t * 10) : 0) + s.flash * 3;
      ambient.intensity = 0.28 + s.flash * 1.4;

      // コイン
      for (const v of [1, 3, 10]) K[v].n = 0;
      // コインの積み重なり：物理が決めた段（lv）と高さ（hz）で置く。乗り上げたコインは、下のコインの方へ傾ける
      const grid = new Map();
      for (const c of s.coins) {
        if (c.ry === undefined) { c.ry = Math.random() * Math.PI * 2; c.tx = (Math.random() - 0.5) * 0.05; c.tz = (Math.random() - 0.5) * 0.05; }
        if (c.fall) continue;
        const key = (Math.floor((c.x - W / 2) / 30) * 4096 + Math.floor((c.y + 60) / 30)) + (c.deck ? 1e7 : 0) + (c.lv || 0) * 2e7;
        let list = grid.get(key);
        if (!list) { list = []; grid.set(key, list); }
        list.push({ x: c.x - W / 2, z: c.y });
      }
      for (const c of s.coins) {
        const k = c.v === 10 ? 10 : c.v === 3 ? 3 : 1;
        const px = c.x - W / 2;
        const yaw = c.sp !== undefined ? c.sp : c.ry;
        if (c.fall) {
          const p = Math.min(1, c.fall / 0.45);
          put(k, px, -p * 34 + 0.2, c.y, yaw, 1 - p * 0.4, c.tx, c.tz);
          continue;
        }
        const base = c.deck ? ZD + 0.3 : (c.z || 0) + 0.3;
        const hz = c.hz || 0;
        if (hz > 0.5) {
          // 乗っているコイン（1つ下の段）のうち、いちばん近いものを探して、そちら側を持ち上げる
          let sup = null, supD = 1e9;
          const low = (c.lv || 1) - 1;
          const cx = Math.floor(px / 30), cz = Math.floor((c.y + 60) / 30);
          for (let gx = cx - 1; gx <= cx + 1; gx++) {
            for (let gz = cz - 1; gz <= cz + 1; gz++) {
              const list = grid.get(gx * 4096 + gz + (c.deck ? 1e7 : 0) + low * 2e7);
              if (!list) continue;
              for (const j of list) {
                const d = Math.hypot(j.x - px, j.z - c.y);
                if (d < supD) { supD = d; sup = j; }
              }
            }
          }
          if (sup && supD < 2 * R) {
            const theta = Math.min(0.26, (supD / (2 * R)) * 0.34);
            putTilt(k, px, base + hz, c.y, yaw, sup.x - px || 0.001, sup.z - c.y, theta);
            continue;
          }
        }
        put(k, px, base + hz + (c.ry % 1) * 0.5, c.y, yaw, 1, c.tx, c.tz);
      }
      for (const g of s.incoming) {
        if (g.t < 0) continue;
        const e = Math.min(1, g.t / 0.3);
        const gx = g.sx === undefined ? g.x : g.sx + (g.x - g.sx) * e;
        put(g.v, gx - W / 2, ZD + 8 * (1 - e) + 14 * Math.sin(Math.PI * e), (R + 8) * e, e * 6, 1);
      }
      for (const v of [1, 3, 10]) {
        K[v].mesh.count = K[v].n;
        K[v].mesh.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }

    return {
      render, project, pick,
      setPointer(nx) { parallaxTarget = Math.max(-1, Math.min(1, nx)); },
      views: Object.keys(VIEWS).map((id) => ({ id, label: VIEWS[id].label })),
      setView(name) {
        if (!Object.prototype.hasOwnProperty.call(VIEWS, name)) return false;
        viewName = name;
        return true;
      },
      get view() { return viewName; },
      get lost() { return lost; },
    };
  }

  return { create };
})();
