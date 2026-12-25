'use strict';

/*
 * じゃんけん（縁日）。手を1つ押すだけ。勝つと、まわりの札が回って、止まった倍率をもらう。
 * 相手の手は、毎回でたらめ（3つとも同じ確率）。あいこは、何度でもやりなおす。勝つ確率は2分の1。
 */
const Janken = (() => {
  const RING = [1, 2, 1, 4, 1, 2, 1, 7, 1, 2, 4, 20], ODDS = [[1, 0.5], [2, 0.36], [4, 0.11], [7, 0.024], [20, 0.006]];
  const roll = (u = Math.random()) => { for (const [m, p] of ODDS) { if (u < p) return m; u -= p; } return 1; };
  // 0 グー 1 チョキ 2 パー。1: 勝ち / 0: あいこ / -1: 負け
  const judge = (me, you) => (me === you ? 0 : (me + 1) % 3 === you ? 1 : -1);
  const rtp = ODDS.reduce((s, [m, p]) => s + m * p, 0) / 2;
  return { RING, ODDS, roll, judge, rtp };
})();

(() => {
  const { num } = Booth, N = ['グー', 'チョキ', 'パー'], S = { ph: 'idle', me: 0, you: 0, at: 0, left: 0, wait: 0, mult: 0, draws: 0 }; let V = null;
  const pads = Matsuri.pads([['グー', 'red'], ['チョキ', 'green'], ['パー', 'blue']], press);
  const b = Booth.open('janken', {
    lead: 'ペンギンに勝つと、ルーレット。', w: 400, h: 310, bets: [10, 50, 100, 500], go: '勝負', start() { press(S.me); }, space: false, keys: [pads], build,
    rules: ['グー・チョキ・パーのどれかを押すと、すぐ勝負です（←↓→キーでも）。', 'あいこは、決まるまで何度でも。コインは減りません。', `勝つと札が回ります。出やすさは ${Janken.ODDS.map(([m, p]) => `×${m}が${+(p * 100).toFixed(1)}%`).join('、')}。`, `相手の手は毎回でたらめです。長く遊ぶと、入れた分の約${Math.round(Janken.rtp * 100)}%が戻る台です。`],
  });
  const open = (on) => { b.go.hidden = !(S.ph === 'idle' && b.go.classList.contains('gift')); pads.hidden = !b.go.hidden; for (const e of pads.el) e.disabled = !on || (S.ph === 'idle' && Wallet.get() < b.bet); };
  Wallet.onChange(() => { if (S.ph === 'idle') open(true); });
  function press(i) {
    if (S.ph === 'idle') { if (b.busy || !b.stake()) return; b.lock(true); S.draws = 0; } else if (S.ph !== 'draw') return;
    S.me = i; S.you = Math.floor(Math.random() * 3); const again = S.ph === 'draw', W = again ? ['あい', 'こで', 'しょ'] : ['じゃん', 'けん', 'ぽん']; S.ph = 'call'; open(false); Haptics.buzz(14); V.hide();
    Thrill.on(S.draws > 1 ? 2 : 1); W.forEach((w, k) => b.after(0.02 + k * 0.42 + (k === 2 ? 0.16 : 0), () => { V.say(w, k); if (k < 2) Sfx.don(0.55 + k * 0.15); else show(); }));
  }
  function show() {
    Thrill.off(); Sfx.don(1); Sfx.ka(0.7, 0.05); Haptics.buzz(26); V.show(S.me, S.you); const r = Janken.judge(S.me, S.you);
    b.after(0.75, () => {
      if (!r) { S.ph = 'draw'; S.draws++; b.say('あいこ！　もういちど'); Sfx.lamp(0.7); open(true); return; }
      if (r < 0) { b.say(`${N[S.you]}で、負けちゃった`, 'lose'); V.mood('win'); b.pay(0); back(1.5); return; }
      b.say('勝ち！　ルーレット', 'win'); V.mood('lose'); Sfx.win(); b.after(0.7, spin);
    });
  }
  function spin() { S.mult = Janken.roll(); const c = Janken.RING.map((m, i) => (m === S.mult ? i : -1)).filter((i) => i >= 0), to = c[Math.floor(Math.random() * c.length)]; S.left = 24 + ((to - S.at + 12) % 12); S.wait = 0.05; S.ph = 'spin'; }
  function step(dt) {
    if (S.ph !== 'spin') return; S.wait -= dt; if (S.wait > 0) return;
    S.at = (S.at + 1) % 12; S.left--; V.light(S.at); Sfx.wood(0.28, 1.3 + (S.at % 3) * 0.12); if (S.left === 5) Thrill.on(2);
    if (S.left > 0) { S.wait = S.left > 14 ? 0.055 : 0.055 + Math.pow(15 - S.left, 1.75) * 0.0046; return; }
    S.ph = 'stop'; b.after(0.6, () => { Thrill.off(); V.stop(S.at); Sfx.reelStop(); const got = b.pay(b.cost * S.mult); b.pop(`×${S.mult}`, 0, 3.4, 1.4, 'big'); b.say(`×${S.mult}　${num(got)}枚`, S.mult > 1 ? 'win' : ''); if (S.mult >= 7) Sfx.crowd(); V.coins(6 + S.mult * 5); back(1.7); });
  }
  const back = (t) => b.after(t, () => { S.ph = 'idle'; b.lock(false); V.rest(); open(true); });
  ['ArrowLeft', 'ArrowDown', 'ArrowRight'].forEach((k, i) => b.key(k, () => press(i))); ['KeyG', 'KeyC', 'KeyP'].forEach((k, i) => b.key(k, () => press(i))); b.key('Space', () => press(S.me));

  function build() {
    const { box, cyl, lin } = Stage, { mat, wash, tooth, kanban, seeded } = Craft, { scene, camera } = Matsuri.scene({ cam: [0, 3.9, 14.6], at: [0, 2.75, 0] });
    Matsuri.back(scene, 34, 17, 6.4, -9, (x, w, h, q) => { Matsuri.dusk(x, w, h, q, 0.75); Matsuri.town(x, w, h, q, 0.72); wash(x, 0, h * 0.74, w, h * 0.26, ['#7d6456', '#876d5d', '#735b4e'], q, 40); }); Matsuri.string(scene, [-9, 7.4, -3], [9, 7.2, -3], 13, 0.36, 0.9);
    const W = Stage.bin(); W.add(box(9.4, 0.26, 2.6), 0xa67c50, 0, 1.0, 1.1); W.add(box(9.2, 2.6, 0.2), 0x8a5f3a, 0, -0.35, 2.3); for (const x of [-4.4, 4.4]) W.add(box(0.26, 8.4, 0.26), 0x6b4a30, x, 3.4, 0.2); W.mesh(mat('wood'), scene);
    const sash = Stage.plane(9.3, 1.1, new THREE.MeshStandardMaterial({ map: Matsuri.board('じゃんけん', 1400, 166, ['#c9752a', '#d27f33', '#ba6a22'], '#fbf1d8', 130), roughness: 1, envMapIntensity: 0.3 }), scene, 0, 0.32, 2.42); sash.receiveShadow = true;
    // まるい看板と、12枚の札
    const R = 2.62, CY = 3.72, disc = new THREE.Mesh(new THREE.CircleGeometry(3.12, 64), new THREE.MeshStandardMaterial({ map: Stage.paint(1024, 1024, (x, w) => { const q = seeded(12); wash(x, 0, 0, w, w, ['#8f2415', '#9a2b1a', '#84200f'], q, 60); x.save(); x.translate(w / 2, w / 2); for (let i = 0; i < 24; i += 2) { x.fillStyle = '#b8431f'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 510, (i / 24) * 6.2832, ((i + 1) / 24) * 6.2832); x.fill(); } x.strokeStyle = '#e6b04a'; x.lineWidth = 16; x.beginPath(); x.arc(0, 0, 500, 0, 7); x.stroke(); x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 345, 0, 7); x.stroke(); x.restore(); tooth(x, w, w, q); }), roughness: 1, envMapIntensity: 0.3 })); disc.position.set(0, CY, -0.9); disc.receiveShadow = true; scene.add(disc);
    const tags = Janken.RING.map((m, i) => { const a = Math.PI / 2 - (i / 12) * Math.PI * 2, hot = m >= 7, bg = hot ? '#e6b04a' : m > 1 ? '#efe3c6' : '#d8c7a4', t = Stage.paint(160, 160, (x) => { const q = seeded(i + 1); x.fillStyle = bg; x.beginPath(); x.arc(80, 80, 76, 0, 7); x.fill(); kanban(x, `×${m}`.replace('×', ''), 80, 84, m > 9 ? 92 : 112, m > 1 ? '#a3301e' : '#5a3d29', bg, q); tooth(x, 160, 160, q); }), q = new THREE.Mesh(new THREE.CircleGeometry(m > 9 ? 0.5 : 0.41, 32), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: lin(0xffffff), emissiveIntensity: 0.05, roughness: 1, envMapIntensity: 0.3 })); q.position.set(Math.cos(a) * R, CY + Math.sin(a) * R, -0.78); scene.add(q); return q; });
    const G = Matsuri.pen(scene, { body: 0x3a3f4e, band: true, color: 0xc4391f }, 1.28, 0, 0.72, 0.0, 0), plate = (s, x, y, z) => { const g = new THREE.Group(), H = [0, 1, 2].map((i) => { const m = Stage.plane(s, s, new THREE.MeshStandardMaterial({ map: Matsuri.hand(i), transparent: true, alphaTest: 0.4, roughness: 1, envMapIntensity: 0.35 }), g); m.castShadow = true; m.visible = false; return m; }); Stage.bin().add(cyl(s * 0.03, s * 0.8, 8), 0xb98f56, 0, -s * 0.72, -0.03).mesh(mat('wood', { axis: 'y' }), g); g.position.set(x, y, z); g.visible = false; scene.add(g); return { g, H, x, y, k: 0 }; };
    const you = plate(1.75, 1.75, 3.5, 1.5), me = plate(1.75, -2.0, 2.0, 2.7), M = Stage.bin(), q0 = seeded(4); for (const [x, n] of [[-3.7, 8], [-3.15, 4], [3.8, 10]]) for (let i = 0; i < n; i++) M.add(Stage.medalGeo(0.24, 0.06, 18), 0xd9ad58, x + q0() * 0.05, 1.17 + i * 0.062, 1.2); M.mesh(Stage.mat.metal(), scene);
    const coins = Stage.medalShower(scene, 0.22, 90, 1.2, 24), say = Booth.mk('div', 'mt-say'); say.hidden = true; b.hud.append(say); let look = 'idle', lit = -1, blink = 0, on = false;
    V = {
      say(s, k) { say.textContent = s; say.hidden = false; say.classList.remove('go'); void say.offsetWidth; say.classList.add('go'); if (k < 2) look = 'throw'; }, hide() { on = false; look = 'idle'; }, mood(m) { look = m; },
      show(a, c) { on = true; look = 'idle'; me.H.forEach((m, i) => { m.visible = i === a; }); you.H.forEach((m, i) => { m.visible = i === c; }); me.k = you.k = 0; b.after(0.7, () => { say.hidden = true; }); },
      light(i) { lit = i; }, stop() { blink = 1.6; }, rest() { on = false; look = 'idle'; lit = -1; say.hidden = true; }, coins(n) { coins.emit(Math.min(80, n), [0, 6.6, 1.5], { spread: [5, 0.3, 0.5], up: 4, out: 2, life: 2 }); },
    };
    return {
      scene, camera, exposure: 1.02,
      update(dt, t) {
        step(dt); G.pose(look, t, dt); if (look === 'throw') { const k = Math.abs(Math.sin(t * 7.4)); G.R.rotation.x = -1.2 - k * 1.3; G.R.rotation.z = 0.4; } if (on) { G.R.rotation.x += (-2.2 - G.R.rotation.x) * Math.min(1, dt * 14); G.R.rotation.z = 0.5; }
        for (const p of [me, you]) { p.k += ((on ? 1 : 0) - p.k) * Math.min(1, dt * 16); p.g.visible = p.k > 0.03; const e = Stage.ease.back(Stage.clamp01(p.k)); p.g.position.y = p.y - (1 - e) * 1.6; p.g.scale.setScalar(Math.max(0.01, e)); p.g.rotation.z = Math.sin(t * 2.2 + p.x) * 0.04 + (p === me ? 0.1 : -0.08); }
        blink = Math.max(0, blink - dt); tags.forEach((m, i) => { const h = i === lit && (!blink || Math.floor(blink * 9) % 2 === 0); m.material.emissiveIntensity = h ? 0.95 : 0.05; m.scale.setScalar(i === lit ? 1.18 : 1); }); coins.tick(dt);
      },
    };
  }
  open(true); Object.assign(Games.janken, { S, press });
})();
