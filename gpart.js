'use strict';

/*
 * ペンギンGPの、絵の部品。空と雲、葉の茂った木、草、観客、ビルの壁、ぬれた道。
 *   sky(Q, city)  : 空を GPU で1枚に描いておき、丸い天井に映す。{ root, tex, env }
 *   leaves / tuft : 葉や草の絵を、たくさんの小さな板にはって、茂みにする
 *   dress(root)   : 遠くの物ほど、空の色にとけこませる。日のほうは、まぶしく
 *   どのコースでも同じ計算式（シェーダー）を使うので、コースを切りかえても作り直しがいらない
 */
const GPArt = (() => {
  const { TAU, lin, seeded, paint, clamp01, small } = Stage, PI = Math.PI, V3 = THREE.Vector3;
  const mix = (a, b, k) => a + (b - a) * k, once = {}, keep = (k, f) => once[k] || (once[k] = f());
  const SUN = new V3(-0.62, 0.5, 0.6).normalize(), U = { sun: { value: SUN }, glow: { value: new THREE.Color() }, t: { value: 0 } };      // どの材料でも使う値
  const NOISE = `
    float h1( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    float n1( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h1( i ), h1( i + vec2( 1, 0 ) ), f.x ), mix( h1( i + vec2( 0, 1 ) ), h1( i + vec2( 1, 1 ) ), f.x ), f.y ); }`;

  /* ───── 空 ───── */
  // 空の絵の、たての位置。地平線の近くほど細かく
  const LOW = 0.07, ELEV = `float vOf( float e ) { return sqrt( clamp( ( e + ${LOW} ) / ${(PI / 2 + LOW).toFixed(4)}, 0.0, 1.0 ) ); }`;
  const noiseT = () => keep('noiseT', () => { const d = new Uint16Array(256 * 256 * 4), r = seeded(41); for (let i = 0; i < d.length; i += 4) { d[i] = THREE.DataUtils.toHalfFloat(r()); d[i + 3] = 15360; } const t = new THREE.DataTexture(d, 256, 256, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
  const skyU = () => ({ nz: { value: noiseT() }, c0: { value: new V3() }, c1: { value: new V3() }, c2: { value: new V3() }, c3: { value: new V3() }, c4: { value: new V3() }, k0: { value: new V3() }, k1: { value: new V3() }, k2: { value: new V3() }, wisp: { value: new V3() }, h0: { value: new V3() }, h1c: { value: new V3() }, h2: { value: new V3() }, haze: { value: new V3() }, sun: U.sun, cover: { value: 0.5 }, stars: { value: 0 }, city: { value: 0 }, seed: { value: 0 }, fine: { value: 0.001 } });
  const skyM = () => keep('skyM', () => new THREE.ShaderMaterial({ uniforms: skyU(), depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: `varying vec2 u; uniform vec3 c0, c1, c2, c3, c4, k0, k1, k2, wisp, h0, h1c, h2, haze, sun; uniform float cover, stars, city, seed, fine; uniform sampler2D nz;
    float h1( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    // ノイズは、乱数の絵を読む（1つずつ計算すると、計算式の用意に何秒もかかる）
    float n1( vec2 p ) { vec2 i = floor( p ), f = p - i; return texture2D( nz, ( i + f * f * ( 3.0 - 2.0 * f ) + 0.5 ) / 256.0 ).r; }
    float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 6; i++ ) { s += a * n1( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3; a *= 0.5; } return s; }
    // まわりを1周しても、つなぎ目が出ないノイズ
    float ring( float az, float f, float y ) { float a = az * f, b = ( az - ${TAU.toFixed(5)} ) * f, k = smoothstep( 5.2, 6.2831, az ); return mix( fbm( vec2( a, y ) ), fbm( vec2( b, y ) ), k ); }
    void main(){
      float az = u.x * ${TAU.toFixed(5)}, e = u.y * u.y * ${(PI / 2 + LOW).toFixed(4)} - ${LOW}, ce = cos( e ); vec3 d = vec3( sin( az ) * ce, sin( e ), cos( az ) * ce ); float q = 1.0 - clamp( e / 0.62, 0.0, 1.0 );
      vec3 c = q < 0.4 ? mix( c0, c1, q / 0.4 ) : q < 0.68 ? mix( c1, c2, ( q - 0.4 ) / 0.28 ) : q < 0.86 ? mix( c2, c3, ( q - 0.68 ) / 0.18 ) : mix( c3, c4, ( q - 0.86 ) / 0.14 );
      if ( stars > 0.5 ) { vec2 g = vec2( az * 90.0, e * 90.0 ), i = floor( g ), f = fract( g ) - 0.5; float r = h1( i + 3.0 ); if ( r > 0.955 ) { float b = h1( i + 9.0 ); c += vec3( 0.8, 0.88, 1.0 ) * smoothstep( 0.16 + b * 0.14, 0.0, length( f * vec2( ce, 1.0 ) - ( vec2( b, h1( i + 5.0 ) ) - 0.5 ) * 0.5 ) ) * ( 0.25 + b * b ) * smoothstep( 0.02, 0.2, e ); } }
      float A = 0.0;
      // 高い空の、すじ雲
      if ( e > 0.0 ) { vec2 p = d.xz / ( d.y + 0.16 ); float w = fbm( vec2( p.x * 0.7 + p.y * 0.5, p.y * 2.6 - p.x * 1.4 ) + seed ); w = smoothstep( 0.52, 0.86, w ) * smoothstep( 0.05, 0.3, e ) * 0.42; c = mix( c, wisp, w ); A += w * 0.4; }
      // わた雲。日のほうを明るく、底を暗く
      if ( e > 0.0 ) { vec2 p = d.xz / ( d.y + 0.1 ) * 1.15 + seed * 3.0, s = normalize( sun.xz ) * 0.16; float t = 0.69 - cover * 0.28, a = fbm( p ), v = smoothstep( t, t + 0.15, a ); if ( v > 0.0 ) { float b = fbm( p + s ), b2 = fbm( p + s * 2.2 ), l = clamp( 0.62 + ( a - b ) * 2.6 + ( a - b2 ) * 1.4 - ( a - t ) * 0.9, 0.0, 1.0 ); vec3 k = l < 0.5 ? mix( k0, k1, l * 2.0 ) : mix( k1, k2, l * 2.0 - 1.0 ); v *= smoothstep( 0.02, 0.16, e ) * 0.94; c = mix( c, k, v ); A = max( A, v ); } }
      // 遠くの入道雲。底は平ら
      { float b = 0.02 + ring( az, 0.8, 2.0 + seed ) * 0.03, y = ( e - b ) / 0.3, m = ring( az, 3.2, seed + 5.0 ) * 1.25 - 0.36, f = ring( az, 13.0, e * 19.0 + seed ), a = m * 1.1 - y + ( f - 0.5 ) * 0.62, v = smoothstep( 0.0, 0.07, a ) * smoothstep( -0.02, 0.03, y ) * smoothstep( 0.0, 0.5, cover + 0.2 ); if ( v > 0.0 ) { vec2 sd = vec2( sin( atan( sun.x, sun.z ) - az ), 0.8 ); float f2 = ring( mod( az + sd.x * 0.03, 6.2831 ), 13.0, ( e + 0.025 ) * 19.0 + seed ), l = clamp( 0.34 + y * 0.8 + ( f - f2 ) * 1.7, 0.0, 1.0 ); vec3 k = l < 0.5 ? mix( k0, k1, l * 2.0 ) : mix( k1, k2, l * 2.0 - 1.0 ); c = mix( c, mix( c4, k, 0.5 + 0.42 * smoothstep( 0.0, 0.7, y ) ), v * 0.92 ); A = max( A, v * 0.9 ); } }
      // 遠い山。町のコースは、手前に遠くのビル
      for ( int i = 0; i < 3; i++ ) { float j = float( i ), w = 3.0 + j * 2.5, top = 0.075 - j * 0.02, r = ring( az, w, j * 11.0 + 2.0 ), y = top * ( 0.35 + r * 1.3 ) - 0.008; vec3 k = i == 0 ? h0 : i == 1 ? h1c : h2; float on = 0.0; if ( city > 0.5 && i > 0 ) { float cw = 260.0 - j * 60.0, id = floor( az * cw / 6.2832 ); y = ( 0.012 + 0.052 * pow( h1( vec2( id, j ) ), 2.2 ) * ( 0.4 + r ) ) * ( 1.2 - j * 0.25 ); if ( stars > 0.5 ) { vec2 g = vec2( az * cw / 6.2832 * 5.0, e * 420.0 ); on = step( 0.62, h1( floor( g ) + j * 31.0 ) ) * step( 0.25, fract( g.x ) ) * step( 0.3, fract( g.y ) ); } }
        float v = smoothstep( y + fine, y - fine, e ); k = mix( k, haze, 0.25 + 0.6 * smoothstep( top, -0.01, e ) ) + vec3( 1.0, 0.72, 0.38 ) * on * 0.55; c = mix( c, k, v ); A = max( A, v ); }
      c = mix( c, haze, smoothstep( 0.006, -0.03, e ) ); c += ( h1( gl_FragCoord.xy ) - 0.5 ) / 200.0;
      gl_FragColor = vec4( pow( max( c, 0.0 ), vec3( 1.0 / 2.2 ) ), 1.0 - clamp( A, 0.0, 1.0 ) );
    }` }));
  const DOME = `uniform sampler2D m; uniform vec3 sun, disc, halo; uniform float wide, size; varying vec3 w; ${ELEV}
    vec3 skyAt( vec3 d ) { vec4 t = texture2D( m, vec2( fract( atan( d.x, d.z ) / ${TAU.toFixed(5)} ), vOf( asin( clamp( d.y, -1.0, 1.0 ) ) ) ) ); vec3 c = pow( t.rgb, vec3( 2.2 ) ); float s = max( dot( d, sun ), 0.0 ); return c + halo * ( pow( s, 5.0 ) * 0.2 + pow( s, 40.0 ) * 0.4 ) * wide * ( 0.45 + 0.55 * t.a ) + disc * smoothstep( size, size + 0.0003, s ) * t.a; }`;
  const domeU = () => ({ m: { value: null }, sun: U.sun, disc: { value: new V3() }, halo: { value: new V3() }, wide: { value: 1 }, size: { value: 0.9993 } });
  const domeM = (raw) => new THREE.ShaderMaterial({ uniforms: domeU(), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: !raw, vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: DOME + ` void main(){ gl_FragColor = vec4( skyAt( normalize( w ) ), 1.0 );
    #include <tonemapping_fragment>
    #include <encodings_fragment>
    }` });
  const set = (v, c) => { const q = typeof c === 'string' && c.includes(',') ? (([r, g, b]) => new THREE.Color(`rgb(${r},${g},${b})`).convertSRGBToLinear())(c.split(',').map(Number)) : lin(c); v.value.set(q.r, q.g, q.b); return v; };
  // Q: コースの色。tex は、海や窓に映すときにも使う
  function* sky(Q, city, seed, cut) {
    const m = skyM(), u = m.uniforms, W = small ? 2048 : 4096, H = small ? 512 : 1024; Q.sky.forEach(([c], i) => set(u['c' + i], c)); Q.cloud[0].forEach((c, i) => set(u['k' + i], c)); set(u.wisp, Q.wisp); set(u.h0, Q.hills[0]); set(u.h1c, Q.hills[1]); set(u.h2, Q.hills[2]); set(u.haze, Q.haze); u.cover.value = clamp01((Q.cloud[1] + Q.cloud[2]) / 30); u.stars.value = Q.stars ? 1 : 0; u.city.value = city ? 1 : 0; u.seed.value = seed; u.fine.value = small ? 0.0016 : 0.0009;
    const rt = yield* Stage.bake(m, W, H, cut); yield 'gpu'; const dm = domeM(false), night = Q.stars > 0, k = Q.disc[2]; dm.uniforms.m.value = rt.texture; set(dm.uniforms.halo, Q.disc[1]); set(dm.uniforms.disc, Q.disc[0]); dm.uniforms.disc.value.multiplyScalar(night ? 2.4 : 9); dm.uniforms.wide.value = night ? 0.12 : k; dm.uniforms.size.value = night ? 0.99955 : 0.9993;
    const dome = new THREE.Mesh(keep('domeG', () => new THREE.SphereGeometry(900, 48, 32, 0, TAU, 0, PI * 0.56)), dm), root = new THREE.Group(); dome.renderOrder = -5; dome.frustumCulled = false; root.add(dome);
    // 車や窓に映る景色も、この空から作る。下半分は、地面の色
    const es = new THREE.Scene(), em = keep('envM', () => domeM(true)); for (const q of ['m', 'disc', 'halo', 'wide', 'size']) em.uniforms[q].value = dm.uniforms[q].value; es.add(new THREE.Mesh(dome.geometry, em)); const lo = keep('envLo', () => new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false })), hi = keep('envHi', () => new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide })); lo.color.copy(lin(Q.hemi[1])).lerp(lin(Q.ground[0]), 0.4).multiplyScalar(night ? 0.3 : 0.62); es.add(new THREE.Mesh(keep('envG', () => new THREE.SphereGeometry(880, 24, 12, 0, TAU, PI * 0.53, PI * 0.47)), lo));
    if (night) { hi.color.copy(lin(0xffc880)).multiplyScalar(5); for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(keep('envL', () => new THREE.PlaneGeometry(70, 46)), hi), a = i * 0.7; q.position.set(Math.sin(a) * 600, 150 + (i % 3) * 130, Math.cos(a) * 600); q.lookAt(0, 0, 0); es.add(q); } }
    const env = Stage.envFrom(es); yield 'gpu';
    return { root, rt, tex: rt.texture, uni: dm.uniforms, env: env.texture, drop() { rt.dispose(); env.dispose(); dm.dispose(); } };
  }

  /* ───── 材料に、計算を足す ───── */
  function patch(m, name, fn) {
    if ((m.userData.gp || '').includes(name)) return m; const a = m.onBeforeCompile, key = m.customProgramCacheKey.call(m) + name; m.userData.gp = (m.userData.gp || '') + name;
    m.onBeforeCompile = (s, r) => { a.call(m, s, r); fn(s); }; m.customProgramCacheKey = () => key; return m;
  }
  const SUNU = '#ifndef GP_SUN\n#define GP_SUN\nuniform vec3 gpSun;\n#endif\n';
  const FOG = (std) => `#include <output_fragment>
    #if defined( USE_FOG ) && defined( FOG_EXP2 )
      { float f = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); vec3 fc = fogColor; ${std ? 'vec3 fd = normalize( ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz ); fc = mix( fc, gpGlow, pow( max( dot( fd, gpSun ), 0.0 ), 6.0 ) * 0.7 ); f *= 1.0 - 0.5 * smoothstep( 0.04, 0.4, fd.y );' : ''} gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, f ); }
    #endif`;
  // 共通の材料は、フロア（霧の種類がちがう）でも使う。そのときは、もとの霧の計算のまま
  const air = (m) => { if (m.blending === THREE.AdditiveBlending || m.fog === false || m.isShaderMaterial || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial)) return m; const std = !!m.isMeshStandardMaterial; return patch(m, 'air', (s) => { s.uniforms.gpSun = U.sun; s.uniforms.gpGlow = U.glow; s.fragmentShader = SUNU + 'uniform vec3 gpGlow;\n' + s.fragmentShader.replace('#include <output_fragment>', FOG(std)).replace('#include <fog_fragment>', '#ifndef FOG_EXP2\n#include <fog_fragment>\n#endif'); }); };
  const dress = (root) => root.traverse((o) => { if (o.material) [].concat(o.material).forEach(air); });

  /* ───── 木と草 ───── */
  // 葉の絵。左: 広い葉、右: 松の葉。下のはじは、幹と、中の暗い所
  const leafTex = () => keep('leafT', () => { const S = small ? 512 : 1024, t = paint(S, S / 2, (x, w, h) => {
    const r = seeded(17), q = h, B = q * 0.9; x.clearRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) { const a = r() * TAU, d = Math.sqrt(r()) * q * 0.35, px = q / 2 + Math.cos(a) * d, py = B / 2 + Math.sin(a) * d * 0.94, l = q * (0.075 + r() * 0.055), g = 150 + (1 - py / B) * 60 + r() * 46; x.save(); x.translate(px, py); x.rotate(a + (r() - 0.5) * 1.8); x.fillStyle = `rgb(${g},${g},${g * 0.94})`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * 0.62, l, 0); x.quadraticCurveTo(0, l * 0.62, -l, 0); x.fill(); x.strokeStyle = `rgba(90,90,80,.35)`; x.lineWidth = q * 0.0028; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l * 0.8, 0); x.stroke(); x.restore(); }
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * q * 0.27, px = q * 1.5 + Math.cos(a) * d, py = B / 2 + Math.sin(a) * d * 0.9, l = q * (0.12 + r() * 0.07); for (let k = 0; k < 34; k++) { const b = (k / 34) * TAU + r() * 0.2, g = 140 + r() * 100; x.strokeStyle = `rgb(${g},${g},${g * 0.93})`; x.lineWidth = q * 0.0075; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l * 0.86); x.stroke(); } }
    x.fillStyle = '#fff'; x.fillRect(0, h * 0.93, w, h * 0.07); x.fillStyle = '#cfcfcf'; for (let i = 0; i < 90; i++) x.fillRect(r() * w * 0.4, h * 0.93, 1 + r() * 3, h * 0.07);
  }); t.generateMipmaps = true; return t; });
  // lumps: [x, y, z, 半径, たての平たさ]。kind 0: 広い葉 / 1: 松
  function leaves({ trunk, lumps, kind, lo, hi, size = 1, seed = 1, thick = 1 }) {
    const r = seeded(seed), P = [], N = [], C = [], T = [], I = [], a = lin(lo), b = lin(hi), c = new THREE.Color(), q = new V3(), n = new V3(), ux = new V3(), uy = new V3(), p = new V3(); let y0 = 1e9, y1 = -1e9; for (const [, y, , R, f = 0.86] of lumps) { y0 = Math.min(y0, y - R * f); y1 = Math.max(y1, y + R * f); }
    const push = (x, y, z, nx, ny, nz, col, u, v) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(col.r, col.g, col.b); T.push(u, v); };
    const solid = (g, col, u) => { const o = P.length / 3, gp = g.attributes.position, gn = g.attributes.normal; for (let i = 0; i < gp.count; i++) push(gp.getX(i), gp.getY(i), gp.getZ(i), gn.getX(i), gn.getY(i), gn.getZ(i), col(gp.getY(i)), u, 0.02); const ix = g.index; for (let i = 0; i < (ix ? ix.count : gp.count); i++) I.push(o + (ix ? ix.getX(i) : i)); };
    if (trunk) { const bark = lin(trunk.color), dk = bark.clone().multiplyScalar(0.55); for (const [g] of [[trunk.geo]]) solid(g, (y) => c.copy(dk).lerp(bark, clamp01(y / 3)), 0.2); }
    for (const [x, y, z, R, f = 0.86] of lumps) {
      const g = new THREE.SphereGeometry(R * 0.68, 8, 6); g.scale(1, f, 1); g.translate(x, y, z); solid(g, (v) => c.copy(a).multiplyScalar(0.5 + 0.35 * clamp01((v - y0) / (y1 - y0))), 0.7);
      const m = Math.round((small ? 13 : 24) * R * R ** 0.35 * thick); for (let i = 0; i < m; i++) {
        const t = r() * TAU, h = 1 - ((i + 0.5) / m) * 1.72, s = Math.sqrt(Math.max(0, 1 - h * h)); n.set(Math.cos(t) * s, h, Math.sin(t) * s); q.set(x + n.x * R * 0.86, y + n.y * R * 0.86 * f, z + n.z * R * 0.86); const w = (0.42 + R * 0.3) * (0.85 + r() * 0.5) * size; ux.set(-Math.sin(t), (r() - 0.5) * 0.9, Math.cos(t)).normalize(); p.copy(n).add(uy.set((r() - 0.5) * 1.1, (r() - 0.5) * 0.8 + (kind ? 0.5 : 0), (r() - 0.5) * 1.1)).normalize(); uy.crossVectors(p, ux).normalize(); ux.crossVectors(uy, p); const o = P.length / 3, j = 0.86 + r() * 0.26;
        for (const [e, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = q.x + (ux.x * e + uy.x * d) * w, Y = q.y + (ux.y * e + uy.y * d) * w * (kind ? 0.8 : 1), Z = q.z + (ux.z * e + uy.z * d) * w; p.set((X - x) / R, (Y - y) / (R * f) + 0.25, (Z - z) / R).normalize(); c.copy(a).lerp(b, clamp01(((Y - y0) / (y1 - y0)) * 0.6 + p.y * 0.42)).multiplyScalar(j); push(X, Y, Z, p.x, p.y, p.z, c, (kind ? 0.5 : 0) + (0.01 + (e + 1) * 0.24), 0.105 + (d + 1) * 0.44); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
  }
  // 裏から見ても暗くならず、日に向かうと透ける。風でゆれる
  const leafy = (m, far) => patch(m, 'leaf' + (far || ''), (s) => {
    s.uniforms.gpSun = U.sun; s.uniforms.gpT = U.t; s.vertexShader = 'uniform float gpT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        { vec3 o = instanceMatrix[3].xyz; float k = ${far ? 'position.y * 0.16' : 'max( 0.0, position.y - 1.5 ) * 0.014'}; transformed.xz += vec2( sin( gpT * 1.9 + o.x * 0.7 + position.y ), cos( gpT * 1.6 + o.z * 0.6 + position.x ) ) * k; ${far ? `float d = distance( ( modelMatrix * instanceMatrix[3] ).xyz, cameraPosition ); transformed *= smoothstep( ${far}.0, ${far}.0 * 0.6, d );` : ''} }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ), geometryNormal = normal;').replace('#include <emissivemap_fragment>', '{ vec3 vd = normalize( ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz ); totalEmissiveRadiance += diffuseColor.rgb * pow( max( dot( vd, gpSun ), 0.0 ), 3.0 ) * 0.5; }');
    s.fragmentShader = SUNU + s.fragmentShader;
  });
  const leafMat = () => keep('leafM', () => leafy(new THREE.MeshStandardMaterial({ map: leafTex(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.88, envMapIntensity: 0.55 })));
  // 草の株。2枚の板を十字に。右の絵には花が咲く
  const tuftTex = () => keep('tuftT', () => paint(512, 256, (x, w, h) => { const r = seeded(23); x.clearRect(0, 0, w, h); for (const o of [0, 256]) { for (let i = 0; i < 74; i++) { const a = o + 26 + r() * 204, l = h * (0.35 + r() * 0.58) * (1 - Math.abs(a - o - 128) / 210), b = (a - o - 128) * 0.35 + (r() - 0.5) * 60, g = 130 + r() * 112, k = 3 + r() * 3.4; x.fillStyle = `rgb(${g},${g},${g * 0.9})`; x.beginPath(); x.moveTo(a - k, h); x.quadraticCurveTo(a + b * 0.2 - k * 0.6, h - l * 0.6, a + b, h - l); x.quadraticCurveTo(a + b * 0.2 + k * 0.8, h - l * 0.55, a + k, h); x.fill(); } } for (let i = 0; i < 9; i++) { const a = 300 + r() * 170, b = 40 + r() * 110; x.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(a + Math.cos(k * 1.257) * 8, b + Math.sin(k * 1.257) * 8, 7, 0, TAU); x.fill(); } } }));
  const tuftGeo = (flower) => keep('tuftG' + flower, () => { const P = [], N = [], T = [], I = [], C = [], o = flower ? 0.5 : 0; for (let k = 0; k < 2; k++) { const a = k * PI / 2 + 0.3, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, b = k * 4; P.push(-x, 0, -z, x, 0, z, x, 0.62, z, -x, 0.62, -z); T.push(o + 0.01, 0.01, o + 0.49, 0.01, o + 0.49, 0.99, o + 0.01, 0.99); for (let i = 0; i < 4; i++) { N.push(0, 1, 0); const c = i < 2 ? 0.45 : 1.1; C.push(c, c, c); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g; });
  const tuftMat = () => keep('tuftM', () => leafy(new THREE.MeshStandardMaterial({ map: tuftTex(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.45 }), small ? 70 : 110));

  /* ───── 観客。8とおりのペンギンを、板にはる ───── */
  const fanTex = () => keep('fanT', () => paint(1024, 640, (x) => {
    const B = ['#22304e', '#2b2a33', '#3a2f4e', '#27413f', '#4a3428', '#22304e', '#30323c', '#2d2540'], S = ['#c23a28', '#f0c040', '#2f8a86', '#f4ecda', '#e2702a', '#7a4a9a', '#3f86bd', '#d86a7a'], r = seeded(8); x.clearRect(0, 0, 1024, 640); x.lineCap = x.lineJoin = 'round';
    for (let i = 0; i < 8; i++) { const cx = (i % 4) * 256 + 128, by = Math.floor(i / 4) * 320 + 314, E = (c, a, b, u, v, t = 0) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx + a, by - b, u, v, t, 0, TAU); x.fill(); };
      const up = i % 3; for (const e of [-1, 1]) { x.strokeStyle = B[i]; x.lineWidth = 30; x.beginPath(); x.moveTo(cx + e * 58, by - 128); x.lineTo(cx + e * (up ? 96 : 88), by - (up ? 206 + r() * 24 : 70)); x.stroke(); } E('#e08a2c', -34, 4, 30, 11); E('#e08a2c', 34, 4, 30, 11); E(B[i], 0, 104, 76, 104); E('#f4ecda', 0, 92, 54, 80); E(B[i], 0, 212, 62, 58); E('#f4ecda', -20, 204, 27, 32, 0.25); E('#f4ecda', 20, 204, 27, 32, -0.25); E('#1a1412', -20, 212, 7, 9); E('#1a1412', 20, 212, 7, 9); E('#fff', -18, 215, 2.6, 3); E('#fff', 22, 215, 2.6, 3); E('#eda0a0', -40, 192, 9, 6); E('#eda0a0', 40, 192, 9, 6);
      x.fillStyle = '#e88a28'; x.beginPath(); x.moveTo(cx - 14, by - 198); x.quadraticCurveTo(cx, by - 208, cx + 14, by - 198); x.quadraticCurveTo(cx, by - 178, cx - 14, by - 198); x.fill();
      x.strokeStyle = S[i]; x.lineWidth = 21; x.beginPath(); x.moveTo(cx - 50, by - 166); x.quadraticCurveTo(cx, by - 142, cx + 50, by - 166); x.stroke(); x.beginPath(); x.moveTo(cx + 30, by - 154); x.lineTo(cx + 40, by - 104); x.stroke();
      if (i % 4 === 1) { x.fillStyle = S[i]; x.beginPath(); x.arc(cx, by - 236, 50, PI, TAU); x.fill(); x.fillRect(cx - 54, by - 242, 108, 11); E('#f4ecda', 0, 290, 12, 12); } if (i % 4 === 2) { x.fillStyle = S[(i + 3) % 8]; x.fillRect(cx + 80, by - 288, 7, 120); x.beginPath(); x.moveTo(cx + 87, by - 288); x.lineTo(cx + 122, by - 270); x.lineTo(cx + 87, by - 248); x.fill(); } }
  }));
  const fans = () => keep('fanM', () => patch(new THREE.MeshStandardMaterial({ map: fanTex(), alphaTest: 0.5, roughness: 0.85, envMapIntensity: 0.6 }), 'fan', (s) => { s.uniforms.gpT = U.t; s.vertexShader = 'uniform float gpT;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      { float id = floor( fract( instanceMatrix[3].x * 3.171 + instanceMatrix[3].z * 1.733 ) * 8.0 ); vUv = ( vUv + vec2( mod( id, 4.0 ), floor( id / 4.0 ) ) ) * vec2( 0.25, 0.5 ); }
    #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      { float p = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z; transformed.y += abs( sin( gpT * 5.0 + p ) ) * 0.2; transformed.x += sin( gpT * 2.5 + p * 1.3 ) * 0.05 * uv.y; }
    #endif`); }));

  /* ───── ビルの壁。1枚の絵を、建物の大きさに合わせてくり返す（窓の大きさが、どのビルでもそろう） ───── */
  // [壁の色, 窓のガラス, 形, 横の窓の数, 階の数, 窓1つの幅（m）]
  const WALLS = [['#c2bcae', '#4c6274', 'band', 6, 8, 3.2], ['#9fb0b8', '#5f8298', 'glass', 8, 10, 1.9], ['#a5694e', '#3e4a52', 'flat', 4, 8, 3.6], ['#d8d0c0', '#53626e', 'grid', 5, 8, 2.9], ['#5f6a74', '#7fa3b6', 'glass', 8, 12, 1.7], ['#cbb998', '#475660', 'flat', 4, 8, 3.8], ['#e4e0d6', '#486070', 'band', 5, 8, 3.6], ['#83695c', '#4f6674', 'grid', 5, 10, 2.6]], FLOOR = 3.5;
  const wall = (i) => keep('wall' + i, () => {
    const [col, win, type, nx, ny] = WALLS[i], K = small ? 0.5 : 1, W = 512, H = 1024, cw = W / nx, fh = H / ny, cell = (fn) => { for (let f = 0; f < ny; f++) for (let k = 0; k < nx; k++) { const X = k * cw, Y = f * fh, g = type === 'glass' ? [X + 3, Y + fh * 0.1, cw - 6, fh * 0.84] : type === 'band' ? [X + 1, Y + fh * 0.28, cw - 2, fh * 0.46] : type === 'flat' ? [X + cw * 0.14, Y + fh * 0.2, cw * 0.72, fh * 0.56] : [X + cw * 0.18, Y + fh * 0.2, cw * 0.64, fh * 0.58]; fn(g, X, Y, k, f); } }, P = (k, fn) => paint(W * K * k, H * K * k, (x) => { x.scale(K * k, K * k); fn(x); });
    const see = seeded(i * 11 + 5), room = []; cell(() => room.push([see(), see(), see()]));
    const map = P(1, (x) => { const r = seeded(i * 7 + 3); x.fillStyle = col; x.fillRect(0, 0, W, H); for (let k = 0; k < 1500; k++) { x.fillStyle = `rgba(${r() < 0.55 ? '40,34,30' : '255,250,240'},${r() * 0.07})`; x.fillRect(r() * W, r() * H, 2 + r() * 7, 4 + r() * 40); } if (type === 'flat' && i === 2) { x.fillStyle = 'rgba(60,24,14,.22)'; for (let y = 0; y < H; y += 8) { x.fillRect(0, y, W, 1.5); for (let a = (y / 8) % 2 ? 0 : 9; a < W; a += 18) x.fillRect(a, y, 1.2, 8); } } else if (type !== 'glass') { x.fillStyle = 'rgba(40,34,28,.2)'; for (let k = 0; k <= nx; k++) x.fillRect(k * cw - 1, 0, 2, H); }
      cell(([a, b, w, h], X, Y, k, f) => { const q = room[f * nx + k];
        if (!k) { x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(0, Y, W, 2.5); x.fillStyle = 'rgba(20,16,14,.3)'; x.fillRect(0, Y + 2.5, W, 4); }
        x.fillStyle = 'rgba(24,20,18,.6)'; x.fillRect(a - 4, b - 4, w + 8, h + 8); const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, '#1d2830'); g.addColorStop(0.35, win); g.addColorStop(1, win); x.fillStyle = g; x.fillRect(a, b, w, h);
        if (q[0] < 0.5) { const l = h * (0.2 + q[1] * 0.6); x.fillStyle = `rgba(226,220,204,${0.35 + q[2] * 0.4})`; x.fillRect(a + 2, b + 2, w - 4, l); x.fillStyle = 'rgba(60,56,50,.26)'; for (let y = b + 5; y < b + l; y += 5) x.fillRect(a + 2, y, w - 4, 1.4); } else if (q[0] < 0.68) { x.fillStyle = `rgba(214,190,158,.7)`; x.fillRect(a + 2, b + 2, w * 0.2, h - 4); x.fillRect(a + w * 0.8 - 2, b + 2, w * 0.2, h - 4); }
        x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.moveTo(a + w * 0.1, b); x.lineTo(a + w * 0.45, b); x.lineTo(a + w * 0.2, b + h); x.lineTo(a, b + h); x.lineTo(a, b + h * 0.4); x.fill();
        x.fillStyle = type === 'glass' ? '#c4ced2' : '#e6e2d8'; x.fillRect(a + w / 2 - 1.5, b, 3, h); if (type !== 'band') x.fillRect(a, b + h * (type === 'glass' ? 0.78 : 0.3), w, 2.4); x.strokeStyle = type === 'glass' ? '#aab6bc' : '#d8d2c4'; x.lineWidth = 3; x.strokeRect(a, b, w, h);
        if (type === 'flat') { const y = Y + fh * 0.6; x.fillStyle = 'rgba(16,12,10,.35)'; x.fillRect(X + 4, y - 4, cw - 8, fh * 0.36); x.fillStyle = i === 2 ? '#d6c6ac' : '#efe9da'; x.fillRect(X + 4, y, cw - 8, fh * 0.29); x.fillStyle = 'rgba(40,30,24,.22)'; for (let u = X + 12; u < X + cw - 12; u += 9) x.fillRect(u, y + 5, 3, fh * 0.29 - 9); if (q[1] > 0.55) { x.fillStyle = '#e8e6e0'; x.fillRect(X + cw * 0.66, y - 22, 30, 21); x.fillStyle = '#8a8c8c'; x.beginPath(); x.arc(X + cw * 0.66 + 13, y - 11, 8, 0, TAU); x.fill(); } } else if (type !== 'glass') { x.fillStyle = '#efeadd'; x.fillRect(a - 5, b + h + 3, w + 10, 4); x.fillStyle = 'rgba(30,24,20,.16)'; x.fillRect(a, b + h + 7, 5, fh * 0.16); x.fillRect(a + w - 7, b + h + 7, 5, fh * 0.12); } }); });
    const lit = P(small ? 0.5 : 0.5, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); const z = seeded(i * 13 + 1); let run = 0; cell(([a, b, w, h], X, Y, k, f) => { const q = room[f * nx + k]; if (!k) run = z(); const on = run > 0.86 ? 1 : run < 0.3 ? q[2] < 0.1 : q[2] < 0.42; if (!on) return; const c = [['255,206,128'], ['255,232,188'], ['222,236,255'], ['255,184,104']][Math.floor(z() * 4)][0], v = 0.4 + z() * 0.6, g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, `rgba(${c},${v})`); g.addColorStop(0.25, `rgba(${c},${v * 0.8})`); g.addColorStop(1, `rgba(${c},${v * 0.42})`); x.fillStyle = g; x.fillRect(a + 1, b + 1, w - 2, h - 2); if (type === 'glass' || type === 'band') { x.fillStyle = `rgba(255,255,255,${v * 0.7})`; x.fillRect(a + w * 0.12, b + h * 0.1, w * 0.3, 3); x.fillRect(a + w * 0.58, b + h * 0.1, w * 0.3, 3); } x.fillStyle = 'rgba(0,0,0,.5)'; for (let e = 0; e < 3; e++) if (z() < 0.6) { const s = w * (0.1 + z() * 0.16), t = h * (0.16 + z() * 0.3); x.fillRect(a + z() * (w - s), b + h - t, s, t); } if (q[0] < 0.5) { x.fillStyle = 'rgba(0,0,0,.36)'; for (let y = b + 5; y < b + h * (0.2 + q[1] * 0.6); y += 5) x.fillRect(a, y, w, 2); } x.fillStyle = '#000'; x.fillRect(a + w / 2 - 1.5, b, 3, h); }); });
    const gloss = P(small ? 0.5 : 0.5, (x) => { x.fillStyle = 'rgb(0,226,0)'; x.fillRect(0, 0, W, H); cell(([a, b, w, h], X, Y, k, f) => { const q = room[f * nx + k]; x.fillStyle = `rgb(0,${Math.round(20 + q[1] * 26)},${type === 'glass' ? 190 : 130})`; x.fillRect(a, b, w, h); }); });
    for (const t of [map, lit, gloss]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } gloss.encoding = THREE.LinearEncoding;
    return { map, lit, gloss, tile: new THREE.Vector4(nx * WALLS[i][5], ny * FLOOR, nx, ny) };
  });
  // night: 夜の明るさ。壁の材料は、昼も夜も同じ計算式
  const wallMat = (i, night) => { const w = wall(i), t = { value: w.tile }; return patch(new THREE.MeshStandardMaterial({ map: w.map, roughnessMap: w.gloss, metalnessMap: w.gloss, roughness: 1, metalness: 1, envMapIntensity: 0.95, emissive: lin(0xffffff), emissiveMap: w.lit, emissiveIntensity: 1.5 * night }), 'wall', (s) => { s.uniforms.tile = t; s.vertexShader = 'uniform vec4 tile;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      if ( normal.y < 0.5 ) { vec2 m = vec2( length( abs( normal.x ) > 0.5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ) ), n = max( vec2( 1.0 ), floor( m / tile.xy * tile.zw + 0.5 ) ) / tile.zw, o = floor( fract( instanceMatrix[3].xz * 0.137 + normal.xz * 0.31 ) * tile.zw ) / tile.zw; vUv = vUv * n + o; } else vUv = vec2( 0.004, 0.001 );
    #endif`); }); };
  // 屋上：手すりの壁・機械室・室外機・水のタンク。1×1 の大きさに作り、建物の幅にのばす
  const roofKit = () => keep('roofG', () => { const b = Stage.bin(), { box, cyl } = Stage; for (const e of [-1, 1]) { b.add(box(1, 0.9, 0.025), 0xd6d0c4, 0, 0.45, e * 0.4875); b.add(box(0.025, 0.9, 1), 0xd6d0c4, e * 0.4875, 0.45, 0); } b.add(box(0.36, 2.9, 0.3), 0xb8b2a6, -0.16, 1.45, -0.12); b.add(box(0.38, 0.2, 0.32), 0x8a857c, -0.16, 2.95, -0.12); for (const [x, z] of [[0.2, -0.3], [0.31, -0.3], [0.2, -0.18], [0.31, -0.18], [-0.3, 0.3], [-0.19, 0.3]]) { b.add(box(0.085, 1.1, 0.08), 0xc8ccca, x, 0.6, z); b.add(box(0.06, 0.06, 0.056), 0x4a4e50, x, 1.17, z); } b.add(cyl(0.07, 1.9, 14), 0xc9cfcd, 0.24, 1.75, 0.22); b.add(box(0.13, 0.8, 0.13), 0x7a7e7e, 0.24, 0.4, 0.22); b.add(cyl(0.006, 4.4, 5), 0x9aa0a0, -0.28, 4.9, -0.16); b.add(box(0.1, 0.05, 0.006), 0x9aa0a0, -0.28, 6.1, -0.16); return b.geo(); });

  /* ───── 道。夜の雨あがりは、街灯と窓のあかりが、道に長くのびて映る ───── */
  const roadU = () => ({ wet: { value: 0 }, lamp: { value: new THREE.Vector4(27, 7, 9.3, 0) }, lampC: { value: new THREE.Color() } });
  // u: roadU() の入れもの。lamp: [街灯の間かく, 横の位置, 高さ, 強さ]
  const roadway = (m, u) => patch(m, 'road', (s) => { Object.assign(s.uniforms, u); s.vertexShader = 'attribute vec3 way; varying vec3 vWay;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = normalMatrix * way;'); s.fragmentShader = 'varying vec3 vWay; uniform float wet; uniform vec4 lamp; uniform vec3 lampC;\n' + NOISE + '\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float pud = 0.0; if ( wet > 0.0 ) { vec2 g = vec2( vUv.x * 15.2, vUv.y * 20.0 ); pud = smoothstep( 0.42, 0.86, n1( g * vec2( 0.3, 0.05 ) ) * 0.8 + n1( g * vec2( 1.1, 0.16 ) ) * 0.2 ); roughnessFactor = mix( roughnessFactor, mix( 0.46, 0.17, pud ), wet ); diffuseColor.rgb *= 1.0 - wet * ( 0.25 + 0.3 * pud ); }`).replace('#include <emissivemap_fragment>', `
      if ( lamp.w > 0.0 ) { vec3 Q = normalize( vNormal ), S = normalize( vWay - Q * dot( vWay, Q ) ), X = cross( S, Q ), V = normalize( vViewPosition ), R = reflect( - V, Q ); vec3 r = vec3( dot( R, X ), max( dot( R, Q ), 0.012 ), dot( R, S ) ); vec2 g = vec2( ( vUv.x - 0.5 ) * 15.2, vUv.y * 20.0 ); float rip = n1( g * vec2( 2.4, 0.7 ) ) - 0.5; r.x += rip * 0.008; float F = 0.05 + 0.95 * pow( 1.0 - max( dot( V, Q ), 0.0 ), 4.0 ), k = lamp.z / r.y; vec2 hit = g + r.xz * k, w = vec2( 0.8 + k * 0.026, 3.4 + k * 0.18 ); vec3 add = vec3( 0.0 );
        for ( int i = -1; i < 2; i++ ) { float n = floor( ( hit.y - 20.0 ) / lamp.x + 0.5 ) + float( i ), e = mod( n, 2.0 ) * 2.0 - 1.0; vec2 d = ( hit - vec2( - e * lamp.y, 20.0 + n * lamp.x ) ) / w; add += lampC * exp( - dot( d, d ) ); }
        float side = sign( r.x ) * 15.0, kw = ( side - g.x ) / ( abs( r.x ) < 0.004 ? 0.004 * sign( r.x ) : r.x ), y = r.y * kw, sw = g.y + r.z * kw; float win = pow( n1( vec2( sw * 0.16 + side, y * 0.3 ) ), 3.0 ) * smoothstep( 46.0, 8.0, y ) * smoothstep( 420.0, 60.0, kw ); add += mix( vec3( 1.0, 0.7, 0.4 ), vec3( 0.55, 0.7, 1.0 ), n1( vec2( sw * 0.05, side ) ) ) * win * 0.16;
        totalEmissiveRadiance += add * F * lamp.w * ( 0.35 + 0.65 * pud ); }
      #include <emissivemap_fragment>`); });

  const skyAhead = () => { const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyM()); s.add(q); return Stage.ahead(s); };      // 空の計算式を、先に頼んでおく

  return { sky, skyAhead, dress, patch, air, leaves, leafMat, tuftGeo, tuftMat, fans, wall, wallMat, WALLS, roofKit, roadway, roadU, U, NOISE, DOME, domeU, keep, once };
})();
