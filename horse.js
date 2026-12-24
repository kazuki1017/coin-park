'use strict';

/*
 * ペンギンダービー（競馬）。8羽のペンギンが氷のコースを走る。単勝（1着）か複勝（3着以内）に賭ける。
 * 強さ（調子つき）から、勝つ確率を決め、オッズは、その確率に、控除率10%をかけて決める（還元率 約90%）。
 * 着順は、レースの前に決まる（強い順に勝ちやすい。レース中の応援は、結果を変えない）。
 * 応援：レース中に20回以上タップして、賭けたペンギンが当たると、配当が +10%（見た目の演出だけで、着順は変わらない）。
 */
(() => {
  const W = 360, H = 292;
  const TOP = 28, LANE_H = 29, LEFT = 92, X0 = LEFT + 8, X1 = W - 26;
  const TAKEOUT = 0.9;
  const MIN_ODDS = 1.1;
  const BETS = [10, 50, 100, 500];
  const CHEER_NEED = 20, CHEER_BONUS = 0.1;
  const LEAD = 1.8;                                   // ファンファーレのあと、ゲートが開くまでの静かな間（秒）
  const COLORS = ['#e24a2c', '#f0b93a', '#3cb7a4', '#3d8bff', '#b06cff', '#ff7ab6', '#7ad34a', '#f4ecda'];

  const RUNNERS = [
    { name: 'ピーキー', base: 1.0 }, { name: 'ブリザード', base: 1.25 }, { name: 'ユキマル', base: 0.9 }, { name: 'コオリノオウ', base: 1.4 },
    { name: 'ペンタ', base: 0.8 }, { name: 'ツララ', base: 1.1 }, { name: 'オーロラ', base: 0.7 }, { name: 'ダイヤモンド', base: 1.55 },
  ];

  const cv = $('#hrCv');
  const ctx = setupCanvas(cv, W, H);
  const el = {
    list: $('#hrList'), go: $('#hrGo'), cheer: $('#hrCheer'), skip: $('#hrSkip'), msg: $('#hrMsg'), cost: $('#hrCost'),
    in: $('#hrIn'), won: $('#hrWon'), net: $('#hrNet'), rate: $('#hrRate'), hist: $('#hrHist'), cheerN: $('#hrCheerN'),
  };

  // コース映像（horse3d.js）。lane＝これまでのレーン表示
  const viewBar = $('#hrViews');
  const VIEWS = ['tv', 'mine', 'wide', 'lane'];
  let view = store.get('coinpark.hrview', 'tv');
  if (!VIEWS.includes(view)) view = 'tv';
  let lastT = 0, glInited = false;
  const video = () => view !== 'lane' && HorseCourse.ok;
  const DISP = '"Arial Black", Impact, "Hiragino Sans", "Yu Gothic UI", Meiryo, sans-serif';
  let board = null;                                   // 直前のレースの、着順掲示板
  let photo = null;                                   // 判定写真 { cv, t, gap }

  let bet = 10, kind = 'win', pick = 3;               // kind: win = 単勝 / place = 複勝
  let race = null;                                     // 今のレース（賭ける前から用意する）
  let run = null;                                      // 走っている最中の状態
  let raf = 0;
  let raceNo = 0;
  const stats = { ins: 0, won: 0, plays: 0, hits: 0 };
  const history = [];

  const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
  const rand = (a, b) => a + Math.random() * (b - a);

  function say(text, cls = '') {
    el.msg.textContent = text;
    el.msg.className = 'msg ' + cls;
  }

  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ───── レースの用意：調子・確率・オッズ ───── */
  function placeProbs(w) {
    const n = w.length, W0 = w.reduce((a, b) => a + b, 0);
    const win = w.map((x) => x / W0), top3 = new Array(n).fill(0);
    for (let a = 0; a < n; a++) {                       // 1着・2着・3着の全部の並びを数える（8×7×6通り）
      const pa = w[a] / W0;
      top3[a] += pa;
      for (let b = 0; b < n; b++) {
        if (b === a) continue;
        const pb = pa * (w[b] / (W0 - w[a]));
        top3[b] += pb;
        for (let c = 0; c < n; c++) {
          if (c === a || c === b) continue;
          top3[c] += pb * (w[c] / (W0 - w[a] - w[b]));
        }
      }
    }
    return { win, top3 };
  }

  const toOdds = (p) => Math.max(MIN_ODDS, Math.floor((TAKEOUT / p) * 10) / 10);

  function newRace() {
    raceNo++;
    const runners = RUNNERS.map((r, i) => {
      const form = rand(0.78, 1.3);
      return { no: i + 1, name: r.name, form, str: r.base * form };
    });
    const w = runners.map((r) => Math.pow(r.str, 2.2));
    const { win, top3 } = placeProbs(w);
    runners.forEach((r, i) => { r.pWin = win[i]; r.oddsWin = toOdds(win[i]); r.oddsPlace = toOdds(top3[i]); r.w = w[i]; });
    return { runners };
  }

  // 強さに比例した確率で、1着から順に選ぶ（Plackett-Luce）
  function drawOrder(runners) {
    const left = runners.map((r) => r.no - 1);
    const order = [];
    while (left.length) {
      let x = Math.random() * left.reduce((a, i) => a + runners[i].w, 0);
      let k = 0;
      for (; k < left.length - 1; k++) { if ((x -= runners[left[k]].w) < 0) break; }
      order.push(left.splice(k, 1)[0]);
    }
    return order;
  }

  const formMark = (f) => (f >= 1.15 ? '↑' : f >= 1.03 ? '↗' : f >= 0.93 ? '→' : f >= 0.83 ? '↘' : '↓');

  /* ───── 出走表 ───── */
  function renderList() {
    const favs = [...race.runners].sort((a, b) => b.pWin - a.pWin);
    const rank = new Map(favs.map((r, i) => [r.no, i + 1]));
    el.list.replaceChildren(...race.runners.map((r) => {
      const b = h('button', 'hr-row' + (r.no === pick ? ' on' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(r.no === pick));
      b.disabled = !!run;
      const no = h('span', 'hr-no c' + (r.no - 1), String(r.no));
      b.append(no, h('b', 'hr-name', r.name), h('span', 'hr-form', `調子${formMark(r.form)}`), h('span', 'hr-pop', `${rank.get(r.no)}番人気`),
        h('span', 'hr-odds', `単${r.oddsWin.toFixed(1)}`), h('span', 'hr-odds', `複${r.oddsPlace.toFixed(1)}`));
      b.addEventListener('click', () => { if (!run) { pick = r.no; board = null; renderList(); refresh(); draw(0); } });
      return b;
    }));
  }

  function renderHist() {
    el.hist.replaceChildren(...history.slice(-8).map((x) => {
      const i = h('i', x.hit ? 'w' : 'l', String(x.winner));
      i.title = `${x.raceNo}R 1着 ${x.name}`;
      return i;
    }));
  }

  function renderStats() {
    const net = stats.won - stats.ins;
    el.in.textContent = fmt(stats.ins);
    el.won.textContent = fmt(stats.won);
    el.net.textContent = (net > 0 ? '+' : '') + fmt(net);
    el.net.style.color = net > 0 ? 'var(--ok)' : net < 0 ? 'var(--danger)' : '';
    el.rate.textContent = stats.plays ? `${Math.round((stats.hits / stats.plays) * 100)}%` : '–';
  }

  function refresh() {
    el.cost.textContent = fmt(bet);
    el.go.disabled = !!run || Wallet.get() < bet; el.go.hidden = !!run;
    $$('.chip[data-hrbet]').forEach((b) => { b.classList.toggle('active', Number(b.dataset.hrbet) === bet); b.disabled = !!run; });
    $$('.seg[data-hrkind]').forEach((b) => { b.classList.toggle('active', b.dataset.hrkind === kind); b.disabled = !!run; });
  }

  /* ───── 描画 ───── */
  function draw(t) {
    lastT = t;
    if (video()) drawVideo(t); else drawLane(t);
  }

  // コース映像：3D は HorseCourse が描き、この 2D のキャンバスは、上にかさねる表示（順位・残り距離）だけ
  function drawVideo(t) {
    const p = race.runners.map((_, i) => (run ? posAt(run, i, t) : 0));
    const lead = Math.max(...p);
    const over = !!run && t > run.finish[run.order[3]] + 0.5;
    if (run || !board) HorseCourse.render({ t, p, fin: run ? run.finish : null, order: run ? run.order : null, running: !!run && t >= 0, over, pick: pick - 1 });
    ctx.clearRect(0, 0, W, H);
    if (!run && board) { drawBoard(); return; }
    // 1着と2着の差が小さければ、1着が線に触れた瞬間を撮る
    if (run && !photo && t >= run.finish[run.order[0]]) {
      const gap = run.finish[run.order[1]] - run.finish[run.order[0]], pc = document.createElement('canvas');
      photo = { cv: gap < 0.24 && HorseCourse.photo(pc) ? pc : null, t, gap };
      if (photo.cv) Sfx.tick();
    }
    const outline = (text, x, y) => { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,20,40,.85)'; ctx.strokeText(text, x, y); ctx.fillText(text, x, y); };
    ctx.font = `900 13px ${DISP}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f4ecda';
    ctx.textAlign = 'left';
    outline(`第${raceNo}レース　1200m`, 8, 14);
    ctx.textAlign = 'right';
    outline(!run ? '' : t < 0 ? 'ゲートイン' : lead >= 1 ? 'ゴール' : `残り ${Math.max(0, Math.round((1 - lead) * 1200))}m`, W - 8, 14);

    // 順位の帯（左が先頭）
    const order = p.map((_, i) => i).sort((a, b) => (p[b] - p[a]) || (run ? run.finish[a] - run.finish[b] : a - b));
    ctx.textAlign = 'center';
    ctx.font = '800 11px system-ui, sans-serif';
    order.forEach((i, k) => {
      const x = 18 + k * 25, y = H - 14;
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[i]; ctx.fill();
      ctx.lineWidth = i === pick - 1 ? 3 : 1.5;
      ctx.strokeStyle = i === pick - 1 ? '#f0b93a' : '#15120f'; ctx.stroke();
      ctx.fillStyle = '#15120f';
      ctx.fillText(String(i + 1), x, y + 1);
    });

    if (photo && photo.cv && t - photo.t < 2.4) drawPhoto(t - photo.t);

    // 応援の火花：賭けたペンギンの頭の上
    if (run && run.sparks.length) {
      const sp = HorseCourse.screenPos(run.pick - 1);
      ctx.fillStyle = '#ffe27a';
      ctx.font = '800 14px system-ui, sans-serif';
      for (const s of run.sparks) {
        ctx.globalAlpha = Math.max(0, 1 - (t - s.t) / 0.7);
        ctx.fillText('★', sp.x + ((s.t * 37) % 1 - 0.5) * 34, sp.y - (t - s.t) * 26);
      }
      ctx.globalAlpha = 1;
    }
  }

  // 判定写真：白いふちの印画紙。1着の鼻先に、赤い線
  function drawPhoto(s) {
    const k = Math.min(1, s / 0.22), e = 1 - Math.pow(1 - k, 3), w = 190, h = 119, a = s > 2.1 ? (2.4 - s) / 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.translate(W - 112, 88 - (1 - e) * 130);
    ctx.rotate(0.035);
    ctx.fillStyle = 'rgba(8,14,22,.45)'; ctx.fillRect(-w / 2 - 4, -h / 2 - 2, w + 16, h + 36);
    ctx.fillStyle = '#f3efe4'; ctx.fillRect(-w / 2 - 7, -h / 2 - 7, w + 14, h + 36);
    ctx.drawImage(photo.cv, -w / 2, -h / 2, w, h);
    ctx.fillStyle = '#c4291a'; ctx.fillRect(-0.8, -h / 2, 1.6, h);
    ctx.fillStyle = '#231a14'; ctx.font = `900 13px ${DISP}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('写真判定', -w / 2, h / 2 + 15);
    ctx.textAlign = 'right';
    ctx.fillText(photo.gap < 0.15 ? 'ハナ差' : photo.gap < 0.19 ? 'アタマ差' : 'クビ差', w / 2, h / 2 + 15);
    ctx.restore();
  }

  // 着順掲示板：電球の数字。いちばん下に、当たった式別と倍率
  function drawBoard() {
    const b = board, x0 = 10, y0 = 10, w = 128, rh = 25, h = rh * 5 + 58;
    ctx.save();
    ctx.fillStyle = '#0d1512'; ctx.fillRect(x0, y0, w, h);
    ctx.lineWidth = 3; ctx.strokeStyle = '#b9b3a2'; ctx.strokeRect(x0, y0, w, h);
    ctx.textBaseline = 'middle';
    ctx.font = `900 11px ${DISP}`; ctx.textAlign = 'left'; ctx.fillStyle = '#e9e2cd';
    ctx.fillText(`${b.no}R`, x0 + 9, y0 + 14);
    ctx.fillStyle = '#c4291a'; ctx.fillRect(x0 + w - 48, y0 + 5, 40, 18); ctx.fillStyle = '#fff2dc'; ctx.textAlign = 'center'; ctx.fillText('確定', x0 + w - 28, y0 + 15);
    b.rows.forEach((r, k) => {
      const y = y0 + 40 + k * rh;
      ctx.fillStyle = '#e9e2cd'; ctx.font = `900 13px ${DISP}`; ctx.textAlign = 'center'; ctx.fillText(String(k + 1), x0 + 15, y);
      ctx.fillStyle = COLORS[r.no - 1]; ctx.beginPath(); ctx.arc(x0 + 38, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#15120f'; ctx.font = `900 11px ${DISP}`; ctx.fillText(String(r.no), x0 + 38, y + 1);
      ctx.fillStyle = r.no === b.pick ? '#ffd46a' : '#e9e2cd'; ctx.font = `700 11px ${DISP}`; ctx.textAlign = 'left'; ctx.fillText(r.name, x0 + 53, y + 1, w - 60);
    });
    ctx.fillStyle = '#ffb03a'; ctx.font = `900 12px ${DISP}`; ctx.textAlign = 'left';
    ctx.fillText(`単 ${b.win.toFixed(1)}`, x0 + 10, y0 + h - 13);
    ctx.textAlign = 'right'; ctx.fillText(`複 ${b.place.toFixed(1)}`, x0 + w - 10, y0 + h - 13);
    ctx.restore();
  }

  function drawLane(t) {
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a2a4a');
    bg.addColorStop(1, '#0a1c33');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#9fc3e6';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`第${raceNo}レース　ペンギンダービー`, 8, 14);

    race.runners.forEach((r, i) => {
      const y = TOP + i * LANE_H;
      ctx.fillStyle = i % 2 ? 'rgba(190,230,255,.10)' : 'rgba(190,230,255,.18)';
      ctx.fillRect(LEFT, y, W - LEFT, LANE_H);
      if (r.no === pick) {
        ctx.strokeStyle = '#f0b93a';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, y + 1, W - 2, LANE_H - 2);
      }
      ctx.fillStyle = COLORS[i];
      ctx.beginPath();
      ctx.arc(14, y + LANE_H / 2, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#15120f';
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(r.no), 14, y + LANE_H / 2 + 1);
      ctx.fillStyle = '#e8f2ff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(r.name, 29, y + LANE_H / 2 + 1);
    });

    // スタートとゴール
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(X0 - 3, TOP, 2, LANE_H * 8);
    for (let k = 0; k < LANE_H * 8; k += 8) {
      ctx.fillStyle = (k / 8) % 2 ? '#f4ecda' : '#15120f';
      ctx.fillRect(X1 + 14, TOP + k, 6, 8);
    }

    // ペンギン
    ctx.textAlign = 'center';
    race.runners.forEach((r, i) => {
      const p = run ? posAt(run, i, t) : 0;
      const x = X0 + p * (X1 - X0);
      const y = TOP + i * LANE_H + LANE_H / 2 + 1;
      ctx.save();
      ctx.translate(x, y);
      if (run && p < 1) ctx.rotate(Math.sin(t * 14 + i * 1.7) * 0.18);
      drawPenguin(ctx, 0, 0, 24, { scarf: COLORS[i] });
      ctx.restore();
      if (run && run.finish[i] <= t) {
        const rk = run.order.indexOf(i) + 1;
        ctx.fillStyle = rk <= 3 ? '#f0b93a' : '#9fc3e6';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.fillText(`${rk}着`, X1 + 4 - 14, y - 11);
      }
    });

    // 応援の火花
    if (run && run.sparks.length) {
      ctx.fillStyle = '#ffe27a';
      ctx.font = '800 14px system-ui, sans-serif';
      for (const s of run.sparks) {
        ctx.globalAlpha = Math.max(0, 1 - (t - s.t) / 0.7);
        ctx.fillText('★', s.x + (s.t - t) * 0, s.y - (t - s.t) * 26);
      }
      ctx.globalAlpha = 1;
    }
  }

  function posAt(r, i, t) {
    const T = r.finish[i];
    const u = Math.min(1, Math.max(0, t / T));
    if (u >= 1) return 1;
    return u + r.amp[i] * Math.sin(r.k[i] * Math.PI * u + r.ph[i]) * u * (1 - u) * 4;
  }

  /* ───── レースの進行 ───── */
  function start() {
    if (run || Wallet.get() < bet) return;
    if (!Wallet.spend(bet, 'horse')) { say('コインが足りません。', 'lose'); return; }
    SharedJP.bet(bet, 'horse');
    stats.ins += bet; stats.plays++;
    renderStats();

    const order = drawOrder(race.runners);
    const finish = new Array(8).fill(0);
    let t = rand(7.2, 8.2);
    order.forEach((idx, k) => {
      if (k > 0) t += rand(0.12, 0.55);
      finish[idx] = t;
    });
    board = null; photo = null;
    run = {
      t0: performance.now() + LEAD * 1000, order, finish, bet, kind, pick,
      amp: finish.map(() => rand(0.04, 0.1)), k: finish.map(() => 2 + Math.floor(Math.random() * 3)), ph: finish.map(() => rand(0, 6.28)),
      sparks: [], cheers: 0, said: 0, settled: false, timers: [],
    };
    el.skip.hidden = false;
    el.cheer.hidden = false;
    el.cheerN.textContent = '0';
    say('ファンファーレ');
    Sfx.fanfare();
    run.timers.push(setTimeout(() => {
      say('スタート　連打で応援（コースを押してもOK）');
      Sfx.gate();
      Sfx.hoof(true);
    }, LEAD * 1000));
    try { Progress.event('racePlay'); Progress.addXp(2); } catch { /* 進行状況が使えなくても遊べる */ }
    renderList();
    refresh();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!run) return;
    const t = (now - run.t0) / 1000;
    draw(t);
    commentary(t);
    if (t >= run.finish[run.order[7]] + (photo && photo.cv ? 1.4 : 0.9)) { settle(); return; }
    raf = requestAnimationFrame(frame);
  }

  function leaderAt(t) {
    let best = 0, bp = -1;
    race.runners.forEach((_, i) => { const p = posAt(run, i, t); if (p > bp) { bp = p; best = i; } });
    return race.runners[best];
  }

  function commentary(t) {
    const total = run.finish[run.order[0]];
    const stage = t < total * 0.3 ? 1 : t < total * 0.65 ? 2 : t < total * 0.9 ? 3 : 4;
    if (stage <= run.said) return;
    run.said = stage;
    const L = leaderAt(t);
    if (stage === 2) say(`先頭 ${L.no}番 ${L.name}`);
    else if (stage === 3) say(`最終コーナー　先頭 ${L.no}番 ${L.name}`);
    else if (stage === 4) { say('ゴール前'); Thrill.on(2); }
  }

  function settle() {
    if (!run || run.settled) return;
    run.settled = true; Thrill.off();
    cancelAnimationFrame(raf);
    const r = run;
    r.timers.forEach(clearTimeout);
    Sfx.hoof(false);
    Sfx.crowd(0.26);
    const winner = race.runners[r.order[0]];
    const mine = race.runners[r.pick - 1];
    const rank = r.order.indexOf(r.pick - 1) + 1;
    const hit = r.kind === 'win' ? rank === 1 : rank <= 3;
    const odds = r.kind === 'win' ? mine.oddsWin : mine.oddsPlace;
    let pay = 0, bonus = 0;
    if (hit) {
      pay = Math.floor(r.bet * odds);
      if (r.cheers >= CHEER_NEED) { bonus = Math.floor(pay * CHEER_BONUS); pay += bonus; }
    }

    draw(r.finish[r.order[7]] + 1);
    board = { no: raceNo, pick: r.pick, win: winner.oddsWin, place: winner.oddsPlace, rows: r.order.slice(0, 5).map((i) => ({ no: race.runners[i].no, name: race.runners[i].name })) };
    history.push({ raceNo, winner: winner.no, name: winner.name, hit });
    if (hit) stats.hits++;
    stats.won += pay;
    run = null;
    el.skip.hidden = true;
    el.cheer.hidden = true;

    const top3 = r.order.slice(0, 3).map((i, k) => `${k + 1}着 ${race.runners[i].no}番`).join('　');
    if (hit) {
      Wallet.add(pay, 'horse');
      Ranking.hit('horse', pay - r.bet, r.bet);
      try {
        Progress.event('raceWin');
        if (r.kind === 'win') Progress.event('longshot', Math.floor(odds));
        Progress.event('won', pay);
        Progress.addXp(6 + Math.min(20, Math.floor(odds)));
      } catch { /* 同上 */ }
      if (odds >= 10) { Sfx.bigWin(); Haptics.buzz([60, 40, 60, 40, 140]); } else { Sfx.win(); Haptics.buzz(30); }
      say(`${top3}　的中　${mine.name} ${rank}着　+${fmt(pay)}` + (bonus ? `（応援ボーナス +${fmt(bonus)}）` : ''), 'win');
    } else {
      Sfx.lose();
      say(`${top3}　${mine.name} ${rank}着　ハズレ`, 'lose');
    }
    renderStats();
    renderHist();
    race = newRace();                                  // 次のレースの出走表（画面のコースは、ゴールの様子のまま残す）
    renderList();
    refresh();
    if (video()) drawVideo(0);
    Drama.settle('horse', r.bet, pay);
  }

  // タブを離れる・ページを閉じるときは、レースを、すぐ終わらせて、配当を確定させる
  function settleNow() { if (run) settle(); }

  /* ───── 操作 ───── */
  $$('.chip[data-hrbet]').forEach((b) => b.addEventListener('click', () => { if (!run) { bet = Number(b.dataset.hrbet); refresh(); } }));
  $$('.seg[data-hrkind]').forEach((b) => b.addEventListener('click', () => { if (!run) { kind = b.dataset.hrkind; refresh(); } }));
  el.go.addEventListener('click', start);
  el.skip.addEventListener('click', settleNow);
  function cheer() {
    if (!run || performance.now() < run.t0) return;
    run.cheers++;
    el.cheerN.textContent = String(run.cheers);
    const t = (performance.now() - run.t0) / 1000;
    const p = posAt(run, run.pick - 1, t);
    run.sparks.push({ x: X0 + p * (X1 - X0), y: TOP + (run.pick - 1) * LANE_H + 6, t });
    if (run.sparks.length > 12) run.sparks.shift();
    Sfx.tick();
    if (run.cheers === CHEER_NEED) { Sfx.power(); Toast.show('応援ボーナス　的中なら配当+10%', 2200); }
  }
  el.cheer.addEventListener('pointerdown', (e) => { e.preventDefault(); cheer(); });
  $('#hrBox').addEventListener('pointerdown', cheer);
  window.addEventListener('keydown', (e) => {          // 1〜8: ペンギンを選ぶ / スペース: スタート、レース中は応援
    if (!el.list.offsetParent || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (/^Digit[1-8]$/.test(e.code)) { if (!run) { pick = Number(e.code[5]); board = null; renderList(); refresh(); draw(0); } }
    else if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); if (run) cheer(); else start(); }
  });
  function applyView() {
    if (view !== 'lane' && !HorseCourse.ok) view = 'lane';
    const vid = video();
    if (vid) HorseCourse.setMode(view);
    else { HorseCourse.hide(); $('#hrBox').classList.remove('gl'); }
    $$('.chip[data-hrview]').forEach((b) => { const on = b.dataset.hrview === view; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    draw(lastT);
  }
  $$('.chip[data-hrview]').forEach((b) => b.addEventListener('click', () => {
    view = b.dataset.hrview;
    store.set('coinpark.hrview', view);
    if (view !== 'lane') HorseCourse.show();
    applyView();
  }));
  Wallet.onChange(() => { if (race) refresh(); });
  window.addEventListener('pagehide', settleNow);

  race = newRace();
  renderList();
  renderStats();
  refresh();
  draw(0);

  registerGame('horse', {
    show() {
      if (!glInited) { glInited = true; viewBar.hidden = !HorseCourse.init(COLORS); }          // 3D は、このタブを開くまで用意しない
      if (view !== 'lane') HorseCourse.show();
      applyView();
      refresh();
    },
    hide() { settleNow(); HorseCourse.hide(); },
  });
})();
