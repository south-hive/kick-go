'use strict';
function createFlightScene(canvas, M, damianeArt, picture, number) {
  const ctx = canvas.getContext('2d');
  let width = 1,
    height = 1,
    particles = [],
    heroPitch = 0;
  function resize() {
    const box = canvas.getBoundingClientRect(),
      ratio = Math.min(devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  function burst(x, y, color, count) {
    for (let i = 0; i < count; i++)
      particles.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: Math.random() * 45, life: 0.7, color });
    if (particles.length > 100) particles.splice(0, particles.length - 100);
  }
  function polygon(points, fill, stroke) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // Simplified from Pearl Abyss's March 2025 Damiane promotional portrait:
  // long dark waves and crown braid, silver armor with gold trim, pale sleeves.
  function drawDamiane(flying, flutter) {
    ctx.shadowColor = 'transparent';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Long hair flows behind the head instead of Kliff's short-haired outline.
    polygon(
      [
        [-5, -37],
        [-14, -29],
        [-14, -14],
        [-25, -4 + flutter],
        [-23, 6],
        [-35, 16 + flutter],
        [-18, 13],
        [-8, 4],
        [2, -20],
      ],
      '#10171d',
      '#455058',
    );
    polygon(
      [
        [-7, -3],
        [-22, 11],
        [-28, 25 + flutter],
        [-9, 20],
        [5, 9],
      ],
      '#cbc7af',
      '#8b805c',
    );
    ctx.strokeStyle = '#33383a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-3, 9);
    ctx.lineTo(flying ? -17 : -5, flying ? 17 : 24);
    ctx.lineTo(flying ? -28 : -11, flying ? 17 : 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, 9);
    ctx.lineTo(flying ? -3 : 8, flying ? 23 : 24);
    ctx.lineTo(flying ? -15 : 13, flying ? 27 : 28);
    ctx.stroke();
    polygon(
      [
        [-7, -17],
        [7, -17],
        [11, -6],
        [7, 8],
        [10, 14],
        [-9, 14],
        [-5, 3],
        [-9, -7],
      ],
      '#aeb9b6',
      '#d2b367',
    );
    polygon(
      [
        [-5, -14],
        [3, -15],
        [6, -5],
        [2, 5],
        [-3, 5],
      ],
      '#4b5556',
      '#b99a51',
    );
    ctx.strokeStyle = '#e0c679';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(5, 0);
    ctx.moveTo(5, -10);
    ctx.lineTo(-4, 0);
    ctx.stroke();
    // Pale sleeve, gilded gauntlet, and a broad engraved shoulder plate.
    ctx.strokeStyle = '#d4d1bd';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(7, -10);
    ctx.lineTo(flying ? 19 : 14, flying ? -2 : 4);
    ctx.lineTo(flying ? 27 : 10, flying ? -5 : 12);
    ctx.stroke();
    polygon(
      [
        [4, -20],
        [13, -19],
        [19, -12],
        [15, -6],
        [6, -9],
        [1, -14],
      ],
      '#a9b4b3',
      '#e6c572',
    );
    polygon(
      [
        [6, -18],
        [14, -16],
        [16, -12],
        [11, -10],
        [6, -13],
      ],
      '#515e60',
      '#bfa057',
    );
    ctx.fillStyle = '#e7cb7d';
    ctx.beginPath();
    ctx.arc(10, -14, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-7, 6, 15, 3);
    ctx.fillStyle = '#547b77';
    ctx.beginPath();
    ctx.arc(1, 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
    polygon(
      [
        [-3, -23],
        [-3, -17],
        [6, -17],
        [7, -23],
      ],
      '#bda08a',
    );
    ctx.fillStyle = '#d3b5a0';
    ctx.beginPath();
    ctx.ellipse(3, -28, 6.5, 9, 0.08, 0, Math.PI * 2);
    ctx.fill();
    polygon(
      [
        [-5, -27],
        [-8, -33],
        [-4, -39],
        [4, -41],
        [11, -36],
        [11, -29],
        [7, -34],
        [1, -35],
        [-3, -31],
        [-3, -21],
        [-8, -14],
        [-7, -25],
      ],
      '#141a20',
      '#3e474e',
    );
    // Crown braid catches just enough light to read as black hair at game scale.
    ctx.strokeStyle = '#51545a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -34);
    ctx.quadraticCurveTo(0, -42, 8, -35);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#252b31';
      ctx.beginPath();
      ctx.ellipse(-3 + i * 2.7, -36 - Math.sin((i / 3) * Math.PI) * 2, 1.8, 1, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#4a5157';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-10, -27);
    ctx.bezierCurveTo(-15, -17, -8, -8, -22, 4 + flutter);
    ctx.bezierCurveTo(-28, 9, -18, 11, -28, 16 + flutter);
    ctx.stroke();
    ctx.fillStyle = '#283b35';
    ctx.fillRect(6, -29, 2, 1);
    ctx.strokeStyle = '#8e6254';
    ctx.beginPath();
    ctx.moveTo(5, -23);
    ctx.lineTo(8, -23);
    ctx.stroke();
    ctx.strokeStyle = '#ddc17e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, -26);
    ctx.lineTo(-3, -19);
    ctx.stroke();
    ctx.fillStyle = '#dbcdb0';
    ctx.beginPath();
    ctx.arc(-3, -18, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  function hero(x, y, now, dt, run, character, diving) {
    ctx.save();
    ctx.translate(x, y);
    const damian = character === 'damian';
    const flying = run.phase === 'flying',
      flutter = Math.sin(now / 110) * 4;
    const targetPitch = flying ? -run.pitch : 0;
    heroPitch += (targetPitch - heroPitch) * (1 - Math.exp(-10 * dt));
    ctx.rotate(heroPitch);
    ctx.shadowColor = '#15272280';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 4;
    if (flying) {
      ctx.save();
      ctx.scale(1, diving ? 0.3 : run.gliding ? 1 : 0.85);
      polygon(
        [
          [-2, -8],
          [-63, -34 + flutter],
          [-48, -3],
          [-55, -11],
          [-30, 10],
          [-37, 1],
          [-14, 16],
          [10, 3],
        ],
        '#15252c',
        '#728582',
      );
      polygon(
        [
          [5, -9],
          [26, -43 - flutter],
          [43, -56],
          [35, -32],
          [52, -41],
          [31, -10],
          [41, -19],
          [18, 12],
        ],
        '#25353c',
        '#839090',
      );
      ctx.restore();
    }
    if (damian && damianeArt.complete && damianeArt.naturalWidth) {
      ctx.shadowColor = 'transparent';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (flying) ctx.drawImage(damianeArt, 620, 40, 1000, 850, -75, -72, 120, 102);
      else ctx.drawImage(damianeArt, 100, 0, 520, 971, -24, -76, 55, 103);
    } else if (damian) drawDamiane(flying, flutter);
    else {
      polygon(
        [
          [-7, -14],
          [-20, 5],
          [-40, 14 + flutter],
          [-22, 20],
          [-10, 10],
          [6, -1],
        ],
        '#823c32',
        '#a5664c',
      );
      ctx.shadowColor = 'transparent';
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#26302f';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-3, 8);
      ctx.lineTo(flying ? -17 : -6, flying ? 16 : 26);
      ctx.lineTo(flying ? -28 : -13, flying ? 15 : 26);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(5, 8);
      ctx.lineTo(flying ? -4 : 8, flying ? 24 : 27);
      ctx.lineTo(flying ? -15 : 14, flying ? 27 : 27);
      ctx.stroke();
      polygon(
        [
          [-8, -15],
          [9, -13],
          [13, 8],
          [-6, 13],
        ],
        '#60706d',
        '#b0b6a2',
      );
      polygon(
        [
          [-9, -17],
          [-14, -10],
          [-3, -6],
          [7, -12],
          [12, -10],
          [10, -19],
          [2, -22],
        ],
        '#a2a99a',
      );
      ctx.strokeStyle = '#768078';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(8, -8);
      ctx.lineTo(flying ? 21 : 15, flying ? -1 : 7);
      ctx.lineTo(flying ? 27 : 9, flying ? -4 : 11);
      ctx.stroke();
      ctx.fillStyle = '#c29a79';
      ctx.beginPath();
      ctx.ellipse(3, -27, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      polygon(
        [
          [-5, -29],
          [-2, -37],
          [6, -37],
          [12, -31],
          [6, -32],
          [7, -26],
          [3, -30],
        ],
        '#333735',
      );
      polygon(
        [
          [0, -24],
          [9, -25],
          [8, -18],
          [4, -17],
        ],
        '#46483d',
      );
      ctx.fillStyle = '#d0b17c';
      ctx.fillRect(-7, 4, 18, 3);
      ctx.fillStyle = '#a47c45';
      ctx.fillRect(1, 3, 4, 5);
      ctx.strokeStyle = '#bbc4b3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -19);
      ctx.lineTo(-22, 19);
      ctx.stroke();
      ctx.strokeStyle = '#d5b278';
      ctx.beginPath();
      ctx.moveTo(-17, -8);
      ctx.lineTo(-7, -4);
      ctx.stroke();
    }
    if (run.boostTrail > 0) {
      ctx.globalAlpha = run.boostTrail;
      polygon(
        [
          [-14, -5],
          [-92 + flutter, 6],
          [-17, 11],
        ],
        '#84e4d4',
      );
    }
    ctx.restore();
  }
  function draw(now, dt, run, drag, character, diving, angleDegrees) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const zone = M.region(run.x),
      unit = width < 500 ? 0.85 : 1.15;
    const ground = height * 0.88 + Math.max(0, run.y * unit - height * 0.57);
    const camera = run.x - (width * 0.25) / unit,
      sx = (x) => (x - camera) * unit,
      sy = (y) => ground - y * unit;
    ctx.fillStyle = zone.sky;
    ctx.fillRect(0, 0, width, height);
    if (picture.complete && picture.naturalWidth) {
      const ratio = Math.max(height / picture.naturalHeight, width / picture.naturalWidth);
      const w = picture.naturalWidth * ratio,
        h = picture.naturalHeight * ratio;
      ctx.drawImage(picture, -(w - width) * Math.min(run.x / M.GOAL, 1), Math.min(0, (height - h) / 2), w, h);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, '#142e3750');
    shade.addColorStop(0.5, '#1b352200');
    shade.addColorStop(1, '#243d3433');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
    if (run.x >= 4000) {
      ctx.fillStyle = '#23496855';
      ctx.fillRect(0, 0, width, height);
    }
    // A near layer moves faster than the painted panorama.
    for (let i = Math.floor(camera / 90) - 1; i < Math.ceil((camera + width / unit) / 90) + 1; i++) {
      const x = sx(i * 90),
        top = ground + 6 - Math.sin(i * 2.1) * 9;
      polygon(
        [
          [x - 1, top],
          [x + 36, top - 8],
          [x + 92, top + 4],
          [x + 92, height + 120],
          [x - 1, height + 120],
        ],
        run.x > 2200 ? '#754c3f' : '#3a5140',
      );
      if (run.x < 2200) {
        for (let j = 0; j < 2; j++) {
          const px = x + j * 36,
            tall = 20 + ((i * i + j * 7) % 24);
          polygon(
            [
              [px, top],
              [px + 9, top - tall],
              [px + 20, top],
            ],
            run.x < 900 ? '#435d49' : '#809895',
          );
        }
      }
    }
    if (run.x < 250) {
      const px = sx(0),
        py = sy(run.tuning.startHeight) + 29;
      polygon(
        [
          [px - 100, py + 18],
          [px - 50, py - 4],
          [px + 18, py],
          [px + 25, py + 13],
          [px + 5, py + 80],
          [px - 20, ground + 90],
          [px - 100, ground + 90],
        ],
        '#5c6050',
        '#a5a88b',
      );
      polygon(
        [
          [px - 50, py - 4],
          [px + 18, py],
          [px + 25, py + 13],
          [px - 65, py + 9],
        ],
        '#919875',
      );
    }
    for (const item of run.items) {
      const x = sx(item.x),
        y = sy(item.y);
      if (item.taken || x < -35 || x > width + 35) continue;
      ctx.save();
      ctx.translate(x, y + Math.sin(now / 300 + item.x) * 3);
      ctx.shadowColor = item.type === 'silver' ? '#ffe08b' : '#8ce9d1';
      ctx.shadowBlur = 14;
      if (item.type === 'silver') {
        ctx.fillStyle = '#edc46e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff0a6';
        ctx.stroke();
        ctx.fillStyle = '#ae7f37';
        ctx.fillRect(-1, -5, 2, 10);
      } else if (item.type === 'food') {
        polygon(
          [
            [-9, -5],
            [-6, -10],
            [7, -10],
            [10, -5],
            [8, 10],
            [-7, 10],
          ],
          '#bdd18f',
          '#f1e7b0',
        );
        ctx.strokeStyle = '#637445';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, -4);
        ctx.lineTo(5, 4);
        ctx.moveTo(5, -4);
        ctx.lineTo(-5, 4);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#b6fff0';
        ctx.lineWidth = 3;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(0, 6 - k * 8, 11 - k * 2, Math.PI * 0.12, Math.PI * 0.9);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    for (const rock of run.ruins) {
      const x = sx(rock.x),
        y = sy(rock.y);
      if (x < -50 || x > width + 50) continue;
      ctx.save();
      ctx.translate(x, y + Math.sin(now / 700) * 3);
      polygon(
        [
          [-22, -12],
          [17, -17],
          [25, 4],
          [8, 27],
          [-13, 17],
        ],
        '#526361',
        '#b4bba4',
      );
      polygon(
        [
          [-22, -12],
          [0, -24],
          [17, -17],
          [3, -5],
        ],
        '#98a28c',
      );
      ctx.strokeStyle = '#9be0c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3, -12);
      ctx.lineTo(8, 1);
      ctx.lineTo(-2, 12);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 30 * dt;
      ctx.globalAlpha = Math.max(0, p.life / 0.7);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    particles = particles.filter((p) => p.life > 0);
    const px = sx(run.x),
      py = sy(run.y) - (run.phase === 'sliding' ? 28 : 0);
    if (run.phase === 'ready') {
      const angle = (angleDegrees * Math.PI) / 180;
      ctx.strokeStyle = '#fff1b9b0';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(px + 20, py - 15);
      ctx.quadraticCurveTo(px + 80, py - 35 - Math.sin(angle) * 45, px + 135, py - 25 - Math.sin(angle) * 60);
      ctx.stroke();
      ctx.setLineDash([]);
      if (drag) {
        ctx.strokeStyle = '#fff0a2';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(drag.x, drag.y);
        ctx.lineTo(drag.endX, drag.endY);
        ctx.stroke();
      }
    }
    hero(px, py, now, dt, run, character, diving);
    if (run.hit > 0) {
      ctx.fillStyle = `rgba(173,62,46,${run.hit * 0.18})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (run.y * unit > height * 0.57) {
      ctx.fillStyle = '#f2e2bb';
      ctx.font = '10px system-ui';
      ctx.fillText('↓ 지면 ' + number(run.y) + 'm', width - 78, height - 42);
    }
  }
  function reset() {
    particles = [];
    heroPitch = 0;
  }
  return { resize, draw, burst, reset };
}
