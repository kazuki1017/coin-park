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

  function drawWheel() {
    const c = SIZE / 2;
    ctx.clearRect(0, 0, SIZE, SIZE);
    PRIZES.forEach((p, i) => {
      const a0 = (-90 + i * SEG) * Math.PI / 180;
      const a1 = (-90 + (i + 1) * SEG) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c - 4, a0, a1);
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((a0 + a1) / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${p.label.length > 4 ? 15 : 20}px system-ui, sans-serif`;
      ctx.fillText(p.label, c - 20, 0);
      ctx.restore();
    });
    ctx.beginPath();
    ctx.arc(c, c, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#f5c242';
    ctx.fill();
    ctx.strokeStyle = '#b9811c';
    ctx.lineWidth = 4;
    ctx.stroke();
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
    resultEl.textContent = '…';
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
      resultEl.textContent = `${p.v} コイン獲得！`;
      Sfx.win();
    } else if (p.kind === 'fever') {
      Games.pusher.startFever(12);
      needPusher = true;
      resultEl.textContent = 'FEVER 12秒（獲得2倍）！ 閉じるとプッシャーに戻ります';
    } else if (p.kind === 'shower') {
      Games.pusher.shower(12);
      needPusher = true;
      resultEl.textContent = 'コインシャワー！ 閉じるとプッシャーに戻ります';
      Sfx.win();
    } else {
      Progress.addTicket(1);
      resultEl.textContent = 'もう1回チャレンジ！（チケット +1）';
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
