'use strict';

/*
 * フロアの新しい台（アザラシたたき・氷上クレーン・オーロラルーレット・ペンギンポーカー・スマートボール・氷穴つり・エアホッケー・氷の洞くつ・流氷ジャンプ走）の、共通の枠。
 * 画面の部品（絵の枠・ベット・ボタン・電光表示・収支・遊び方）と、賭ける・払う・時間の管理を受け持つ。ルールと3Dは、各ファイル。
 * 時間は、すべて絵の更新（update）で進める。台を離れると止まり、戻ると続きから遊べる。
 */
const Booth = (() => {
  const mk = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const num = (n) => Math.round(n).toLocaleString('ja-JP');
  const btn = (cls, text) => { const e = mk('button', cls, text); e.type = 'button'; return e; };
  const row = (cls, label, ...kids) => { const e = mk('div', 'row ' + cls); if (label) { e.setAttribute('role', 'group'); e.setAttribute('aria-label', label); } e.append(...kids); return e; };

  // o: lead（はじめに出す、ひとことの遊び方）, w, h, bets, go, panel: 絵の下に置く部品, keys: スタートの横に置くボタン, free(): 賭けずに始められるときは真, rules: 遊び方, build(b): 3D, best: 最高記録の単位
  function open(id, o) {
    const sec = mk('section', 'game'), box = mk('div', 'canvas-box bt-box'), hud = mk('div', 'over bt-hud'), msg = mk('p', 'msg', o.lead), go = btn('primary');
    go.dataset.key = ''; if (o.swap) { o.swap.dataset.key = ''; o.swap.hidden = true; }                 // o.swap: 勝負中に、大きいボタンと入れかわるボタン
    sec.id = `game-${id}`; box.id = `${id}Box`; msg.setAttribute('aria-live', 'polite');
    const hl = mk('b', 'bt-l'), hr = mk('b', 'bt-r'); hud.append(hl, hr); hl.hidden = hr.hidden = true;
    box.append(mk('p', 'no3d', 'このブラウザでは3D表示が使えないため、この台は遊べません。'), hud);
    const st = { in: 0, won: 0, best: 0 }, out = {};
    const stats = mk('div', 'stats');
    for (const [k, t] of [['in', '投入'], ['won', '獲得'], ['net', '収支'], ['best', '最高']]) { const d = mk('div', '', t + ' '); out[k] = mk('b', '', '0'); d.append(out[k]); stats.append(d); }
    const how = mk('details', 'howto'), ul = mk('ul'); how.append(mk('summary', '', o.sum || '遊び方と成績'), stats, ul); for (const r of o.rules) ul.append(mk('li', '', r));
    // o.high: VIPルームの台から入ったときの、高い賭け金
    let high = false; const keyOf = () => `coinpark.bet.${id}${high ? '.vip' : ''}`;
    const chips = [...o.bets.map((n) => [n, false]), ...(o.high || []).map((n) => [n, true])].map(([n, hi]) => { const c = btn('chip', num(n)); c.hidden = hi; c.addEventListener('click', () => { if (busy) return; b.bet = want = n; store.set(keyOf(), n); refresh(); if (o.onBet) o.onBet(); }); return [n, c, hi]; });
    function tier(on) {
      on = !!(on && o.high); if (on === high || busy) return; high = on; sec.classList.toggle('vip', on); for (const c of chips) c[1].hidden = c[2] !== on;
      const l = on ? o.high : o.bets, v = Number(store.get(keyOf(), 0)); b.bet = want = l.includes(v) ? v : l[0]; if (o.onTier) o.onTier(); refresh();
    }
    const betRow = row('bets', 'ベット', ...chips.map((c) => c[1]));
    sec.append(mk('p', 'lead', o.lead), box, ...(o.panel || []), betRow, row('controls', '', go, ...(o.swap ? [o.swap] : []), ...(o.keys || [])), msg, how);
    $('main').append(sec);

    let want = 0, staking = false;                                      // want: 選んだ賭け金。足りないあいだは、払える額まで下げておく
    const tierOf = () => (high ? o.high : o.bets), broke = () => !busy && !o.cost && !Wallet.challenge && Wallet.get() < Math.min(...tierOf());
    function fitBet() { if (busy || staking || o.cost) return; const l = tierOf().filter((n) => n <= Wallet.get()), n = l.includes(want) ? want : l.length ? Math.max(...l.filter((v) => v <= want), l[0]) : tierOf()[0]; if (n !== b.bet) { b.bet = n; if (o.onBet) o.onBet(); } }
    let busy = false, off = false, timers = [], stage = null;
    const saved = Number(store.get(`coinpark.bet.${id}`, 0));
    const cost = () => (o.cost ? o.cost() : b.bet);
    function refresh() {
      fitBet();
      for (const [n, c] of chips) { c.classList.toggle('active', n === b.bet); c.setAttribute('aria-pressed', String(n === b.bet)); c.disabled = busy; }
      go.textContent = busy && b.label ? b.label : o.text ? o.text(b) : `${o.go}（${num(cost())}）`;
      if (o.swap) { go.hidden = busy; o.swap.hidden = !busy; }
      const free = !!o.free && o.free(), poor = !off && !free && broke(); go.classList.toggle('gift', poor); if (poor) go.textContent = 'コインをもらう';
      go.disabled = !poor && (off || (busy ? !b.live : !free && (cost() < 1 || Wallet.get() < cost())));
      for (const k of ['in', 'won', 'best']) out[k].textContent = num(st[k]);
      out.net.textContent = num(st.won - st.in);
    }
    const v = window.THREE ? new THREE.Vector3() : null;
    const b = {
      id, sec, box, go, hud, bet: o.bets.includes(saved) ? saved : o.bets[0], label: '', live: false, cost: 0,
      get busy() { return busy; },
      get on() { return !!stage && stage.ok && window.App && App.current === id; },
      // 勝負中にする。label: 勝負中の、大きいボタンの文字 / live: 勝負中も押せる
      lock(on, label = '', live = false) { busy = on; staking = false; b.label = label; b.live = live; refresh(); },
      say(text, cls = '') { msg.textContent = text; msg.className = 'msg ' + cls; },
      show(l = '', r = '') { if (hl.textContent !== l) hl.textContent = l; if (hr.textContent !== r) hr.textContent = r; hl.hidden = !l; hr.hidden = !r; },
      refresh,
      // 賭ける。足りなければ false
      stake(n = cost()) {
        staking = true;
        if (!Wallet.spend(n)) { staking = false; b.say('コインが足りません。', 'lose'); return false; }
        b.cost = n; st.in += n; SharedJP.bet(n, id, high || o.vip ? 0.03 : 0.2); Progress.addXp(2); Progress.event(id + 'Play'); refresh();
        return true;
      },
      // 払う。total: 戻る枚数の合計
      pay(total) {
        total = Math.floor(total + 1e-6);
        if (total > 0) { Wallet.add(total); st.won += total; st.best = Math.max(st.best, total); }
        const gain = total - b.cost;
        if (gain > 0) { Ranking.hit(id, gain, b.cost); Progress.event(id + 'Win'); Progress.addXp(5); if (total >= b.cost * 8) Sfx.bigWin(); else Sfx.win(); Haptics.buzz(total >= b.cost * 8 ? [40, 30, 90] : 30); } else if (total) Sfx.coin(); else Sfx.lose();
        refresh(); Drama.settle(id, b.cost, total);
        return total;
      },
      after(sec2, fn) { timers.push({ t: sec2, fn }); },
      // 3Dの場所に、文字を浮かべる
      pop(text, x, y, z, cls = '') {
        if (!stage || !stage.view) return;
        v.set(x, y, z).project(stage.view.camera);
        const p = Stage.inFrame(v, Stage.F), e = mk('span', 'bt-pop ' + cls, text);
        e.style.left = `${p.x * 100}%`; e.style.top = `${p.y * 100}%`; hud.append(e); setTimeout(() => e.remove(), 900);
      },
      // 押した所にいちばん近い点の番号。far: 枠の高さに対する、離れてよい割合。なければ −1
      near(e, pts, far = 0.14) {
        if (!stage || !stage.view) return -1;
        const F = Stage.F, r = box.querySelector('.stage3d').getBoundingClientRect(), max = far * (F ? F.h : r.height); let best = -1, bd = max;
        pts.forEach((p, i) => { if (!p) return; v.set(...p).project(stage.view.camera); const d = Math.hypot((v.x * 0.5 + 0.5) * r.width + r.left - e.clientX, (0.5 - v.y * 0.5) * r.height + r.top - e.clientY); if (d < bd) { bd = d; best = i; } });
        return best;
      },
      hit: (e, objs) => (stage ? stage.hit(e, objs) : null),
      // 台を開いている間だけ効く、キー
      key(code, down, up) {
        const ok = (e) => e.code === code && b.on && !(e.target instanceof Element && e.target.closest('input, select, textarea, summary, .modal'));
        window.addEventListener('keydown', (e) => { if (!ok(e)) return; e.preventDefault(); if (!e.repeat) down(e); });
        window.addEventListener('keyup', (e) => { if (e.code === code && b.on) { e.preventDefault(); if (up) up(e); } });
      },
      // 押している間だけ動くボタン
      hold(el, down, up) {
        el.addEventListener('pointerdown', (e) => { if (el.disabled) return; try { el.setPointerCapture(e.pointerId); } catch { /* 合成した操作 */ } down(); });
        for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => up());
        el.addEventListener('contextmenu', (e) => e.preventDefault());
      },
    };
    window.addEventListener('blur', () => { if (o.release) o.release(); });
    const start = () => { if (broke() && !(o.free && o.free())) $('#addCoins').click(); else o.start(); };
    want = b.bet;
    go.addEventListener('click', () => { if (!off) start(); });
    if (o.space !== false) b.key('Space', () => { if (!go.disabled) start(); });
    Wallet.onChange(refresh);
    refresh();
    stage = Stage.define({
      host: '#' + box.id, w: o.w, h: o.h,
      build() {
        const s = o.build(b), up = s.update;
        s.update = (dt, t) => {
          if (timers.length) { const list = timers; timers = []; for (const q of list) { q.t -= dt; if (q.t > 0) timers.push(q); else q.fn(); } }
          up(dt, t);
        };
        return s;
      },
    });
    registerGame(id, { show() { off = !stage.show(); tier(api.high === id); refresh(); }, hide() { if (o.release) o.release(); stage.hide(); }, ...(o.vip ? { vip: true } : {}), ...(o.api || {}) });
    return b;
  }

  /* ───── 3Dの、よく使う形 ───── */
  // 店の中の台。cam: [x, y, z], at: [x, y, z]
  function hall(o) {
    const scene = new THREE.Scene(); scene.background = Stage.lin(o.bg || 0x1a0d08); scene.environment = Stage.env(o.env || 'hall');
    const camera = new THREE.PerspectiveCamera(o.fov, o.w / o.h, 0.5, 220); camera.position.set(...o.cam); camera.lookAt(...o.at);
    scene.add(new THREE.HemisphereLight(Stage.lin(0xfff0da), Stage.lin(0x3a2010), o.hemi || 0.45));
    Stage.sun(scene, { pos: o.sun || [-6, 18, 10], at: o.at, r: o.r, far: 60, k: o.k || 1.4, nb: 0.02 });
    if (o.room) Stage.room(scene, ...o.room);
    return { scene, camera };
  }
  // 電球つきの看板。{ mode, tick } を返す
  function marquee(parent, id, w, x, y, z, rx = 0) {
    const g = new THREE.Group(), h = w * 0.289, b = Stage.bin(); g.position.set(x, y, z); g.rotation.x = rx; parent.add(g);
    b.add(Stage.slab(w + w * 0.09, h + w * 0.09, w * 0.05, w * 0.03, w * 0.01), 0x2b1a10, 0, 0, -w * 0.03).mesh(Stage.mat.plastic(), g);
    const tex = Stage.paint(720, 208, (c) => { c.scale(2, 2); Decor.signs[id](c, 360, 104); });
    Stage.plane(w, h, Stage.mat.lit(tex, 0.55), g, 0, 0, w * 0.002).receiveShadow = false;
    return Stage.bulbs(g, Stage.frameSpots(w * 1.055, h + w * 0.055, w * 0.008, w * 0.062), w * 0.0105);
  }
  // 夜の雪原と、オーロラ。z: 絵の位置 / w: 幅（高さは 0.4 倍）
  let skyTex = null;
  function sky(scene, z, y, w) {
    if (!skyTex) skyTex = Stage.paint(1536, 614, (x, W, H) => {
      const rnd = Stage.seeded(77), g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1a38'); g.addColorStop(0.6, '#1c4a66'); g.addColorStop(1, '#5b93a3'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,250,235,${0.2 + rnd() * 0.7})`; x.beginPath(); x.arc(rnd() * W, rnd() * H * 0.62, 0.6 + rnd() * 1.6, 0, Stage.TAU); x.fill(); }
      ['#2f7f86', '#4fa58c', '#9fd0a4', '#7a5a92'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = 34 - i * 5; x.globalAlpha = 0.34; x.beginPath(); for (let p = -40; p < W + 60; p += 30) x.lineTo(p, 100 + i * 46 + Math.sin(p * 0.0042 + i * 0.9) * 52 + Math.sin(p * 0.011 + i) * 14); x.stroke(); }); x.globalAlpha = 1;
      for (const [c, base, amp] of [['#4f7f96', 0.8, 150], ['#7fabb9', 0.88, 110], ['#c4dbe0', 0.97, 70]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, H); for (let p = 0; p <= W + 90; p += 90) x.lineTo(p, H * base - rnd() * amp); x.lineTo(W + 90, H); x.fill(); }
    });
    const p = Stage.plane(w, w * 0.4, new THREE.MeshBasicMaterial({ map: skyTex, fog: false }), scene, 0, y + w * 0.2, z); p.receiveShadow = false;
    return p;
  }
  const vinyl = (o = {}) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.55, ...o });
  const ice = (o = {}) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, clearcoat: 1, envMapIntensity: 1, emissive: Stage.lin(0x1f5f78), emissiveIntensity: 0.22, ...o });

  // high: VIPルームの台から入った台の id。フロアに戻ると、空にする（hall.js） / vip: VIPルームに入れる持ち金
  const api = { open, mk, btn, row, num, hall, marquee, sky, vinyl, ice, high: '', vip: { need: 10000, ok: () => Wallet.get() >= 10000 || Hall3D.area.id === 'vip' } };
  return api;
})();
