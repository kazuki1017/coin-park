'use strict';

/*
 * ペンギンGPの、画面と勝負の進行。8台で2周。順位で配当が決まり、時間が記録に残る。
 * 並ぶ → 3・2・1 → 走る → ゴール（ゆっくり） → 写真判定 → 順位と配当。
 */
(() => {
  const PAY = [3, 1.6, 1.1, 0.6, 0.3, 0, 0, 0], HOUSE = [7150, 7480, 7820, 8260, 8900], N = ['てんちょう', 'しろくま', 'アザラシ', 'かかりのペン', 'みならい'];
  const port = matchMedia('(max-aspect-ratio: 1/1)'), time = (cs) => `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
  Ranking.house('gp', '', HOUSE.map((v, i) => ({ n: N[i], v })), { low: true, text: time });
  const S = { R: null, ph: 'idle', pt: 0, view: Number(store.get('coinpark.gpview', 0)) === 1 ? 1 : 0, lamp: 0, rpm: 1, seen: 0, hold: 0, tunnel: 0, turn: 0, peek: 0, tall: () => port.matches, tick }; let V = null, gear = 1, beat = 0, heart = false;
  // 選んだ車。とっておく
  const saved = store.get('coinpark.gpcar', null) || {}, has = (l, v) => l.some((q) => (q.id || q[1]) === v || q[0] === v); S.mine = { kind: has(GP.KINDS, saved.kind) ? saved.kind : 'kamome', color: has(Race3D.PAINTS, saved.color) ? saved.color : '#c3271b', style: has(Race3D.PATTERNS, saved.style) ? saved.style : 'twin' };
  const mk = Booth.mk, pads = mk('div', 'gp-pads'), P = {}; for (const [k, t] of [['l', ''], ['r', ''], ['b', 'ブレーキ'], ['go', 'ブースト']]) { P[k] = Booth.btn('primary bt-hold gp-' + k, t); pads.append(P[k]); } P.l.setAttribute('aria-label', '左へ'); P.r.setAttribute('aria-label', '右へ');
  const seg = ['うしろから', '運転席'].map((t, i) => { const e = Booth.btn('seg', t); e.addEventListener('click', () => look(i, true)); return e; }), views = Booth.row('views gp-views', '視点', ...seg);
  function look(i, peek) { S.view = i; S.peek = peek && S.ph === 'idle' ? 2.2 : 0; store.set('coinpark.gpview', i); seg.forEach((e, k) => { e.classList.toggle('active', k === i); e.setAttribute('aria-pressed', String(k === i)); }); }
  const b = Booth.open('gp', {
    lead: '車を選んで、8台で2周。3位までに入れば、もうけ。', w: 400, h: 310, bets: [10, 50, 100, 500], go: 'レース', swap: pads, panel: [views], space: false, start, release: loose, build,
    rules: ['車は10種類。最高速・加速・曲がり・ブースト・じょうぶさと、1つずつの「才能」がちがいます。', '選ぶときのキーは、左右の矢印で車種、上下の矢印で色、C で柄。', 'アクセルは自動。左右で曲がり、きつい曲がり角はブレーキで速さを落とします。', 'キーは、左右の矢印（A・D）で曲がる、下の矢印（S）でブレーキ、スペースでブースト、V で視点。', 'スマホは、絵の左右を押しても曲がります。', 'ブーストは、ゲージの1目もりで1回。前の車のすぐうしろを走るか、曲がり角ですべると、早くたまります。', '道の外の砂に出ると、速さが落ちます。', `配当は、${PAY.map((m, i) => (m ? `${i + 1}位 ×${m}` : '')).filter(Boolean).join('、')}。`, '記録は、2周の時間です。この端末に残ります。最初から載っている5つは、店の常連の記録です。'],
  });
  look(S.view); b.box.classList.add('play');
  /* ───── 絵の上の表示 ───── */
  const hud = mk('div', 'gp-hud'), pos = mk('div', 'gp-pos'), posN = mk('b', '', '8'), lap = mk('div', 'gp-lap'), map = mk('canvas', 'gp-map'), met = mk('canvas', 'gp-met'), bar = mk('div', 'gp-bar'), big = mk('div', 'gp-big'); pos.append(posN, mk('span', '', '位')); for (let i = 0; i < 3; i++) bar.append(mk('i')); hud.append(pos, lap, map, met, bar); b.hud.append(hud, big); map.width = map.height = 220; met.width = 300; met.height = 220; hud.hidden = big.hidden = true; const bd = Arcade.board(b, 'gp');
  const say = (t, cls = '') => { big.textContent = t; big.className = 'gp-big ' + cls; big.hidden = !t; if (t) { void big.offsetWidth; big.classList.add('on'); } };
  let mapBg = null; function drawMap() {
    const x = map.getContext('2d'), T = GP.T, k = 0.25, X = (v) => (v + 358) * k + 15, Y = (v) => (v + 58) * k + 58; if (!mapBg) { mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = 220; const c = mapBg.getContext('2d'); c.lineJoin = 'round'; for (const [w, s] of [[15, '#1c1410'], [8, '#f4e6c4']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); for (let i = 0; i < GP.N; i += 6) c.lineTo(X(T.X[i]), Y(T.Z[i])); c.closePath(); c.stroke(); } c.fillStyle = '#c3271b'; c.fillRect(X(0) - 2, Y(0) - 9, 5, 18); }
    x.clearRect(0, 0, 220, 220); x.drawImage(mapBg, 0, 0); for (const c of S.R.cars) { const o = GP.pos(c.p, 0, 0); x.fillStyle = '#1c1410'; x.beginPath(); x.arc(X(o.x), Y(o.z), c.me ? 11 : 7.5, 0, 7); x.fill(); x.fillStyle = c.me ? '#ff4a2a' : Race3D.CARS[c.id].color; x.beginPath(); x.arc(X(o.x), Y(o.z), c.me ? 8 : 5, 0, 7); x.fill(); }
  }
  function drawMeter() {
    const x = met.getContext('2d'), kmh = Math.round(S.R.me.v * 3.6), a0 = Math.PI * 0.8, a1 = Math.PI * 1.9, k = Math.min(1, S.rpm / 9); x.clearRect(0, 0, 300, 220); x.lineCap = 'butt'; for (let i = 0; i < 34; i++) { const u = i / 33, a = a0 + (a1 - a0) * u; x.strokeStyle = '#1c1410'; x.lineWidth = 34; x.beginPath(); x.arc(158, 136, 108, a - 0.006, a + 0.085); x.stroke(); x.lineWidth = 25; x.strokeStyle = u <= k ? (u > 0.8 ? '#ff4a2a' : u > 0.62 ? '#ffb03a' : '#f4e6c4') : 'rgba(244,230,196,.2)'; x.beginPath(); x.arc(158, 136, 108, a, a + 0.066); x.stroke(); }
    x.textAlign = 'right'; x.lineJoin = 'round'; x.font = `900 96px ${Type.sign}`; x.lineWidth = 16; x.strokeStyle = '#1c1410'; x.strokeText(kmh, 236, 158); x.fillStyle = '#fff6dc'; x.fillText(kmh, 236, 158); x.font = `900 30px ${Type.sign}`; x.lineWidth = 9; x.strokeText('km/h', 236, 196); x.fillStyle = '#ffb03a'; x.fillText('km/h', 236, 196); x.textAlign = 'center'; x.font = `900 44px ${Type.sign}`; x.strokeText(gear, 274, 158); x.fillText(gear, 274, 158);
  }
  /* ───── 車えらび ───── */
  const gar = mk('div', 'gp-gar'), nm = mk('div', 'gp-nm'), gift = mk('div', 'gp-gift'), bars = mk('div', 'gp-bars'), dots = mk('div', 'gp-dots'), arrow = (t, l, d) => { const e = Booth.btn('gp-arw ' + (d < 0 ? 'l' : 'r'), t); e.setAttribute('aria-label', l); e.addEventListener('click', () => pick(d)); return e; }, info = mk('div', 'gp-info'), pat = Booth.btn('gp-pat', ''), meter = ['最高速', '加速', '曲がり', 'ブースト', 'じょうぶさ'].map((t) => { const r = mk('div'), g = mk('span'); r.append(mk('b', '', t), g); for (let i = 0; i < 5; i++) g.append(mk('i')); bars.append(r); return g; });
  const paints = Race3D.PAINTS.map(([n, c]) => { const e = Booth.btn('gp-dot', ''); e.style.setProperty('--c', c); e.setAttribute('aria-label', n); e.title = n; e.addEventListener('click', () => wear({ color: c })); dots.append(e); return e; }); pat.addEventListener('click', () => deco()); info.append(nm, gift, bars); const low = mk('div', 'gp-low'); low.append(info, dots, pat); gar.append(arrow('', '前の車', -1), arrow('', '次の車', 1), low); b.hud.append(gar);
  function wear(o, quiet) { Object.assign(S.mine, o); store.set('coinpark.gpcar', S.mine); S.peek = 0; const k = GP.kind(S.mine.kind); if (S.R) S.R.me.d = k; nm.replaceChildren(mk('b', '', k.name), mk('span', '', `${GP.KINDS.indexOf(k) + 1}/${GP.KINDS.length}`)); gift.replaceChildren(mk('b', '', k.gift), mk('span', '', k.about)); meter.forEach((g, i) => [...g.children].forEach((e, n) => e.classList.toggle('on', n < k.bars[i]))); paints.forEach((e, i) => { const on = Race3D.PAINTS[i][1] === S.mine.color; e.classList.toggle('on', on); e.setAttribute('aria-pressed', String(on)); }); pat.textContent = '柄：' + Race3D.PATTERNS.find((p) => p[0] === S.mine.style)[1]; if (V) V.wear(S.mine); if (!quiet) Sfx.tick(); }
  const pick = (d) => { const l = GP.KINDS, i = l.findIndex((k) => k.id === S.mine.kind); wear({ kind: l[(i + d + l.length) % l.length].id }); Sfx.shift(); }, tint = (d) => { const l = Race3D.PAINTS, i = l.findIndex((p) => p[1] === S.mine.color); wear({ color: l[(i + d + l.length) % l.length][1] }); }, deco = () => { const l = Race3D.PATTERNS, i = l.findIndex((p) => p[0] === S.mine.style); wear({ style: l[(i + 1) % l.length][0] }); };
  // スマホの縦画面：車の説明の上に、どれだけ空きがあるか（上端・下端・幅）。カメラは、ここに車を収める
  let gap = null, gapT = 0; S.room = () => gap; const measure = () => { if (!port.matches || gar.hidden || !Stage.F) { gap = null; return; } const r = low.getBoundingClientRect(), t = b.box.getBoundingClientRect().top; if (r.height < 20) return; gap = [58, r.top - t - 4, Stage.F.vw]; gar.style.setProperty('--gy', `${(gap[0] + gap[1]) / 2 - 58}px`); };
  b.box.addEventListener('pointermove', (e) => { if (S.ph === 'idle' && e.buttons && !e.target.closest('button')) S.turn -= e.movementX * 0.012; });
  /* ───── 操作 ───── */
  const live = () => S.ph === 'race' && S.hold <= 0, held = { l: new Set(), r: new Set(), b: new Set() }, sync = () => { if (S.R) for (const k of ['l', 'r', 'b']) S.R.in[k] = held[k].size > 0; };
  function loose() { for (const k of ['l', 'r', 'b']) held[k].clear(); sync(); } function press(k, id) { held[k].add(id); sync(); } function free(k, id) { held[k].delete(id); sync(); }
  const boost = () => { if (live()) S.R.in.go = true; };
  for (const k of ['l', 'r', 'b']) { b.hold(P[k], () => press(k, 'pad'), () => free(k, 'pad')); } P.go.addEventListener('pointerdown', (e) => { e.preventDefault(); boost(); }); P.go.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) boost(); }); P.go.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const [c, k] of [['ArrowLeft', 'l'], ['KeyA', 'l'], ['ArrowRight', 'r'], ['KeyD', 'r'], ['ArrowDown', 'b'], ['KeyS', 'b']]) b.key(c, () => { if (S.ph === 'idle') { if (c === 'ArrowLeft') pick(-1); if (c === 'ArrowRight') pick(1); if (c === 'ArrowDown') tint(1); } else press(k, c); }, () => free(k, c)); b.key('Space', () => { if (S.ph === 'idle') { if (!b.go.disabled) b.go.click(); } else boost(); }); b.key('KeyV', () => look(1 - S.view, true)); b.key('ArrowUp', () => S.ph === 'idle' && tint(-1)); b.key('KeyC', () => S.ph === 'idle' && deco());
  b.box.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || S.ph !== 'race') return; const F = Stage.F, w = F ? F.vw : b.box.clientWidth, k = e.clientX < w / 2 ? 'l' : 'r'; press(k, e.pointerId); const up = (q) => { if (q.pointerId !== e.pointerId) return; free(k, e.pointerId); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); });

  /* ───── 進行 ───── */
  const to = (ph) => { S.ph = ph; S.pt = 0; };
  function reset() { S.R = GP.fresh(Math.random, S.mine.kind); gar.hidden = false; S.lamp = 0; to('idle'); hud.hidden = true; bd.hidden = false; say(''); if (V) V.gate.lamp(0); }
  function start() { if (b.busy || !b.stake()) return; loose(); S.R = GP.fresh(Math.random, S.mine.kind); gar.hidden = true; S.peek = 0; b.lock(true, '', true); for (const e of $$('button', pads)) e.disabled = false; bd.hidden = true; hud.hidden = false; to('grid'); gear = 1; b.say('スタート位置へ'); Sfx.lever(); V.gate.lamp(0); say(''); }
  function rev(dt) { const v = S.R.me.v * 3.6, G = [0, 62, 104, 150, 200, 256, 400]; let g = 1; while (g < 6 && v > G[g] + (g < gear ? -9 : 0)) g++; if (g !== gear) { if (g > gear && S.ph === 'race') Sfx.shift(); gear = g; } const lo = G[g - 1] * 0.62, k = GP.clamp((v - lo) / (Math.min(G[g], 330) - lo), 0, 1.06); const w = S.ph === 'race' ? 2.6 + k * 5.7 : S.ph === 'count' || S.ph === 'grid' ? 2.2 + Math.max(0, Math.sin(S.pt * 5)) * 3.2 : 1.1; S.rpm += (w - S.rpm) * Math.min(1, dt * 11); }
  function tick(dt0) {
    const now = performance.now(), R = S.R, me = R.me; if (S.seen && now - S.seen > 900 && S.ph === 'race') { S.hold = 1.6; loose(); b.say('再開します'); say('よーい'); } S.seen = now; S.pt += dt0; if (S.ph === 'idle') { gapT -= dt0; if (gapT <= 0) { gapT = 0.25; measure(); } S.turn += dt0 * 0.22; S.peek = Math.max(0, S.peek - dt0); } let dt = 0;
    if (S.ph === 'grid' && S.pt > 2.6) { to('count'); }
    else if (S.ph === 'count') { const k = Math.min(3, Math.floor(S.pt / 0.85) + (S.pt > 0.35 ? 1 : 0)), n = S.pt < 0.35 ? 0 : Math.min(3, Math.floor((S.pt - 0.35) / 0.85) + 1); void k; if (n !== S.lamp) { S.lamp = n; V.gate.lamp(n); say(String(4 - n)); Sfx.beep(0); Haptics.buzz(14); } if (S.pt > 2.9) { V.gate.lamp(3, true); say('GO！', 'go'); Sfx.beep(1); b.say('アクセルは自動。左右で曲がる'); Haptics.buzz([30, 20, 60]); V.kick(); to('race'); b.after(0.8, () => say('')); } }
    else if (S.ph === 'race') { if (S.hold > 0) { S.hold -= dt0; if (S.hold <= 0) say(''); } else { dt = dt0; for (let i = 0; i < 2; i++) GP.step(R, dt / 2); events(R); } if (S.ph === 'race') { const left = GP.T.len * GP.LAPS - me.p; if (left < 260 && !heart) { heart = true; Thrill.on(1); b.say('ゴールまで、あと少し！'); } drawHud(R); } }
    else if (S.ph === 'goal') { dt = dt0 * (S.pt < 1.5 ? 0.22 : 0); GP.step(R, dt); R.ev.length = 0; if (S.pt > 1.5 && !S.flash) { S.flash = true; b.box.classList.add('gp-photo'); Sfx.shutter(); b.say('写真判定……'); say('写真判定', 'photo'); Thrill.on(2); } if (S.pt > 3.5) judge(); }
    else if (S.ph === 'show') { dt = dt0; GP.step(R, dt); R.ev.length = 0; if (S.pt > 5) { b.lock(false); reset(); } }
    rev(dt0); const on = S.ph === 'race' || S.ph === 'count' || S.ph === 'grid' || S.ph === 'show'; let whoosh = 0; if (S.ph === 'race') for (const c of R.cars) if (!c.me && Math.abs(c.p - me.p) < 7) whoosh = Math.max(whoosh, 1 - Math.abs(c.p - me.p) / 7);
    Sfx.motor(on && b.on ? { rpm: S.rpm, load: me.brake ? 0.25 : 1, wind: Math.min(1, me.v / 80), skid: S.ph === 'race' ? Math.max(me.drift * 0.9, me.brake && me.v > 25 ? 0.45 : 0) : 0, rough: me.off && me.v > 6 ? 1 : 0, tunnel: S.tunnel, boost: R.boost > 0 ? 1 : 0, near: whoosh, vol: S.ph === 'show' ? 0.4 : 1 } : null);
    return dt;
  }
  function events(R) {
    for (const e of R.ev.splice(0)) {
      if (e[0] === 'boost') { V.kick(); Sfx.boost(); Haptics.buzz([20, 10, 40]); if (S.view === 0) b.pop('ブースト', ...head(), 'big'); }
      else if (e[0] === 'wall') { V.hit(Math.min(1.2, e[2] * 0.12)); V.sparks(e[1], 16); Sfx.thud(Math.min(1, 0.4 + e[2] * 0.06), 0.7); Sfx.clunk(0.9); Haptics.buzz([40, 20, 40]); b.say('ガードレールに当たった', 'lose'); }
      else if (e[0] === 'rub') { V.hit(0.25); V.sparks(e[1], 8); Sfx.clunk(0.6); Haptics.buzz(20); } else if (e[0] === 'bump') { V.hit(0.5); V.sparks(0, 8); Sfx.thud(0.6, 1.1); Haptics.buzz(30); }
      else if (e[0] === 'place') { posN.classList.remove('up', 'down'); void posN.offsetWidth; posN.classList.add(e[1] < e[2] ? 'up' : 'down'); if (R.t > 2.5) { if (e[1] < e[2]) { Sfx.combo(9 - e[1]); b.say(`${e[1]}位に上がった`, 'win'); } else b.say(`抜かれた。いま${e[1]}位`, 'lose'); } }
      else if (e[0] === 'last') { say('さいごの1周', 'last'); Sfx.kane(1); Sfx.crowd(); b.say('さいごの1周'); b.after(1.8, () => { if (S.ph === 'race') say(''); }); }
      else if (e[0] === 'goal') { S.place = R.place; S.cs = Math.round(R.done * 100); heart = false; hud.hidden = true; loose(); for (const q of $$('button', pads)) q.disabled = true; S.flash = false; to('goal'); b.say('ゴール！'); say(''); Sfx.crowd(); }
    }
  }
  const hp = new THREE.Vector3(), head = () => { const o = GP.pos(S.R.me.p + 6, S.R.me.x, 2.6); hp.set(o.x, o.y, o.z); return [hp.x, hp.y, hp.z]; };
  function judge() {
    Thrill.off(); b.box.classList.remove('gp-photo'); const p = S.place, luck = S.mine.kind === 'fuku', m = PAY[p - 1] * (luck ? 1.2 : 1), r = Ranking.score('gp', S.cs), got = b.pay(b.cost * m); say(`${p}位`, p <= 3 ? 'rank win' : 'rank'); to('show'); bd.hidden = false; Progress.event('gpFin'); if (p === 1) Progress.event('gpTop');
    b.say(`${p}位　${time(S.cs)}　${Booth.num(got)}枚${luck && got ? '（福つき1.2倍）' : ''}${r.best ? '　自己ベスト' : ''}${r.rank && r.rank <= 5 ? `　記録${r.rank}位` : ''}`, got > b.cost ? 'win' : got ? '' : 'lose'); if (p <= 3) { V.paper(p === 1 ? 90 : 50); if (p === 1) { Sfx.gold(); Sfx.crowd(); } }
  }
  let hudT = 0; function drawHud(R) { posN.textContent = R.place; const n = Math.max(1, Math.min(GP.LAPS, Math.floor(R.me.p / GP.T.len) + 1)); lap.textContent = `${n}/${GP.LAPS}周　${time(Math.round(R.t * 100))}`; [...bar.children].forEach((e, i) => { const v = Math.round(GP.clamp((R.gauge - i * 0.333) / 0.333, 0, 1) * 20) * 5; if (e.dataset.v !== String(v)) { e.dataset.v = v; e.style.setProperty('--v', v + '%'); e.classList.toggle('full', v >= 99); } }); P.go.classList.toggle('ready', R.gauge >= 0.33); met.hidden = S.view === 1; if ((hudT = (hudT + 1) % 2) === 0) { drawMap(); if (!met.hidden) drawMeter(); } }
  function build() { const v = Race3D.make(b, S); V = v.V; return v; }
  reset(); wear({}, true); void beat; Object.assign(Games.gp, { S, look, wear, time, sim: GP.sim, PAY });
})();
