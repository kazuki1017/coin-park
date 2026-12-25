'use strict';

/*
 * 3Dの仕上げ。いったん別の面に描いてから、画面に出す。全部の台（Stage・プッシャー・氷山クルーン）で使う。
 *   接地の影：奥行きから、物が触れあう所・すき間を暗くする（半分の解像度）
 *   にじみ：電球や金属の照り返しなど、明るい所だけが、まわりに光をこぼす
 * 仕上げの段階は 2 → 1（影なし）→ 0（仕上げなしで、直接描く）。使えない環境では、はじめから直接描く。
 *
 * 画質の自動調整も、ここで行う。1コマの描画にかかった時間を測り、なめらかに動く画質（STEPS）を、台ごとに選ぶ。選んだ画質は端末に残し、次に開いたときに使う。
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
      uniform sampler2D m, a, g0, g1, g2, dp; uniform float ka, kg, kv, kr, nz; uniform vec2 rc;
      void main(){
        vec4 t = texture2D(m, u); vec3 c = lin(max(t.rgb, 0.0));
        if (kr > 0.0) {                                                  // 速さのぶれ：遠くの一点から、外へ流す。手もとの物（運転席）は、ぶらさない
          vec2 v = u - rc; float w = kr * smoothstep(0.1, 0.62, length(v * vec2(1.15, 1.0))) * step(nz, texture2D(dp, u).r), n = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); vec3 s = c; float k = 1.0;
          if (w > 0.002) { for (int i = 1; i < 10; i++) { vec2 q = u - v * w * (float(i) - n) / 9.0; float o = step(nz, texture2D(dp, q).r); s += lin(max(texture2D(m, q).rgb, 0.0)) * o; k += o; } c = s / k; }
        }
        float l = max(c.r, max(c.g, c.b)), o = mix(1.0, texture2D(a, u).r, ka * (1.0 - 0.75 * smoothstep(0.7, 1.05, l)));
        c *= pow(vec3(o), vec3(0.86, 1.0, 1.06));                       // 影は、少し赤みを残す（板や布の、照り返し）
        c += (texture2D(g0, u).rgb * 0.5 + texture2D(g1, u).rgb * 0.55 + texture2D(g2, u).rgb * 0.6) * kg;
        vec2 q = u - 0.5; c *= 1.0 - kv * smoothstep(0.16, 0.62, dot(q, q) * 1.5);
        c = clamp(c, 0.0, 1.0); c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41667)) - 0.055, step(0.0031308, c));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.14);
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5) / 255.0;      // 暗い所の、しま模様を消す
        gl_FragColor = vec4(c, t.a);
      }`, { m: T(main.texture), a: T(ao[1].texture), g0: T(glow[0][0].texture), g1: T(glow[1][0].texture), g2: T(glow[2][0].texture), ka: { value: 1 }, kg: { value: 0.5 }, kv: { value: 0.3 }, dp: T(main.depthTexture), kr: { value: 0 }, nz: { value: 0 }, rc: { value: new THREE.Vector2(0.5, 0.5) } });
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
      const o = mOut.uniforms; o.ka.value = useAo ? (v.ao === undefined ? 0.95 : v.ao) : 0; o.kg.value = v.glow === undefined ? 0.5 : v.glow; o.kv.value = v.vig === undefined ? 0.2 : v.vig; o.kr.value = v.rush || 0; o.nz.value = v.rushNear || 0; if (v.rushAt) o.rc.value.set(v.rushAt[0], v.rushAt[1]);
      go(mOut, null);
    };
  }

  /* ───── 画質の段。[描く点の数の上限, 仕上げの段階, 影を描き直す間隔（コマ）] ───── */
  const STEPS = [[3.2e6, 2, 1], [2.2e6, 2, 1], [1.5e6, 1, 2], [1.05e6, 0, 2], [0.74e6, 0, 3], [0.52e6, 0, 3]];
  const FIXED = { high: 1, low: 4 }, phone = !!(window.matchMedia && matchMedia('(max-width: 600px)').matches), FIRST = phone ? 3 : 2;
  let memo = {}, mode = 'auto';
  try { memo = JSON.parse(localStorage.getItem('coinpark.gfx')) || {}; mode = ['high', 'low'].includes(memo.mode) ? memo.mode : 'auto'; } catch { memo = {}; }
  const keep = () => { try { localStorage.setItem('coinpark.gfx', JSON.stringify(memo)); } catch { /* 保存できないときは、毎回はじめから */ } };
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  // 120Hz などの画面では、1コマおきに描く（60コマで足りる）
  const early = (now, last) => now - last < 9.5;

  /* ───── 1点ごとの計算を軽くする ─────
   * どの端末でも：映り込みは、近いほうの1段だけを読む（ざらつきは材質ごとに一定なので、見た目はほぼ同じで、読む回数が半分になる）。
   * 軽い描き方（内蔵 GPU やスマホ）：影のふちの読み取りを16回から4回に、つやの重ね塗りをなしに、丸い形の分割を3分の2にする。 */
  let lite = null;
  function tune(gl) {
    if (lite !== null) return;
    const C = THREE.ShaderChunk, cut = (k, a, b) => { if (C[k].includes(a)) C[k] = C[k].replace(a, b); else console.warn('tune', k); };
    cut('cube_uv_reflection_fragment', 'float mipF = fract( mip );', 'mip = floor( mip + 0.5 ); const float mipF = 0.0;');
    const d = gl.getExtension('WEBGL_debug_renderer_info'), name = d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : '';
    lite = mode === 'low' || (mode === 'auto' && (memo.lite === 1 || phone || !/NVIDIA|GeForce|RTX|GTX|Radeon (RX|Pro)|Arc\(TM\) [AB]\d/i.test(name)));
    if (!lite) return;
    cut('shadowmap_pars_fragment', '#if defined( SHADOWMAP_TYPE_PCF )', `#if 1
      vec2 q = shadowCoord.xy * shadowMapSize * 0.75 - 0.5, f = fract( q ), px = 1.0 / ( shadowMapSize * 0.75 ), p = ( floor( q ) + 0.5 ) * px;
      shadow = mix( mix( texture2DCompare( shadowMap, p, shadowCoord.z ), texture2DCompare( shadowMap, p + vec2( px.x, 0.0 ), shadowCoord.z ), f.x ),
        mix( texture2DCompare( shadowMap, p + vec2( 0.0, px.y ), shadowCoord.z ), texture2DCompare( shadowMap, p + px, shadowCoord.z ), f.x ), f.y );
      #elif defined( SHADOWMAP_TYPE_PCF )`);
    const Std = THREE.MeshStandardMaterial;
    THREE.MeshPhysicalMaterial = function (o = {}) { const p = { ...o }, c = p.clearcoat || 0; delete p.clearcoat; delete p.clearcoatRoughness; if (c > 0.5 && p.roughness !== undefined) p.roughness *= 0.8; return new Std(p); };
    const less = (n, d2) => { const v = n === undefined ? d2 : n; return v > 14 ? Math.max(12, Math.round(v * 0.66)) : v; };
    const { SphereGeometry: Sp, LatheGeometry: La, TorusGeometry: To, CylinderGeometry: Cy } = THREE;
    THREE.SphereGeometry = function (r, a, b, ...z) { return new Sp(r, less(a, 32), less(b, 16), ...z); };
    THREE.LatheGeometry = function (p, n, ...z) { return new La(p, less(n, 12), ...z); };
    THREE.TorusGeometry = function (r, t, a, b, ...z) { return new To(r, t, a, less(b, 48), ...z); };
    THREE.CylinderGeometry = function (a, b, h, n, ...z) { return new Cy(a, b, h, less(n, 32), ...z); };
  }

  // R: WebGLRenderer。render の v: { shade: 影を描き直す間隔の倍率,  scene, camera, ao: 影の強さ, glow: にじみの強さ, vig: 四隅の暗さ, rush: 速さのぶれの強さ, rushAt: 流れの中心, rushNear: これより手前（奥行きの値）は、ぶらさない }
  const all = [];
  // resize: 画質が変わったときに呼ぶ（大きさを決め直す）
  function make(R, resize = () => {}) {
    const S = { level: STEPS[FIRST][1], step: FIRST, gpu: 0, cpu: 0 };
    let post = null, key = '', n = 0;
    all.push(S);
    tune(R.getContext());
    const gl = R.getContext(), tm = R.capabilities.isWebGL2 && gl.getExtension('EXT_disjoint_timer_query_webgl2');
    R.shadowMap.autoUpdate = false;
    let q = null, asked = false, gs = [], fs = [], bad = {}, before = 0, locked = false, lean = false, at = 0, seen = 0;
    const clear = () => { gs = []; fs = []; seen = 0; };
    function to(i, save = true) {
      S.step = Math.max(0, Math.min(STEPS.length - 1, i)); S.level = STEPS[S.step][1];
      if (save && key && mode === 'auto') { memo[key] = S.step; keep(); }
      clear(); resize();
    }
    // GPU にかかった時間。1コマおきに測り、数コマ後に受け取る
    function took() {
      if (!q || !asked || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
      if (!gl.getParameter(tm.GPU_DISJOINT_EXT)) gs.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      asked = false;
    }
    function pace() {
      const now = performance.now(), dt = now - at; at = now;
      if (dt > 250 || ++seen < 20) { if (seen < 20) gs = []; return; }      // 開いた直後（形や絵を送っている間）は、数えない
      fs.push(dt); if (tm) took();
      const heavy = mode === 'auto' && !locked && gs.length > 2 && fs.length > 7 && mid(gs) > 24;        // 明らかに重いときは、待たずに下げる
      if (!heavy && (fs.length < 40 || (tm && gs.length < 8 && fs.length < 160) || mode !== 'auto' || locked)) { if (fs.length > 200) { fs = fs.slice(-100); gs = gs.slice(-60); } return; }
      const f = mid(fs), g = gs.length > 2 ? mid(gs) : 0, i = S.step; S.gpu = g; S.cpu = f; fs = []; gs = [];
      lean = g > 0 && g < 12 && f > 24;                                     // 絵ではなく、計算が追いついていない：影の描き直しを減らす
      if (g) {
        if (g > 24 && !lite && !memo.lite) { memo.lite = 1; keep(); }      // 次にページを開いたときから、軽い描き方にする
        if (g > 12) { bad[i] = true; if (i < STEPS.length - 1) to(i + (g > 24 ? 2 : 1)); }
        else if (g < 7 && f < 19 && i > 0 && !bad[i - 1]) to(i - 1);
        return;
      }
      // 時間を測れない端末：コマの間隔だけで決める。下げても速くならなければ（原因が別なら）、元に戻す
      if (before) { const o = before; before = 0; if (f > o * 0.9) { locked = true; to(i - 1); return; } }
      if (f > 22 && i < STEPS.length - 1) { before = f; to(i + 1); }
    }
    const first = () => (mode !== 'auto' ? FIXED[mode] : Number.isInteger(memo[key]) ? memo[key] : lite ? 4 : FIRST);
    S.fix = (i) => { locked = true; to(i, false); };          // 確認用：段を固定する
    S.R = R; S.times = () => [mid(gs), mid(fs), gs.length];
    S.redo = () => { bad = {}; locked = false; before = 0; to(first(), false); };
    return {
      get level() { return S.level; }, set level(v) { S.level = v; locked = true; },
      get px() { return STEPS[S.step][0]; },                 // 描く点の数の上限
      // 台を開いたとき。id: 台の名前（画質は、台ごとに覚える）。大きさを決めるより先に呼ぶ
      fresh(id) { if (id !== key) { key = id; bad = {}; before = 0; locked = false; S.step = Math.max(0, Math.min(STEPS.length - 1, first())); S.level = STEPS[S.step][1]; } n = 0; clear(); },
      pace,
      render(v) {
        S.view = v;
        const every = (lean ? 3 : STEPS[S.step][2]) * (v.shade || 1); if (n++ % every === 0) R.shadowMap.needsUpdate = true;
        if (S.level && post === null) { try { post = passes(R, S) || false; } catch (e) { console.error(e); post = false; } }
        const ask = tm && !asked && n % 2 === 0; if (ask) { q = q || gl.createQuery(); gl.beginQuery(tm.TIME_ELAPSED_EXT, q); }
        if (S.level && post) post(v); else R.render(v.scene, v.camera);
        if (ask) { gl.endQuery(tm.TIME_ELAPSED_EXT); asked = true; }
      },
    };
  }

  return {
    make, all, early, get lite() { return !!lite; },                                       // all: 確認用（段階を、外から切り替える）
    get mode() { return mode; },
    set mode(m) { mode = m; memo.mode = m; keep(); for (const s of all) s.redo(); },       // 'auto' 自動 / 'high' きれい / 'low' 軽い
  };
})();
