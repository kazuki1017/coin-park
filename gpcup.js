'use strict';

/*
 * ペンギンGPの、グランプリ（3戦の合計で競う）と、タイムアタックの影。
 *   GPCup   : 4つの杯・点数・順位表。途中の成績は、とっておいて、開きなおしても続きから走れる。
 *   GPGhost : 走りの記録と、その再生。自分の最高の走りと、店の常連の走り。
 */
const GPCup = (() => {
  const mk = Booth.mk, PTS = [10, 8, 6, 5, 4, 3, 2, 1], PAY = [5, 2.5, 1.5, 0.8, 0.4, 0, 0, 0], KEY = 'coinpark.gpcup', DONE = 'coinpark.gpcups', MEDAL = 'coinpark.gpmedals', GIFT = [0, 100, 300, 1000];
  const LIST = [
    { id: 'wakaba', name: 'わかば杯', about: '走りやすい3コース', c: ['sakura', 'nagoya', 'kamome'], color: '#5b7a3c' },
    { id: 'yoakari', name: '夜あかり杯', about: '夜と夕ぐれの町', c: ['osaka', 'minato', 'tokyo'], color: '#33477a' },
    { id: 'yukikaze', name: 'ゆきかぜ杯', about: '海風と雪の道', c: ['fukuoka', 'sapporo', 'yuki'], color: '#2f7f8a' },
    { id: 'ouja', name: '王者杯', about: 'むずかしい3コース', c: ['tokyo', 'yuki', 'hinoyama'], color: '#8a2a1e' },
  ];
  const get = (id) => LIST.find((c) => c.id === id) || LIST[0], key = (id) => 'gpCup_' + id, total = (c, i) => c.c.reduce((a, id) => a + GPCourse.get(id).house[i], 0);
  const obj = (k) => { const v = store.get(k, null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  /* ───── 途中の成績 ───── */
  const nums = (l, n) => Array.isArray(l) && l.length === n && l.every((v) => Number.isFinite(v) && v >= 0);
  let run = (() => { const r = store.get(KEY, null); return r && typeof r === 'object' && LIST.some((c) => c.id === r.cup) && GP.KINDS.some((k) => k.id === r.kind) && Number.isInteger(r.n) && r.n >= 0 && r.n < 3 && r.bet > 0 && r.bet <= 500 && nums(r.pts, GP.CARS) && nums(r.last, GP.CARS) && Number.isFinite(r.cs) ? r : null; })();
  const save = () => store.set(KEY, run);
  const begin = (cup, bet, kind) => { run = { cup, bet, kind, n: 0, pts: Array(GP.CARS).fill(0), last: Array(GP.CARS).fill(0), cs: 0 }; save(); return run; };
  const drop = () => { run = null; save(); };
  // 1戦が終わった。cars: GP の車 / cs: 自分の時間（1/100秒）
  function finish(cars, cs) { const o = [...cars].sort((a, b) => (a.end && b.end ? a.end - b.end : a.end ? -1 : b.end ? 1 : b.p - a.p)); run.was = [...run.pts]; o.forEach((c, i) => { run.pts[c.id] += PTS[i]; run.last[c.id] = i + 1; }); run.n++; run.cs += cs; if (run.n < 3) save(); else store.set(KEY, null); }
  // 点の多い順。同じ点なら、いまのレースで前だった方が上
  const order = (p = run.pts) => p.map((v, i) => i).sort((a, b) => p[b] - p[a] || run.last[a] - run.last[b] || a - b);
  /* ───── 順位表 ───── */
  const el = mk('div', 'gp-table'), head = mk('div', 'gp-th'), body = mk('div', 'gp-tb'), foot = mk('p', 'gp-tf'), rows = []; el.append(head, body, foot); el.hidden = true;
  for (let i = 0; i < GP.CARS; i++) { const e = mk('div', 'gp-tr' + (i === GP.CARS - 1 ? ' me' : '')), q = { e, no: mk('b'), nm: mk('span'), up: mk('i'), pt: mk('em') }, c = mk('u'); q.chip = c; c.style.setProperty('--c', i === GP.CARS - 1 ? '#ffd23a' : Race3D.CARS[i].color); e.append(q.no, c, q.nm, q.up, q.pt); body.append(e); rows.push(q); }
  const put = (o, p, up) => o.forEach((id, i) => { const r = rows[id]; r.e.style.setProperty('--i', i); r.no.textContent = i + 1; r.nm.textContent = id === GP.CARS - 1 ? 'あなた' : GP.RIVAL[id][0]; r.pt.textContent = p[id]; r.up.textContent = up ? `+${p[id] - up[id]}` : ''; });
  const title = (a, b) => head.replaceChildren(mk('b', '', a), mk('span', '', b));
  // 途中の表。after(秒, f): あとで行う / live: いま走りおわった（点が増えて、並びが入れかわる）
  function table(after, live, time) {
    const c = get(run.cup), nx = GPCourse.get(c.c[run.n]); el.hidden = false; el.className = 'gp-table'; rows.forEach((r) => r.e.classList.remove('hide', 'in')); title(c.name, run.n ? `第${run.n}戦まで` : ''); foot.textContent = `つぎは 第${run.n + 1}戦　${nx.name}${run.cs ? `　ここまで ${time(run.cs)}` : ''}`;
    if (!live) { put(order(), run.pts); return 0; }
    const was = run.was, o0 = order(was), o1 = order(); put(run.n > 1 ? o0 : o1, was, null); rows.forEach((r, i) => { r.up.textContent = `+${run.pts[i] - was[i]}`; r.e.classList.add('gain'); });
    after(1.1, () => { Sfx.reelStop(); rows.forEach((r, i) => { r.pt.textContent = run.pts[i]; }); }); after(1.7, () => { put(o1, run.pts); rows.forEach((r) => r.e.classList.remove('gain')); Sfx.slash(); }); return 2.3;
  }
  // さいごの表。8位から順に出して、上位の前で間を置く。done(順位)
  function final(after, done) {
    const c = get(run.cup), o = order(), me = o.indexOf(GP.CARS - 1); el.hidden = false; el.className = 'gp-table last'; title(c.name, '総合成績'); foot.textContent = ''; put(o, run.pts); rows.forEach((r) => { r.e.classList.remove('gain', 'in'); r.e.classList.add('hide'); }); let t = 0.7;
    for (let i = 7; i >= 0; i--) { t += i > 2 ? 0.36 : i === 2 ? 1.0 : i === 1 ? 1.3 : 1.7; after(t, () => { const r = rows[o[i]]; r.e.classList.remove('hide'); r.e.classList.add('in'); if (i > 2) Sfx.tick(); else { Sfx.don(1); Haptics.buzz(30); } if (i === 3) Thrill.on(1); if (i === 1) Thrill.on(2); if (i === 0) { Thrill.off(); done(me + 1); } }); }
    return t;
  }
  const hide = () => { el.hidden = true; };
  /* ───── 杯のしるしと、メダル ───── */
  const best = (id) => { const v = obj(DONE)[id]; return v >= 1 && v <= 8 ? v : 0; }, mark = (id, p) => { const o = obj(DONE); if (!o[id] || p < o[id]) { o[id] = p; store.set(DONE, o); } };
  // メダル：3 金・2 銀・1 銅。常連の1位・3位・5位の時間より速いこと
  const goal = (id) => { const h = GPCourse.get(id).house; return [0, h[4], h[2], h[0]]; }, medal = (id, cs) => { const g = goal(id); return cs < g[3] ? 3 : cs < g[2] ? 2 : cs < g[1] ? 1 : 0; };
  const medals = (id) => { const v = obj(MEDAL)[id]; return v === 1 || v === 2 || v === 3 ? v : 0; };
  // はじめて取ったメダルの、ごほうびの合計
  function award(id, cs) { const m = medal(id, cs), was = medals(id); let n = 0; for (let i = was + 1; i <= m; i++) n += GIFT[i]; if (m > was) { const o = obj(MEDAL); o[id] = m; store.set(MEDAL, o); } return [m, n]; }
  return { LIST, PTS, PAY, GIFT, get, key, total, begin, drop, finish, order, el, table, final, hide, best, mark, goal, medal, medals, award, get run() { return run; } };
})();

const GPGhost = (() => {
  const DT = 0.1, KEY = (id) => 'coinpark.gpghost.' + id, ch = (v, a) => String.fromCharCode(Math.max(0, Math.min(200, Math.round(v))) + a), WHO = [['てんちょう', 'tsurara', 1, 1], ['しろくま', 'riki', 0.9, 0.7], ['アザラシ', 'suberi', 0.7, 0.5], ['かかりのペン', 'kamome', 0.5, 0.3], ['みならい', 'mameta', 0.25, 0]];      // 常連の車・腕前・近道を通る割合
  /* ───── 記録。0.1秒ごとに3文字：進んだ距離、横の位置、近道か・車の向き ───── */
  const rec = (kind, color) => ({ kind, color, s: [], n: 0, p: null, p0: 0 });
  function push(g, R) { const c = R.me; if (g.p === null) g.p = g.p0 = Math.round(c.p); while (R.t >= g.n * DT && g.n < 6000) { const d = Math.round((c.p - g.p) * 10); g.p += Math.max(-20, Math.min(160, d)) / 10; g.s.push(ch(d + 20, 40) + ch((c.x + 10) * 5, 40) + ch((c.br ? 20 : 0) + Math.max(0, Math.min(18, (c.slip + c.phi * 0.5) * 15 + 9)), 40)); g.n++; } }
  function read({ kind, color, s, p0 }) { const n = Math.floor(s.length / 3), g = { kind, color, n, P: new Float32Array(n), X: new Float32Array(n), B: new Uint8Array(n), S: new Float32Array(n), k: 1 }; let p = p0; for (let i = 0; i < n; i++) { p += (s.charCodeAt(i * 3) - 60) / 10; const b = s.charCodeAt(i * 3 + 2) - 40; g.P[i] = p; g.X[i] = (s.charCodeAt(i * 3 + 1) - 40) / 5 - 10; g.B[i] = b >= 20 ? 1 : 0; g.S[i] = ((b % 20) - 9) / 15; } return g; }
  // 時間 t の所。k: 時間ののびちぢみ
  function at(g, t, o) { const u = Math.max(0, Math.min(g.n - 1.001, t / DT / g.k)), i = Math.floor(u), f = g.B[i] === g.B[i + 1] ? u - i : 0, m = (a) => a[i] + (a[i + 1] - a[i]) * f; o.p = m(g.P); o.x = m(g.X); o.slip = m(g.S); o.br = g.B[i]; o.v = ((g.P[i + 1] - g.P[i]) / DT) / g.k; o.over = t / DT / g.k > g.n; return o; }
  // p を通った時間
  function when(g, p) { let i = g.c || 0; if (i >= g.n || g.P[i] > p) i = 0; while (i < g.n - 1 && g.P[i + 1] < p) i++; g.c = i; const d = g.P[i + 1] - g.P[i]; return (i + (d > 0.01 ? Math.max(0, Math.min(1, (p - g.P[i]) / d)) : 0)) * DT * g.k; }
  const save = (id, g) => store.set(KEY(id), { kind: g.kind, color: g.color, p0: g.p0, s: g.s.join('') });
  function load(id) { const v = store.get(KEY(id), null); return v && typeof v.s === 'string' && Number.isFinite(v.p0) && v.s.length > 300 && v.s.length < 19000 && GP.KINDS.some((k) => k.id === v.kind) && /^#[0-9a-f]{6}$/i.test(v.color) ? read(v) : null; }
  // 常連 i の走り。走らせてみて、表の時間に合わせる
  const made = {};
  function house(i) { const id = GP.C.id, k = id + i; if (made[k]) return made[k]; const [name, kind, skill, cut] = WHO[i], g = rec(kind, '#5cb8ff'), r = GP.sim(skill, kind, true, Stage.seeded(i * 7 + 3), { solo: true, cut, log: (R) => push(g, R) }), q = read({ ...g, s: g.s.join('') }); q.k = GP.C.house[i] / 100 / r.t; q.name = name; return (made[k] = q); }
  return { rec, push, read, at, when, save, load, house };
})();
