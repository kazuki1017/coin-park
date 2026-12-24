'use strict';

/*
 * スコアを競う5台（つみ氷・だるま落とし・射的・やかんカーリング・もちつき）で使う、手作りの質感と、絵の描き方。
 *   Craft.mat   : 筆で塗った木、木目、布、雪、氷。つやは出さず、塗りむらと、地の目を出す
 *   Craft.cut   : はさみで切ったような、少しゆがんだ形 / brush: かすれた筆 / tooth: 紙の目と、絵の具のむら
 *   Craft.hariko: ペンギンを、つやのない張り子にする
 */
const Craft = (() => {
  const { lin, seeded, paint, TAU } = Stage;
  const NOISE = `
    varying vec3 vCp;
    float cH( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
    float cN( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( mix( cH( i ), cH( i + vec3( 1, 0, 0 ) ), f.x ), mix( cH( i + vec3( 0, 1, 0 ) ), cH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
        mix( mix( cH( i + vec3( 0, 0, 1 ) ), cH( i + vec3( 1, 0, 1 ) ), f.x ), mix( cH( i + vec3( 0, 1, 1 ) ), cH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
  // q: 形の中の位置。筆や木目の向き（axis）が x になるように、入れかえてある
  const KIND = {
    paint: 'k = 1.0 + ( cN( q * vec3( 1.2, 15.0, 15.0 ) ) - 0.5 ) * 0.24 + ( cN( q * 1.7 + 4.0 ) - 0.5 ) * 0.2 + ( cN( q * 46.0 ) - 0.5 ) * 0.09;',
    wood: 'float r = q.y * 2.3 + q.z * 1.5 + cN( q * vec3( 0.5, 1.6, 1.6 ) ) * 1.7; k = mix( 0.76, 1.06, smoothstep( 0.0, 0.75, fract( r * 2.6 ) ) ) + ( cN( q * vec3( 2.2, 70.0, 70.0 ) ) - 0.5 ) * 0.22;',
    cloth: 'k = 0.94 + 0.1 * sin( q.x * 95.0 ) * sin( q.y * 95.0 ) + ( cN( q * 2.2 ) - 0.5 ) * 0.2;',
    snow: 'k = 0.97 + ( cN( q * 1.3 ) - 0.5 ) * 0.1 + ( cN( q * 30.0 ) - 0.5 ) * 0.07;',
    ice: 'float c = cN( q * vec3( 1.4, 5.0, 1.4 ) + 2.0 ); k = 0.8 + c * 0.3 + ( cN( q * vec3( 26.0, 2.5, 26.0 ) ) - 0.5 ) * 0.12 + ( cN( q * 38.0 ) - 0.5 ) * 0.06;',
    tin: 'k = 1.0 + ( cN( q * 3.4 ) - 0.5 ) * 0.22 + ( cN( q * vec3( 3.0, 60.0, 60.0 ) ) - 0.5 ) * 0.14;',
  };
  const AXIS = { x: 'vCp', y: 'vCp.yzx', z: 'vCp.zxy' };
  function mat(kind = 'paint', o = {}) {
    const { axis = 'x', size = 1, ...rest } = o;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: kind === 'tin' ? 0.55 : 0, roughness: kind === 'tin' ? 0.46 : kind === 'ice' ? 0.62 : 0.94, envMapIntensity: kind === 'tin' ? 0.8 : 0.28, ...rest });
    m.onBeforeCompile = (s) => {
      s.vertexShader = 'varying vec3 vCp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCp = position;');
      s.fragmentShader = NOISE + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 q = ${AXIS[axis]} * ${(1 / size).toFixed(3)}; float k = 1.0; ${KIND[kind]} diffuseColor.rgb *= k; }`);
    };
    m.customProgramCacheKey = () => `craft-${kind}-${axis}-${size}`;
    return m;
  }

  /* ───── 紙に描く ───── */
  function cut(x, pts, color, r, j = 4) {
    x.fillStyle = color; x.beginPath();
    pts.forEach(([a, b], i) => {
      const [c, d] = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 70));
      for (let k = 0; k < n; k++) { const px = a + ((c - a) * k) / n + (r() - 0.5) * j, py = b + ((d - b) * k) / n + (r() - 0.5) * j; if (i || k) x.lineTo(px, py); else x.moveTo(px, py); }
    });
    x.closePath(); x.fill();
  }
  function brush(x, ax, ay, bx, by, w, color, r, dry = 0.3) {
    const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L, n = Math.max(3, Math.round(w / 2.4));
    x.save(); x.strokeStyle = color; x.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      if (r() < dry * 0.3) continue;
      const o = (i / (n - 1) - 0.5) * w, s = r() * r() * dry * 0.25, e = 1 - r() * r() * dry, wob = (r() - 0.5) * 3;
      x.lineWidth = 1.8 + r() * 2; x.globalAlpha = 0.7 + r() * 0.3; x.beginPath(); x.moveTo(ax + nx * o + (bx - ax) * s, ay + ny * o + (by - ay) * s);
      x.quadraticCurveTo(ax + nx * o + (bx - ax) * 0.5 + nx * wob, ay + ny * o + (by - ay) * 0.5 + ny * wob, ax + nx * o + (bx - ax) * e, ay + ny * o + (by - ay) * e); x.stroke();
    }
    x.restore();
  }
  // 平らな面を、太い筆で塗る。少しずつ色が違う
  function wash(x, x0, y0, w, h, cs, r, bw = 46) {
    x.fillStyle = cs[0]; x.fillRect(x0, y0, w, h);
    x.save(); x.beginPath(); x.rect(x0, y0, w, h); x.clip();
    for (let y = y0; y < y0 + h + bw; y += bw * 0.55) for (let px = x0 - 60; px < x0 + w;) { const l = 160 + r() * 340; brush(x, px, y + (r() - 0.5) * bw * 0.6, px + l, y + (r() - 0.5) * bw * 0.5, bw, cs[Math.floor(r() * cs.length)], r, 0.6); px += l * 0.8; }
    x.restore();
  }
  function tooth(x, w, h, r, k = 1) {
    const n = Math.min(26000, (w * h) / 60);
    for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(30,16,8,${r() * 0.1 * k})` : `rgba(255,244,220,${r() * 0.1 * k})`; x.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 1.2); }
    x.lineWidth = 0.8; for (let i = 0; i < n / 260; i++) { x.strokeStyle = `rgba(255,246,226,${0.05 + r() * 0.08 * k})`; const a = r() * w, b = r() * h, t = r() * 6; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + Math.cos(t) * 14, b + Math.sin(t) * 14, a + Math.cos(t + 0.6) * 30, b + Math.sin(t + 0.6) * 30); x.stroke(); }
  }
  // 看板の字：ふちも影もつけず、筆で書いたように、ふちを少しかすれさせる
  function kanban(x, s, px, py, size, color, bg, r, gap = 0) {
    x.save(); x.font = `900 ${size}px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
    const cs = [...s], step = size * (1 + gap), x0 = px - ((cs.length - 1) * step) / 2;
    cs.forEach((c, i) => { x.save(); x.translate(x0 + i * step, py + (r() - 0.5) * size * 0.05); x.rotate((r() - 0.5) * 0.05); x.fillText(c, 0, 0); x.restore(); });
    x.fillStyle = bg; x.globalAlpha = 0.5; for (let i = 0; i < size * cs.length * 0.5; i++) x.fillRect(x0 - size / 2 + r() * step * cs.length, py - size / 2 + r() * size, 1 + r() * 3, 0.8 + r());
    x.restore();
  }

  const mats = new Map();
  function hariko(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (!mats.has(o.material)) { const s = o.material; mats.set(s, s.map ? new THREE.MeshStandardMaterial({ map: s.map, roughness: 0.95, metalness: 0, envMapIntensity: 0.25 }) : mat('paint', { size: 1.6 })); }
      o.material = mats.get(o.material);
    });
    return root;
  }
  // 店や庭の中の台。光は、やわらかい昼の光
  function scene(o) {
    const s = Booth.hall({ env: 'hall', hemi: 0.95, k: 1.05, bg: 0x6b5a48, ...o });
    return s;
  }
  // 影だけでなく、地面との境も出す、まるい陰
  let blobT = null;
  function blob(parent, r) {
    if (!blobT) blobT = paint(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 6, 64, 64, 62); g.addColorStop(0, 'rgba(30,14,6,.55)'); g.addColorStop(1, 'rgba(30,14,6,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
    const p = Stage.plane(r * 2, r * 2, new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false }), parent, 0, 0.012, 0, -Math.PI / 2); p.receiveShadow = false; return p;
  }
  // とびちる、小さなかけら（木くず・氷のくず・もちとり粉）。つぶは、光らせない
  function bits(parent, geo, m, max, g = 14) {
    const q = new THREE.InstancedMesh(geo, m, max), P = [], d = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0); let h = 0, busy = true;
    q.frustumCulled = false; q.castShadow = true; for (let i = 0; i < max; i++) q.setMatrixAt(i, zero); parent.add(q);
    return {
      emit(n, x, y, z, v = 3, up = 4, dir = 0, life = 0.8) { if (Stage.calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = Math.random() * v; P[h] = { x, y, z, vx: Math.cos(a) * s + dir, vy: up * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * s, t: 0, l: life * (0.6 + Math.random() * 0.7), r: Math.random() * 6, s: 0.5 + Math.random() * 0.9, f: y - 9 }; h = (h + 1) % max; } busy = true; },
      tick(dt, floor = -1e9) { if (!busy) return; busy = false; for (let i = 0; i < max; i++) { const p = P[i]; if (!p) continue; busy = true; p.t += dt; if (p.t > p.l) { P[i] = null; q.setMatrixAt(i, zero); continue; } p.vy -= g * dt; p.x += p.vx * dt; p.y = Math.max(floor, p.y + p.vy * dt); p.z += p.vz * dt; d.position.set(p.x, p.y, p.z); d.rotation.set(p.r + p.t * 7, p.r, p.t * 5); d.scale.setScalar(p.s * Math.min(1, (p.l - p.t) * 5)); d.updateMatrix(); q.setMatrixAt(i, d.matrix); } q.instanceMatrix.needsUpdate = true; },
    };
  }
  return { mat, cut, brush, wash, tooth, kanban, hariko, scene, blob, bits, seeded, lin };
})();
