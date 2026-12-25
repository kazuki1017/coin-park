'use strict';

/*
 * ひとだま数え（おばけ屋敷）。暗い墓地を横ぎる、ひとだまの数を当てる。
 * 答えたあと、ひとだまが1つずつ並んで、数え合わせをする。3回まちがえるか、12問で終わり。
 */
const Hitodama = (() => {
  const LAST = 12, LIMIT = 6;
  // 1問ぶん。list: [{ c: 0 青 / 1 だいだい, t0: 出る秒, D: 横ぎる秒, y, z, dir, w, a, p }]
  function quiz(n, rnd = Math.random) {
    const N = 3 + Math.floor(n * 0.62) + Math.floor(rnd() * 3), mix = n >= 3 && rnd() < 0.62, ask = mix ? 0 : -1, blue = mix ? Math.max(2, Math.round(N * (0.4 + rnd() * 0.3))) : N, D0 = Math.max(1.55, 2.7 - n * 0.1), S = 0.8 + N * 0.13, list = Array.from({ length: N }, (_, i) => ({ c: mix ? (i < blue ? 0 : 1) : 0, t0: rnd() * S, D: D0 * (0.86 + rnd() * 0.3), y: 1.3 + rnd() * 3.4, z: -2.4 + rnd() * 3.6, dir: n >= 5 && rnd() < 0.35 ? -1 : 1, w: 1.6 + rnd() * 2, a: 0.15 + rnd() * 0.35, p: rnd() * 6.28 }));
    const ans = blue, at = Math.min(ans - 1, Math.floor(rnd() * 3)); return { N, ask, ans, list, opts: [0, 1, 2].map((i) => ans - at + i), len: Math.max(...list.map((o) => o.t0 + o.D)) + 0.25 };
  }
  const point = (n, sec) => 10 + n * 5 + Math.max(0, Math.round((1 - sec / LIMIT) * 10));
  // 腕前べつの、ためし遊び。e: 1つあたりの、数えそこない
  function sim(e, rnd = Math.random) { let life = 3, pt = 0; for (let n = 0; n < LAST && life; n++) { const q = quiz(n, rnd); let c = 0; for (const o of q.list) { if (o.c && q.ask === 0) continue; c += rnd() < e * (1 + n * 0.12) ? (rnd() < 0.6 ? 0 : 2) : 1; } const v = Math.max(q.opts[0], Math.min(q.opts[2], c)); if (v === q.ans) pt += point(n, 1.2 + rnd() * 1.5); else life--; } return pt; }
  const T = {}, glow = () => T.g || (T.g = Stage.paint(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.3, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }));
  // ひとだま。r: 大きさ。しっぽが、うしろへなびく
  function flame(parent, c, r = 0.2) {
    const root = new THREE.Group(), col = Stage.lin(c), m = new THREE.MeshBasicMaterial({ color: Stage.lin(0xffffff).lerp(col, 0.35), fog: false, toneMapped: false }), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); parent.add(root); s.scale.setScalar(r * 6.4); root.add(s);
    const B = [0, 1, 2, 3, 4].map((i) => { const b = new THREE.Mesh(Stage.ball(r * (1 - i * 0.18), 14, 10), m); root.add(b); return b; }); let dx = 0; return { root, set lean(v) { dx = v; }, tint(v) { m.color.copy(Stage.lin(0xffffff).lerp(Stage.lin(v), 0.35)); s.material.color.copy(Stage.lin(v)); }, tick(t) { B.forEach((b, i) => b.position.set(dx * i * r * 0.62 + Math.sin(t * 5 - i * 0.9) * r * 0.16 * i, i * r * (dx ? 0.22 : 0.52), 0)); s.material.opacity = 0.75 + Math.sin(t * 7) * 0.12; } };
  }
  return { LAST, LIMIT, quiz, point, sim, flame };
})();

