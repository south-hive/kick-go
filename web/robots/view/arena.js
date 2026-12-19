'use strict';
function drawArena(ctx, world, paused, tickSeconds) {
  ctx.clearRect(0, 0, 800, 800);
  ctx.fillStyle = '#0c1c27';
  ctx.fillRect(0, 0, 800, 800);
  ctx.strokeStyle = '#73b2b414';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 800; p += 40) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 800);
    ctx.moveTo(0, p);
    ctx.lineTo(800, p);
    ctx.stroke();
  }
  ctx.strokeStyle = '#69979866';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, 786, 786);
  ctx.strokeStyle = '#72b8b42a';
  ctx.beginPath();
  ctx.arc(400, 400, 120, 0, Math.PI * 2);
  ctx.moveTo(375, 400);
  ctx.lineTo(425, 400);
  ctx.moveTo(400, 375);
  ctx.lineTo(400, 425);
  ctx.stroke();
  if (!world) return;
  if (world.ticks * tickSeconds > 45) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 800, 800);
    ctx.arc(400, 400, world.safeRadius, 0, Math.PI * 2, true);
    ctx.fillStyle = '#e1744b24';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.arc(400, 400, world.safeRadius, 0, Math.PI * 2);
    ctx.strokeStyle = '#ff9d60';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 7]);
    ctx.stroke();
    ctx.restore();
  }
  for (const bullet of world.bullets) {
    ctx.strokeStyle = world.bots[bullet.owner].color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bullet.x - bullet.vx * 0.025, bullet.y - bullet.vy * 0.025);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
    ctx.fillStyle = '#fff6d5';
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const bot of world.bots) {
    ctx.save();
    ctx.translate(bot.x, bot.y);
    if (bot.hp <= 0) {
      ctx.strokeStyle = '#82929366';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.lineTo(12, 12);
      ctx.moveTo(-12, 12);
      ctx.lineTo(12, -12);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (bot.shield) {
      ctx.fillStyle = bot.color + '22';
      ctx.strokeStyle = bot.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.save();
    ctx.rotate(bot.angle);
    ctx.fillStyle = '#080f15';
    ctx.fillRect(-20, -21, 40, 10);
    ctx.fillRect(-20, 11, 40, 10);
    ctx.strokeStyle = '#50666c';
    ctx.lineWidth = 2;
    for (let x = -16; x < 20; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -21);
      ctx.lineTo(x, -11);
      ctx.moveTo(x, 11);
      ctx.lineTo(x, 21);
      ctx.stroke();
    }
    ctx.fillStyle = bot.color;
    ctx.beginPath();
    ctx.roundRect(-18, -13, 36, 26, 5);
    ctx.fill();
    ctx.fillStyle = '#132b35';
    ctx.fillRect(-11, -9, 15, 18);
    ctx.restore();
    ctx.save();
    ctx.rotate(bot.turret);
    ctx.fillStyle = '#b6d5d0';
    ctx.fillRect(0, -4, 29, 8);
    ctx.fillStyle = bot.color;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#172e37';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#081820';
    ctx.fillRect(-24, -38, 48, 5);
    ctx.fillStyle = bot.color;
    ctx.fillRect(-24, -38, (48 * bot.hp) / 100, 5);
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e0efe9';
    ctx.fillText(`${bot.id + 1} · ${bot.name.slice(0, 9)}`, 0, 43);
    ctx.restore();
  }
  if (paused) {
    ctx.fillStyle = '#08182066';
    ctx.fillRect(0, 0, 800, 800);
    ctx.fillStyle = '#ddf4ea';
    ctx.font = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Ⅱ 일시정지', 400, 400);
  }
}
