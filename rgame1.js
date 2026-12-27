'use strict';

/*
 * 6階「ゲーム喫茶」のテーブルゲーム3つ：氷くずし・くらげ来襲・月面着陸。昭和54年ごろの、黒い画面のゲーム。
 */
(() => {
  const { C, spr, put, flash, txt, jp, box, PEN, FISH } = Retro, TAU = Math.PI * 2, cl = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = Math.random;

  /* ───── 氷くずし：ペンギンのそりで雪玉をはね返し、氷を割る。中に凍っている魚を取ると、いいことがある ───── */
  const BW = 24, BH = 11, BX = 0, BY = 40, BAND = [['#e8553a', '#ff9a78', '#9a2a1c'], ['#ef9a2e', '#ffd07a', '#a85a12'], ['#f2d24a', '#fff2a0', '#a8861c'], ['#5fbb5a', '#a8e89a', '#2f7434'], ['#4aa8d8', '#a4e2f8', '#1f6490'], ['#a77ad0', '#d8b8f2', '#64408a']];
  const SLED = (w) => { const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = 9; x.fillStyle = '#7d4a26'; x.fillRect(1, 0, w - 2, 5); x.fillStyle = '#c98a4e'; x.fillRect(2, 0, w - 4, 2); x.fillStyle = C.s; x.fillRect(3, 7, w - 6, 2); x.fillRect(0, 5, 2, 3); x.fillRect(w - 2, 5, 2, 3); x.fillStyle = '#8b8a86'; for (let i = 6; i < w - 4; i += 10) x.fillRect(i, 5, 2, 2); return c; }, S40 = SLED(44), S62 = SLED(68);
  const layout = (n) => Array.from({ length: 6 }, (_, j) => Array.from({ length: 10 }, (_, i) => { const k = n % 4; if (k === 1 && (i + j) % 4 === 3) return 0; if (k === 2 && Math.abs(i - 4.5) + 0.5 < j - 1) return 0; if (k === 3 && (i === 2 || i === 7)) return 0; return j === 0 && n > 0 ? 2 : 1; }));
  Retro.game({
    id: 'rkori', name: '氷くずし', year: '1978', kind: 'table', art: ['#1d3f5e', '#e8553a', '#f5e6c0'], ink: '#a8e4f6', edge: '#1b4a78', side: () => PEN.front,
    lead: 'そりで雪玉をはね返し、氷を割る。', go: '投げる', ctl: 'drag', hint: 'ここを左右になぞる', unit: '点',
    table: [[200, 0.2], [450, 0.5], [800, 0.9], [1200, 1.4], [1900, 2.2], [3000, 3.5], [4500, 7]], house: [3600, 2300, 1400, 800, 300],
    rules: ['下の帯か絵を左右になぞると、そりが動きます（←→キーでも動きます）。', '上の段の氷ほど点が高く、続けて割るほど増えます。', '凍った魚が落ちてきたら、そりで受けます。青はそりが長く、黄は雪玉が3つに、赤は残りが1つ増えます。', '雪玉を3回落とすと終わりです。'],
    make() { const R = { pt: 0, life: 3, n: 0, x: 120, w: 44, wide: 0, B: [], fx: [], it: [], run: 0, serve: 0.9, br: layout(0), shake: 0, sp: 118, mood: 0 }; return R; },
    step(R, I, s) {
      const dt = 1 / 60; R.x = cl(R.x + I.dx + I.x * 230 * dt, R.w / 2, 240 - R.w / 2); R.wide = Math.max(0, R.wide - dt); const W = R.wide > 0 ? 68 : 44; R.w += (Math.max(30, W - R.n * 3) - R.w) * 0.2; R.shake *= 0.86; R.mood = Math.max(0, R.mood - dt);
      if (!R.B.length) { if ((R.serve -= dt) <= 0) { const a = -Math.PI / 2 + (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.25); R.B.push({ x: R.x, y: 226, a: 0, vx: Math.cos(a), vy: Math.sin(a), tr: [] }); s('wall'); } }
      for (const b of R.B) {
        const v = R.sp * (R.B.length > 1 ? 0.94 : 1), N = 3; b.tr.unshift([b.x, b.y]); b.tr.length = Math.min(b.tr.length, 7);
        for (let k = 0; k < N; k++) {
          const nx = b.x + (b.vx * v * dt) / N, ny = b.y + (b.vy * v * dt) / N;
          const at = (x, y) => { const i = Math.floor((x - BX) / BW), j = Math.floor((y - BY) / BH); return j >= 0 && j < 6 && i >= 0 && i < 10 && R.br[j][i] ? [i, j] : null; };
          const hx = at(nx + Math.sign(b.vx) * 3, b.y), hy = at(b.x, ny + Math.sign(b.vy) * 3); if (hx) { b.vx *= -1; smash(R, ...hx, s); } if (hy) { b.vy *= -1; smash(R, ...hy, s); }
          b.x += (b.vx * v * dt) / N; b.y += (b.vy * v * dt) / N;
          if (b.x < 4) { b.x = 4; b.vx = Math.abs(b.vx); s('wall'); } if (b.x > 236) { b.x = 236; b.vx = -Math.abs(b.vx); s('wall'); } if (b.y < 21) { b.y = 21; b.vy = Math.abs(b.vy); s('wall'); }
          if (b.vy > 0 && b.y > 227 && b.y < 236 && Math.abs(b.x - R.x) < R.w / 2 + 4) { const u = cl((b.x - R.x) / (R.w / 2), -1, 1), a = -Math.PI / 2 + u * 1.05; b.vx = Math.cos(a); b.vy = Math.sin(a); b.y = 227; R.run = 0; s('hit'); }
        }
      }
      const was = R.B.length; R.B = R.B.filter((b) => b.y < 262);
      if (was && !R.B.length) { R.life--; R.run = 0; s('die'); R.shake = 5; if (R.life < 1) R.over = '雪玉がなくなった'; else R.serve = 1.0; }
      for (const f of R.it) { f.y += 52 * dt; f.t += dt; if (f.y > 222 && f.y < 238 && Math.abs(f.x - R.x) < R.w / 2 + 8) { f.y = 999; R.mood = 1; R.pt += 30; s('item'); if (f.k === 0) R.wide = 14; else if (f.k === 1) { const b = R.B[0]; if (b) for (const d of [-0.5, 0.5]) { const a = Math.atan2(b.vy, b.vx) + d; R.B.push({ x: b.x, y: b.y, vx: Math.cos(a), vy: Math.sin(a), tr: [] }); } } else R.life = Math.min(5, R.life + 1); } } R.it = R.it.filter((f) => f.y < 262);
      for (const p of R.fx) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; } R.fx = R.fx.filter((p) => p.t < p.l);
      if (!R.br.some((r) => r.some(Boolean)) && R.B.length) { R.n++; R.pt += 200; R.br = layout(R.n); R.B = []; R.it = []; R.serve = 1.4; R.sp = Math.min(225, 118 + R.n * 22); R.clear = 1.4; s('up'); }
      R.clear = Math.max(0, (R.clear || 0) - dt); R.sp = Math.min(250, R.sp + dt * 1.0);
    },
    bot(R, I) { const b = [...R.B].sort((a, c) => c.y - a.y).find((q) => q.vy > 0); let to = R.x; const sk = R.sk ?? 0.8; if (b) { const t = (227 - b.y) / Math.max(0.2, b.vy); let x = b.x + b.vx * t; x = Math.abs(((x % 472) + 472) % 472); if (x > 236) x = 472 - x; if ((R.f || 0) % 40 === 0) R.err = (rnd() - 0.5) * (1.2 - sk) * 88; to = x + (R.err || 0); } const f = R.it.find((q) => q.y > 150); if (f && !b) to = f.x; I.x = Math.abs(to - R.x) < 3 ? 0 : cl((to - R.x) / 12, -1, 1); },
    draw(x, R, t) {
      box(x, 0, 16, 240, 240, '#05060d'); if (R.shake > 0.3) x.translate(Math.sin(t * 90) * R.shake, 0); x.fillStyle = '#10203a'; for (let i = 0; i < 40; i++) x.fillRect((i * 67) % 240, 20 + ((i * 43 + Math.floor(t * (6 + (i % 3) * 5))) % 232), 1, 1);
      R.br.forEach((r, j) => r.forEach((v, i) => { if (!v) return; const [a, h, d] = v === 2 ? ['#aebcc4', '#f2f8fa', '#5c6c78'] : BAND[j], X = BX + i * BW, Y = BY + j * BH; box(x, X + 1, Y + 1, BW - 2, BH - 2, a); box(x, X + 1, Y + 1, BW - 2, 2, h); box(x, X + 1, Y + 1, 2, BH - 2, h); box(x, X + 1, Y + BH - 2, BW - 2, 1, d); box(x, X + BW - 2, Y + 2, 1, BH - 3, d); if ((i * 7 + j * 3 + R.n) % 11 === 4) put(x, flash(FISH, d), X + 12, Y + 6, { s: 0.75 }); else { x.fillStyle = h; x.fillRect(X + 16, Y + 4, 3, 1); x.fillRect(X + 17, Y + 5, 3, 1); } }));
      for (const p of R.fx) if (p.s) { txt(x, p.s, p.x, p.y - p.t * 20, C.y, 1, 0.5); } else box(x, p.x, p.y, p.z, p.z, p.c);
      for (const f of R.it) put(x, flash(FISH, C.k), f.x + 1, f.y + 1), put(x, [FISH, YF, RF][f.k], f.x, f.y, { r: Math.sin(f.t * 5) * 0.3 });
      for (const b of R.B) { b.tr.forEach(([u, v], i) => { x.globalAlpha = 0.28 - i * 0.04; x.fillStyle = '#9fd8f0'; x.beginPath(); x.arc(u, v, 3 - i * 0.3, 0, TAU); x.fill(); }); x.globalAlpha = 1; x.fillStyle = '#fff'; x.beginPath(); x.arc(b.x, b.y, 3.6, 0, TAU); x.fill(); x.fillStyle = '#a9cfe2'; x.fillRect(b.x, b.y + 1, 2, 2); }
      put(x, R.mood > 0 ? PEN.win : R.B.some((b) => b.y > 190 && b.vy > 0) ? PEN.back : PEN.front, R.x, 247 - 8 + 6); put(x, R.wide > 1 || (R.wide > 0 && Math.floor(t * 8) % 2) ? S62 : S40, R.x, 234); if (!R.B.length && R.life > 0) { x.fillStyle = '#fff'; x.beginPath(); x.arc(R.x, 226, 3.6, 0, TAU); x.fill(); }
      for (let i = 0; i < R.life - (R.B.length ? 1 : 1); i++) { x.fillStyle = '#dff2fa'; x.beginPath(); x.arc(8 + i * 10, 250, 3.4, 0, TAU); x.fill(); } txt(x, 'STAGE ' + (R.n + 1), 236, 246, '#4a6a8a', 1, 1); if (R.clear > 0) jp(x, `${R.n}面クリア！`, 120, 150, 26, C.y);
    },
  });
  const YF = spr('.......kkkk..... k....kkyyyykk... yk..kyywwyyyyk.. yykkyyyyyyyyykyk yyyyyywwyyyyyyyk .yyyyyyyyyyoooek yyyyooooooooekk. yykkkoooooekk... kk...kkkkkk.....'.split(' ')), RF = spr('.......kkkk..... k....kkrrrrkk... rk..krrwwrrrrk.. rrkkrrrrrrrrrkrk rrrrrrwwrrrrrrrk .rrrrrrrrrrwwwwk rrrrwwwwwwwwwkk. rrkkkwwwwwwkk... kk...kkkkkk.....'.split(' '));
  function smash(R, i, j, s) {
    if (R.br[j][i] === 2) { R.br[j][i] = 1; R.pt += 5; s('wall'); burst(R, i, j, '#e8f2f6', 5); return; } R.br[j][i] = 0; const p = (6 - j) * 5 + Math.min(20, R.run * 2); R.pt += p; R.run++; s('hit', Math.min(14, R.run)); burst(R, i, j, BAND[j][0], 9); if (R.run > 3) R.fx.push({ x: BX + i * BW + 12, y: BY + j * BH, vx: 0, vy: -10, t: 0, l: 0.6, s: '+' + p });
    if ((i * 7 + j * 3 + R.n) % 11 === 4) R.it.push({ x: BX + i * BW + 12, y: BY + j * BH, k: R.life < 3 && rnd() < 0.3 ? 2 : rnd() < 0.5 ? 0 : 1, t: 0 });
  }
  const burst = (R, i, j, c, n) => { for (let k = 0; k < n; k++) R.fx.push({ x: BX + i * BW + rnd() * BW, y: BY + j * BH + rnd() * BH, vx: (rnd() - 0.5) * 120, vy: -30 - rnd() * 90, t: 0, l: 0.35 + rnd() * 0.4, z: 1 + Math.floor(rnd() * 3), c: k % 3 ? c : '#e8f8ff' }); };

  /* ───── くらげ来襲：空からおりてくる、くらげの隊列。弾は、かってに出る ───── */
  const K1 = [spr('....pppp.... ..pppppppp.. .pppppppppp. pppwkppwkppp pppkkppkkppp pppppppppppp .p.pp..pp.p. .p.p.pp.p.p. p..p.pp.p..p'.split(' ')), spr('....pppp.... ..pppppppp.. .pppppppppp. pppwkppwkppp pppkkppkkppp pppppppppppp .pp.p..p.pp. p.p.p..p.p.p .p..p..p..p.'.split(' '))];
  const K2 = [spr('...cccccc... .cccccccccc. cccccccccccc cwwkcccwwkcc cwkkcccwkkcc cccccccccccc c.cc.cc.cc.c c..c.cc.c..c .c.c....c.c.'.split(' ')), spr('...cccccc... .cccccccccc. cccccccccccc cwwkcccwwkcc cwkkcccwkkcc cccccccccccc c.cc.cc.cc.c .c.c.cc.c.c. c..c....c..c'.split(' '))];
  const K3 = [spr('.....yy..... ...yyyyyy... ..yyyyyyyy.. .yykkyykkyy. .yykwyykwyy. yyyyyyyyyyyy y.yy.yy.yy.y ..y..yy..y.. .y..y..y..y.'.split(' ')), spr('.....yy..... ...yyyyyy... ..yyyyyyyy.. .yykkyykkyy. .yykwyykwyy. yyyyyyyyyyyy y.yy.yy.yy.y .y...yy...y. ..y.y..y.y..'.split(' '))], KK = [K3, K1, K1, K2, K2];
  const EI = spr('..........PPPP.......... ......PPPPPPPPPPPP...... ...PPPPPPPPPPPPPPPPPP... .PPPwkPPPPPPPPPPPPwkPPP. PPPPkkPPPPPPPPPPPPkkPPPP ..PPPPPPPeeeeeePPPPPPP.. ....PPPPPPeeeePPPPPP.... .......PPPPPPPPPP....... ...........PP........... ...........PP...........'.split(' '));
  const SHIP = spr('.......ww....... .......rr....... ......rrrr...... ......kkkk...... .....kwkkwk..... .....kwoowk..... .s..krrrrrrk..s. .ss.kwwwwwwk.ss. .sssswwwwwwssss. .ssssssssssssss. ..SSrrrrrrrrSS.. ...ooo....ooo...'.split(' ')), BOOM = spr('..y....o..y.. ...o..y..o... .y..o.o.y..o. ...yowwoy.... oy.owwwwo.yo. ..owwwwwwo... .y.owwwwo..y. o...yowoy.o.. ..y..o.o..y.. .o..y...o..o.'.split(' '));
  const GR = (n) => { const G = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) G.push({ i, j, on: true }); return G; };
  Retro.game({
    id: 'rkurage', name: 'くらげ来襲', year: '1979', kind: 'table', art: ['#2a2350', '#e06a88', '#f7dc8a'], ink: '#f7b8cc', edge: '#6a2a5e', side: () => K1[0],
    lead: '左右になぞって、くらげを撃ち落とす。', go: '出撃', ctl: 'drag', hint: 'ここを左右になぞる', unit: '点',
    table: [[200, 0.2], [450, 0.5], [800, 0.9], [1200, 1.4], [1800, 2.2], [2600, 3.5], [4000, 7]], house: [3300, 2200, 1400, 800, 300],
    rules: ['下の帯か絵を左右になぞると動きます（←→キーでも動きます）。弾は、かってに出ます。', '上の段のくらげほど点が高く、上を横切るエイは100〜300点です。', '氷の壁は、弾が当たるとけずれます。', 'くらげは減るほど速くなります。3回やられるか、下までおりてくると終わりです。'],
    make() { const R = { pt: 0, life: 3, n: 0, x: 120, G: GR(), gx: 0, gy: 0, dir: 1, beat: 0, fr: 0, sh: [], ink: [], fx: [], ei: null, eiT: 9, cool: 0, inv: 1.2, wall: [], bn: 0, st: null, shake: 0 }; walls(R); return R; },
    step(R, I, s) {
      const dt = 1 / 60; R.shake *= 0.88; for (const p of R.fx) p.t += dt; R.fx = R.fx.filter((p) => p.t < p.l); if (R.down > 0) { R.down -= dt; return; }
      if (R.next > 0) { R.next -= dt; if (R.next <= 0) { R.next = 0; R.G = GR(); R.gx = 0; R.gy = 0; R.dir = 1; R.ink = []; walls(R); } }
      R.x = cl(R.x + I.dx + I.x * 165 * dt, 10, 230); R.inv = Math.max(0, R.inv - dt); const L = R.G.filter((k) => k.on);
      if ((R.cool -= dt) <= 0 && R.sh.length < 2 && L.length) { R.cool = 0.34; R.sh.push({ x: R.x, y: 230 }); s('shot'); }
      // 隊列は、拍ごとに1歩。残りが少ないほど速い
      const per = Math.max(0.055, 0.62 * Math.pow(L.length / 45, 0.72) - R.n * 0.03);
      if (L.length && (R.beat += dt) >= per) { R.beat = 0; R.fr ^= 1; s('bass', [98, 87, 78, 73][R.bn++ % 4]); const xs = L.map((k) => pos(R, k)[0]), lo = Math.min(...xs), hi = Math.max(...xs); if ((R.dir > 0 && hi > 226) || (R.dir < 0 && lo < 14)) { R.dir *= -1; R.gy += 7; } else R.gx += R.dir * 4; }
      for (const b of R.sh) { b.y -= 250 * dt; for (const k of L) { const [a, c] = pos(R, k); if (k.on && Math.abs(b.x - a) < 8 && Math.abs(b.y - c) < 7) { k.on = false; b.y = -99; const p = [30, 20, 20, 10, 10][k.j]; R.pt += p; R.fx.push({ x: a, y: c, t: 0, l: 0.28 }); s('pop'); break; } } if (R.ei && Math.abs(b.x - R.ei.x) < 14 && Math.abs(b.y - 30) < 8) { b.y = -99; const p = [100, 100, 150, 300][Math.floor(rnd() * 4)]; R.pt += p; R.fx.push({ x: R.ei.x, y: 30, t: 0, l: 1, s: String(p) }); R.ei = null; s('item'); } if (chip(R, b.x, b.y, -1)) b.y = -99; } R.sh = R.sh.filter((b) => b.y > 20);
      const rate = 0.55 + R.n * 0.22 + (45 - L.length) * 0.012; if (L.length && !R.next && rnd() < rate * dt && R.ink.length < 4 + R.n) { const cols = [...new Set(L.map((k) => k.i))], i = rnd() < 0.4 ? cols.sort((a, b) => Math.abs(pos(R, { i: a, j: 0 })[0] - R.x) - Math.abs(pos(R, { i: b, j: 0 })[0] - R.x))[0] : cols[Math.floor(rnd() * cols.length)], k = L.filter((q) => q.i === i).pop(), [a, c] = pos(R, k); R.ink.push({ x: a, y: c + 8, w: rnd() * 6 }); }
      for (const b of R.ink) { b.y += (84 + R.n * 12) * dt; b.w += dt * 14; if (chip(R, b.x, b.y, 1)) b.y = 999; else if (R.inv <= 0 && Math.abs(b.x - R.x) < 7 && b.y > 230 && b.y < 244) { b.y = 999; hurt(R, s); } } R.ink = R.ink.filter((b) => b.y < 250);
      if (R.ei) { R.ei.x += R.ei.v * dt; if (Math.floor(R.f / 8) % 2 === 0 && R.f % 8 === 0) s('step', 9); if (R.ei.x < -20 || R.ei.x > 260) R.ei = null; } else if ((R.eiT -= dt) <= 0) { R.eiT = 14 + rnd() * 8; const d = rnd() < 0.5 ? 1 : -1; R.ei = { x: d > 0 ? -16 : 256, v: d * 46 }; }
      for (const k of L) { const c = pos(R, k)[1]; if (c > 196) for (const w of R.wall) if (Math.abs(w.y - c) < 8 && Math.abs(w.x - pos(R, k)[0]) < 9) w.on = false; if (c > 224) { R.over = 'くらげが、下までおりてきた'; s('die'); return; } }
      if (!L.length && !R.next && !R.over) { R.n++; R.next = 1.5; R.pt += 100; s('up'); }
    },
    bot(R, I) { const sk = R.sk ?? 0.8, L = R.G.filter((k) => k.on); let to = R.x; const d = R.ink.filter((b) => b.y > 170 && Math.abs(b.x - R.x) < 15); if (d.length && (R.dz = R.dz ?? 0, R.f % 24 ? R.dz : (R.dz = rnd() < 0.35 + sk * 0.62))) to = R.x + (d[0].x > R.x ? -30 : 30) * (R.x < 24 ? -1 : R.x > 216 ? -1 : 1); else if (R.ei && rnd() < 0.9) to = R.ei.x + R.ei.v * 0.8; else if (L.length) { const k = L.reduce((a, b) => (Math.abs(pos(R, b)[0] - R.x) < Math.abs(pos(R, a)[0] - R.x) ? b : a)); to = pos(R, k)[0] + R.dir * 5; } I.x = Math.abs(to - R.x) < 2 ? 0 : cl((to - R.x) / 8, -1, 1); },
    draw(x, R, t) {
      box(x, 0, 16, 240, 240, '#04040c'); x.translate(Math.sin(t * 80) * R.shake, 0); for (let i = 0; i < 46; i++) { x.fillStyle = i % 5 ? '#2c3350' : '#8a92b8'; x.fillRect((i * 53) % 240, 20 + (i * 71) % 200, 1, 1); }
      for (const w of R.wall) if (w.on) { x.fillStyle = (w.x + w.y) % 6 < 3 ? '#8fd6ea' : '#c4eef6'; x.fillRect(w.x - 1.5, w.y - 1.5, 3, 3); }
      for (const k of R.G) if (k.on) { const [a, c] = pos(R, k); put(x, KK[k.j][R.fr], a, c + (R.fr ? -0.5 : 0.5)); }
      if (R.ei) put(x, EI, R.ei.x, 31 + Math.sin(t * 9), { f: R.ei.v < 0, sy: 1 + Math.sin(t * 12) * 0.12 });
      for (const b of R.sh) { box(x, b.x - 1, b.y - 5, 2, 8, C.y); box(x, b.x - 0.5, b.y - 7, 1, 3, '#fff'); } for (const b of R.ink) { x.fillStyle = '#c69aff'; for (let i = 0; i < 4; i++) x.fillRect(b.x - 1 + Math.round(Math.sin(b.w + i * 1.6) * 2), b.y - 4 + i * 2, 2, 2); }
      if (!(R.down > 0) && (R.inv <= 0 || Math.floor(t * 14) % 2)) put(x, SHIP, R.x, 238); for (const p of R.fx) if (p.s) txt(x, p.s, p.x, p.y - 4, C.y, 1, 0.5); else put(x, p.big ? flash(BOOM, C.o) : BOOM, p.x, p.y, { s: (p.big ? 1.6 : 0.8) + p.t * 2, a: 1 - p.t / p.l, r: p.t * 2 });
      box(x, 0, 247, 240, 1, '#3f7a5a'); for (let i = 0; i < R.life - 1; i++) put(x, SHIP, 12 + i * 17, 252, { s: 0.7 }); txt(x, 'WAVE ' + (R.n + 1), 236, 249, '#5a6a9a', 1, 1); if (R.next > 0) jp(x, '隊列をやっつけた！', 120, 120, 21, C.y);
    },
  });
  const pos = (R, k) => [26 + k.i * 20 + R.gx, 46 + k.j * 16 + R.gy + Math.min(28, R.n * 8)];
  function walls(R) { R.wall = []; for (const c of [36, 92, 148, 204]) for (let i = -4; i <= 4; i++) for (let j = 0; j < 5; j++) if (!(Math.abs(i) < 2 && j > 2) && !(Math.abs(i) === 4 && j === 0)) R.wall.push({ x: c + i * 3, y: 206 + j * 3, on: true }); }
  function chip(R, px, py, d) { if (py < 200 || py > 224) return false; let hit = null; for (const w of R.wall) if (w.on && Math.abs(w.x - px) < 2.6 && Math.abs(w.y - py) < 3.6) { hit = w; break; } if (!hit) return false; for (const w of R.wall) if (w.on && Math.hypot(w.x - hit.x, (w.y - hit.y - d) * 0.8) < 3.4 + rnd() * 1.6) w.on = false; return true; }
  function hurt(R, s) { R.life--; R.shake = 6; R.fx.push({ x: R.x, y: 236, t: 0, l: 0.7, big: true }); s('boom'); s('die'); R.ink = []; R.down = 1.0; R.inv = 2.2; if (R.life < 1) { R.over = 'ぜんぶ、やられてしまった'; R.down = 0; } }

  /* ───── 月面着陸：線だけの絵。燃料を吹かして、台にそっと降りる ───── */
  function land(n) {      // 地面の折れ線と、降りる台（倍率つき）
    const P = [], w = [30 - Math.min(8, n * 2), 20 - Math.min(5, n), 14], m = [1, 2, 4], pads = []; const at = [28 + rnd() * 20, 96 + rnd() * 24, 176 + rnd() * 24].sort(() => rnd() - 0.5); const L = at.map((a, i) => ({ x: a, w: w[i], m: m[i], y: 200 + rnd() * 34 - (m[i] === 4 ? 26 * rnd() : 0) })).sort((a, b) => a.x - b.x); let x = 0; P.push([0, 170 + rnd() * 40]);
    for (const q of L) { while (x < q.x - 16) { x += 9 + rnd() * 9; if (x < q.x - 5) P.push([x, 168 + rnd() * 66]); } P.push([q.x, q.y], [q.x + q.w, q.y]); pads.push(q); x = q.x + q.w; } while (x < 232) { x += 9 + rnd() * 9; P.push([Math.min(240, x), 165 + rnd() * 60]); } P.push([240, 180]); return { P, pads };
  }
  const gy = (L, x) => { for (let i = 1; i < L.P.length; i++) { const [a, b] = L.P[i - 1], [c, d] = L.P[i]; if (x >= a && x <= c) return b + ((d - b) * (x - a)) / Math.max(0.01, c - a); } return 200; };
  Retro.game({
    id: 'rmoon', name: '月面着陸', year: '1979', kind: 'table', art: ['#16202a', '#5f9a86', '#d9f0dc'], ink: '#c8f4d8', edge: '#1f5a48', side: () => PEN.front, crt: { vec: true, glow: 0.55, gain: 1.1 },
    lead: '吹かして速さを殺し、光る台にそっと降りる。', go: '発射', ctl: [['◀', 'l'], ['吹かす', 'a', 'wide'], ['▶', 'r']], unit: '点',
    table: [[60, 0.2], [150, 0.5], [300, 0.9], [480, 1.4], [720, 2.2], [1050, 3.5], [1500, 7]], house: [1300, 860, 560, 330, 120],
    rules: ['「吹かす」を押すあいだ上へ、左右のボタンで横へ動きます（スペース・上キーと、←→キーでも動きます）。', '左上の「下」の数字が緑のうちに、台へまっすぐ降りると成功です。', 'せまい台ほど点が高く、×4まであります。静かに降りるほど増えます。', '燃料は1回降りるごとに足されます。3回ぶつけるか、燃料が切れて落ちると終わりです。'],
    make() { const R = { pt: 0, life: 3, n: 0, fuel: 100, fx: [], z: 0, st: [] }; for (let i = 0; i < 50; i++) R.st.push([rnd() * 240, 18 + rnd() * 160, rnd()]); drop(R); return R; },
    step(R, I, s) {
      const dt = 1 / 60; for (const p of R.fx) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 30 * dt; } R.fx = R.fx.filter((p) => p.t < p.l);
      if (R.hold > 0) { R.hold -= dt; if (R.hold <= 0) { if (R.life < 1) R.over = '着陸船が、こわれてしまった'; else if (R.fuel <= 0.5) { R.over = '燃料がなくなった'; } else drop(R); } return; }
      const up = (I.hold || I.y < 0) && R.fuel > 0, sx = R.fuel > 0 ? I.x : 0; R.up = up; R.sx = sx; R.vy += (13 + R.n * 0.8) * dt; if (up) { R.vy -= 40 * dt; R.fuel -= 7.4 * dt; } if (sx) { R.vx += sx * 24 * dt; R.fuel -= 2.6 * dt; } R.fuel = Math.max(0, R.fuel); R.x += R.vx * dt; R.y += R.vy * dt; if (R.x < 6) { R.x = 6; R.vx = Math.abs(R.vx) * 0.4; } if (R.x > 234) { R.x = 234; R.vx = -Math.abs(R.vx) * 0.4; } if (R.y < 22) { R.y = 22; R.vy = Math.max(0, R.vy); }
      if (up && R.f % 5 === 0) { s('gas'); R.fx.push({ x: R.x + (rnd() - 0.5) * 3, y: R.y + 7, vx: R.vx + (rnd() - 0.5) * 20, vy: 50 + rnd() * 20, t: 0, l: 0.3 }); }
      const g = Math.min(gy(R.L, R.x - 5), gy(R.L, R.x + 5), gy(R.L, R.x)); R.alt = Math.max(0, g - R.y - 7);
      if (R.y + 7 >= g) { const p = R.L.pads.find((q) => R.x - 4 >= q.x - 1 && R.x + 4 <= q.x + q.w + 1), v = Math.abs(R.vy), soft = v < 19 && Math.abs(R.vx) < 11;
        if (p && soft) { const got = Math.round((30 + (19 - v) * 1.6) * p.m); R.pt += got; R.y = p.y - 7; R.got = `+${got}`; R.fuel = Math.min(100, R.fuel + 34 + p.m * 3); R.n++; R.hold = 1.5; R.ok = true; R.vx = R.vy = 0; s('item'); if (p.m === 4) s('up'); R.say = p.m === 4 ? 'みごと！' : v < 8 ? 'ふわり' : '着陸'; }
        else { R.life--; R.hold = 1.7; R.ok = false; R.say = p ? (v >= 19 ? '速すぎた' : '横にすべった') : '岩にぶつかった'; R.got = ''; s('boom'); s('low'); for (let i = 0; i < 22; i++) R.fx.push({ x: R.x, y: R.y, vx: (rnd() - 0.5) * 90, vy: -20 - rnd() * 70, t: 0, l: 0.6 + rnd() * 0.8, g: true, ln: rnd() * 6 }); R.fuel = Math.max(22, R.fuel); } }
    },
    bot(R, I) { const sk = R.sk ?? 0.85; if (R.hold > 0) return; if (R.tn !== R.n + R.life * 100) { R.tn = R.n + R.life * 100; const L = [...R.L.pads].sort((a, b) => a.m - b.m); R.tp = L[rnd() < sk * 0.35 ? 2 : rnd() < sk * 0.6 ? 1 : 0]; R.er = (rnd() - 0.5) * (1.1 - sk) * 30; } const p = R.tp, tx = p.x + p.w / 2 + R.er, dx = tx - R.x, wv = cl(dx * 0.45, -16, 16); I.x = Math.abs(wv - R.vx) < 1.5 ? 0 : Math.sign(wv - R.vx); const h = Math.max(0, p.y - R.y - 7), far = Math.abs(dx) > 14; const lim = far && h < 46 ? -2 : cl(6 + h * 0.3 * (1.35 - sk * 0.35), 7 + (1 - sk) * 11, 30); I.hold = R.vy > lim; },
    draw(x, R, t) {
      box(x, 0, 16, 240, 240, '#020604'); const G = '#b8f4cc', D = '#3c7a5c', near = R.alt !== undefined && R.alt < 48 && !R.over, want = near ? 1 : 0; R.z += (want - R.z) * 0.06; const k = 1 + R.z * 0.75; x.save(); x.beginPath(); x.rect(0, 16, 240, 240); x.clip(); x.translate(120, 150); x.scale(k, k); x.translate(-(120 + (R.x - 120) * R.z), -(150 + (R.y + 12 - 150) * R.z)); x.lineJoin = x.lineCap = 'round';
      for (const [a, b, v] of R.st) { x.fillStyle = v > 0.8 ? G : D; x.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + v * 40); x.fillRect(a, b, 1, 1); } x.globalAlpha = 1;
      x.strokeStyle = D; x.lineWidth = 1.2; x.beginPath(); x.arc(196, 54, 16, 0, TAU); x.moveTo(186, 48); x.quadraticCurveTo(196, 44, 200, 52); x.moveTo(190, 62); x.lineTo(204, 60); x.stroke();
      const line = (w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); R.L.P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }; line(3.4 / k, 'rgba(90,220,150,.25)'); line(1.3 / k, G);
      for (const p of R.L.pads) { const on = Math.floor(t * 3 + p.m) % 2; x.strokeStyle = on ? '#fff8c8' : '#d8b84a'; x.lineWidth = 3 / k; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x + p.w, p.y); x.stroke(); txt(x, '×' + p.m, p.x + p.w / 2, p.y + 5, '#ffe27a', 1, 0.5); }
      if (!(R.hold > 0 && !R.ok)) { x.save(); x.translate(R.x, R.y); x.rotate(cl(R.vx * 0.012, -0.3, 0.3)); x.strokeStyle = '#f0fff4'; x.lineWidth = 1.4 / k; x.beginPath(); x.arc(0, -2.6, 4.2, Math.PI * 0.95, TAU + Math.PI * 0.05); x.moveTo(-4.4, -1.6); x.lineTo(4.4, -1.6); x.lineTo(4.4, 2.4); x.lineTo(-4.4, 2.4); x.closePath(); x.moveTo(-3.4, 2.4); x.lineTo(-6.4, 7); x.moveTo(3.4, 2.4); x.lineTo(6.4, 7); x.moveTo(-8, 7); x.lineTo(-4.8, 7); x.moveTo(8, 7); x.lineTo(4.8, 7); x.stroke(); x.fillStyle = '#ffc85a'; x.fillRect(-0.8, -3.4, 1.8, 1); x.fillStyle = '#f0fff4'; x.fillRect(-2.2, -4.6, 1, 1); x.fillRect(1.2, -4.6, 1, 1); if (R.up && !R.hold) { const f = 6 + rnd() * 7; x.strokeStyle = '#ffb45a'; x.beginPath(); x.moveTo(-2, 3); x.lineTo(0, 3 + f); x.lineTo(2, 3); x.stroke(); } if (R.sx && !R.hold) { x.strokeStyle = '#ffb45a'; x.beginPath(); x.moveTo(-R.sx * 5, 0); x.lineTo(-R.sx * (8 + rnd() * 4), 0); x.stroke(); } x.restore(); }
      for (const p of R.fx) { x.globalAlpha = 1 - p.t / p.l; x.strokeStyle = p.ln !== undefined ? '#f0fff4' : '#ffb45a'; x.lineWidth = 1.2 / k; const r = 2.4, a = (p.ln || 0) + p.t * 6; x.beginPath(); x.moveTo(p.x - Math.cos(a) * r, p.y - Math.sin(a) * r); x.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); x.stroke(); } x.globalAlpha = 1; x.restore();
      const v = Math.round(Math.abs(R.vy)), good = R.vy < 19, fl = R.fuel < 25 && Math.floor(t * 5) % 2; jp(x, '下', 13, 30, 11, G, null); txt(x, String(v).padStart(2, '0'), 22, 24, R.vy > 0 && !good ? '#ff7a5a' : '#8af0a8', 1.5); jp(x, '横', 13, 46, 11, G, null); txt(x, String(Math.round(Math.abs(R.vx))).padStart(2, '0'), 22, 40, Math.abs(R.vx) >= 11 ? '#ff7a5a' : '#8af0a8', 1.5); jp(x, '燃料', 84, 30, 11, G, null); x.strokeStyle = D; x.lineWidth = 1; x.strokeRect(100.5, 24.5, 76, 8); box(x, 102, 26, 73 * (R.fuel / 100), 5, fl ? '#ff7a5a' : '#8af0a8'); for (let i = 0; i < R.life; i++) { x.strokeStyle = G; x.beginPath(); x.arc(196 + i * 14, 28, 3.6, Math.PI, TAU); x.lineTo(196 + i * 14 + 4, 32); x.lineTo(196 + i * 14 - 4, 32); x.closePath(); x.stroke(); }
      if (R.hold > 0) { jp(x, R.say, 120, 92, 26, R.ok ? '#fff2a8' : '#ff9a7a'); if (R.got) txt(x, R.got, 120, 112, '#fff', 2, 0.5); }
    },
  });
  function drop(R) { R.L = land(R.n); R.x = 40 + rnd() * 160; R.y = 34; R.vx = (rnd() < 0.5 ? -1 : 1) * (6 + rnd() * 8); R.vy = 2; R.alt = 150; R.ok = null; R.say = ''; R.got = ''; }
})();