(() => {
  const BLUE = 0x6accff, ORANGE = 0xff8a3a; let V = null, R = null;
  const pads = Matsuri.pads([['？', 'blue'], ['？', 'blue'], ['？', 'blue']], press);
  const a = Arcade.open('hitodama', {
    lead: '横ぎる、ひとだまを数える。', w: 400, h: 310, go: '入る', swap: pads, space: false, unit: '点', at: [0, 5, 1],
    table: [[40, 0.2], [110, 0.5], [200, 1], [300, 1.6], [400, 2.5], [475, 4], [530, 8]], house: [500, 390, 280, 170, 70],
    rules: ['墓地を横ぎる、ひとだまを数えます。通りすぎたら、3つの数字から選びます（←↓→キーでも）。', 'とちゅうから、だいだい色がまざります。「青だけ」と出たら、青い火だけを数えます。', '先の問題ほど点が高く、早く答えるとさらに増えます。', '3回まちがえるか、12問で終わりです。'],
    begin() { reset(); }, ready() { reset(); }, live() { ask(); }, release() {}, build,
  }), b = a.b;
  function reset() { R = { n: 0, life: 3, pt: 0, ph: 'none', t: 0, q: null, pick: -1, shown: 0, next: 0 }; label(null); if (V) V.fresh(); }
  function label(q) { pads.el.forEach((e, i) => { e.textContent = q ? `${q.opts[i]}` : '？'; e.disabled = !q; e.classList.remove('picked'); }); }
  function ask() { R.q = Hitodama.quiz(R.n); R.ph = 'ask'; R.t = 0; R.pick = -1; label(null); V.dark(true); V.call(R.q.ask < 0 ? `${R.n + 1}問め　いくつ通る？` : `${R.n + 1}問め　青だけ、いくつ？`, 1.5); b.say(R.q.ask < 0 ? 'ぜんぶ数える' : '青い火だけ数える'); Sfx.kane(0.5); }
  function press(i) { if (!a.live() || !R || R.ph !== 'pick') return; R.pick = i; R.sec = R.t; R.ph = 'open'; R.t = 0; R.shown = 0; R.next = 0.7; pads.el.forEach((e, k) => { e.disabled = true; e.classList.toggle('picked', k === i); }); Haptics.buzz(14); Sfx.ka(0.7); b.say(`${R.q.opts[i]}と答えた。数え合わせ`); V.dark(false); V.line(); Thrill.on(1); }
  // 数え合わせ。答えの数に近づくと、間がのびる
  function count() {
    const q = R.q, my = q.opts[R.pick]; if (R.shown < q.ans) { R.shown++; V.pop(R.shown); Sfx.ka(0.6); Sfx.plip(0.2 + R.shown * 0.05); Haptics.buzz(10); const l = Math.min(my, q.ans) - R.shown; if (l === 1) Thrill.on(2); R.next = R.shown === my ? 1.05 : l === 1 ? 0.75 : l > 5 ? 0.22 : 0.34; if (R.shown === my) b.say('……ここまで？'); else if (R.shown > my) { R.next = 0.8; b.say('まだいた！', 'lose'); Sfx.wind(0.5); } return; }
    Thrill.off(); const ok = my === q.ans; R.ph = 'judge'; R.t = 0; if (ok) { const p = Hitodama.point(R.n, R.sec); R.pt += p; b.pop(`+${p}`, 0, 4.4, 1, 'big'); b.say(`ぴたり。${q.ans}こ`, 'win'); Sfx.lamp(); Sfx.combo(Math.min(8, R.n + 1)); a.set(R.pt); V.face('win'); } else { R.life--; V.lives(R.life); b.say(`${q.ans}こでした`, 'lose'); Sfx.don(0.9); Sfx.wind(0.7); Haptics.buzz([40, 30, 70]); V.face('lose'); V.scare(); if (R.life < 1) a.finish('3回まちがえた', 'lose', 1.2); }
    R.n++; if (a.ph === 'play' && R.n >= Hitodama.LAST) { a.finish('ぜんぶ数えた', 'win', 1.2); Sfx.crowd(); }
  }
  ['ArrowLeft', 'ArrowDown', 'ArrowRight'].forEach((k, i) => a.keys(k, () => press(i))); a.keys('Space', () => {});

  function build() {
    const { box, cyl } = Stage, { mat, wash, cut, seeded, brush } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 3.5, 14.8], at: [0, 2.95, 0], warm: 0, bg: 0x14101e, sun: [5, 12, 6], k: 0.5, hemi: 0.42 });
    Matsuri.back(scene, 34, 17, 5.4, -8, (x, w, h, q) => { for (let i = 0; i < 9; i++) { const m = (a, b) => Math.round(a + ((b - a) * i) / 8), c = (d) => `rgb(${m(26, 62) + d},${m(24, 62) + d},${m(50, 98) + d})`; wash(x, 0, i * h * 0.082, w, h * 0.082 + 4, [c(0), c(4), c(-3)], q, 40); } x.fillStyle = '#efe6c0'; x.beginPath(); x.arc(w * 0.68, h * 0.24, h * 0.085, 0, 7); x.fill(); for (const [a, y] of [[0.6, 0.27], [0.2, 0.16], [0.4, 0.36]]) for (let k = 0; k < 3; k++) brush(x, w * a + k * 24, h * y + k * 9, w * a + 330 + k * 30, h * y + k * 9 - 4, 16, 'rgba(90,86,130,.7)', q, 0.6); for (let i = 0; i < 26; i++) { const a = q() * w; brush(x, a, h * 0.74, a + (q() - 0.5) * 80, h * (0.42 + q() * 0.14), 12 + q() * 14, '#15142a', q, 0.7); } wash(x, 0, h * 0.7, w, h * 0.3, ['#1b2230', '#20293a', '#161c29'], q, 50); });
    const G = Stage.bin(); G.add(box(26, 0.4, 12), 0x2a3440, 0, -0.2, 0); G.mesh(mat('cloth'), scene); const S = Stage.bin(); for (const [x, z, h, r] of [[-4.6, -0.9, 2.2, 0.04], [-2.9, 0.9, 1.6, -0.06], [-0.9, -1.3, 2.5, 0.02], [1.2, 0.7, 1.7, 0.07], [3.0, -0.8, 2.3, -0.04], [4.9, 0.8, 1.9, 0.05]]) { S.add(box(0.8, h, 0.5), 0x6d7184, x, h / 2 + 0.3, z, 0, 0.1, r); S.add(box(1.2, 0.32, 0.9), 0x5c6074, x, 0.16, z); S.add(box(0.86, 0.12, 0.56), 0x7d8194, x - r * h, h + 0.32, z, 0, 0.1, r); } S.mesh(mat('snow'), scene);
    const tl = (x, z) => { const T = Stage.bin(); T.add(cyl(0.14, 5.4, 10, 0.26), 0x2a2430, x, 2.6, z); for (let i = 0; i < 5; i++) T.add(cyl(0.04, 1.9, 7), 0x2a2430, x + (i % 2 ? 0.7 : -0.7), 3 + i * 0.5, z, 0, 0, i % 2 ? -1.0 : 1.0); T.mesh(mat('wood', { axis: 'y' }), scene); }; tl(-6.4, -1.6); tl(6.6, -2.0); const L = Stage.lamp(scene, 0x9ad0ff, 1.4, 16, 0, 4.4, 4), L2 = Stage.lamp(scene, 0xffb060, 0.0, 14, 0, 3.4, 5);
    const P = Matsuri.pen(scene, { body: 0xdfe2e6, belly: 0xf6f6f0 }, 0.7, -3.15, 0, 2.9, 0.5, ['zukin']), C = Floors3D.chochin(scene, 0.62); C.root.position.set(3.35, 2.1, 2.4); Stage.bin().add(cyl(0.025, 4, 6), 0x2b1c18, 3.35, 4.7, 2.4).mesh(mat('cloth'), scene); const K = Floors3D.karakasa(scene); K.scale.setScalar(1.5); K.visible = false;
    const F = Array.from({ length: 13 }, () => { const f = Hitodama.flame(scene, BLUE, 0.25); f.root.visible = false; return f; }), say = Booth.mk('div', 'mt-say chant'), num = Booth.mk('div', 'mt-sec'), hearts = Booth.mk('div', 'mt-life'), bar = Booth.mk('i', 'mt-time'); say.hidden = num.hidden = true; for (let i = 0; i < 3; i++) hearts.append(Booth.mk('i', 'on')); b.hud.append(say, num, hearts, bar); let sayT = 0, dark = 0, dk = false, look = 'idle', sc = 9, open = 0;
    V = {
      fresh() { hearts.hidden = a.ph === 'idle'; V.lives(3); F.forEach((f) => { f.root.visible = false; }); num.hidden = true; say.hidden = true; dk = false; look = 'idle'; bar.style.transform = 'scaleX(0)'; }, lives(n) { [...hearts.children].forEach((e, i) => e.classList.toggle('on', i < n)); },
      dark(on) { dk = on; }, face(m) { look = m; }, scare() { sc = 0; }, call(s, sec) { say.textContent = s; say.hidden = false; say.classList.remove('go'); void say.offsetWidth; say.classList.add('go'); sayT = sec; },
      line() { F.forEach((f) => { f.root.visible = false; f.lean = 0; }); num.hidden = false; num.textContent = '0'; bar.style.transform = 'scaleX(0)'; }, pop(k) { const f = F[k - 1], n = R.q.ans, row = n > 6 ? Math.ceil(n / 2) : n, r = Math.floor((k - 1) / row), c = (k - 1) % row, m = r ? n - row : row; f.root.visible = true; f.tint(BLUE); f.k = 0; f.at = [(c - (m - 1) / 2) * 1.15, n > 6 ? 3.9 - r * 1.35 : 3.3, 2.2]; f.root.position.set(...f.at); num.textContent = `${k}`; open = 1; },
    }; if (R) V.fresh(); else reset();
    return {
      scene, camera, exposure: 1.2,
      update(dt0, t) {
        const dt = a.step(dt0); if (R.ph !== 'none') R.t += dt; if ((sayT -= dt0) < 0) say.hidden = true;
        if (dt) {
          if (R.ph === 'ask' && R.t > 1.35) { R.ph = 'go'; R.t = 0; Sfx.wind(1.4); num.hidden = true; look = 'watch'; }
          else if (R.ph === 'go') { R.q.list.forEach((o, i) => { const u = (R.t - o.t0) / o.D, f = F[i]; if (!f) return; const was = f.root.visible; f.root.visible = u > 0 && u < 1; if (!f.root.visible) return; if (!was) { f.tint(o.c ? ORANGE : BLUE); f.lean = -o.dir; if (Math.random() < 0.6) Sfx.chirp(260 + Math.random() * 160); } const X = (6.6 - o.z * 0.32) * 1.0; f.root.position.set(o.dir * (u * 2 - 1) * X, o.y + Math.sin(t * o.w + o.p) * o.a, o.z); }); if (R.t > R.q.len) { R.ph = 'pick'; R.t = 0; label(R.q); V.call(R.q.ask < 0 ? 'いくつ？' : '青は、いくつ？', 9); Sfx.kane(0.7); } }
          else if (R.ph === 'pick') { bar.style.transform = `scaleX(${Math.max(0, 1 - R.t / Hitodama.LIMIT)})`; if (R.t > Hitodama.LIMIT) { b.say('時間ぎれ', 'lose'); R.life--; V.lives(R.life); Sfx.don(0.9); say.hidden = true; label(null); V.call(`${R.q.ans}こでした`, 1.2); V.dark(false); R.ph = 'judge'; R.t = 0; R.n++; V.scare(); if (R.life < 1) a.finish('3回まちがえた', 'lose', 1.2); else if (R.n >= Hitodama.LAST) a.finish('ぜんぶ数えた', 'win', 1.2); } }
          else if (R.ph === 'open') { say.hidden = true; if ((R.next -= dt) <= 0) count(); }
          else if (R.ph === 'judge' && R.t > 1.25) { F.forEach((f) => { f.root.visible = false; }); look = 'idle'; ask(); }
        }
        dark += ((dk ? 1 : 0) - dark) * Math.min(1, dt0 * 4); L.intensity = 1.5 - dark * 0.95; L2.intensity = (1 - dark) * 0.9; F.forEach((f, i) => { if (!f.root.visible) return; if (f.at && R.ph !== 'go' && R.ph !== 'pick') { f.k = Math.min(1, (f.k || 0) + dt0 * 5); f.root.scale.setScalar(Stage.ease.back(f.k)); f.root.position.y = f.at[1] + Math.sin(t * 2.4 + i) * 0.07; } else f.root.scale.setScalar(1); f.tick(t + i * 1.7); });
        sc += dt0; const kk = sc < 1.1 ? Math.sin(Math.min(1, sc / 1.1) * Math.PI) : 0; K.visible = kk > 0.02; K.position.set(2.0, -2.4 + kk * 2.2, 3.4); K.rotation.set(0, Math.sin(t * 8) * 0.2, Math.sin(t * 11) * 0.12); open = Math.max(0, open - dt0 * 3); C.root.rotation.y = -0.28; C.pose(open > 0.2 || look === 'lose' ? 1 : 0, t); P.pose(look, t, dt0); P.root.position.y = 0.25 + Math.sin(t * 1.8) * 0.1;
      },
    };
  }
  reset(); Object.defineProperty(Games.hitodama, 'run', { get: () => R }); Object.assign(Games.hitodama, { a, press, sim: Hitodama.sim });
})();
