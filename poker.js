'use strict';

/*
 * ペンギンポーカー。52枚の山から5枚。残すカードを選んで、残りを1回だけ取りかえる。
 * 配当は PAY。残し方で還元率が変わる（いつも最善なら約95%）。Games.poker.sim() は、よくある残し方での値。
 */
(() => {
  const SUIT = [['fish', '魚', '#2a63a6'], ['shell', '貝', '#b8402a'], ['berg', '氷山', '#1f6f6a'], ['star', '星', '#96702f']], RK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const PAY = [['ロイヤルフラッシュ', 250], ['ストレートフラッシュ', 50], ['フォーカード', 25], ['フルハウス', 6], ['フラッシュ', 5], ['ストレート', 4], ['スリーカード', 3], ['ツーペア', 2], ['ワンペア（J以上）', 1]];
  // 札は 0〜51。役の番号（PAY の並び）を返す。なければ −1
  function rank(h) {
    const c = new Array(14).fill(0); let fl = true; for (const x of h) { c[(x % 13) + 1]++; if (Math.floor(x / 13) !== Math.floor(h[0] / 13)) fl = false; }
    const r = h.map((x) => (x % 13) + 1).sort((a, z) => a - z), dup = Math.max(...c), hi = r.join() === '1,10,11,12,13', st = dup === 1 && (r[4] - r[0] === 4 || hi), pairs = c.filter((n) => n === 2).length;
    if (st && fl) return hi ? 0 : 1; if (dup === 4) return 2; if (dup === 3 && pairs) return 3; if (fl) return 4; if (st) return 5; if (dup === 3) return 6; if (pairs === 2) return 7;
    return pairs && c.some((n, i) => n === 2 && (i === 1 || i > 10)) ? 8 : -1;
  }
  const S = { ph: 'bet', deck: [], hand: [], hold: [0, 0, 0, 0, 0] };
  let A = null;
  const shuffle = () => { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
  const table = Booth.mk('div', 'pk-pay'), rows = PAY.map(([n, k]) => { const e = Booth.mk('div'); e.append(Booth.mk('span', '', n), Booth.mk('b', '', '×' + k)); table.append(e); return e; });
  const keep = [0, 1, 2, 3, 4].map((i) => { const e = Booth.btn('seg', '残す'); e.addEventListener('click', () => toggle(i)); return e; }), keepRow = Booth.row('pk-keep', '残すカード', ...keep);
  const b = Booth.open('poker', {
    lead: '5枚のうち、残すカードを選んで、1回だけ取りかえる。J以上のワンペアから配当。',
    w: 360, h: 290, bets: [10, 50, 100, 500], high: [1000, 5000, 10000, 50000], go: '配る', hello: 'ベットを決めて、配る。', start, panel: [keepRow, table],
    rules: ['配られた5枚から、残すカードを押します（1〜5キーでも選べます）。「取りかえる」で、残りが新しい札になります。', 'マークは、魚・貝・氷山・星。数字は、Aから13（K）まで、1枚ずつあります。', 'ワンペアは、J・Q・K・A だけが配当の対象です。', 'A は、いちばん下（A-2-3-4-5）にも、いちばん上（10-J-Q-K-A）にも使えます。', '山は、毎回52枚を混ぜ直します。還元率は、残し方が最善のとき約95%です。'],
    build,
  });
  const name = (c) => (c === undefined ? '–' : `${SUIT[Math.floor(c / 13)][1]}${RK[(c % 13) + 1]}`);
  function render() { keep.forEach((e, i) => { e.replaceChildren(Booth.mk('b', '', S.ph === 'wait' ? '–' : name(S.hand[i])), Booth.mk('small', '', S.hold[i] ? '残す' : '替える')); e.disabled = S.ph !== 'pick'; e.classList.toggle('active', !!S.hold[i]); e.setAttribute('aria-pressed', String(!!S.hold[i])); }); }
  const mark = (k) => rows.forEach((e, i) => e.classList.toggle('on', i === k));
  const label = () => { const n = 5 - S.hold.reduce((a, v) => a + v, 0); b.lock(true, n ? `${n}枚を取りかえる` : 'このまま勝負', true); };
  function toggle(i) { if (S.ph !== 'pick') return; S.hold[i] ^= 1; Sfx.tick(); label(); render(); }
  [0, 1, 2, 3, 4].forEach((i) => b.key('Digit' + (i + 1), () => toggle(i)));
  b.box.addEventListener('pointerdown', (e) => { if (S.ph !== 'pick' || !A) return; const h = b.hit(e, A.meshes); if (h) toggle(h.object.userData.i); });
  function start() {
    if (S.ph === 'bet') {
      if (!b.stake()) return;
      S.deck = shuffle(); S.hand = S.deck.splice(0, 5); S.hold = [0, 0, 0, 0, 0]; S.ph = 'wait'; mark(-1); b.lock(true, '配っています'); render(); b.say('配る');
      A.clear(); S.hand.forEach((c, i) => A.deal(i, c, 0.25 + i * 0.16));
      b.after(1.5, () => { S.ph = 'pick'; const k = rank(S.hand); mark(k); if (k >= 0) S.hold = plan(S.hand).map(Number); label(); render(); b.say(k < 0 ? '残すカードを押す' : `${PAY[k][0]}　そろった札は残してあります`); });
    } else if (S.ph === 'pick') {
      S.ph = 'wait'; b.lock(true, '取りかえ中'); render(); let n = 0;
      // 大きい役まであと1枚のときは、最後の1枚を、ためてめくる
      const kept = S.hand.filter((_, i) => S.hold[i]), r = kept.map((c) => (c % 13) + 1), same = Math.max(0, ...r.map((v) => r.filter((q) => q === v).length)), out = 5 - kept.length;
      const hot = kept.length === 4 ? 2 : same > 2 || kept.length === 3 ? 1 : 0, wait = out && hot ? 0.6 + hot * 0.6 : 0;
      for (let i = 0; i < 5; i++) if (!S.hold[i]) { S.hand[i] = S.deck.pop(); n++; A.swap(i, S.hand[i], 0.12 + (n - 1) * 0.28 + (n === out ? wait : 0)); }
      if (wait) { Thrill.on(hot); b.say(out === 1 ? '最後の1枚' : 'めくる'); }
      b.after(n ? 0.95 + n * 0.28 + wait : 0.3, finish);
    }
  }
  function finish() {
    const k = rank(S.hand), got = b.pay(k < 0 ? 0 : b.cost * PAY[k][1]);
    Thrill.off(); S.ph = 'bet'; mark(k); S.hold = [0, 0, 0, 0, 0]; b.lock(false); render();
    b.say(k < 0 ? '役なし' : `${PAY[k][0]}　${Booth.num(got)}枚`, k < 0 ? 'lose' : got > b.cost ? 'win' : '');
    A.look = k < 0 ? 'idle' : got > b.cost ? 'lose' : 'watch'; A.lookT = 2.4;
    if (got > b.cost) { A.coins.emit(Math.min(60, 8 + PAY[k][1] * 4), [0, 1, 3.4], { spread: [8, 0.2, 0.6], up: 9, out: 2, life: 2.4 }); if (PAY[k][1] >= 6) A.paper.emit(90, [0, 9, 0], { spread: [12, 1, 6], up: 0, out: 1, life: 4 }); }
  }

  /* ───── 札の絵 ───── */
  const star = (x, s) => { x.fillStyle = '#e8a92b'; x.strokeStyle = '#2b1a10'; x.lineWidth = s * 0.06; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 0.24 : 0.52) * s; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.stroke(); x.fill(); };
  const suit = (x, s, px, py, z) => { x.save(); x.translate(px, py); if (s === 3) star(x, z); else Slot3D.sym(x, SUIT[s][0], z * 0.86); x.restore(); };
  const PIP = { 1: [[0, 0]], 2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]], 8: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]], 9: [[-1, -1], [1, -1], [-1, -0.34], [1, -0.34], [0, 0], [-1, 0.34], [1, 0.34], [-1, 1], [1, 1]], 10: [[-1, -1], [1, -1], [0, -0.67], [-1, -0.34], [1, -0.34], [-1, 0.34], [1, 0.34], [0, 0.67], [-1, 1], [1, 1]] };
  const faces = {};
  const face = (c) => faces[c] || (faces[c] = Stage.paint(320, 450, (x, w, h) => {
    const s = Math.floor(c / 13), r = (c % 13) + 1, col = SUIT[s][2]; x.fillStyle = '#f7f0dd'; x.fillRect(0, 0, w, h);
    x.strokeStyle = col; x.lineWidth = 5; x.strokeRect(11, 11, w - 22, h - 22);
    if (r > 10) {
      x.fillStyle = col; x.fillRect(66, 60, w - 132, h - 120); x.fillStyle = 'rgba(255,245,220,.17)'; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(w / 2, h / 2); x.arc(w / 2, h / 2, 176, (i / 8) * 6.283, (i / 8) * 6.283 + 0.39); x.fill(); }
      x.save(); x.beginPath(); x.rect(66, 60, w - 132, h - 120); x.clip(); x.translate(w / 2, h * 0.53); Slot3D.sym(x, 'peng', 176); x.restore();
      x.fillStyle = '#e8a92b'; x.strokeStyle = '#2b1a10'; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath();
      if (r === 13) [[-48, 0], [-56, -52], [-24, -26], [0, -62], [24, -26], [56, -52], [48, 0]].forEach(([a, z]) => x.lineTo(w / 2 + a, 150 + z)); else if (r === 12) [[-46, 0], [-34, -34], [0, -50], [34, -34], [46, 0]].forEach(([a, z]) => x.lineTo(w / 2 + a, 146 + z)); else [[-52, 0], [-42, -16], [-32, -46], [34, -46], [42, -16], [52, 0]].forEach(([a, z]) => x.lineTo(w / 2 + a, 146 + z));
      x.closePath(); x.stroke(); x.fill(); suit(x, s, w - 96, h - 96, 54);
    } else for (const [a, z] of PIP[r]) suit(x, s, w / 2 + a * 66, h / 2 + z * 132, r === 1 ? 170 : 74);
    for (const k of [0, 1]) { x.save(); if (k) { x.translate(w, h); x.rotate(Math.PI); } x.font = `900 ${r === 10 ? 50 : 60}px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(RK[r], 42, 48); suit(x, s, 42, 98, 36); x.restore(); }
  }));

  function build() {
    const { scene, camera } = Booth.hall({ fov: 32, w: 360, h: 290, cam: [0, 11.6, 13.2], at: [0, 1.0, -1.2], r: 11, sun: [-5, 16, 6], k: 1.4, room: [-13, -6, 24] });
    const { slab, box, cyl, lathe, lin, mat, INK, TAU } = Stage, P = Stage.bin(), M = Stage.bin(), rnd = Stage.seeded(5);
    const felt = Stage.paint(1600, 1000, (x, w, h) => { x.fillStyle = '#6a2030'; x.fillRect(0, 0, w, h); for (let i = 0; i < 12000; i++) { x.fillStyle = i % 2 ? 'rgba(255,220,200,.05)' : 'rgba(0,0,0,.1)'; x.fillRect(rnd() * w, rnd() * h, 2, 2); } x.strokeStyle = '#d9ad58'; x.lineWidth = 6; x.strokeRect(40, 40, w - 80, h - 80); for (let i = 0; i < 5; i++) { x.strokeStyle = 'rgba(217,173,88,.75)'; x.lineWidth = 5; x.strokeRect(w / 2 + (i - 2) * 211 - 98, 607, 196, 272); } Stage.letters(x, 'PENGUIN POKER', w / 2, 400, 84, '#d9ad58', null, '#3d0f19'); });
    P.add(slab(18, 11.6, 0.8, 1.4, 0.2), 0x4a2a17, 0, -0.52, -0.6, Math.PI / 2); P.add(cyl(3, 5, 30, 4), 0x2b1a10, 0, -3.4, -0.6); Stage.plane(17.4, 10.9, mat.print(felt, { roughness: 0.95 }), scene, 0, -0.1, -0.6, -Math.PI / 2);
    // 奥：カウンターの棚
    P.add(box(15, 5, 0.6), 0x3b2114, 0, 1, -7.4); for (const y of [1.6, 3.6]) P.add(slab(15, 0.24, 1.2, 0.05, 0.04), 0x6b3a1c, 0, y, -6.9);
    for (let i = 0; i < 15; i++) { const x = -6.8 + i * 0.96; if (Math.abs(x) < 1.6) continue; const c = [0x2f7f86, 0xb8402a, 0xe0a93a, 0x3f8a5c, 0x8a5a92][i % 5]; P.add(lathe([[0.001, 0], [0.27, 0], [0.27, 0.8], [0.1, 1.1], [0.1, 1.45], [0.001, 1.45]], 16), c, x, 1.72, -6.8); }
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4 + (i % 3) * 3; j++) M.add(Stage.medalGeo(0.34, 0.08, 18), 0xd9ad58, 6.3 + (i % 3) * 0.78, -0.04 + j * 0.085, -1.6 + Math.floor(i / 3) * 0.85);
    P.mesh(mat.plastic(), scene); M.mesh(mat.metal(), scene);
    const mq = Booth.marquee(scene, 'poker', 5.6, 0, 4.7, -6.1, -0.3);
    const dl = Figures.penguin({ body: 0x1c2740, color: 0xb8402a }); dl.root.scale.setScalar(1.35); dl.root.position.set(0, -0.9, -4.9); scene.add(dl.root);
    // 札
    const backT = Stage.paint(320, 450, (x, w, h) => { x.fillStyle = '#f7f0dd'; x.fillRect(0, 0, w, h); x.fillStyle = '#27476b'; x.fillRect(16, 16, w - 32, h - 32); x.strokeStyle = '#5c86ab'; x.lineWidth = 4; for (let i = -10; i < 22; i++) { x.beginPath(); x.moveTo(i * 30, 16); x.lineTo(i * 30 + 420, 434); x.moveTo(i * 30, 434); x.lineTo(i * 30 + 420, 16); x.stroke(); } x.fillStyle = '#f7f0dd'; x.beginPath(); x.arc(w / 2, h / 2, 78, 0, TAU); x.fill(); x.translate(w / 2, h / 2 + 4); Slot3D.sym(x, 'peng', 112); });
    const shape = () => { const g = new THREE.PlaneGeometry(2.1, 2.95); return g; }, bm = mat.print(backT, { roughness: 0.35 }), edge = new THREE.MeshStandardMaterial({ color: lin(0xe9e0c8), roughness: 0.6 });
    const deckM = new THREE.Mesh(box(2.1, 0.62, 2.95), edge); deckM.position.set(-6.6, 0.22, -2.4); deckM.rotation.y = 0.12; deckM.castShadow = true; scene.add(deckM); Stage.plane(2.1, 2.95, bm, deckM, 0, 0.32, 0, -Math.PI / 2);
    const plate = Stage.paint(240, 90, (x, w, h) => { x.fillStyle = '#f4c04a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2b1a10'; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8); x.font = `900 56px ${Stage.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2b1a10'; x.fillText('残す', w / 2, h / 2 + 4); });
    const cards = [0, 1, 2, 3, 4].map((i) => {
      const g = new THREE.Group(), thin = new THREE.Mesh(box(2.1, 0.04, 2.95), edge), f = new THREE.Mesh(shape(), mat.print(null, { roughness: 0.35 })), k = new THREE.Mesh(shape(), bm); f.rotation.x = -Math.PI / 2; f.position.y = 0.024; k.rotation.x = Math.PI / 2; k.position.y = -0.024; thin.castShadow = true; f.receiveShadow = true; g.add(thin, f, k); g.visible = false; scene.add(g); thin.userData.i = f.userData.i = k.userData.i = i;
      const pl = Stage.plane(1.5, 0.56, new THREE.MeshBasicMaterial({ map: plate, toneMapped: false }), scene, (i - 2) * 2.3, 0.03, 4.05, -Math.PI / 2); pl.receiveShadow = false; pl.visible = false;
      return { g, f, pl, t: 9, wait: 0, to: null, out: 0, lift: 0 };
    });
    const coins = Stage.medalShower(scene, 0.34, 70, -0.05, 26), paper = Stage.paperShower(scene, 0.3, 90, -0.05, 8);
    const setFace = (c, v) => { c.f.material.map = face(v); c.f.material.needsUpdate = true; };
    A = {
      coins, paper, look: 'watch', lookT: 0, meshes: cards.map((c) => c.g),
      clear() { for (const c of cards) { c.g.visible = false; c.t = 9; c.wait = 0; } },
      deal(i, v, w) { const c = cards[i]; c.wait = w; c.next = v; c.t = 9; },
      swap(i, v, w) { const c = cards[i]; c.out = 0.001; c.wait = w + 0.3; c.next = v; },
    };
    return {
      scene, camera, exposure: 0.95,
      update(dt, t) {
        cards.forEach((c, i) => {
          const tx = (i - 2) * 2.3, tz = 2.05;
          if (c.out) { c.out += dt; const k = Math.min(1, c.out / 0.3); c.g.position.set(tx + k * (9 - tx), 0.1 + k, tz - k * 5); c.g.rotation.set(0, k * 2, 0); if (k >= 1) { c.out = 0; c.g.visible = false; } }
          if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) { c.t = 0; c.out = 0; setFace(c, c.next); c.g.visible = true; Sfx.step(); } return; }
          if (c.t < 0.5) { c.t += dt; const k = Stage.ease.out(Math.min(1, c.t / 0.5)); c.g.position.set(-6.6 + (tx + 6.6) * k, 0.5 * (1 - k) + 0.03 + Math.sin(k * Math.PI) * 1.5, -2.4 + (tz + 2.4) * k); c.g.rotation.set(0, 0, Math.PI * (1 - Math.min(1, k * 1.15))); if (c.t >= 0.5) Sfx.tick(); return; }
          c.lift += ((S.hold[i] ? 1 : 0) - c.lift) * Math.min(1, dt * 14); if (!c.out) { c.g.position.set(tx, 0.03 + c.lift * 0.32, tz - c.lift * 0.42); c.g.rotation.set(c.lift * 0.12, 0, 0); } c.pl.visible = !!S.hold[i];
        });
        A.lookT -= dt; dl.pose(A.lookT > 0 ? A.look : S.ph === 'wait' ? 'throw' : 'watch', t, dt);
        mq.mode = b.busy ? 'chase' : 'idle'; mq.tick(t); coins.tick(dt); paper.tick(dt);
      },
    };
  }
  render();
  // よくある残し方：役・ペアを残す → フラッシュまで1枚 → 連番まで1枚 → 絵札
  function plan(h) {
    const k = rank(h), r = h.map((x) => (x % 13) + 1), s = h.map((x) => Math.floor(x / 13)), cnt = (v) => r.filter((q) => q === v).length;
    const by = [0, 1, 2, 3].map((q) => s.filter((v) => v === q).length), fs = by.indexOf(Math.max(...by)), roy = (v) => v === 1 || v >= 10;
    if (k >= 0 && k <= 5) return k === 2 ? r.map((v) => cnt(v) === 4) : [1, 1, 1, 1, 1];
    const rf = h.map((_, i) => s[i] === fs && roy(r[i])); if (rf.filter(Boolean).length === 4) return rf;
    if (k === 6 || k === 7) return r.map((v) => cnt(v) > 1);
    if (k === 8) return r.map((v) => cnt(v) > 1);
    if (rf.filter(Boolean).length === 3) return rf;
    if (by[fs] === 4) return s.map((v) => v === fs);
    if (r.some((v) => cnt(v) === 2)) return r.map((v) => cnt(v) === 2);
    for (let a = 10; a >= 2; a--) { const m = r.map((v) => v >= a && v <= a + 3); if (m.filter(Boolean).length === 4) return m; }
    const hi = r.map((v) => v === 1 || v > 10), suited = h.map((_, i) => hi[i] && h.some((__, j) => j !== i && hi[j] && s[j] === s[i])); if (suited.filter(Boolean).length === 2) return suited;
    if (hi.filter(Boolean).length > 2) return r.map((v) => v > 10); return hi;
  }
  Games.poker.sim = (n = 200000) => { let w = 0; for (let i = 0; i < n; i++) { const d = shuffle(), h = d.splice(0, 5), k = plan(h); for (let j = 0; j < 5; j++) if (!k[j]) h[j] = d.pop(); const q = rank(h); if (q >= 0) w += PAY[q][1]; } return w / n; };
  Games.poker.rank = rank; Games.poker.face = face;      // 札の絵は、バカラでも使う
})();
