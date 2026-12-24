'use strict';

/*
 * バカラ（VIPルーム）。「お客」と「店」の、どちらの点が9に近いか。52枚×8組。毎回、混ぜ直す。
 * 3枚目の決まりは、本場と同じ。配当：お客 ×2 / 店 ×1.95 / 引き分け ×9。引き分けのとき、お客と店の賭けは戻る。
 */
const Baccarat = (() => {
  const val = (c) => { const n = (c % 13) + 1; return n > 9 ? 0 : n; }, pts = (h) => h.reduce((a, c) => a + val(c), 0) % 10, PAY = { p: 2, b: 1.95, t: 9 };
  function deal(rnd = Math.random) {
    const used = new Set(), draw = () => { let k; do { k = Math.floor(rnd() * 416); } while (used.has(k)); used.add(k); return k % 52; }, P = [draw(), 0], B = [draw(), 0]; P[1] = draw(); B[1] = draw();
    if (pts(P) < 8 && pts(B) < 8) {
      let d = -1; const s = pts(B); if (pts(P) < 6) { const c = draw(); P.push(c); d = val(c); }
      if (d < 0 ? s < 6 : s < 3 || (s === 3 && d !== 8) || (s === 4 && d > 1 && d < 8) || (s === 5 && d > 3 && d < 8) || (s === 6 && (d === 6 || d === 7))) B.push(draw());
    }
    const a = pts(P), z = pts(B); return { P, B, win: a > z ? 'p' : a < z ? 'b' : 't' };
  }
  const back = (side, win) => (side === win ? PAY[side] : win === 't' ? 1 : 0);
  const sim = (n = 1000000) => { const w = { p: 0, b: 0, t: 0 }, c = { p: 0, b: 0, t: 0 }; for (let i = 0; i < n; i++) { const { win } = deal(); c[win]++; for (const k of 'pbt') w[k] += back(k, win); } return [w.p / n, w.b / n, w.t / n, c.p / n, c.b / n, c.t / n]; };
  return { val, pts, deal, back, PAY, sim };
})();

