// All motion is sampled from the existing flight ticks, including slow replays.
const white = '#fffbe9'
const mint = '#60ffdc'
const clamp = x => Math.max(0, Math.min(1, x))
const hue = f => f.counter ? mint : f.count >= 10 ? '#ff61cb'
  : f.count >= 6 ? '#ff555d' : f.count >= 3 ? '#ffae3d' : '#62dcff'

// C fans out into individual shots. Large volleys also get B's central lance.
export function pattern(count, delay = 60) {
  const fan = count >= 3
  const heavy = count >= 10
  const shots = fan ? count : 1
  // Use ticks so a high RTT never stretches the pull-in or the volley.
  const charge = Math.min(heavy ? 9 : fan ? 7 : 6, delay * .22)
  const spacing = Math.min(18, delay * .30)
  return { fan, heavy, shots, charge, spacing }
}

// Parameterise the parabola by distance. Advancing its horizontal parameter
// directly slows the projectile at the apex, especially on steep arcs.
const segments = 32
const distances = new Float64Array(segments + 1)
export function flightPosition(u, dx, dy, bend) {
  let length = 0
  for (let i = 1; i <= segments; i++) {
    const slope = dy - 4 * bend * (1 - (2*i - 1) / segments)
    length += Math.sqrt(dx*dx + slope*slope)
    distances[i] = length
  }
  // ~18% of the distance at halfway, ~57% in the last quarter.
  const target = length * (.18*u + .30*u*u + .52*u**5)
  let i = 1
  while (i < segments && distances[i] < target) i++
  const step = distances[i] - distances[i-1]
  return step ? (i - 1 + (target - distances[i-1]) / step) / segments : u
}

function line(c, x, y, x1, y1, color, width) {
  c.beginPath()
  c.strokeStyle = color
  c.lineWidth = width
  c.moveTo(x, y)
  c.lineTo(x1, y1)
  c.stroke()
}
function ring(c, x, y, radius, color, width) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.stroke()
}
function flash(c, x, y, radius, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, white)
  light.addColorStop(.24, color + 'cd')
  light.addColorStop(1, color + '00')
  c.fillStyle = light
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}
function burst(c, x, y, p, color, radius, rays) {
  if (p < 0 || p >= 1) return
  c.save()
  c.globalAlpha *= (1 - p) ** 1.4
  const r = radius * (1 - (1 - p) ** 3)
  ring(c, x, y, 3 + r, color, 3)
  for (let i = 0; i < rays; i++) {
    const a = i * 2.4, dx = Math.cos(a), dy = Math.sin(a)
    const d = (.35 + (i * 7 % 13) / 13) * r, tip = d + (1 - p) * 19
    line(c, x + dx*d, y + dy*d, x + dx*tip, y + dy*tip, i % 3 ? color : white, 1 + i % 2)
  }
  flash(c, x, y, radius * .78, color)
  c.restore()
}

function bolt(c, x, y, angle, size, color, speed) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  const tail = size * (2.5 + 13 * speed)
  const light = c.createLinearGradient(-tail, 0, size, 0)
  light.addColorStop(0, color + '00')
  light.addColorStop(.65, color)
  light.addColorStop(1, white)
  c.fillStyle = light
  c.beginPath()
  c.moveTo(-tail, 0)
  c.lineTo(-4, -size)
  c.lineTo(size, 0)
  c.lineTo(-4, size)
  c.fill()
  line(c, -tail * .66, 0, size, 0, white, 2)
  for (const sign of [-1, 1])
    line(c, -tail * .58, sign * size, -tail * .2, sign * size, color, 1.2)
  flash(c, 0, 0, size * 2.2, color)
  c.restore()
}

// Aim at the facing edge of the field. Keep the centre of the defending
// board visible even when both players attack on the same tick.
function anchors(from, to, direction, counter) {
  return {
    x: from.left + from.width * (.5 + direction * (counter ? .48 : .23)),
    y: from.top + from.height * (counter ? .64 : .79),
    endX: to.left + to.width * (.5 - direction * .5),
    endY: to.top + to.height * .64,
    size: Math.min(1.35, Math.max(.58, to.width / 256)),
  }
}

