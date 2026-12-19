'use strict';
function createBoardView(ctx, P) {
  const wood = document.createElement('canvas');
  wood.width = 600;
  wood.height = 600;
  const w = wood.getContext('2d');
  const gradient = w.createLinearGradient(43, 0, 557, 0);
  gradient.addColorStop(0, '#b98143');
  gradient.addColorStop(0.45, '#deb478');
  gradient.addColorStop(0.5, '#cfa066');
  gradient.addColorStop(1, '#d8ad72');
  w.fillStyle = gradient;
  w.fillRect(43, 43, 514, 514);
  let seed = 17;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 480; i++) {
    const x = 43 + random() * 514;
    w.beginPath();
    w.moveTo(x, 43);
    w.bezierCurveTo(x + random() * 9 - 4, 180, x + random() * 12 - 6, 420, x + random() * 6, 557);
    w.strokeStyle = `rgba(95,53,20,${0.02 + random() * 0.09})`;
    w.lineWidth = random() * 1.4;
    w.stroke();
  }
  w.strokeStyle = '#694c2b88';
  w.lineWidth = 1;
  for (let i = 0; i < 19; i++) {
    let p = 66 + i * 26;
    w.beginPath();
    w.moveTo(p, 66);
    w.lineTo(p, 534);
    w.moveTo(66, p);
    w.lineTo(534, p);
    w.stroke();
  }
  w.fillStyle = '#604624';
  for (const x of [144, 300, 456])
    for (const y of [144, 300, 456]) {
      w.beginPath();
      w.arc(x, y, 3, 0, Math.PI * 2);
      w.fill();
    }
  w.fillStyle = '#68421e70';
  w.fillRect(298, 43, 4, 514);
  w.fillStyle = '#f5cc8c77';
  w.fillRect(302, 43, 1, 514);
  function drawStone(s, alpha = 1, scale = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y);
    ctx.scale(scale, scale);
    ctx.shadowColor = '#0007';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 5;
    const g = ctx.createRadialGradient(-6, -7, 1, 0, 0, 20);
    g.addColorStop(0, s.team ? '#ffffff' : '#686c6c');
    g.addColorStop(0.5, s.team ? '#f0efe7' : '#292d2d');
    g.addColorStop(1, s.team ? '#b5b5a9' : '#090e0e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, P.R, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = s.team ? '#fff8' : '#6c747455';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  function drawBoard(hinges) {
    ctx.fillStyle = '#0c1512';
    ctx.fillRect(44, 53, 514, 517);
    ctx.save();
    ctx.shadowColor = '#0009';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#9a6a35';
    ctx.fillRect(43, 43, 514, 514);
    ctx.restore();
    ctx.save();
    ctx.translate(600, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(wood, 0, 0);
    ctx.restore();
    ctx.strokeStyle = '#f0c99088';
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 44, 512, 512);
    for (const obstacle of hinges ? P.hinges : []) {
      const h = { x: obstacle.x / 2, y: obstacle.y / 2, w: obstacle.w / 2, h: obstacle.h / 2 };
      ctx.save();
      ctx.shadowColor = '#0006';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 3;
      const g = ctx.createLinearGradient(h.x, 0, h.x + h.w, 0);
      g.addColorStop(0, '#6d716a');
      g.addColorStop(0.4, '#c2c1ad');
      g.addColorStop(0.55, '#898c7e');
      g.addColorStop(1, '#60665f');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(h.x, h.y, h.w, h.h, 3);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#e3e0c755';
      ctx.stroke();
      ctx.fillStyle = '#4d554c';
      ctx.fillRect(h.x + 1, 299, h.w - 2, 2);
      for (const x of [h.x + 5, h.x + h.w - 5])
        for (const y of [h.y + 3.5, h.y + h.h - 3.5]) {
          ctx.fillStyle = '#4b5149';
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#c8c8b7';
          ctx.beginPath();
          ctx.moveTo(x - 0.8, y + 0.5);
          ctx.lineTo(x + 0.8, y - 0.5);
          ctx.stroke();
        }
      ctx.restore();
    }
    ctx.scale(600 / P.SIZE, 600 / P.SIZE);
  }
  return { drawStone, drawBoard };
}
