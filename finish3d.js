'use strict';

/*
 * 3Dの仕上げ。いったん別の面に描いてから、画面に出す。全部の台（Stage・プッシャー・氷山クルーン）で使う。
 *   接地の影：奥行きから、物が触れあう所・すき間を暗くする（半分の解像度）
 *   にじみ：電球や金属の照り返しなど、明るい所だけが、まわりに光をこぼす
 * 重い端末では、段階を 2 → 1（影なし）→ 0（仕上げなしで、直接描く）と下げる。使えない環境では、はじめから直接描く。
 */
const Finish3D = (() => {
  const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function passes(R, S) {
    if (!R.capabilities.isWebGL2 || !R.extensions.has('EXT_color_buffer_float')) return null;
    const half = { type: THREE.HalfFloatType, depthBuffer: false }, byte = { depthBuffer: false };
    const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    main.isXRRenderTarget = true; main.texture.encoding = THREE.sRGBEncoding;      // 画面に直接描くときと同じ色の値で書く（半透明の重なりを、同じ見え方にする）
    const rt = (o) => new THREE.WebGLRenderTarget(4, 4, o), ao = [rt(byte), rt(byte)], glow = [0, 1, 2].map(() => [rt(half), rt(half)]);
    const LIN = 'vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }';
    const pass = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + LIN + fs, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
    const V = () => ({ value: new THREE.Vector2() }), T = (v = null) => ({ value: v });
    const mAo = pass(`
      uniform sampler2D d; uniform mat4 ip, pj; uniform vec2 px;
      vec3 at(vec2 q){ vec4 v = ip * vec4(q * 2.0 - 1.0, texture2DLodEXT(d, q, 0.0).r * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
      void main(){
        if (texture2D(d, u).r > 0.99999) { gl_FragColor = vec4(1.0); return; }
        vec3 p = at(u), l = p - at(u - vec2(px.x, 0.0)), r = at(u + vec2(px.x, 0.0)) - p, b = p - at(u - vec2(0.0, px.y)), t = at(u + vec2(0.0, px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float R = -p.z * 0.036, sum = 0.0, a = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
        vec2 k = 0.5 * R * vec2(pj[0][0], pj[1][1]) / -p.z;
        for (int i = 0; i < 11; i++) {
          float f = (float(i) + 0.5) / 11.0, w = a + f * 6.2832 * 3.0;
          vec3 v = (at(u + vec2(cos(w), sin(w)) * k * f) - p) / R; float vv = dot(v, v);
          sum += max(dot(v, n) / sqrt(vv + 1e-5) - 0.14, 0.0) * pow(max(1.0 - vv, 0.0), 1.5);
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - sum / 11.0 * 2.6, 0.0, 1.0)), 1.0);
      }`, { d: T(main.depthTexture), ip: { value: new THREE.Matrix4() }, pj: { value: new THREE.Matrix4() }, px: V() });
    const mSoft = pass(`
      uniform sampler2D m, d; uniform vec2 px; uniform float nr, fr;
      float z(vec2 q){ return nr * fr / (fr - texture2D(d, q).r * (fr - nr)); }
      void main(){
        float c = z(u), s = 0.0, w = 0.0;
        for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 q = u + (vec2(float(x), float(y)) + 0.5) * px; float k = max(0.001, 1.0 - abs(z(q) - c) / (c * 0.03)); s += texture2D(m, q).r * k; w += k; }
        gl_FragColor = vec4(vec3(s / w), 1.0);
      }`, { m: T(ao[0].texture), d: T(main.depthTexture), px: V(), nr: { value: 1 }, fr: { value: 100 } });
    const mPick = pass(`
      uniform sampler2D m; uniform vec2 px;
      vec3 g(vec2 o){ vec3 c = clamp(texture2D(m, u + o * px).rgb, 0.0, 2.0); float l = max(c.r, max(c.g, c.b)); c = lin(c); return c * smoothstep(0.93, 1.25, l) / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
      void main(){ gl_FragColor = vec4((g(vec2(-1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0))) * 0.25, 1.0); }`, { m: T(main.texture), px: V() });
    const mBlur = pass(`
      uniform sampler2D m; uniform vec2 px;
      void main(){ vec3 c = texture2D(m, u).rgb * 0.227; c += (texture2D(m, u + px * 1.385).rgb + texture2D(m, u - px * 1.385).rgb) * 0.316; c += (texture2D(m, u + px * 3.231).rgb + texture2D(m, u - px * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`, { m: T(), px: V() });
    const mOut = pass(`
      uniform sampler2D m, a, g0, g1, g2; uniform float ka, kg, kv;
      void main(){
        vec4 t = texture2D(m, u); vec3 c = lin(max(t.rgb, 0.0));
        float l = max(c.r, max(c.g, c.b)), o = mix(1.0, texture2D(a, u).r, ka * (1.0 - 0.75 * smoothstep(0.7, 1.05, l)));
        c *= pow(vec3(o), vec3(0.86, 1.0, 1.06));                       // 影は、少し赤みを残す（板や布の、照り返し）
        c += (texture2D(g0, u).rgb * 0.5 + texture2D(g1, u).rgb * 0.55 + texture2D(g2, u).rgb * 0.6) * kg;
        vec2 q = u - 0.5; c *= 1.0 - kv * smoothstep(0.16, 0.62, dot(q, q) * 1.5);
        c = clamp(c, 0.0, 1.0); c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41667)) - 0.055, step(0.0031308, c));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.14);
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5) / 255.0;      // 暗い所の、しま模様を消す
        gl_FragColor = vec4(c, t.a);
      }`, { m: T(main.texture), a: T(ao[1].texture), g0: T(glow[0][0].texture), g1: T(glow[1][0].texture), g2: T(glow[2][0].texture), ka: { value: 1 }, kg: { value: 0.5 }, kv: { value: 0.3 } });
    const cam = new THREE.Camera(), sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mOut), sz = new THREE.Vector2();
    quad.frustumCulled = false; sc.add(quad);
    const go = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(sc, cam); };
    let W = 0, H = 0;
    function fit() {
      R.getDrawingBufferSize(sz); if (sz.x === W && sz.y === H) return;
      W = sz.x; H = sz.y; const q = (k) => [Math.max(2, Math.ceil(W / k)), Math.max(2, Math.ceil(H / k))];
      main.setSize(W, H); ao.forEach((r) => r.setSize(...q(2))); glow.forEach((g, i) => g.forEach((r) => r.setSize(...q(4 << i))));
      mAo.uniforms.px.value.set(1 / W, 1 / H); mSoft.uniforms.px.value.set(2 / W, 2 / H); mPick.uniforms.px.value.set(1 / W, 1 / H);
    }
    return (v) => {
      fit();
      const c = v.camera, useAo = S.level > 1 && c.isPerspectiveCamera && v.ao !== 0;
      R.setRenderTarget(main); R.render(v.scene, c);
      if (useAo) {
        mAo.uniforms.ip.value.copy(c.projectionMatrixInverse); mAo.uniforms.pj.value.copy(c.projectionMatrix); mSoft.uniforms.nr.value = c.near; mSoft.uniforms.fr.value = c.far;
        go(mAo, ao[0]); go(mSoft, ao[1]);
      }
      glow.forEach((g, i) => {
        if (!i) go(mPick, g[0]);
        const w = g[0].width, h = g[0].height, px = mBlur.uniforms.px.value, m = mBlur.uniforms.m;
        m.value = (i ? glow[i - 1] : g)[0].texture; px.set(1 / w, 0); go(mBlur, g[1]);
        m.value = g[1].texture; px.set(0, 1 / h); go(mBlur, g[0]);
      });
      const o = mOut.uniforms; o.ka.value = useAo ? (v.ao === undefined ? 0.95 : v.ao) : 0; o.kg.value = v.glow === undefined ? 0.5 : v.glow; o.kv.value = v.vig === undefined ? 0.2 : v.vig;
      go(mOut, null);
    };
  }

  // R: WebGLRenderer。render の v: { scene, camera, ao: 影の強さ, glow: にじみの強さ, vig: 四隅の暗さ }
  const all = [];
  function make(R) {
    const S = { level: window.matchMedia && matchMedia('(max-width: 600px)').matches ? 1 : 2 };
    let post = null;
    all.push(S);
    // 1秒あたり38コマを下回っていたら、仕上げを1段軽くする。軽くしても速くならなければ（原因が別なら）、元に戻して、そのままにする
    let at = 0, seen = 0, sum = 0, cnt = 0, before = 0, fixed = false;
    function pace() {
      const now = performance.now(), dt = (now - at) / 1000; at = now;
      if (fixed || dt > 0.2 || ++seen < 40) return;          // 開いた直後（形や絵を送っている間）は、数えない
      sum += dt; if (++cnt < 80) return;
      const m = sum / cnt; sum = cnt = 0;
      if (before) { if (m > before * 0.88) { S.level++; fixed = true; } before = 0; } else if (S.level && m > 0.0263) { before = m; S.level--; seen = 20; }
    }
    return {
      get level() { return S.level; }, set level(v) { S.level = v; fixed = true; },
      fresh() { seen = sum = cnt = before = 0; },            // 台を開き直したとき
      pace,
      render(v) {
        if (S.level && post === null) { try { post = passes(R, S) || false; } catch (e) { console.error(e); post = false; } }
        if (S.level && post) post(v); else R.render(v.scene, v.camera);
      },
    };
  }

  return { make, all };                                     // all: 確認用（段階を、外から切り替える）
})();
