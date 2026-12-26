'use strict';

/*
 * 3Dの台の共通部分（Three.js）。スロット・チンチロ・ボール抽選・コイントス・コインキャッチ・ガチャが使う。
 * 描画の装置（WebGLRenderer）は1つだけ作り、開いているゲームの枠へ、canvas ごと差し込む。
 * ブラウザが同時に持てる WebGL の数には限りがあるため、台ごとには作らない。
 * WebGL が使えないときは Stage.ok が false になり、各ゲームは、これまでの2D表示のまま動く。
 */
const Stage = (() => {
  const K = Pusher3D.kit;
  const { TAU, INK, lin, seeded, paint, medalTex } = K;
  const medalGeo = (r, th, n = 20) => K.medalGeo(14, (th * 14) / r, n).scale(r / 14, r / 14, r / 14);   // もとの形は、半径14で作ってある
  const calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  const small = window.matchMedia ? matchMedia('(max-width: 600px)').matches : false;

  let R = null, fin = null, tried = false, dead = false, canvas = null;
  let cur = null, raf = 0, last = 0;
  const envs = {};

  function renderer() {
    if (tried) return R;
    tried = true;
    if (!window.THREE) return null;
    try {
      canvas = document.createElement('canvas');
      canvas.className = 'stage3d';
      canvas.setAttribute('aria-hidden', 'true');
      R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      R.outputEncoding = THREE.sRGBEncoding;
      R.toneMapping = THREE.ACESFilmicToneMapping;
      R.shadowMap.enabled = true;
      R.shadowMap.type = THREE.PCFSoftShadowMap;
      fin = Finish3D.make(R, () => { if (cur && !dead) size(cur); });
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; if (cur && cur.host) cur.host.classList.remove('gl'); });
    } catch { R = null; }
    return R;
  }

  /* ───── 映り込み（金属やガラスに映る部屋） ───── */
  const ROOMS = {
    // 蛍光灯の並ぶ、ゲームコーナーの天井
    hall: { wall: 0x4a3524, lamps: [[26, 2.2, 0, 13, -9, 11, 0xfff2da], [22, 2.2, 0, 14, 7, 7, 0xffffff], [3, 14, -18, 5, 6, 3, 0xffe2b0], [3, 14, 18, 5, -4, 3, 0xffe2b0], [24, 7, 0, 3, -19, 1.6, 0xd8512c]] },
    // 裸電球の、和室
    zashiki: { wall: 0x2a1a0e, lamps: [[5, 5, 0, 14, 0, 16, 0xffc476], [14, 9, -19, 4, 0, 0.9, 0xc98d4a], [14, 9, 19, 4, -5, 0.6, 0x8a5a30]] },
    // 海ぞいの道。低い日ざしと、広い空
    road: { wall: 0xb9a48a, lamps: [[40, 40, 0, 14.8, 0, 1.15, 0x7fb0e0], [40, 16, 0, 9, -19.5, 1.1, 0xa8c6e2], [40, 16, 0, 9, 19.5, 1.2, 0xe8d2b4], [6, 6, -13, 11, 12, 16, 0xfff0d0], [40, 40, 0, -14.8, 0, 0.5, 0x5a5248], [40, 3.5, 0, 0.6, -19.4, 0.5, 0x4a5a4a], [40, 3.5, 0, 0.6, 19.4, 0.5, 0x4a5a4a]] },
    // ペンギンGP：夜の町・雪の日・火山・夕方
    roadnight: { wall: 0x141830, lamps: [[40, 40, 0, 14.8, 0, 0.3, 0x3a4a8a], [40, 9, 0, 4, -19.5, 0.55, 0x6a5a8a], [40, 9, 0, 4, 19.5, 0.6, 0xa87a58], [4, 4, -13, 11, 12, 6, 0xdfe8ff], [3, 3, 16, 7, 6, 5, 0xffc070], [3, 3, -16, 7, -8, 5, 0xffc070], [40, 40, 0, -14.8, 0, 0.2, 0x2a2a34]] },
    roadsnow: { wall: 0xb8c6d6, lamps: [[40, 40, 0, 14.8, 0, 1.1, 0x9cc0e2], [40, 16, 0, 9, -19.5, 1.1, 0xc4d8ea], [40, 16, 0, 9, 19.5, 1.15, 0xeeeae0], [6, 6, -13, 11, 12, 14, 0xfff6e6], [40, 40, 0, -14.8, 0, 0.85, 0xdce6f0]] },
    roadfire: { wall: 0x4a2622, lamps: [[40, 40, 0, 14.8, 0, 0.5, 0x4a2c3c], [40, 9, 0, 3, -19.5, 1.2, 0xd85a24], [40, 9, 0, 3, 19.5, 1.3, 0xe87030], [6, 6, -13, 11, 12, 9, 0xffb070], [40, 40, 0, -14.8, 0, 0.5, 0x7a2c18]] },
    roaddusk: { wall: 0x7a5a58, lamps: [[40, 40, 0, 14.8, 0, 0.8, 0x6a78b0], [40, 14, 0, 7, -19.5, 1.0, 0xc88a74], [40, 14, 0, 7, 19.5, 1.4, 0xf0a058], [6, 6, -13, 9, 12, 14, 0xffd090], [40, 40, 0, -14.8, 0, 0.4, 0x4a4248]] },
    // 夕方の、雪原
    snow: { wall: 0x31507c, lamps: [[40, 10, 0, 2, -19, 1.5, 0xffb27a], [40, 34, 0, 14.8, 0, 0.9, 0x5d86bd], [40, 34, 0, -14.8, 0, 1.0, 0xbfd6ee], [6, 3, -12, 12, 8, 14, 0xffffff], [6, 3, 12, 12, 8, 14, 0xffffff]] },
  };
  function env(name) {
    if (envs[name]) return envs[name];
    const r = ROOMS[name], es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.BoxGeometry(40, 30, 40), new THREE.MeshBasicMaterial({ color: lin(r.wall), side: THREE.BackSide })));
    for (const [w, h, x, y, z, k, c] of r.lamps) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
    }
    const pm = new THREE.PMREMGenerator(R);
    envs[name] = pm.fromScene(es, 0.02).texture;
    pm.dispose();
    return envs[name];
  }

  // 1枚の絵を GPU で描いて、とっておく（空など）
  function* bake(material, w, h, cut = 1) {      // cut: 横にいくつに分けて描くか（1コマに1つずつ描けば、止まらない）
    const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); t.texture.wrapS = THREE.RepeatWrapping;
    const cam = new THREE.Camera(), ac = R.autoClear; let ok = false; t.scissorTest = true; try { for (let i = 0; i < cut; i++) { t.scissor.set((w / cut) * i, 0, w / cut, h); const o = R.getRenderTarget(); R.autoClear = false; R.setRenderTarget(t); R.render(s, cam); R.setRenderTarget(o); R.autoClear = ac; if (i < cut - 1) yield 'gpu'; } ok = true; } finally { q.geometry.dispose(); if (!ok) t.dispose(); } return t;
  }
  // 形のデータを、少しずつ GPU に送る（小さい絵に、安い材料で描いてみる）。返す関数は、1回に n 個ぶん送り、終わったら true
  let feedKit = null;
  function feed(root) {
    feedKit = feedKit || { t: new THREE.WebGLRenderTarget(4, 4), s: new THREE.Scene(), c: new THREE.OrthographicCamera(-9000, 9000, 9000, -9000, -9000, 9000) }; const { t, s, c } = feedKit; s.overrideMaterial = s.overrideMaterial || new THREE.MeshBasicMaterial();
    const l = []; root.traverse((o) => { if (o.isMesh && o.visible) l.push(o); }); let k = 0;
    return (n) => { const e = R.shadowMap.enabled, o = R.getRenderTarget(), was = l.slice(k, k + n); R.shadowMap.enabled = false; for (const m of l) m.visible = false; for (const m of was) m.visible = true; s.add(root); R.setRenderTarget(t); R.render(s, c); R.setRenderTarget(o); s.remove(root); for (const m of l) m.visible = true; R.shadowMap.enabled = e; k += n; return k >= l.length; };
  }
  // 描いた景色から、映り込みの絵を作る
  let pmrem = null; const envFrom = (scene) => { const e = R.shadowMap.enabled; R.shadowMap.enabled = false; pmrem = pmrem || new THREE.PMREMGenerator(R); const t = pmrem.fromScene(scene, 0.012, 1, 2000); R.shadowMap.enabled = e; return t; };

  /* ───── 形の部品 ───── */
  let dummy = null;
  const D = () => dummy || (dummy = new THREE.Object3D());
  // 色つきの頂点で、1つの形にまとめる（描画の回数を減らす）
  function bin() {
    const P = [], N = [], C = [], nm = new THREE.Matrix3();
    const api = {
      add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
        const d = D(), A = geo.attributes, p = A.position.array, n = A.normal.array, own = A.color && A.color.array, c = color.isColor ? color : lin(color), ix = geo.index && geo.index.array;
        d.position.set(x, y, z); d.rotation.set(rx, ry, rz);
        if (Array.isArray(s)) d.scale.set(...s); else d.scale.setScalar(s);
        d.updateMatrix();
        const m = d.matrix.elements, q = nm.getNormalMatrix(d.matrix).elements, len = ix ? ix.length : p.length / 3;
        for (let k = 0; k < len; k++) {                // 部品は何百もあるので、写しを作らずに、直接計算する
          const i = (ix ? ix[k] : k) * 3, a = p[i], b = p[i + 1], e = p[i + 2], u = n[i], v = n[i + 1], w = n[i + 2];
          P.push(m[0] * a + m[4] * b + m[8] * e + m[12], m[1] * a + m[5] * b + m[9] * e + m[13], m[2] * a + m[6] * b + m[10] * e + m[14]);
          const X = q[0] * u + q[3] * v + q[6] * w, Y = q[1] * u + q[4] * v + q[7] * w, Z = q[2] * u + q[5] * v + q[8] * w, L = Math.sqrt(X * X + Y * Y + Z * Z) || 1;
          N.push(X / L, Y / L, Z / L);
          if (own) C.push(own[i], own[i + 1], own[i + 2]); else C.push(c.r, c.g, c.b);
        }
        return api;
      },
      geo() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        return g;
      },
      mesh(mat, parent) {
        const m = new THREE.Mesh(api.geo(), mat);
        m.castShadow = m.receiveShadow = true;
        if (parent) parent.add(m);
        return m;
      },
    };
    return api;
  }
  // 角の丸い板（中心が原点、厚みは z）
  function slab(w, h, d, r = 3, bev = 1) {
    const s = new THREE.Shape(), a = w / 2 - bev, b = h / 2 - bev, q = Math.max(0.01, Math.min(r, a, b)), Q = Math.PI / 2;
    s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.absarc(a - q, -b + q, q, -Q, 0); s.lineTo(a, b - q); s.absarc(a - q, b - q, q, 0, Q);
    s.lineTo(-a + q, b); s.absarc(-a + q, b - q, q, Q, Q * 2); s.lineTo(-a, -b + q); s.absarc(-a + q, -b + q, q, Q * 2, Q * 3);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, d - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 5 });
    g.translate(0, 0, -Math.max(0.01, d - bev * 2) / 2);
    return g;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r, l, n = 20, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n);
  const ball = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
  const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n);
  const tube = (pts, r, seg = 40, n = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, n);

  /* ───── 材質 ───── */
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mat = {
    metal: (o = {}) => std({ vertexColors: true, metalness: 0.9, roughness: 0.28, envMapIntensity: 1, ...o }),
    plastic: (o = {}) => std({ vertexColors: true, metalness: 0, roughness: 0.36, envMapIntensity: 0.6, ...o }),
    matte: (o = {}) => std({ vertexColors: true, metalness: 0, roughness: 0.85, envMapIntensity: 0.3, ...o }),
    print: (map, o = {}) => std({ map, metalness: 0, roughness: 0.5, envMapIntensity: 0.4, ...o }),
    // 裏から光る印刷（絵が、そのまま光る）
    lit: (map, k, o = {}) => std({ map, emissiveMap: map, emissive: new THREE.Color(0xffffff), emissiveIntensity: k, metalness: 0, roughness: 0.25, envMapIntensity: 0.35, ...o }),
    glass: (o = {}) => std({ color: 0xffffff, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.12, envMapIntensity: 1.6, depthWrite: false, ...o }),
  };
  function plane(w, h, m, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x, y, z); p.rotation.set(rx, ry, rz);
    p.receiveShadow = true;
    if (parent) parent.add(p);
    return p;
  }

  // 主な光（影つき）
  function sun(scene, o) {
    const l = new THREE.DirectionalLight(lin(o.color || 0xfff4e2), o.k || 1.6);
    l.position.set(...o.pos);
    l.target.position.set(...(o.at || [0, 0, 0]));
    l.castShadow = true;
    const m = small ? 1024 : 2048, r = o.r;
    l.shadow.mapSize.set(m, m);
    Object.assign(l.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: o.near || 1, far: o.far || 1000 });
    l.shadow.bias = -0.0005; l.shadow.normalBias = o.nb || 0.03 * r / 10;
    scene.add(l, l.target);
    return l;
  }
  function lamp(scene, color, k, dist, x, y, z, decay = 1.6) {
    const l = new THREE.PointLight(lin(color), k, dist, decay);
    l.position.set(x, y, z); scene.add(l);
    return l;
  }

  /* ───── 電球の列。mode: idle 点灯 / chase 流れる / fever 色が変わる / off ───── */
  const BULB = {};
  function bulbs(parent, spots, r) {
    if (!BULB.on) Object.assign(BULB, { on: lin(0xffdc96).multiplyScalar(2.2), off: lin(0x6b4a26), hot: [0xff5a38, 0xffd25a, 0x8fe0ff, 0xfff4d8].map((c) => lin(c).multiplyScalar(2.2)) });
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), spots.length), d = D();
    spots.forEach(([x, y, z], i) => { d.position.set(x, y, z); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, BULB.on); });
    parent.add(m);
    let step = -1, md = '';
    return {
      mode: 'idle',
      tick(t) {                                       // 1か所の点滅は、1秒に2回まで
        const k = Math.floor(t * (this.mode === 'fever' ? 6 : this.mode === 'chase' ? 5 : 1.2));
        if (k === step && md === this.mode) return;
        step = k; md = this.mode;
        for (let i = 0; i < spots.length; i++) {
          let c = BULB.on;
          if (md === 'off') c = BULB.off;
          else if (md === 'chase') c = (i + k) % 4 < 2 ? BULB.on : BULB.off;
          else if (md === 'fever') c = BULB.hot[(((i >> 1) + (k >> 1)) % 4 + 4) % 4];
          else c = (i + k) % 3 ? BULB.on : BULB.off;
          m.setColorAt(i, c);
        }
        m.instanceColor.needsUpdate = true;
      },
    };
  }
  // 四角の枠に沿って、等間隔に並べる
  function frameSpots(w, h, z, gap, y0 = 0) {
    const out = [], nx = Math.round(w / gap), ny = Math.round(h / gap);
    for (let i = 0; i <= nx; i++) out.push([-w / 2 + (w * i) / nx, y0 + h / 2, z]);
    for (let i = 1; i < ny; i++) out.push([w / 2, y0 + h / 2 - (h * i) / ny, z]);
    for (let i = nx; i >= 0; i--) out.push([-w / 2 + (w * i) / nx, y0 - h / 2, z]);
    for (let i = ny - 1; i > 0; i--) out.push([-w / 2, y0 + h / 2 - (h * i) / ny, z]);
    return out;
  }

  /* ───── メダル ───── */
  const medalMats = {};
  function medalMat(v = 1) {
    if (!medalMats[v]) { const [map, bumpMap] = medalTex(v); medalMats[v] = std({ map, bumpMap, bumpScale: 0.02, metalness: 0.92, roughness: 0.3, envMapIntensity: 1.05 }); }
    return medalMats[v];
  }

  /* ───── 噴き出すメダル・紙吹雪。床に当たると、はねて、とまる ───── */
  function shower(parent, geo, material, max, o) {
    const mesh = new THREE.InstancedMesh(geo, material, max), P = [], d = D(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    mesh.castShadow = !o.flutter; mesh.frustumCulled = false;
    for (let i = 0; i < max; i++) mesh.setMatrixAt(i, zero);
    parent.add(mesh);
    const paper = [INK.red, INK.gold, INK.cream, '#4d8f86', '#e59a86'].map((c) => new THREE.Color(c).convertSRGBToLinear());
    let head = 0, busy = false;
    return {
      get busy() { return busy; },
      // from: [x,y,z] / spread: 出る所の広さ / up, out: 速さ / every: 1枚ごとの間隔（秒）
      emit(n, from, { spread = [1, 0, 1], up = 10, out = 4, every = 0.03, life = 4, dir = [0, 0, 0] } = {}) {
        if (calm) n = Math.ceil(n * 0.3);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * TAU, sp = Math.random() * out;
          P[head] = { wait: i * every, life: life + Math.random(), x: from[0] + (Math.random() - 0.5) * spread[0], y: from[1] + (Math.random() - 0.5) * spread[1], z: from[2] + (Math.random() - 0.5) * spread[2],
            vx: Math.cos(a) * sp + dir[0], vy: up * (0.7 + Math.random() * 0.5), vz: Math.sin(a) * sp + dir[2], rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, wx: (Math.random() - 0.5) * 16, wz: (Math.random() - 0.5) * 16, t: 0, rest: 0, ph: Math.random() * 6 };
          if (o.flutter) mesh.setColorAt(head, paper[i % paper.length]);
          head = (head + 1) % max;
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        busy = true;
      },
      tick(dt) {
        if (!busy) return;
        busy = false;
        for (let i = 0; i < max; i++) {
          const p = P[i];
          if (!p) continue;
          busy = true;
          if (p.wait > 0) { p.wait -= dt; mesh.setMatrixAt(i, zero); continue; }
          p.t += dt;
          if (p.t > p.life) { P[i] = null; mesh.setMatrixAt(i, zero); continue; }
          if (!p.rest) {
            if (o.flutter) {                          // 紙：ひらひら、ゆっくり落ちる
              p.vy += (-o.g * 0.35 - p.vy) * Math.min(1, dt * 2.2);
              p.vx *= Math.exp(-dt * 1.4); p.vz *= Math.exp(-dt * 1.4);
              p.x += (p.vx + Math.sin(p.t * 5 + p.ph) * o.g * 0.09) * dt;
            } else { p.vy -= o.g * dt; p.x += p.vx * dt; }
            p.y += p.vy * dt; p.z += p.vz * dt;
            p.rx += p.wx * dt; p.rz += p.wz * dt;
            const fl = typeof o.floor === 'function' ? o.floor(p.x, p.z) : o.floor;
            if (p.y < fl) {
              p.y = fl;
              if (!o.flutter && Math.abs(p.vy) > o.g * 0.14) { p.vy = -p.vy * 0.36; p.vx *= 0.6; p.vz *= 0.6; p.wx *= 0.5; p.wz *= 0.5; } else { p.rest = 1; p.rx = Math.round(p.rx / Math.PI) * Math.PI; p.rz = 0; }
            }
          }
          const left = p.life - p.t;
          d.position.set(p.x, p.y, p.z); d.rotation.set(p.rx, p.ry, p.rz); d.scale.setScalar(left < 0.35 ? left / 0.35 : 1);
          d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }
  const medalShower = (parent, r, max, floor, g) => shower(parent, medalGeo(r, r * 0.2, 18), medalMat(1), max, { floor, g });
  const paperShower = (parent, s, max, floor, g) => shower(parent, new THREE.PlaneGeometry(s, s * 0.7), std({ side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }), max, { floor, g, flutter: true });

  /* ───── 全画面：3Dは画面いっぱいに描き、もとの枠（比 ar）が、操作パネルをよけた空きに収まるように、カメラを合わせる ─────
   * docked() が true の間、枠（host）は画面いっぱい。もとの枠の位置は、CSS の --fx --fy --fw --fh で、重ねる絵にも伝える。 */
  const docked = () => document.body.classList.contains('dock'), frames = new WeakMap();
  /* 3Dの上に重ねる、2Dの絵。描く側の座標は、いつも、もとの枠（w × h）。
   * wide: 全画面では、画面いっぱいに描ける。枠の外は、マイナスの座標や、w・h より大きい座標になる。
   *   all: 画面全体の範囲 / view: パネルに隠れない範囲（x0, y0, x1, y1）
   * 描く前に、毎回 fit() を呼ぶ。大きさが変わったときだけ、細かさを合わせ直す（true を返す） */
  function overlay(cv, w, h, wide = false) {
    const ctx = cv.getContext('2d'), base = { x0: 0, y0: 0, x1: w, y1: h }, o = { ctx, all: base, view: base };
    let key = '';
    o.fit = () => {
      const F = docked() ? frames.get(cv.parentElement) : null, dpr = Math.min(window.devicePixelRatio || 1, 2), cw = F ? F.w : cv.clientWidth || w;
      const k = F ? `${F.W}x${F.H}|${F.x}|${F.y}|${F.w}|${F.vw}x${F.vh}` : `n${cw}`;
      if (k === key) return false;
      key = k;
      if (F && wide) {
        const q = F.w / w, s = q * Math.min(dpr, Math.sqrt(1.8e6 / (F.W * F.H))), r = s / q;
        cv.width = Math.round(F.W * r); cv.height = Math.round(F.H * r); cv.style.aspectRatio = 'auto'; cv.classList.add('wide');
        ctx.setTransform(s, 0, 0, s, F.x * r, F.y * r);
        o.all = { x0: -F.x / q, y0: -F.y / q, x1: (F.W - F.x) / q, y1: (F.H - F.y) / q };
        o.view = { x0: o.all.x0, y0: o.all.y0, x1: (F.vw - F.x) / q, y1: (F.vh - F.y) / q };
        return true;
      }
      const s = Math.max(1, Math.min(3, (cw / w) * dpr));
      cv.width = Math.round(w * s); cv.height = Math.round(h * s); cv.style.aspectRatio = `${w} / ${h}`; cv.classList.remove('wide');
      ctx.setTransform(s, 0, 0, s, 0, 0); o.all = o.view = base;
      return true;
    };
    return o;
  }
  function frame(host, ar) {
    const W = window.innerWidth, H = host.clientHeight || window.innerHeight, sec = host.closest('.game') || $('.game.active'), r = sec ? sec.getBoundingClientRect() : { left: W, top: H }, side = r.left > 1;
    const x0 = 0, y0 = 56, x1 = side ? r.left : W, y1 = side ? H : r.top;
    if (sec) sec.style.setProperty('--dh', `${side ? r.bottom : H - r.top}px`);
    const w = Math.max(60, Math.min(x1 - x0 - 12, (y1 - y0 - 10) * ar)), h = w / ar;
    const F = { W, H, w, h, x: (x0 + x1 - w) / 2, y: (y0 + y1 - h) / 2, vw: x1, vh: y1 };      // vw, vh: パネルに隠れない範囲
    frames.set(host, F);
    for (const k of ['x', 'y', 'w', 'h']) host.style.setProperty('--f' + k, `${F[k]}px`);
    host.style.setProperty('--pw', `${x1}px`); host.style.setProperty('--ph', `${y1}px`);      // パネルに隠れない広さ
    return F;
  }
  function aim(cam, F, ar) {
    if (F) { cam.aspect = F.W / F.H; cam.zoom = F.h / F.H; cam.setViewOffset(F.W, F.H, F.W / 2 - F.x - F.w / 2, F.H / 2 - F.y - F.h / 2, F.W, F.H); }
    else { cam.aspect = ar; cam.zoom = 1; cam.clearViewOffset(); }
    cam.updateProjectionMatrix();
  }
  // 画面全体の座標（project の結果）を、もとの枠の中の 0〜1 に直す
  const inFrame = (v, F) => { const x = v.x * 0.5 + 0.5, y = -v.y * 0.5 + 0.5; return F ? { x: (x * F.W - F.x) / F.w, y: (y * F.H - F.y) / F.h } : { x, y }; };

  // 台のうしろの店内（全画面では、枠の外まで見える）。z: 壁の位置 / y: 床の高さ / u: 壁の高さ
  let roomTex = null;
  function room(scene, z, y, u, k = 0.32) {
    if (!roomTex) roomTex = paint(1024, 256, (x, w, h) => {      // 小さめに描いて、うしろを少しぼかす
      x.fillStyle = '#4a231c'; x.fillRect(0, 0, w, h);
      [INK.cream, INK.red, INK.gold, '#2f7f86'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, h * 0.16 + i * 9, w, 7); });
      const ids = Object.keys(Decor.signs), rnd = seeded(19);
      for (let i = 0; i < 8; i++) {
        const px = i * 128 + 10, c = ['#8f2415', '#1f5c58', '#27476b', '#6a4026'][i % 4];
        x.fillStyle = '#160d09'; x.fillRect(px - 3, 60, 114, 196); x.fillStyle = c; x.fillRect(px, 63, 108, 193);
        x.save(); x.translate(px + 4, 67); x.scale(100 / 360, 30 / 104); x.beginPath(); x.rect(0, 0, 360, 104); x.clip(); Decor.signs[ids[(i * 5 + 1) % ids.length]](x, 360, 104); x.restore();
        const g = x.createLinearGradient(0, 104, 0, 176); g.addColorStop(0, '#f0d9a0'); g.addColorStop(1, '#6f8f8c'); x.fillStyle = g; x.fillRect(px + 9, 104, 90, 74);
        for (let q = 0; q < 26; q++) { x.fillStyle = ['#c79a45', '#b83018', '#2f7f86', '#efe0bd'][q % 4]; x.beginPath(); x.arc(px + 14 + rnd() * 80, 132 + rnd() * 42, 3 + rnd() * 4, 0, TAU); x.fill(); }
        x.fillStyle = INK.cream; x.fillRect(px, 184, 108, 9);
      }
      x.fillStyle = 'rgba(20,9,6,.42)'; x.fillRect(0, 0, w, h);
    });
    plane(u * 4, u, mat.lit(roomTex, k, { roughness: 0.9 }), scene, 0, y + u / 2, z).receiveShadow = false;
    const f = paint(560, 560, Decor.carpet); f.wrapS = f.wrapT = THREE.RepeatWrapping; f.repeat.set(12, 6);
    plane(u * 4, u * 2, mat.print(f, { roughness: 0.95 }), scene, 0, y, z + u, -Math.PI / 2);
  }

  /* ───── 台の登録と、描画のくり返し ───── */
  function size(st) {
    const own = st.o.host !== '#hallBox' && docked(), ar = st.o.w / st.o.h;
    st.F = own ? frame(st.host, ar) : null;
    if (st.view && st.o.host !== '#hallBox') aim(st.view.camera, st.F, ar);
    if (own) {
      const { W, H } = st.F;
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.6 : 2, Math.sqrt(fin.px / Math.max(1, W * H))));
      R.setSize(W, H, false); canvas.style.aspectRatio = 'auto';
      return;
    }
    st.host.style.setProperty('--ar', st.o.w / st.o.h);            // 枠の幅を決めるのに使うので、測るより先に
    const w = st.host.clientWidth || st.o.w, h = (w * st.o.h) / st.o.w;
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.6 : 2, Math.sqrt(fin.px / Math.max(1, w * h))));   // 描く点の数は、画質の段（finish3d.js）で決まる
    R.setSize(w, h, false);
    canvas.style.aspectRatio = `${st.o.w} / ${st.o.h}`;
  }
  function paintOnce(st, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.05));       // 描画が遅い端末でも、動きは実時間どおり（細かく刻んで計算）
    for (let i = 0; i < n; i++) { st.t += dt / n; st.view.update(dt / n, st.t); }
    if (st.view.still) return;                         // 幕の裏で準備しているあいだは、描かない（前の絵が残る）
    R.toneMappingExposure = st.view.exposure || 0.9;
    fin.render(st.view);
  }
  // はじめて描く台は、シェーダーがそろうまで「準備中」を出して待つ。画面は止めない
  function start(st) {
    cancelAnimationFrame(raf);
    st.host.classList.toggle('wait', !st.ready);
    if (st.ready) { last = performance.now(); paintOnce(st, 0); raf = requestAnimationFrame(loop); return; }
    if (st.warm) return;
    st.warm = K.brew(R, st.view.scene, st.view.camera);
    const look = () => {
      if (!dead && !st.warm()) { setTimeout(look, 25); return; }
      st.ready = true;
      st.host.classList.remove('wait');
      if (cur === st && !dead) start(st);
    };
    look();
  }
  function loop(now) {
    if (!cur) return;
    raf = requestAnimationFrame(loop);
    if (Finish3D.early(now, last)) return;
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    if (!dead) { fin.pace(); paintOnce(cur, dt); }      // 画質を変えると絵が消えるので、描く前に決める
  }

  /* 台が多いので、GPU に置くのは最近の数台だけ。ほかの台は、絵と形のデータを GPU から外す。
     元のデータは残っているので、次に描くときに Three.js が自動で送り直す（環境マップは送り直せないので、外さない） */
  const warm = [], KEEP = small ? 2 : 4;
  function chill(root) {
    const tex = (v) => { if (v && v.isTexture && !v.isRenderTargetTexture) v.dispose(); };
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.material) [].concat(o.material).forEach((m) => Object.values(m).forEach(tex));
      if (o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    });
  }
  function touch(st) {
    const i = warm.indexOf(st); if (i >= 0) warm.splice(i, 1);
    warm.push(st);
    while (warm.length > KEEP) chill(warm.shift().view.scene);
  }

  // o: { host: 枠, w, h: 縦横の比, build(): { scene, camera, update(dt, t), exposure } }
  function define(o) {
    const st = { o, host: null, view: null, t: 0, failed: false, ready: false, warm: null };
    return {
      get ok() { return !!st.view && !dead; },
      get ready() { return st.ready || dead; },
      get view() { return st.view; },
      show() {
        if (dead || st.failed || !renderer()) return false;
        st.host = $(o.host);
        if (!st.view) {
          try { st.view = o.build(); } catch (e) { st.failed = true; console.error(e); return false; }
        }
        st.host.prepend(canvas);
        st.host.classList.add('gl');
        cur = st; touch(st); fin.fresh(o.host);
        size(st);
        start(st);
        return true;
      },
      hide() { if (cur === st) { cur = null; cancelAnimationFrame(raf); } },
      // 画面の位置（0〜1）から、当たった物を調べる
      hit(e, objs) {
        if (!st.view || cur !== st) return null;
        const r = canvas.getBoundingClientRect();
        const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        const c = new THREE.Raycaster();
        c.setFromCamera(v, st.view.camera);
        return c.intersectObjects(objs, true)[0] || null;
      },
    };
  }
  window.addEventListener('resize', () => { if (cur && !dead) size(cur); });
  if (window.ResizeObserver) {                          // パネルの高さが変わったら、合わせ直す
    let key = '';
    const ro = new ResizeObserver(() => { if (!docked()) return; const g = $('.game.active'), k = g && `${g.clientWidth}x${g.clientHeight}`; if (k && k !== key) { key = k; window.dispatchEvent(new Event('resize')); } });
    window.addEventListener('load', () => $$('.game').forEach((g) => ro.observe(g)));
  }

  // 1枚の絵として描いて、2D の canvas に写す（図鑑のフィギュアなど）
  function snapshot(scene, camera, target, w, h, exposure = 1) {
    if (dead || !renderer()) return false;
    const old = new THREE.Vector2(); R.getSize(old);
    const pr = R.getPixelRatio();
    R.setPixelRatio(1); R.setSize(w, h, false);
    R.setClearColor(0x000000, 0); R.toneMappingExposure = exposure;
    const bg = scene.background; scene.background = null;
    R.shadowMap.needsUpdate = true; R.render(scene, camera);
    target.width = w; target.height = h;
    target.getContext('2d').drawImage(canvas, 0, 0, w, h);
    scene.background = bg;
    R.setPixelRatio(pr); R.setSize(old.x, old.y, false);
    if (cur && cur.ready) paintOnce(cur, 0);              // 開いている台の絵を、すぐ戻す
    return true;
  }

  // snapshot の前に、シェーダーを裏で用意しておく。そろったら fn を呼ぶ（画面は止めない）
  function prepare(scene, camera, fn) {
    if (dead || !renderer()) return;
    const ok = K.brew(R, scene, camera), look = () => { if (dead) return; if (ok()) fn(); else setTimeout(look, 60); };
    setTimeout(look, 60);
  }

  /* ───── 7セグの表示。消えている線も、うすく見える ───── */
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
  function seg(x, str, px, py, w, h, on, off) {
    const t = w * 0.17, g = t * 0.22, m = h / 2, sk = -h * 0.09;
    const bar = (hz, ax, ay, len) => { x.beginPath(); if (hz) { x.moveTo(ax + g, ay); x.lineTo(ax + g + t / 2, ay - t / 2); x.lineTo(ax + len - g - t / 2, ay - t / 2); x.lineTo(ax + len - g, ay); x.lineTo(ax + len - g - t / 2, ay + t / 2); x.lineTo(ax + g + t / 2, ay + t / 2); } else { x.moveTo(ax, ay + g); x.lineTo(ax + t / 2, ay + g + t / 2); x.lineTo(ax + t / 2, ay + len - g - t / 2); x.lineTo(ax, ay + len - g); x.lineTo(ax - t / 2, ay + len - g - t / 2); x.lineTo(ax - t / 2, ay + g + t / 2); } x.closePath(); x.fill(); };
    const P = { a: [1, 0, 0, w], b: [0, w, 0, m], c: [0, w, m, m], d: [1, 0, h, w], e: [0, 0, m, m], f: [0, 0, 0, m], g: [1, 0, m, w] };
    [...String(str)].forEach((c, i) => {
      x.save(); x.translate(px + i * w * 1.55, py); x.transform(1, 0, sk / h, 1, 0, 0);
      for (const k of 'abcdefg') { x.fillStyle = (SEG[c] || '').includes(k) ? on : off; bar(...P[k]); }
      x.restore();
    });
  }
  // 描き直せる絵（数字の表示など）
  function screen(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    let key = null;
    return { tex, set(...a) { const k = a.join('|'); if (k === key) return; key = k; x.clearRect(0, 0, w, h); draw(x, w, h, ...a); tex.needsUpdate = true; } };
  }

  const ease = { out: (k) => 1 - Math.pow(1 - k, 3), inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), back: (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2) };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  return {
    bake, feed, chill, envFrom, ready: (s, c) => K.brew(R, s, c), ahead: (s) => { const t = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), o = R.getRenderTarget(); R.setRenderTarget(t); K.brew(R, s, new THREE.Camera()); R.setRenderTarget(o); t.dispose(); }, upload: (t) => R.initTexture(t), room, docked, overlay, frame, aim, inFrame, get F() { return cur && cur.F; },
    ...K, calm, small, define, env, bin, slab, box, cyl, ball, lathe, tube, mat, plane, sun, lamp, bulbs, frameSpots,
    medalGeo, medalMat, medalShower, paperShower, snapshot, prepare, seg, screen, ease, clamp01,
    get usable() { return !dead && !!renderer(); },
    get level() { return fin.level; }, set level(v) { fin.level = v; },                     // 仕上げの段階（確認用）
    // 確認用：開いている台を sec 秒ぶん進める。1コマの平均の描画時間（ミリ秒）を返す。draw を false にすると、描かずに時間だけ進める
    // 一度作った絵の計算式（シェーダー）を捨てずに残す。コースを行き来するときに、作り直しで止まらないように
    pin() { if (R) R.info.programs.forEach((p) => { if (!p.kept) { p.kept = true; p.usedTimes++; } }); },
    advance(sec, draw = true) {
      if (!cur) return 0;
      if (!draw) { for (let i = Math.round(sec * 60); i > 0 && cur; i--) { cur.t += 1 / 60; cur.view.update(1 / 60, cur.t); } last = performance.now(); return 0; }
      const n = Math.max(1, Math.round(sec * 60)), t0 = performance.now(), px = new Uint8Array(4), gl = R.getContext();
      for (let i = 0; i < n; i++) paintOnce(cur, 1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      last = performance.now();
      return (last - t0) / n;
    },
  };
})();
