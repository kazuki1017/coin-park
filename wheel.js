'use strict';

/* ラッキーホイール：レベルアップ・ミッションなどで貯まるチケットで回す */
(() => {
  const modal = $('#wheelModal');
  const cvEl = $('#wheelCv');
  const spinBtn = $('#wheelSpin');
  const closeBtn = $('#wheelClose');
  const resultEl = $('#wheelResult');
  const ticketEl = $('#wheelTickets');
  const SIZE = 280;
  const ctx = setupCanvas(cvEl, SIZE, SIZE);

  // 時計回りに、真上から順に並ぶ
  const PRIZES = [
    { label: '+10', w: 30, kind: 'coin', v: 10, color: '#3b2f7a' },
    { label: 'FEVER', w: 11, kind: 'fever', color: '#a8203a' },
    { label: '+20', w: 24, kind: 'coin', v: 20, color: '#2c5f8a' },
    { label: 'SHOWER', w: 11, kind: 'shower', color: '#0f6b57' },
    { label: '+30', w: 14, kind: 'coin', v: 30, color: '#3b2f7a' },
    { label: 'もう1回', w: 6, kind: 'again', color: '#2c5f8a' },
    { label: '+50', w: 8, kind: 'coin', v: 50, color: '#7a5a12' },
    { label: '+100', w: 2, kind: 'coin', v: 100, color: '#a8203a' },
  ];
  const SEG = 360 / PRIZES.length;

  let rot = 0;
  let spinning = false;
  let needPusher = false;
  let opener = null;

  const { INK, FONT, wood, letters } = Pusher3D.kit;
  const PAINT = [INK.red, INK.cream, INK.teal, INK.gold];

  function drawWheel() {
    const c = SIZE / 2;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save(); ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.clip(); wood(ctx, SIZE, SIZE, 19, '#5a351e'); ctx.restore();
    PRIZES.forEach((p, i) => {
      const a0 = (-90 + i * SEG) * Math.PI / 180;
      const a1 = (-90 + (i + 1) * SEG) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c - 15, a0, a1);
      ctx.closePath();
      ctx.globalAlpha = 0.93;                              // 板の木目が、塗料の下に、うすく見える
      ctx.fillStyle = PAINT[i % 4];
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = INK.brown;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((a0 + a1) / 2);
      const dark = i % 4 === 0 || i % 4 === 2;
      letters(ctx, p.label, c - 62, 0, p.label.length > 4 ? 17 : 24, dark ? INK.cream : INK.red, dark ? INK.brown : INK.cream, dark ? null : INK.brown);
      ctx.restore();
    });
    for (let i = 0; i < PRIZES.length * 3; i++) {           // 針が当たる、真ちゅうの釘
      const a = (i / (PRIZES.length * 3)) * Math.PI * 2 - Math.PI / 2, x = c + Math.cos(a) * (c - 8), y = c + Math.sin(a) * (c - 8);
      ctx.fillStyle = 'rgba(20,10,4,.6)'; ctx.beginPath(); ctx.arc(x + 1, y + 1.5, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d2a24c'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fbe6b0'; ctx.beginPath(); ctx.arc(x - 1.2, y - 1.2, 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(c, c, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#b98836';
    ctx.fill();
    ctx.strokeStyle = INK.brown;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#edcb80'; ctx.beginPath(); ctx.arc(c - 2, c - 2, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK.brown; ctx.fillRect(c - 9, c - 1.6, 18, 3.2);
  }

  function roll() {
    const total = PRIZES.reduce((a, p) => a + p.w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < PRIZES.length; i++) { if ((r -= PRIZES[i].w) < 0) return i; }
    return 0;
  }

  function renderTickets() {
    ticketEl.textContent = Progress.tickets;
    const has = Progress.tickets > 0;
    if (!spinning) spinBtn.disabled = !has;
    $$('.wheel-tickets').forEach((e) => { e.textContent = Progress.tickets; });
  }

  function spin() {
    if (spinning) return;
    if (!Progress.useTicket()) {
      resultEl.textContent = 'チケットがありません。レベルアップやミッションで手に入ります。';
      return;
    }
    spinning = true;
    spinBtn.disabled = true;
    closeBtn.disabled = true;
    resultEl.textContent = '回転中';
    renderTickets();

    const idx = roll();
    const center = (idx + 0.5) * SEG;
    const jitter = (Math.random() - 0.5) * SEG * 0.6;
    const desired = (((-(center + jitter)) % 360) + 360) % 360;
    const cur = ((rot % 360) + 360) % 360;
    rot += 360 * 5 + ((desired - cur + 360) % 360);
    cvEl.style.transform = `rotate(${rot}deg)`;

    for (let i = 0; i < 26; i++) {
      setTimeout(() => Sfx.wheelTick(), 4000 * (1 - Math.pow(1 - i / 26, 2)));
    }
    setTimeout(() => finish(PRIZES[idx]), 4300);
  }

  function finish(p) {
    spinning = false;
    closeBtn.disabled = false;
    needPusher = false;
    if (p.kind === 'coin') {
      Wallet.add(p.v, 'gift');
      resultEl.textContent = `+${p.v} コイン`;
      Sfx.win();
    } else if (p.kind === 'fever') {
      Games.pusher.startFever(12);
      needPusher = true;
      resultEl.textContent = 'FEVER 12秒（獲得2倍）';
    } else if (p.kind === 'shower') {
      Games.pusher.shower(12);
      needPusher = true;
      resultEl.textContent = 'コインシャワー';
      Sfx.win();
    } else {
      Progress.addTicket(1);
      resultEl.textContent = 'チケット +1';
      Sfx.levelUp();
    }
    Progress.addXp(3);
    Haptics.buzz(p.kind === 'coin' && p.v >= 50 ? [40, 30, 40, 30, 80] : 30);
    renderTickets();
  }

  function open() {
    opener = document.activeElement;
    modal.hidden = false;
    resultEl.textContent = Progress.tickets > 0 ? 'ホイールを回そう！' : 'チケットがありません。レベルアップやミッションで手に入ります。';
    renderTickets();
    (spinBtn.disabled ? closeBtn : spinBtn).focus();
  }

  function close() {
    if (spinning) return;
    modal.hidden = true;
    if (opener && opener.focus) opener.focus();
    if (needPusher) { needPusher = false; App.select('pusher'); }
  }

  spinBtn.addEventListener('click', spin);
  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });
  $$('[data-open-wheel]').forEach((b) => b.addEventListener('click', open));
  Progress.onChange(renderTickets);

  drawWheel();
  renderTickets();
})();