export function volley(c, from, to, direction, f, time) {
  const { fan, heavy, shots, charge, spacing } = pattern(f.count, f.delay)
  const { x, y, endX, endY, size } = anchors(from, to, direction, f.counter)
  const elapsed = Math.max(0, time - f.tick)
  const color = hue(f)
  const power = heavy ? 1.85 : f.count >= 6 ? 1.5 : 1
  const span = Math.min(to.height * .36, shots * 29 * size)
  if (elapsed < charge) {
    const q = 1 - (1 - elapsed / charge) ** 2
    for (let j = 0; j < 10 + shots; j++) {
      const a = j * 2.4 + q * 2, dx = Math.cos(a), dy = Math.sin(a)
      const r = size * (1 - q) * (26 + (j * 41 % 75))
      line(c, x + r*dx, y + r*dy, x + (r+12)*dx, y + (r+12)*dy, j % 3 ? color : white, 2)
    }
    flash(c, x, y, (37 - 20 * q) * power * size, color)
    ring(c, x, y, (9 + 44 * (1-q)) * size, color, 2)
  }
  burst(c, x, y, (elapsed - charge) / 8, color, 53 * power * size, 13)
  for (let i = 0; i < shots + Number(heavy); i++) {
    const core = !fan || i === shots
    const fraction = core ? .5 : i / (shots - 1)
    const launch = charge + (core ? 0 : fraction * spacing)
    if (elapsed < launch) continue
    // Stagger the launches, then accelerate every shot right up to the
    // shared arrival tick. No projectile waits at the defending edge.
    const u = clamp((elapsed - launch) / (f.delay - launch))
    const offset = core ? 0 : (fraction - .5) * span
    const dx = endX - x, dy = endY + offset - y
    const bend = Math.min(from.height * .26, Math.abs(dx) * .34) * (direction > 0 ? 1 : -.4) - offset * .5
    const s = flightPosition(u, dx, dy, bend)
    const ax = x + dx * s, ay = y + dy * s - 4 * bend * s * (1 - s)
    // Match the trail to the derivative of the distance curve.
    const speed = (.18 + .6*u + 2.6*u**4) / 3.38
    bolt(c, ax, ay, Math.atan2(dy - 4 * bend * (1 - 2*s), dx),
      size * (core ? (heavy ? 18 : 9 + f.count) : 6) * (1 + .24*u), color, speed)
  }
}

export function warningRail(c, to, direction, f, time) {
  const color = hue(f)
  const x = direction > 0 ? to.left - 7 : to.right + 7
  const remaining = clamp((f.due - time) / f.delay)
  c.save()
  c.shadowColor = color
  c.shadowBlur = 9
  line(c, x, to.bottom, x, to.bottom - to.height * remaining, color, 4)
  c.shadowBlur = 0
  const step = Math.min(to.height / 20, 17)
  for (let i = 0; i < f.count; i++) {
    const y = to.bottom - i * step
    line(c, x - direction * 8, y, x - direction * 8, y - step + 3, color, 6)
  }
  c.restore()
}

export function contact(c, to, direction, event, age) {
  const x = direction > 0 ? to.left : to.right
  const y = to.top + to.height * .64
  const power = Math.min(2, 1 + event.count * .095)
  const scale = Math.min(to.width / 260, 1.25)
  const color = event.blocked ? mint : hue(event)
  if (event.blocked) {
    c.save()
    c.globalAlpha = clamp(1 - age/14)
    line(c, x, y-to.height*.22, x, y+to.height*.22, mint, 5)
    for (let i = 0; i < 5; i++) {
      const r = (age + 1) * (6 + i * 1.4)
      const dy = (i - 2) * r * .42
      line(c, x - r * direction, y + dy, x - (r + 25) * direction, y + dy, mint, 3)
    }
    c.restore()
  }
  burst(c, x, y, age / 18, color, 59 * power * scale, 16 + event.count)
  if (event.count >= 10 && !event.blocked)
    burst(c, x, y, (age - 4) / 19, white, 123 * scale, 26)
}
