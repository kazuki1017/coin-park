'use strict';

/*
 * ペンギンダービーのコース映像（Three.js）。horse.js が、毎フレーム render() を呼ぶ。
 * 1200m の直線コース。カメラは、実況（先頭の集団を追う。ゴール前はゴール板の横に切り替わる）、
 * 自分の1羽（賭けたペンギンを追う）、俯瞰、の3つ。ペンギンは、いつも正面を向く絵（ビルボード）で、
 * 走るとゆれる。WebGL が使えない環境では ok が false になり、horse.js は、レーン表示のままにする。
 */
const HorseCourse = (() => {
  const W = 360, H = 292;
  const START = 6, LEN = 150, FIN = START + LEN;      // 世界の座標。x 方向にゴールへ走る
  const LANES = 8, LANE_W = 2.1;
  const laneZ = (i) => (i - (LANES - 1) / 2) * LANE_W;
  const BOARDS = ['ペンギン運輸', 'おさかな堂', 'COIN PARK', 'ブリザード缶コーヒー', '氷山ダービー'];

  let ok = false, tried = false;
  let renderer, scene, camera, snow, gate;
  let pens = [], mode = 'tv', snap = true, last = 0, pickMark, pickRing;
  const camPos = { x: 0, y: 0, z: 0 }, camLook = { x: 0, y: 0, z: 0 };

  const rnd = (a, b) => a + Math.random() * (b - a);

  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }

  function penguinSprite(scarf) {
    const t = canvasTex(128, 128, (x) => drawPenguin(x, 64, 66, 112, { scarf }));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.05 }));
    s.scale.set(2.6, 2.6, 1);
    return s;
  }

  function badgeSprite(no, color) {
    const t = canvasTex(64, 64, (x) => {
      x.beginPath(); x.arc(32, 32, 28, 0, Math.PI * 2);
      x.fillStyle = color; x.fill();
      x.lineWidth = 4; x.strokeStyle = '#15120f'; x.stroke();
      x.fillStyle = '#15120f'; x.font = '900 34px system-ui, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(no), 32, 35);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    s.scale.set(0.95, 0.95, 1);
    s.renderOrder = 5;
    return s;
  }

  function box(w, h, d, color, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }

  function buildTrack(colors) {
    // 氷の床。うすい傷とまだらを描いた絵を、並べて貼る
    const iceTex = canvasTex(512, 512, (x, w, h) => {
      x.fillStyle = '#cfe6f5'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        x.fillStyle = `rgba(${rnd(170, 215)|0},${rnd(205, 235)|0},255,${rnd(.08, .22)})`;
        x.beginPath(); x.ellipse(rnd(0, w), rnd(0, h), rnd(10, 60), rnd(4, 18), rnd(0, 3), 0, Math.PI * 2); x.fill();
      }
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1;
      for (let i = 0; i < 40; i++) {                  // 氷のすじ（レースの進む向きに、細く長く）
        const y = rnd(0, h), x0 = rnd(0, w);
        x.beginPath(); x.moveTo(x0, y); x.lineTo(x0 + rnd(30, 140), y + rnd(-3, 3)); x.stroke();
      }
    }, [(LEN + 120) / 24, 3]);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(LEN + 120, 72), new THREE.MeshLambertMaterial({ map: iceTex }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(START + LEN / 2, 0, 0);
    scene.add(ground);

    // レーンの線と、スタート・ゴールの色
    for (let i = 0; i <= LANES; i++) box(LEN + 12, 0.02, 0.09, 0xf4ecda, START + LEN / 2 + 2, 0.02, (i - LANES / 2) * LANE_W);
    for (let i = 0; i < LANES; i++) {
      box(0.9, 0.025, LANE_W - 0.25, Number('0x' + colors[i].slice(1)), START - 0.2, 0.03, laneZ(i));
    }

    // ゴール板：地面の市松と、門
    const checker = canvasTex(64, 128, (x) => {
      for (let r = 0; r < 16; r++) for (let c = 0; c < 8; c++) { x.fillStyle = (r + c) % 2 ? '#f4ecda' : '#15120f'; x.fillRect(c * 8, r * 8, 8, 8); }
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1.1, LANES * LANE_W), new THREE.MeshBasicMaterial({ map: checker }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(FIN, 0.04, 0);
    scene.add(line);
    const zEdge = (LANES * LANE_W) / 2 + 0.6;
    box(0.35, 5.2, 0.35, 0xe24a2c, FIN, 2.6, -zEdge);
    box(0.35, 5.2, 0.35, 0xe24a2c, FIN, 2.6, zEdge);
    const goalTex = canvasTex(512, 96, (x, w, h) => {
      x.fillStyle = '#15120f'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#f0b93a'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8);
      x.fillStyle = '#f4ecda'; x.font = '900 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('GOAL  ゴール', w / 2, h / 2 + 3);
    });
    const goal = new THREE.Mesh(new THREE.PlaneGeometry(zEdge * 2, 1.7), new THREE.MeshBasicMaterial({ map: goalTex, side: THREE.DoubleSide }));
    goal.rotation.y = -Math.PI / 2;
    goal.position.set(FIN, 4.6, 0);
    scene.add(goal);

    // ゲート：レースが始まると、上に上がる
    const gateTex = canvasTex(256, 32, (x, w, h) => {
      for (let i = 0; i < LANES; i++) { x.fillStyle = colors[i]; x.fillRect((w / LANES) * i, 0, w / LANES - 2, h); }
    });
    gate = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.5, LANES * LANE_W), new THREE.MeshLambertMaterial({ map: gateTex }));
    gate.position.set(START + 1.1, 0.75, 0);
    scene.add(gate);
    box(0.4, 3.2, 0.4, 0x3d3960, START + 1.1, 1.6, -zEdge);
    box(0.4, 3.2, 0.4, 0x3d3960, START + 1.1, 1.6, zEdge);

    // 奥のフェンスと広告板、客席。手前は、低い雪の壁だけ（カメラの視界をふさがない）
    const far = -(LANES * LANE_W) / 2 - 2.2, near = (LANES * LANE_W) / 2 + 2.2;
    box(LEN + 120, 0.9, 1.2, 0xe8f2ff, START + LEN / 2, 0.45, near);
    box(LEN + 120, 1.0, 0.4, 0x2a3350, START + LEN / 2, 0.5, far);
    const boardTexs = BOARDS.map((name, k) => canvasTex(256, 64, (x, w, h) => {
      x.fillStyle = ['#e24a2c', '#2f6fb8', '#15120f', '#3c8f6a', '#c98a14'][k]; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#f4ecda'; x.lineWidth = 4; x.strokeRect(5, 5, w - 10, h - 10);
      x.fillStyle = '#f4ecda'; x.font = '800 30px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(name, w / 2, h / 2 + 2);
    }));
    for (let i = 0, x0 = START - 20; x0 < FIN + 40; i++, x0 += 8.2) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.5), new THREE.MeshLambertMaterial({ map: boardTexs[i % BOARDS.length] }));
      b.position.set(x0, 1.25, far + 0.25);
      scene.add(b);
    }
    // 客席：小さな色つきの箱を、ならべる（1つのメッシュにまとめる）
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 1.0, 0.6), new THREE.MeshLambertMaterial({ color: 0xffffff }), 360);
    const m4 = new THREE.Matrix4();
    const palette = ['#e24a2c', '#f0b93a', '#3cb7a4', '#3d8bff', '#b06cff', '#f4ecda', '#ff7ab6'];
    for (let i = 0; i < 360; i++) {
      m4.makeTranslation(START - 18 + (i % 120) * 1.5 + rnd(-.3, .3), 2.3 + Math.floor(i / 120) * 0.9 + rnd(0, .15), far - 1.3 - Math.floor(i / 120) * 0.9);
      crowd.setMatrixAt(i, m4);
      crowd.setColorAt(i, new THREE.Color(palette[Math.floor(Math.random() * palette.length)]));
    }
    scene.add(crowd);
    // 投光器
    for (let x0 = START - 10; x0 < FIN + 40; x0 += 40) {
      box(0.3, 9, 0.3, 0x2a3350, x0, 4.5, far - 5);
      box(2.6, 0.9, 0.5, 0xfff1b0, x0, 9.2, far - 4.8);
    }

    // 遠くの氷の山
    for (let i = 0; i < 9; i++) {
      const h = rnd(14, 34);
      const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(10, 20), h, 5), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xbfe0f5 : 0x9fc8e6 }));
      m.position.set(START - 40 + i * 28 + rnd(-6, 6), h / 2 - 1, rnd(-95, -70));
      scene.add(m);
    }
  }

  function buildSnow() {
    const n = 280, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-24, 24); pos[i * 3 + 1] = rnd(0, 14); pos[i * 3 + 2] = rnd(-22, 22); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
    snow.frustumCulled = false;
    scene.add(snow);
  }

  function init(canvas, colors) {
    if (tried) return ok;
    tried = true;
    try {
      if (typeof THREE === 'undefined') return false;
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(W, H, false);
      scene = new THREE.Scene();
      scene.background = canvasTex(8, 256, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#07162e'); g.addColorStop(.55, '#12406e'); g.addColorStop(1, '#8cc4e6');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
      });
      scene.fog = new THREE.Fog(0x8cc4e6, 70, 210);
      camera = new THREE.PerspectiveCamera(38, W / H, 0.5, 400);
      scene.add(new THREE.AmbientLight(0xc4dcf2, 0.95));
      const sun = new THREE.DirectionalLight(0xffffff, 0.75);
      sun.position.set(-30, 40, 30);
      scene.add(sun);
      buildTrack(colors);
      buildSnow();
      for (let i = 0; i < LANES; i++) {
        const sp = penguinSprite(colors[i]);
        const badge = badgeSprite(i + 1, colors[i]);
        const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16), new THREE.MeshBasicMaterial({ color: 0x16324a, transparent: true, opacity: 0.35 }));
        shadow.rotation.x = -Math.PI / 2;
        scene.add(sp, badge, shadow);
        pens.push({ sp, badge, shadow });
      }
      pickMark = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 3), new THREE.MeshBasicMaterial({ color: 0xf0b93a }));
      pickMark.rotation.z = Math.PI;                  // 下向きの三角
      pickRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.25, 28), new THREE.MeshBasicMaterial({ color: 0xf0b93a, side: THREE.DoubleSide }));
      pickRing.rotation.x = -Math.PI / 2;
      scene.add(pickMark, pickRing);
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; });
      ok = true;
    } catch (e) { ok = false; }
    return ok;
  }

  const ease = (cur, target, k) => cur + (target - cur) * k;

  function aimCamera(o, xs, dt) {
    const sorted = [...xs].sort((a, b) => b - a);
    const lead = sorted[0];
    const pack = (sorted[0] + sorted[1] + sorted[2] + sorted[3]) / 4;
    let p, l;
    if (mode === 'mine') {
      const x = xs[o.pick], z = laneZ(o.pick);
      p = [x - 5.5, 2.5, z + 8.5]; l = [x + 3, 1.3, z];
    } else if (mode === 'wide') {
      const tx = Math.max(START + 3, lead * 0.5 + pack * 0.5);
      p = [tx, 17, 16]; l = [tx + 2, 0, 0];
    } else if (lead > FIN - 16 || o.over) {         // 実況：ゴール前は、ゴール板の横から
      p = [FIN - 9, 3.4, 16.5]; l = [FIN + 1.5, 1.4, 0];
    } else {
      const tx = Math.max(START + 3, lead * 0.55 + pack * 0.45);
      p = [tx - 9, 7.5, 15.5]; l = [tx + 4, 0.8, 0];
    }
    const k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    camPos.x = ease(camPos.x, p[0], k); camPos.y = ease(camPos.y, p[1], k); camPos.z = ease(camPos.z, p[2], k);
    camLook.x = ease(camLook.x, l[0], k); camLook.y = ease(camLook.y, l[1], k); camLook.z = ease(camLook.z, l[2], k);
    snap = false;
    camera.position.set(camPos.x, camPos.y, camPos.z);
    camera.lookAt(camLook.x, camLook.y, camLook.z);
  }

  /*
   * o.t   : レースの時刻（秒。0 でゲートが開く）
   * o.p   : 8羽の進み具合（0〜1）  o.fin : 8羽のゴール時刻（レース前は null）
   * o.running / o.over / o.pick（0 始まり）
   */
  function render(o) {
    if (!ok) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
    last = now;
    const xs = o.p.map((p, i) => {
      let x = START + p * LEN;
      if (o.fin && o.t > o.fin[i]) x += 9 * (1 - Math.exp(-(o.t - o.fin[i]) * 0.9));   // ゴールのあと、少しすべる
      return x;
    });
    pens.forEach((pn, i) => {
      const moving = o.running && o.p[i] < 1;
      const bob = moving ? Math.abs(Math.sin(o.t * 14 + i * 1.7)) * 0.38 : 0;
      const z = laneZ(i);
      pn.sp.position.set(xs[i], 1.3 + bob, z);
      pn.sp.material.rotation = moving ? Math.sin(o.t * 14 + i * 1.7) * 0.2 : 0;
      pn.badge.position.set(xs[i], 3.05 + bob * 0.5, z);
      pn.shadow.position.set(xs[i], 0.03, z);
      pn.shadow.scale.setScalar(1 - bob * 0.5);
    });
    const pk = pens[o.pick];
    pickMark.position.set(xs[o.pick], 3.95 + Math.sin(now / 160) * 0.12, laneZ(o.pick));
    pickRing.position.set(xs[o.pick], 0.05, laneZ(o.pick));
    pk.badge.scale.set(1.15, 1.15, 1);
    pens.forEach((pn, i) => { if (i !== o.pick) pn.badge.scale.set(0.95, 0.95, 1); });

    gate.position.y = 0.75 + (o.t >= 0 ? Math.min(1, o.t / 0.5) * 2.6 : 0);
    aimCamera(o, xs, dt);

    const a = snow.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) - dt * (1.2 + (i % 5) * 0.2);
      if (y < 0) y += 14;
      a.setY(i, y);
      a.setX(i, a.getX(i) + dt * 0.5);
      if (a.getX(i) > 24) a.setX(i, -24);
    }
    a.needsUpdate = true;
    snow.position.set(camPos.x, 0, camPos.z * 0.2);

    renderer.render(scene, camera);
  }

  // ペンギンの頭の上の、画面の座標（応援の火花を出すため）
  function screenPos(i) {
    if (!ok) return { x: W / 2, y: H / 2 };
    const v = pens[i].badge.position.clone();
    v.y += 0.6;
    v.project(camera);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  }

  return {
    W, H, LEN,
    get ok() { return ok; },
    get mode() { return mode; },
    init,
    setMode(m) { mode = m; snap = true; },
    render, screenPos,
  };
})();
