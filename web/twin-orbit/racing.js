// Original pixel panoramas. The sky, the coast and the track use separate depth planes.
export function panorama(canvas, night, ratio = 16 / 9) {
  const h = (canvas.height = ratio < 1 ? 410 : 315)
  const w = (canvas.width = Math.max(212, Math.round(h * ratio)))
  const narrow = w < 380
  const c = canvas.getContext('2d')
  const { sin, cos, round, sqrt, PI } = Math,
    tau = 2 * PI
  let seed = night ? 376 : 849
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  function box(x, y, a, b, color) {
    c.fillStyle = color
    c.fillRect(round(x), round(y), round(a), round(b))
  }
  function beam(x, y, u, v, col, d = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))))
    for (let i = 0; i <= n; i++) box(x + ((u - x) * i) / n, y + ((v - y) * i) / n, d, d, col)
  }
  function oval(x, y, a, b, col) {
    for (let j = -Math.floor(b); j <= b; j++) {
      const dx = round(a * sqrt(Math.max(0, 1 - (j * j) / b / b)))
      box(x - dx, y + j, 2 * dx + 1, 1, col)
    }
  }
  function fade(y, v, ...colors) {
    const g = c.createLinearGradient(0, y, 0, v)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    box(x - r, y - r, r * 2, r * 2, g)
  }
  function sparkle(x, y, col, size = 2) {
    box(x - size, y, 2 * size + 1, 1, col)
    box(x, y - size - 1, 1, 2 * size + 3, col)
    box(x, y, 1, 1, '#fff')
  }
  const horizon = round(h * 0.47)
  const ink = night ? '#100f32' : '#142944'
  const sky = night
    ? ['#090e31', '#242065', '#643897', '#f96a99', '#ffbea8']
    : ['#0767bf', '#10a5eb', '#67dcfa', '#cbf7f5', '#fff3bf']
  box(0, 0, w, h, fade(0, horizon, ...sky))
  const sunX = round(w * (night ? 0.84 : 0.28)),
    sunY = horizon * (night ? 0.4 : 0.48)
  glow(sunX, sunY, 90, night ? '#ed60ff9c' : '#fffe97c9')
  oval(sunX, sunY, night ? 26 : 19, night ? 26 : 19, night ? '#ffe3b4' : '#fffee0')
  if (night) {
    for (let i = 1; i <= 6; i++) {
      const dy = i * 4,
        a = Math.floor(sqrt(26 * 26 - dy * dy))
      box(sunX - a, sunY + dy, a * 2 + 1, Math.ceil(i / 2), '#d4789e')
    }
    for (let i = 0; i < w * 0.52; i++) {
      const x = rnd() * w,
        y = rnd() * horizon * 0.69
      if (Math.hypot(x - sunX, y - sunY) < 28) continue
      if (i % 17) box(x, y, 1, 1, i % 3 ? '#ffe7f9' : '#889acd')
      else sparkle(x, y, '#96cbff', 1)
    }
    for (let j = 0; j < 3; j++) {
      const x = w * (0.19 + 0.32 * j),
        y = 14 + j * 12
      for (let i = 0; i < 40; i++) box(x - i, y + i * 0.34, 1, 1, 'rgba(162,231,255,' + i / 40 + ')')
    }
  } else {
    // Build sunlit stacks of cumulus from rows of lobes and their shadows.
    function cloud(x, y, k) {
      const lobes = Array.from({ length: 26 }, (_, i) => {
        const f = i / 25,
          r = k * (4 + Math.sin(PI * f) ** 2 * (10 + rnd() * 18))
        return [x + k * (f - 0.5) * 113, y - r * 0.61, r]
      })
      for (const [xx, yy, r] of lobes) oval(xx, yy, r, r * 0.8, '#fffef1')
      for (const [xx, yy, r] of lobes) oval(xx + r * 0.3, yy + r * 0.45, r * 0.95, r * 0.55, '#dcf6ff')
      for (const [xx, yy, r] of lobes) oval(xx + 1, y, r, 0.22 * r, '#a3e4fa')
      for (let j = 0; j < 5; j++) box(x + k * (rnd() * 80 - 60), y + 3 * j, 12 + rnd() * 49 * k, 1, '#fffee4')
    }
    cloud(1, horizon * 0.42, 1.37)
    cloud(w * 0.69, horizon * 0.5, 1.03)
    cloud(w * 0.96, horizon * 0.29, 0.72)
    for (let x = -7; x <= w + 50; x += 70) cloud(x, horizon * 0.86 + rnd() * 6, 0.7 + rnd() * 0.4)
    for (let i = 0; i < 5; i++) {
      const x = w * (0.33 + i * 0.04),
        y = horizon * (0.63 + 0.07 * sin(i * 4))
      beam(x - 4, y - 2, x, y, '#32668a')
      beam(x, y, x + 4, y - 2, '#32668a')
    }
    function balloon(x, y, r, light, dark) {
      for (let j = -r; j <= r + 4; j++) {
        const a = round(r * Math.sqrt(1 - (j / (j < 0 ? r : r + 5)) ** 2))
        box(x - a, y + j, 2 * a + 1, 1, dark)
        box(x - a, y + j, a * 1.65, 1, light)
        box(x - a * 0.6, y + j, a * 0.6, 1, '#fff2c6')
        if (j === 4 || j === 5) box(x - a, y + j, 2 * a + 1, 1, '#ffcd5b')
      }
      box(x - 1, y + r + 5, 3, 4, '#4e3e63')
      box(x - 2, y + r + 9, 5, 3, '#a7483a')
    }
    balloon(w * 0.86, round(horizon * 0.44), 11, '#ff6957', '#cd3351')
    balloon(w * 0.8, round(horizon * 0.24), 6, '#ffc350', '#fa7f50')
  }
  for (let layer = 0; layer < 2; layer++) {
    let drift = 0
    for (let x = 0; x < w; x++) {
      drift = drift * 0.9 + 2 * rnd() - 1
      const y =
        horizon - 3 - (1 + sin((9 * x) / w + layer * 4) + 0.42 * sin(x * 0.09)) * 10 + drift + layer * 4
      box(x, y, 1, 40, night ? ['#945191', '#57397b'][layer] : ['#5eb7cc', '#268dab'][layer])
    }
  }
  box(
    0,
    horizon,
    w,
    h,
    fade(
      horizon,
      h * 0.83,
      ...(night ? ['#3e3689', '#201f61', '#100e26'] : ['#087cb0', '#19cad5', '#82f1d8']),
    ),
  )
  for (let i = 0; i < w * 1.8; i++) {
    const f = rnd(),
      x = rnd() * w,
      y = horizon + f * h * 0.28
    const lit = Math.abs(x - sunX) < rnd() * 40 + f * 19
    box(
      x,
      y,
      1 + f * rnd() * 10,
      1,
      lit ? (night ? '#ff92bb' : '#fffddd') : night ? '#9974d670' : '#9ffffa90',
    )
  }
  function island(x, y, r) {
    for (let j = -r; j < r; j++) {
      const a = Math.max(1, (1 - (j / r) ** 4) * 12 + rnd() * 3)
      box(x + j, y - a, 1, a, j % 5 ? '#295364' : '#476f70')
      box(x + j, y - a, 1, 3, '#4ba967')
      box(x + j, y - a, 1, 1, '#c1e86a')
    }
    box(x - r, y, 2 * r, 2, '#fcf3c8')
    box(x - r - 4, y + 3, 2 * r, 1, '#cbf7dc')
  }
  if (!night) {
    const x = round(w * 0.108),
      y = horizon + 10
    island(x, y, round(w * 0.14))
    for (let i = 0; i < 7; i++) {
      const a = x + 14 + i * 6,
        b = y - 17 - rnd() * 7
      box(a, b, 6, 8, '#fff0ca')
      box(a, b, 6, 2, '#f67141')
      box(a + 1, b + 4, 2, 2, '#2e4860')
    }
    for (let i = 0; i < 42; i++) {
      const a = 8 - Math.floor(i / 11)
      box(x - a, y - 14 - i, 2 * a, 1, Math.floor(i / 9) % 2 ? '#ff473f' : '#fff6d9')
      box(x + a - 4, y - 14 - i, 4, 1, '#45396454')
      if (i % 12 < 4) box(x - 2, y - 14 - i, 2, 1, ink)
    }
    box(x - 9, y - 57, 18, 3, ink)
    box(x - 5, y - 67, 10, 10, ink)
    box(x - 3, y - 66, 6, 8, '#ffea7b')
    box(x - 2, y - 65, 4, 6, '#fff')
    for (let i = 0; i < 7; i++) box(x - i, y - 74 + i, 2 * i + 1, 1, '#ed4032')
    box(x, y - 82, 1, 9, ink)
    box(x + 1, y - 81, 7, 3, '#ff5450')
    glow(x, y - 62, 14, '#ffed84a0')
    for (let i = 0; i < 5; i++) {
      const x = w * (0.28 + i * 0.153),
        y = horizon + 7 + (i % 3) * 7
      box(x - 6, y, 13, 2, ink)
      box(x, y - 16, 1, 16, '#dde4ec')
      for (let j = 1; j < 14; j++) {
        box(x - j * 0.43, y - 16 + j, j * 0.43, 1, '#fffbe9')
        box(x + 2, y - 14 + j, j * 0.4, 1, i % 2 ? '#ff8251' : '#ffde7c')
      }
      box(x - 12, y + 3, 13, 1, '#fff')
    }
  } else {
    // Lit skyline and mirrored windows across the bay.
    for (let layer = 0; layer < 2; layer++) {
      for (let x = -4; x < w; ) {
        const a = 5 + Math.floor(rnd() * 12),
          top = horizon - 9 - Math.floor(rnd() ** 1.5 * 60) - layer * 2
        const neon = ['#85fff5', '#ff7da9', '#cf8bff', '#fff296'][Math.floor(rnd() * 4)]
        box(x, top, a, horizon - top, layer ? '#16193c' : '#3b2a70')
        box(x, top, a, 2, neon)
        box(x, top, 2, horizon - top, '#6b4d94')
        if (a > 13) {
          box(x + 4, top - 6, a - 8, 6, '#201a4c')
          box(x + 6, top - 17, 1, 12, ink)
          box(x + 6, top - 18, 1, 2, '#ff4984')
        }
        for (let j = top + 5; j < horizon - 1; j += 4)
          for (let k = 2; k < a - 1; k += 3)
            if (rnd() < 0.57) box(x + k, j, 2, 1, rnd() < 0.4 ? neon : '#8262a3')
        for (let i = 0; i < 11; i++)
          box(x + a * 0.4 + rnd() * 4, horizon + rnd() * 36, 2 + rnd() * 4, 1, neon + '88')
        x += a + Math.floor(rnd() * 6)
      }
    }
    const x = w * 0.119,
      y = horizon - 44,
      r = narrow ? 24 : 35
    glow(x, y, r * 2, '#ef3f9477')
    for (let i = 0; i < 2; i++) beam(x, y, x + (i ? 13 : -13), horizon, '#171133', 3)
    for (let j = 0; j < 24; j++) {
      const a = (tau * j) / 24,
        xx = x + r * cos(a),
        yy = y + r * sin(a)
      beam(x, y, xx, yy, j % 2 ? '#c359b9' : '#734fa3')
      beam(xx, yy, x + r * cos(a + tau / 24), y + r * sin(a + tau / 24), '#ff97c2', 2)
      box(xx - 2, yy - 1, 5, 5, ink)
      box(xx - 1, yy, 3, 3, j % 2 ? '#ffc561' : '#81ffff')
    }
    oval(x, y, 6, 6, ink)
    oval(x, y, 4, 4, '#fff387')
    for (const a of [0.39, 0.75]) {
      const xx = round(w * a)
      box(xx - 4, horizon - 68, 9, 74, '#10102c')
      box(xx - 3, horizon - 70, 2, 62, '#ff497d')
      box(xx + 2, horizon - 70, 1, 70, '#966eff')
      sparkle(xx, horizon - 71, '#ff5485')
    }
    for (let i = 0; i < w; i++) {
      const u = (i / w - 0.39) / 0.36,
        y = horizon - 19 - 49 * Math.cos(PI * u) ** 2 + (u < 0 ? 68 * u * u : 0)
      if (i > w * 0.245 && y <= horizon - 12 && i % 6 === 0) beam(i, y, i, horizon - 12, '#504092')
      if (i > w * 0.245 && y <= horizon - 12) box(i, y, 1, 2, '#ff9ec3')
      box(i, horizon - 12, 1, 6, ink)
      box(i, horizon - 12, 1, 1, i % 4 ? '#ef558e' : '#fff4c0')
    }
  }
  road()
  function road() {
    const ground = night ? '#161233' : '#258e69',
      line = night ? '#4ef6ff' : '#fff3c8',
      red = night ? '#ff459b' : '#ef4842'
    function bend(x) {
      return round(h * (0.694 + 0.068 * cos((4.6 * x) / w - 0.79)))
    }
    function span(x) {
      return round(h * (0.116 + 0.105 * (1 - x / w) + 0.06 * sin((x / w) * PI)))
    }
    // Far turn and the edge walls of the elevated road.
    for (let x = 0; x < w; x++) {
      const y = round(h * 0.598 + 5 * sin((x / w) * 9))
      box(x, y, 1, h - y, ground)
      box(x, y, 1, 20, ink)
      box(x, y, 1, 2, line)
      box(x, y + 2, 1, 7, night ? '#393467' : '#8895a3')
      box(x, y + 8, 1, 2, Math.floor(x / 7) % 2 ? red : line)
      if (x % 29 < 6) box(x, y + 19, 1, h * 0.135, ink)
      box(x, y + 20, 1, 5 + 3 * sin(x * 0.042), night ? '#242855' : '#77c554')
    }
    if (!night) {
      for (const s of [1, -1]) {
        const x = s === 1 ? w - 13 : 8,
          y = bend(x),
          height = round(h * (s === 1 ? 0.32 : 0.145))
        for (let j = 0; j < height; j++) {
          const shift = round(s * (j / height) ** 2 * 14)
          box(x - shift, y - j, 6, 1, '#462944')
          box(x - shift, y - j, 3, 1, j % 5 ? '#ad5835' : '#643543')
        }
        const top = x - s * 14
        for (let j = 0; j < 9; j++) {
          const angle = j * 2.4
          for (let n = 0; n < 36; n++) {
            const xx = top + n * cos(angle) * 1.4,
              yy = y - height + n * sin(angle) * 0.7 + n * n * 0.035 - n * 0.77
            const a = 1 + 4 * sin((PI * n) / 36)
            box(xx, yy, 2, (n % 4 === 0 ? 1.5 : 2.4) * a, j % 2 ? '#00495b' : '#006a54')
            box(xx, yy, 2, a, j % 2 ? '#148858' : '#38b950')
            box(xx, yy, 1, 1, '#bbe953')
          }
        }
      }
    }
    for (let x = 0; x < w; x++) {
      const y = bend(x),
        v = span(x),
        stripe = Math.floor((x + ((x * x) / w) * 0.33) / 14) % 2
      box(x, y - 6, 1, 7, ink)
      box(x, y - 6, 1, 2, line)
      box(x, y - 3, 1, 2, stripe ? red : ink)
      if (x % 21 < 2) box(x, y - 10, 1, 10, ink)
      box(
        x,
        y,
        1,
        v,
        fade(
          y,
          y + v,
          ...(night
            ? ['#17183e', '#443369', '#242445', '#161735']
            : ['#434664', '#787c96', '#565775', '#383952']),
        ),
      )
      box(x, y, 1, 6, stripe ? red : line)
      box(x, y + 6, 1, 2, ink)
      box(x, y + 9, 1, 1, line)
      box(x, y + v - 9, 1, 2, line)
      if (Math.floor((x + ((x * x) / w) * 0.5) / 30) % 2)
        box(x, y + v * 0.5, 1, 2, night ? '#afadf6' : '#fff3d3')
      box(x, y + v - 6, 1, 6, stripe ? line : red)
      box(x, y + v, 1, h, ink)
      box(x, y + v + 2, 1, 6, ground)
      box(x, y + v + 5, 1, 2, night ? '#6142ab' : '#6acd59')
      if (night && x % 36 < 4) box(x, y + v + 10, 1, 25, '#36a7b5')
    }
    for (let i = 0; i < 160; i++) {
      const x = rnd() * w
      box(x, bend(x) + span(x) * (0.19 + 0.56 * rnd()), rnd() * 6, 1, '#f5f7ff23')
    }
    function sign(x, y, color) {
      box(x - 2, y - 23, 4, 23, ink)
      box(x - 17, y - 27, 35, 17, ink)
      box(x - 16, y - 26, 33, 15, color)
      box(x - 15, y - 25, 31, 13, '#1c1d3c')
      for (let j = -5; j <= 5; j++)
        for (let i = -1; i <= 1; i++) box(x + i * 9 + 1 - Math.abs(j), y - 19 + j, 5, 1, color)
    }
    sign(w * 0.089, bend(w * 0.089) - 4, night ? '#fb5d9e' : '#ffdd55')
    sign(w * 0.88, bend(w * 0.88) - 3, night ? '#64fcff' : '#ffed89')
    for (let i = 0; i < 7; i++) {
      const x = w * (0.25 + i * 0.044),
        y = bend(x) - 7
      box(x, y - 23, 1, 23, ink)
      for (let j = 0; j < 6; j++)
        for (let k = 0; k < 3; k++)
          box(x + j * 2, y - 23 + k * 2 + sin(j), 2, 2, (j + k) % 2 ? ink : '#ffeed8')
    }
    // Scrutineering stripe at the far end of the straight.
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 10; j++) {
        const xx = w * 0.72 + i * 5 - j * 2,
          yy = bend(xx) + 10 + j * 4
        if (yy < bend(xx) + span(xx) - 10) box(xx, yy, 5, 4, (i + j) % 2 ? ink : '#fff0d9')
      }
    function car(x, scale, primary, shine, shadow) {
      const y = bend(x) + span(x) * 0.77
      const slope = (bend(x + 10) - bend(x - 10)) / 20
      const s = scale
      const rect = (a, b, l, d, col) => box(x + s * a, y + s * (b + slope * a), l * s, d * s, col)
      const streak = (a, b, l, col) =>
        beam(x + s * a, y + s * (b + slope * a), x + s * (a + l), y + s * (b + slope * (a + l)), col)
      for (let i = 0; i < 7; i++)
        streak(-31 - rnd() * 42, -rnd() * 11, 36 + rnd() * 26, i % 2 ? shine + 'ad' : '#ffeac699')
      oval(x, y + 1, 30 * s, 3 * s, '#0b102678')
      // Wide spoiler, dark tires, low body, offset cockpit, side intake.
      rect(-22, -17, 3, 13, ink)
      rect(-27, -18, 14, 4, ink)
      rect(-27, -18, 14, 2, primary)
      rect(-25, -11, 39, 10, ink)
      rect(12, -9, 11, 8, ink)
      rect(22, -6, 6, 5, ink)
      rect(-22, -11, 32, 6, primary)
      rect(-10, -7, 33, 5, primary)
      rect(-24, -9, 5, 3, red)
      rect(-10, -5, 21, 3, shadow)
      rect(19, -6, 7, 2, '#fff8b0')
      rect(-15, -13, 27, 4, ink)
      rect(-10, -16, 17, 4, ink)
      rect(-6, -18, 11, 3, ink)
      rect(-8, -15, 15, 3, '#48638e')
      rect(-5, -17, 9, 2, '#87eaff')
      rect(-4, -15, 4, 3, '#d6fcff')
      rect(4, -14, 4, 3, '#42bcec')
      rect(-14, -12, 26, 2, shine)
      rect(6, -10, 12, 2, shine)
      rect(-9, -9, 10, 2, ink)
      rect(-7, -7, 6, 1, shadow)
      rect(3, -10, 3, 7, shine)
      for (const a of [-16, 16]) {
        const xx = x + a * s,
          yy = y + (-4 + slope * a) * s
        for (const [r, col] of [
          [6, ink],
          [4, '#363559'],
          [3, shine],
          [2, ink],
          [1, '#dbe5ff'],
        ])
          oval(xx, yy, r * s, r * s, col)
      }
      glow(x + 24 * s, y + (-5 + slope * 24) * s, 10 * s, '#fffcab85')
    }
    car(
      w * 0.107,
      narrow ? 0.77 : 1.25,
      night ? '#16d3fb' : '#ff463c',
      night ? '#9bfffe' : '#ffeba9',
      night ? '#3250c0' : '#b52e50',
    )
    car(
      w * 0.847,
      narrow ? 0.55 : 0.8,
      night ? '#ff4775' : '#ffcc27',
      night ? '#ffd3a9' : '#fffbc9',
      night ? '#952575' : '#df603b',
    )
    if (!night)
      for (let i = 0; i < w * 1.8; i++) {
        const x = rnd() * w,
          y = bend(x) + span(x) + 6 + rnd() * h * 0.22
        box(x, y, 1 + rnd() * 4, rnd() * 4, ['#179968', '#7acc50', '#3dba69', '#144d57'][i % 4])
        if (i % 6 === 0) box(x, y, 2, 2, i % 12 ? '#ffb943' : '#fff1c1')
      }
    if (night)
      for (let i = 0; i < 8; i++) {
        const x = w * (0.025 + 0.134 * i),
          y = bend(x)
        beam(x, y - 6, x, y - 39, ink, 2)
        beam(x, y - 39, x + 5, y - 44, ink, 2)
        box(x + 5, y - 44, 11, 3, ink)
        box(x + 5, y - 41, 11, 1, '#b1fffb')
        glow(x + 9, y - 40, 13, '#66ffffad')
      }
  }
}
