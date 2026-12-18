'use strict';

/*
 * 氷山クルーンの3D表示（Three.js）。
 * 3段の皿（クルーン）と天井のルーレット、ガラスの壁、青いLED、そして3Dのボールを描く。
 * ボールの行き先は、hyozan-core.js が先に決めている。ここは、その結果に向かって、ボールが皿を回り、
 * 皿のしきりを乗り越えて、穴に落ちる動きを、3D空間の中で見せるだけ。
 */
const Hyozan3D = (() => {
  const TAU = Math.PI * 2;
  // 皿の大きさ・高さ・中央の穴の比率・壁の高さ・回る速さ
  const TIER = {
    t1: { R: 15, y: 0, k: 0.52, wall: 3.2, spd: 0.7 },
    t2: { R: 11.2, y: 4.8, k: 0.5, wall: 3.0, spd: -0.9 },
    t3: { R: 7.8, y: 9.2, k: 0.48, wall: 2.8, spd: 1.2 },
    t4: { R: 4.8, y: 13.2, k: 0.42, wall: 2.2, spd: -1.7 },
  };
  const KEYS = ['t1', 't2', 't3', 't4'];
  const BALL_R = 0.45, TOP = 0.35;
  const DRAMA = { t1: [44, 21, 1], t2: [34, 16, 1], t3: [26, 12, 1], t4: [19, 9, 1] };   // 寄るときの [距離, 高さ, 見る高さ]

  const texCache = new Map();
  function textTex(text, ink, size = 128) {
    const key = `${text}|${ink}|${size}`;
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `900 ${Math.round(size * (text.length > 2 ? 0.46 : 0.62))}px system-ui, sans-serif`;
    x.lineJoin = 'round'; x.lineWidth = size * 0.06; x.strokeStyle = 'rgba(8,30,70,.85)';
    x.strokeText(text, size / 2, size / 2 + 4);
    x.fillStyle = ink; x.fillText(text, size / 2, size / 2 + 4);
    const t = new THREE.CanvasTexture(c);
    texCache.set(key, t);
    return t;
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
    const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 200);
    scene.add(new THREE.AmbientLight(0x9fbfff, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 0.55);
    sun.position.set(8, 30, 26);
    scene.add(sun);
    const glow = new THREE.PointLight(0x4fe6ff, 1.0, 90);
    glow.position.set(0, 16, 9);
    scene.add(glow);

    const iceMat = new THREE.MeshStandardMaterial({ color: 0xa9d8f2, roughness: 0.4, metalness: 0.1 });
    const wallMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
    const groups = {}, pockets = {}, leds = [], bubbles = {};
    const ice = new THREE.Color(0xe2f6ff);

    for (const key of KEYS) {
      const T = TIER[key], cells = tables[key], n = cells.length, E = layout(key);
      const g = new THREE.Group();
      g.position.y = T.y;
      scene.add(g);
      groups[key] = g;
      pockets[key] = [];

      g.add(new THREE.Mesh(new THREE.CylinderGeometry(T.R, T.R * 1.04, 0.7, 56), iceMat));       // 皿の土台
      const hole = new THREE.Mesh(new THREE.CircleGeometry(T.R * T.k, 40), new THREE.MeshStandardMaterial({ color: 0x0b2a5c, roughness: 0.6 }));
      hole.rotation.x = -Math.PI / 2; hole.position.y = TOP + 0.01;
      g.add(hole);

      const rm = T.R * (1 + T.k) / 2;
      const labelSize = Math.max(0.9, Math.min(1.7, T.R * (1 - T.k) * 0.4));
      cells.forEach((c, i) => {
        const a0 = E[i] - Math.PI / 2, a1 = E[i + 1] - Math.PI / 2, am = (a0 + a1) / 2, seg = a1 - a0;
        const [fill, ink] = cellStyle(c);
        const geo = new THREE.RingGeometry(T.R * T.k, T.R * 0.985, 8, 1, -a1, seg);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(fill).lerp(ice, 0.08), roughness: 0.5, emissive: 0x000000 });
        const m = new THREE.Mesh(geo, mat);
        m.position.y = TOP + 0.02;
        g.add(m);
        pockets[key].push(mat);
        // 穴のしきり
        const sep = new THREE.Mesh(new THREE.BoxGeometry(T.R * (1 - T.k), 0.32, 0.09), new THREE.MeshStandardMaterial({ color: 0xeaf8ff, roughness: 0.3 }));
        sep.position.set(rm * Math.cos(a0), TOP + 0.16, rm * Math.sin(a0));
        sep.rotation.y = -a0;
        g.add(sep);
        // 文字（いつもカメラの方を向く）
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(c.label, ink === '#fff' ? '#ffffff' : ink), transparent: true, depthWrite: false }));
        sp.scale.set(labelSize, labelSize, 1);
        sp.position.set(rm * Math.cos(am), TOP + 0.75, rm * Math.sin(am));
        g.add(sp);
        // 1・2段目の UP は、黄色い輪で目立たせる
        if (c.t === 'UP' && (key === 't1' || key === 't2')) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(1.5, T.R * 0.1 + 0.5), 0.11, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe14a }));
          ring.rotation.x = Math.PI / 2;
          ring.position.set(rm * Math.cos(am), TOP + 0.4, rm * Math.sin(am));
          g.add(ring);
        }
      });

      // ガラスの壁と、縁の青いLED
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(T.R, T.R, T.wall, 56, 1, true), wallMat);
      wall.position.y = TOP + T.wall / 2;
      g.add(wall);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(T.R, 0.1, 8, 72), new THREE.MeshBasicMaterial({ color: 0x9ff4ff }));
      rim.rotation.x = Math.PI / 2; rim.position.y = TOP + T.wall;
      g.add(rim);
      // 土台のまわりを流れるLED
      const nl = Math.round(T.R * 3.2), pos = new Float32Array(nl * 3), col = new Float32Array(nl * 3);
      for (let k = 0; k < nl; k++) { const a = (k / nl) * TAU; pos.set([T.R * 1.06 * Math.cos(a), 0, T.R * 1.06 * Math.sin(a)], k * 3); }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, depthWrite: false }));
      g.add(pts);
      leds.push({ geo: lg, n: nl, T });

      // 「1段目 / 2段目 / 3段目」の吹き出し
      if (key !== 't4') {
        const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex(`${key.slice(1)}段目`), transparent: true, depthWrite: false }));
        b.scale.set(5.2, 2.27, 1);
        b.position.set(-T.R * 0.78, T.y + 3.2, T.R * 0.62);
        scene.add(b);
        bubbles[key] = b;
      }
    }

    // 中央の氷の柱、天井の氷柱、ペンギン
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 17, 16), new THREE.MeshStandardMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.32, roughness: 0.2 }));
    col.position.y = 7.5; scene.add(col);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    spire.position.y = TIER.t4.y + 5.2; scene.add(spire);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(TIER.t1.R * 1.05, TIER.t1.R * 1.3, 2.4, 48), new THREE.MeshStandardMaterial({ color: 0xa9ddf5, roughness: 0.5 }));
    base.position.y = -1.5; scene.add(base);
    const pen = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('🐧', '#fff', 128), transparent: true, depthWrite: false }));
    pen.scale.set(2.2, 2.2, 1);
    pen.position.set(0, TIER.t2.y + TOP + 1.5, 0);
    scene.add(pen);

    // ゲート：1段目のUP → スロープ → 2段目、2段目のUP → リフター → 3段目。ボールは、この管の中を通る
    const polar = (a, r, y) => new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
    const EN = HyozanPhys.ENTRY, g12 = EN.ramp12 - 0.34, g23 = EN.ramp23 - 0.32;
    const topY = (k) => TIER[k].y + TOP + BALL_R;
    const rampCurves = {
      ramp12: new THREE.CatmullRomCurve3([
        polar(g12, TIER.t1.R * 0.74, topY('t1') + 0.2), polar(g12 + 0.1, TIER.t1.R * 1.12, topY('t1') + 1.2),
        polar(g12 + 0.24, TIER.t2.R + 1.8, TIER.t2.y + 2.8), polar(EN.ramp12, TIER.t2.R - BALL_R * 1.1, topY('t2')),
      ]),
      ramp23: new THREE.CatmullRomCurve3([
        polar(g23, TIER.t2.R * 0.74, topY('t2') + 0.2), polar(g23 + 0.1, TIER.t2.R * 1.12, topY('t2') + 1.2),
        polar(g23 + 0.22, TIER.t3.R + 1.8, TIER.t3.y + 2.6), polar(EN.ramp23, TIER.t3.R - BALL_R * 1.1, topY('t3')),
      ]),
    };
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.3, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
    for (const k of ['ramp12', 'ramp23']) scene.add(new THREE.Mesh(new THREE.TubeGeometry(rampCurves[k], 40, 0.8, 10, false), tubeMat));
    // 発射口
    const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6, 12, 1, true), tubeMat);
    chute.rotation.x = Math.PI / 2 - 0.2; chute.position.set(0, 2.2, 21.5);
    scene.add(chute);
    const CENTER = { lift: [TIER.t2.y + 1.2, TIER.t3.y + 2.4], column: [TIER.t3.y + 0.9, TIER.t4.y + 3.2], center2: [TIER.t2.y + 5.2, TIER.t2.y + 5.2] };

    // ホールドされたボール（2段目の中央）
    const heldBalls = [0, 1, 2].map((k) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.5, roughness: 0.25, emissive: 0x15324a }));
      m.position.set(-1.7 + k * 1.7, TIER.t2.y + TOP + BALL_R, 1.5);
      m.visible = false;
      scene.add(m);
      return m;
    });

    // 雪（ブリザードラッシュのときは、激しく）
    const NS = 280, sp = new Float32Array(NS * 3);
    for (let i = 0; i < NS; i++) sp.set([(Math.random() - 0.5) * 40, Math.random() * 24 - 3, (Math.random() - 0.5) * 40], i * 3);
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const snowMat = new THREE.PointsMaterial({ size: 0.2, color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    scene.add(new THREE.Points(snowGeo, snowMat));

    // ボール
    const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 18), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.22, emissive: 0x1b3a58 }));
    ball.visible = false;
    scene.add(ball);

    const camPos = new THREE.Vector3(0, 24, 64), camLook = new THREE.Vector3(0, 6, 0);
    camera.position.copy(camPos);
    const v = new THREE.Vector3();

    function render(a) {
      const dt = Math.min(0.05, a.dt || 0.016);
      for (const k of KEYS) groups[k].rotation.y = -a.wheelRot * TIER[k].spd;
      scene.updateMatrixWorld();

      // 選ばれた穴を光らせる／いまの段の吹き出しを大きく
      for (const k of KEYS) {
        pockets[k].forEach((m, i) => {
          const on = k === a.curKey && i === a.hi;
          m.emissive.setRGB(on ? 0.5 + 0.3 * Math.sin(a.now / 90) : 0, on ? 0.5 + 0.3 * Math.sin(a.now / 90) : 0, on ? 0.5 + 0.3 * Math.sin(a.now / 90) : 0);
        });
        if (bubbles[k]) { const s = k === a.curKey ? 1.15 : 1; bubbles[k].scale.set(5.2 * s, 2.27 * s, 1); }
      }
      heldBalls.forEach((m, i) => { m.visible = i < a.held; });

      // 縁を流れる青いLED
      for (const L of leds) {
        const c = L.geo.attributes.color;
        for (let k = 0; k < L.n; k++) {
          const br = 0.25 + 0.75 * Math.max(0, Math.sin(k * 0.55 - a.now / 130));
          c.setXYZ(k, 0.25 * br, 0.9 * br, 1.0 * br);
        }
        c.needsUpdate = true;
      }

      // 雪
      const fall = a.rush ? 10 : 1.6;
      const p = snowGeo.attributes.position;
      for (let i = 0; i < NS; i++) {
        let y = p.getY(i) - fall * dt * (0.6 + (i % 5) * 0.2);
        if (y < -3) y = 21;
        p.setY(i, y);
        if (a.rush) p.setX(i, p.getX(i) + 4 * dt);
      }
      p.needsUpdate = true;
      snowMat.opacity = a.rush ? 1 : 0.75;

      // ボール
      let pos = null;
      if (a.ball) {
        const b = a.ball, T = TIER[b.tier], g = groups[b.tier];
        if (b.mode === 'roll') {                                   // 皿の上：物理計算で動いた位置（皿の座標）
          const settle = b.done ? Math.min(1, b.settleP * 1.4) : 0;
          pos = g.localToWorld(new THREE.Vector3(b.x, TOP + BALL_R + b.hop * 0.45 - 0.3 * settle, b.z));
        } else {                                                    // 皿のあいだ：ゲート（管）や中央の柱を通る
          const p = Math.min(1, Math.max(0, b.p)), s = p * p * (3 - 2 * p);
          const rEnd = b.inner ? T.R * T.k + BALL_R * 1.1 + 0.15 : T.R - BALL_R * 1.1;
          const phiL = b.phiWorld - a.wheelRot * T.spd;
          const end = g.localToWorld(new THREE.Vector3(rEnd * Math.cos(phiL), TOP + BALL_R, rEnd * Math.sin(phiL)));
          if (b.kind === 'ramp12' || b.kind === 'ramp23') {
            pos = rampCurves[b.kind].getPoint(Math.min(0.999, s)).clone();
          } else if (b.kind === 'launch') {
            pos = new THREE.Vector3(0, 3, 24).lerp(end, s);
            pos.y += 2.6 * Math.sin(Math.PI * p);
          } else {                                                  // lift / center2 / column：中央の柱を上がり（または上から落ち）、皿のふちへ落ちる
            const [y0, yPeak] = CENTER[b.kind];
            if (p < 0.55) { const u = p / 0.55; pos = new THREE.Vector3(0, y0 + (yPeak - y0) * (1 - (1 - u) * (1 - u)), 0); }
            else { const u = (p - 0.55) / 0.45; pos = new THREE.Vector3(end.x * u, yPeak + (end.y - yPeak) * u * u, end.z * u); }
          }
        }
        if (ball.visible) {                                       // 転がる向きに、ボールを回す
          const dx = pos.x - ball.position.x, dz = pos.z - ball.position.z;
          ball.rotation.z -= dx / BALL_R * 0.6; ball.rotation.x += dz / BALL_R * 0.6;
        }
        ball.position.copy(pos);
        ball.visible = true;
      } else {
        ball.visible = false;
      }

      // カメラ（ドラマチック＝動いている段に寄る／全体／真上）
      let tp, tl;
      if (a.camMode === 'top') { tp = [0, 70, 0.01]; tl = [0, 6, 0]; }
      else if (a.camMode === 'drama' && a.playing) {
        const [dist, hgt, look] = DRAMA[a.curKey] || DRAMA.t1;
        tp = [0, TIER[a.curKey].y + hgt, dist]; tl = [0, TIER[a.curKey].y + look, 0];
      } else { tp = [0, 24, 64]; tl = [0, 6, 0]; }
      const k = 1 - Math.exp(-5 * dt);
      camPos.lerp(v.set(tp[0], tp[1], tp[2]), k);
      camLook.lerp(v.set(tl[0], tl[1], tl[2]), k);
      camera.position.copy(camPos);
      camera.lookAt(camLook);

      renderer.render(scene, camera);
      return pos ? [pos.x, pos.y, pos.z] : null;
    }

    return { render };
  }

  return { create };
})();