(() => {
  const { mk, btn, num } = Booth, SIDE = { p: 'お客', t: '引き分け', b: '店' }, S = { ph: 'idle', side: 'p', q: [], hist: [], g: null, n: { p: 0, b: 0 }, skip: false }; let V = null;
  const cells = {}, box = mk('div', 'bc-side'), log = mk('div', 'fu-log bc-log');
  for (const k of ['p', 't', 'b']) { const e = btn('bc-c ' + k, SIDE[k]); e.append(mk('small', '', `×${Baccarat.PAY[k]}`)); e.addEventListener('click', () => { if (b.busy) return; S.side = k; Sfx.coin(); marks(); V && V.chip(); }); cells[k] = e; box.append(e); }
  const b = Booth.open('baccarat', {
    lead: '「お客」と「店」、点が9に近いほうを当てる。',
    w: 400, h: 310, bets: [1000, 5000, 10000, 50000], go: '勝負', text: (q) => `${SIDE[S.side]}に ${num(q.bet)}`, hello: '賭ける所と、枚数を選ぶ。', start, build, panel: [box, log], vip: true,
    rules: ['「お客」と「店」に、2枚ずつ配ります。点の合計の、1の位が9に近いほうの勝ちです。どちらに賭けても、かまいません。', '点は、A が1、2〜9は数字のとおり、10・J・Q・K は0です。', '最初の2枚で8か9なら、そこで勝負。そうでなければ、決まりにしたがって、3枚目を引きます。お客は、5点以下で引きます。店は、店の点と、お客の3枚目で決まります。', '配当は、お客 ×2、店 ×1.95、引き分け ×9 です。引き分けのとき、お客と店の賭けは、そのまま戻ります。', '札をしぼっているあいだに、もう一度ボタンを押すと、すぐにめくれます。', '還元率は、お客 約98.8%、店 約98.9%、引き分け 約85.6%です。毎回、8組を混ぜ直します。'],
  });
  const marks = () => { for (const [k, e] of Object.entries(cells)) { e.classList.toggle('on', k === S.side); e.setAttribute('aria-pressed', String(k === S.side)); e.disabled = b.busy; } b.refresh(); };
  const score = () => b.show(`お客 ${S.n.p}`, `店 ${S.n.b}`);
  ['ArrowLeft', 'ArrowDown', 'ArrowRight'].forEach((c, i) => b.key(c, () => { if (!b.busy) cells['ptb'[i]].click(); }));
  // 順番：配る4枚 → お客の2枚 → 店の2枚 → 3枚目。最後に開く札ほど、長くしぼる
  function start() {
    if (S.ph === 'squeeze') { S.skip = true; return; } if (S.ph !== 'idle' || !b.stake()) return;
    const g = S.g = Baccarat.deal(); S.n = { p: 0, b: 0 }; S.ph = 'deal'; for (const e of Object.values(cells)) e.classList.remove('win'); b.lock(true, '配っています'); marks(); b.say('配る'); score(); V.clear();
    ['p', 'b', 'p', 'b'].forEach((k, i) => V.deal(k, i >> 1, (k === 'p' ? g.P : g.B)[i >> 1], 0.15 + i * 0.3));
    S.q = [['p', 0, 0.35], ['p', 1, 1.5], ['b', 0, 0.35], ['b', 1, 1.9]]; if (g.P[2] !== undefined) S.q.push(['p', 2, g.B[2] === undefined ? 2.4 : 1.9, true]); if (g.B[2] !== undefined) S.q.push(['b', 2, 2.6, true]);
    b.after(1.75, turn);
  }
  function turn() {
    const c = S.q.shift(); if (!c) { finish(); return; } const [k, i, sec, extra] = c, go = () => { S.ph = 'squeeze'; S.skip = false; V.squeeze(k, i, sec); if (sec > 1) { Thrill.on(sec > 1.8 ? 2 : 1); b.lock(true, 'めくる', true); b.say(`${SIDE[k]}の${i + 1}枚目を、しぼる`); } };
    if (extra) { S.ph = 'deal'; b.lock(true, '3枚目'); b.say(`${SIDE[k]}に、3枚目`); V.deal(k, i, (k === 'p' ? S.g.P : S.g.B)[i], 0.25); b.after(1.15, go); } else go();
  }
  function opened(k, i) { S.ph = 'open'; Thrill.off(); b.lock(true, '……'); S.n[k] = Baccarat.pts((k === 'p' ? S.g.P : S.g.B).slice(0, i + 1)); score(); Sfx.tick(); Haptics.buzz(12); if (i === 1 && S.n[k] > 7) { b.pop(`ナチュラル ${S.n[k]}`, k === 'p' ? -3.4 : 3.4, 2.6, 1, 'big'); Sfx.lamp(); } b.after(i ? 0.6 : 0.25, turn); }
  function finish() {
    const w = S.g.win, m = Baccarat.back(S.side, w), got = b.pay(b.cost * m); S.ph = 'end'; cells[w].classList.add('win'); S.hist.unshift(w); S.hist.length = Math.min(18, S.hist.length); log.replaceChildren(mk('span', '', 'これまで'), ...S.hist.map((k) => mk('i', k, { p: '客', b: '店', t: '分' }[k])));
    const t = w === 't' ? `${S.n.p}対${S.n.b}で引き分け` : `${S.n.p}対${S.n.b}で${SIDE[w]}の勝ち`; b.say(m > 1 ? `${t}　${num(got)}枚` : m ? `${t}　賭けは戻る` : t, m > 1 ? 'win' : m ? '' : 'lose'); V.end(w, m);
    b.after(1.3, () => { S.ph = 'idle'; b.lock(false); marks(); });
  }

  function build() {
    const { slab, box: bx, cyl, lathe, lin, mat, TAU } = Stage, { scene, camera } = Booth.hall({ fov: 32, w: 400, h: 310, cam: [0, 11.4, 13], at: [0, 1.0, -1.0], r: 11, sun: [-5, 16, 6], k: 1.35, bg: 0x2a0f12 }), P = Stage.bin(), M = Stage.bin();
    { const t = Ura.velvet().clone(); t.needsUpdate = true; t.repeat.set(3, 1); Stage.plane(54, 11, mat.print(t, { roughness: 0.8 }), scene, 0, 1.6, -9); const f = Stage.plane(70, 40, new THREE.MeshStandardMaterial({ color: lin(0x4a2028), roughness: 0.5 }), scene, 0, -4.4, 4, -Math.PI / 2); f.receiveShadow = true; for (const x of [-12, -5.6, 5.6, 12]) { P.add(cyl(0.5, 10, 24), 0xe6dcc8, x, 1.4, -8.3); M.add(lathe([[0.5, 0], [0.75, 0.4], [0.95, 0.6], [0.95, 0.95]], 28), 0xd9ad58, x, 5.4, -8.3); M.add(lathe([[0.95, 0], [0.95, 0.4], [0.6, 0.8], [0.5, 1]], 28), 0xd9ad58, x, -4, -8.3); } }
    const felt = Stage.paint(1600, 1000, (x, w, h) => {
      const q = Craft.seeded(6); Craft.wash(x, 0, 0, w, h, ['#1f5c48', '#226450', '#1b5341'], q, 70); x.strokeStyle = '#d9ad58'; x.lineWidth = 7; x.strokeRect(38, 38, w - 76, h - 76);
      for (const [s, u, c] of [['お客', 0.241, '#9fc4e0'], ['店', 0.759, '#eba694']]) { x.strokeStyle = c; x.lineWidth = 5; for (let i = 0; i < 2; i++) x.strokeRect(w * u + (i - 1) * 186 + 4, 332, 178, 256); x.globalAlpha = 0.45; x.setLineDash([16, 12]); x.strokeRect(w * u + (u < 0.5 ? 1 : -2) * 186 + 4, 332, 178, 256); x.setLineDash([]); x.globalAlpha = 1; Craft.kanban(x, s, w * u, 250, 104, c, '#1f5c48', q); x.lineWidth = 6; x.beginPath(); x.ellipse(w * u, 790, 190, 92, 0, 0, TAU); x.stroke(); Craft.kanban(x, `×${s === '店' ? 1.95 : 2}`, w * u, 795, s === '店' ? 50 : 70, c, '#1f5c48', q); }
      x.strokeStyle = '#f0dca0'; x.beginPath(); x.ellipse(w / 2, 790, 118, 92, 0, 0, TAU); x.stroke(); Craft.kanban(x, '分', w / 2, 768, 62, '#f0dca0', '#1f5c48', q); Craft.kanban(x, '×9', w / 2, 830, 50, '#f0dca0', '#1f5c48', q); Craft.tooth(x, w, h, q, 1.2);
    });
    P.add(slab(18.6, 12.2, 0.8, 3.2, 0.2), 0x4a2417, 0, -0.52, -0.5, Math.PI / 2); P.add(cyl(3, 4, 30, 4), 0x2b1a10, 0, -3, -0.6); Stage.plane(17.2, 10.75, mat.print(felt, { roughness: 0.95 }), scene, 0, -0.1, -0.5, -Math.PI / 2); M.add(new THREE.TorusGeometry(1, 0.012, 6, 60), 0xd9ad58, 0, -0.06, -0.5, Math.PI / 2, 0, 0, [9.1, 5.9, 1]);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5 + (i % 4) * 2; j++) M.add(Stage.medalGeo(0.32, 0.09, 20), [0xd9ad58, 0xb0322a, 0x2f5f86][i % 3], -1.4 + (i % 5) * 0.72, -0.03 + j * 0.095, -4.3 + Math.floor(i / 5) * 0.74); P.add(bx(1.9, 1, 2.8), 0x2b1a10, 6.9, 0.4, -3.6, 0, -0.25, 0); M.add(bx(1.95, 0.08, 2.85), 0xd9ad58, 6.9, 0.92, -3.6, 0, -0.25, 0); P.mesh(mat.plastic(), scene); M.mesh(mat.metal(), scene);
    const mq = Booth.marquee(scene, 'baccarat', 5.8, 0, 4.9, -7.0, -0.25), dl = Figures.penguin({ body: 0x2a2f3e }); Ura.dress(dl, ['wine', 'bow']); dl.root.scale.setScalar(1.4); dl.root.position.set(0, -1.0, -5.7); scene.add(dl.root);
    const backT = Stage.paint(320, 450, (x, w, h) => { x.fillStyle = '#f7f0dd'; x.fillRect(0, 0, w, h); x.fillStyle = '#6a1e2c'; x.fillRect(16, 16, w - 32, h - 32); x.strokeStyle = '#d9ad58'; x.lineWidth = 3; for (let i = -10; i < 22; i++) { x.beginPath(); x.moveTo(i * 30, 16); x.lineTo(i * 30 + 420, 434); x.moveTo(i * 30, 434); x.lineTo(i * 30 + 420, 16); x.stroke(); } x.fillStyle = '#d9ad58'; x.beginPath(); x.arc(w / 2, h / 2, 80, 0, TAU); x.fill(); Stage.letters(x, 'VIP', w / 2, h / 2 + 3, 66, '#6a1e2c', null, null); });
    const edge = new THREE.MeshStandardMaterial({ color: lin(0xe9e0c8), roughness: 0.6 }), bm = mat.print(backT, { roughness: 0.4 }), X = { p: -4.45, b: 4.45 }, cards = [];
    for (const k of 'pb') for (let i = 0; i < 3; i++) { const g = new THREE.Group(), n = new THREE.Group(), thin = new THREE.Mesh(bx(2.05, 0.035, 2.88), edge), f = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.88), mat.print(null, { roughness: 0.4 })), q = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.88), bm); f.rotation.x = -Math.PI / 2; f.position.y = 0.02; q.rotation.set(Math.PI / 2, 0, Math.PI); q.position.y = -0.02; thin.castShadow = true; n.add(thin, f, q); g.add(n); g.visible = false; g.scale.setScalar(0.92); scene.add(g); cards.push({ k, i, g, n, f, wait: 0, t: 9, on: false, sq: 0, sec: 0, open: 1 }); }
    const get = (k, i) => cards.find((c) => c.k === k && c.i === i), spot = (c) => (c.i < 2 ? [X[c.k] + (c.i - 0.5) * 2, 0.02, -0.93, 0] : [X[c.k] + (c.k === 'p' ? 3 : -3), 0.02, -0.93, 0]);
    const chipM = Stage.bin(); for (let i = 0; i < 6; i++) chipM.add(Stage.medalGeo(0.46, 0.13, 24), i % 2 ? 0xe8b84c : 0xb0322a, (i % 3) * 0.02, 0.07 + i * 0.135, 0); const chip = chipM.mesh(mat.metal(), scene); chip.position.set(X.p, -0.06, 2.9);
    const coins = Stage.medalShower(scene, 0.34, 80, -0.05, 26), paper = Stage.paperShower(scene, 0.3, 90, -0.05, 8); let look = 'idle', lookT = 0;
    V = {
      chip() {}, clear() { for (const c of cards) { c.on = c.g.visible = false; c.t = 9; c.wait = 0; c.sq = 0; c.open = 1; c.n.rotation.set(0, 0, Math.PI); c.n.position.set(0, 0, 0); } },
      deal(k, i, v, w) { const c = get(k, i); c.wait = w; c.f.material.map = Games.poker.face(v); c.f.material.needsUpdate = true; }, squeeze(k, i, sec) { const c = get(k, i); c.sq = 0.0001; c.sec = sec; c.open = 0; },
      end(w, m) { look = m > 1 ? 'lose' : 'win'; lookT = 2.2; if (m > 1) { coins.emit(m > 5 ? 80 : 34, [X[w] || 0, 1, 2.6], { spread: [4, 0.3, 0.8], up: 9, out: 2, life: 2.4 }); if (m > 5) paper.emit(90, [0, 9, 0], { spread: [12, 1, 6], up: 0, out: 1, life: 4 }); } },
    }; V.clear();
    return {
      scene, camera, exposure: 0.98,
      update(dt, t) {
        for (const c of cards) {
          if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) { c.t = 0; c.on = c.g.visible = true; Sfx.step(); } continue; } if (!c.on) continue; const [sx, sy, sz, ry] = spot(c);
          if (c.t < 0.45) { c.t += dt; const k = Stage.ease.out(Math.min(1, c.t / 0.45)); c.g.position.set(6.6 + (sx - 6.6) * k, sy + 0.9 * (1 - k) + Math.sin(k * Math.PI) * 0.8, -3 + (sz + 3) * k); c.g.rotation.y = ry * k; if (c.t >= 0.45) Sfx.tick(); }
          if (c.sq && c.sq < 1) {                            // しぼる：手前のふちから、少しずつ持ち上げて、最後に返す
            c.sq = Math.min(1, c.sq + (S.skip ? dt * 5 : dt / c.sec)); const slow = c.sec > 1 && !S.skip, k = c.sq, a0 = slow ? (k < 0.78 ? 0.62 * Stage.ease.inOut(k / 0.78) + Math.sin(k * 30) * 0.018 : 0.62 + (Math.PI - 0.62) * Stage.ease.out((k - 0.78) / 0.22)) : Math.PI * Stage.ease.inOut(k);
            c.n.rotation.set(0, 0, Math.PI + (c.k === 'p' ? 1 : -1) * a0); c.n.position.set(0, Math.abs(Math.sin(a0)) * 1.03, 0); c.g.position.y = sy + (slow ? Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.5 : 0); if (c.sq >= 1) { c.n.rotation.set(0, 0, 0); c.n.position.y = 0; c.open = 1; opened(c.k, c.i); }
          }
        }
        chip.position.x += ((X[S.side] || 0) - chip.position.x) * Math.min(1, dt * 12); chip.visible = true;
        lookT -= dt; dl.pose(lookT > 0 ? look : S.ph === 'deal' ? 'throw' : 'watch', t, dt); mq.mode = b.busy ? 'chase' : 'idle'; mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  marks(); Games.baccarat.S = S; Games.baccarat.sim = Baccarat.sim;
})();
