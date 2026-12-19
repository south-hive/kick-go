// Queues use server seats. No timers: pauses, replay speed and online stalls
// all use the same game clock. The engine cancels the oldest volley first.
export function reconcile(queue, tick, remaining) {
  while (queue.length && queue[0].due <= tick) queue.shift()
  if (remaining === undefined) return
  let excess = queue.reduce((n, item) => n + item.count, 0) - remaining
  while (excess > 0 && queue.length) {
    const first = queue[0]
    if (first.count > excess) {
      first.count -= excess
      // The original first row has been consumed. Don't show its holes.
      first.holes = 0
      break
    }
    excess -= queue.shift().count
  }
}

function point(a, b, bend, t) {
  return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 4 * bend * t * (1 - t)]
}

function comet(ctx, start, end, t, color, count, reverse) {
  const bend = Math.min(180, Math.abs(end.x - start.x) * .33) * (reverse ? -.68 : 1)
  const at = p => point(start, end, bend, p)
  ctx.save()
  ctx.strokeStyle = color
  ctx.setLineDash([4, 7])
  ctx.lineWidth = 2
  ctx.globalAlpha = .6
  ctx.beginPath()
  ctx.moveTo(start.x, start.y)
  ctx.quadraticCurveTo((start.x + end.x) / 2, (start.y + end.y) / 2 - 2 * bend, end.x, end.y)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.shadowColor = color
  ctx.shadowBlur = 12
  ctx.lineCap = 'round'
  for (let j = 16; j > 0; j--) {
    const u = t - j * .013
    if (u < 0) continue
    ctx.globalAlpha = 1 - j / 17
    ctx.lineWidth = 9 * ctx.globalAlpha
    ctx.beginPath()
    ctx.moveTo(...at(u))
    ctx.lineTo(...at(u + .014))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const [x, y] = at(t)
  ctx.translate(x, y)
  ctx.fillStyle = '#fff4ca'
  ctx.beginPath()
  ctx.arc(0, 0, 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(0, 0, 18, 6, -.56, 0, Math.PI * 2)
  ctx.stroke()
  if (count > 1) {
    ctx.font = 'bold 16px monospace'
    ctx.textAlign = 'center'
    ctx.fillStyle = 'white'
    ctx.fillText('×' + count, 0, -17)
  }
  ctx.restore()
}

function warning(article, columns) {
  const panel = document.createElement('div')
  panel.className = 'eta'
  panel.hidden = true
  panel.innerHTML = '<span></span><strong></strong><div></div>'
  article.querySelector('.info').append(panel)
  const [label, timer, mask] = panel.children
  for (let x = 0; x < columns; x++) mask.append(document.createElement('i'))
  return (first, time, rate) => {
    if (!first) {
      if (!panel.hidden) panel.hidden = true
      return
    }
    const left = Math.ceil((first.due - time) * 10 / rate)
    const text = (left / 10).toFixed(1) + '초'
    panel.hidden = false
    panel.classList.toggle('urgent', left <= 3)
    if (timer.textContent !== text) timer.textContent = text
    const title = first.count + '줄 착탄까지'
    if (label.textContent !== title) label.textContent = title
    if (mask.dataset.holes !== String(first.holes)) {
      mask.dataset.holes = first.holes
      mask.hidden = !first.holes
      for (let x = 0; x < columns; x++)
        mask.children[x].classList.toggle('hole', !!(first.holes & (1 << x)))
    }
  }
}

export function flightLayer(seat, columns, rate) {
  const canvas = document.getElementById('orbitFlight') || document.createElement('canvas')
  canvas.id = 'orbitFlight'
  canvas.hidden = true
  canvas.setAttribute('aria-hidden', 'true')
  document.getElementById('game').append(canvas)
  const ctx = canvas.getContext('2d')
  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  const players = [0, 1].map(i => document.getElementById('p' + i))
  const alerts = players.map(article => warning(article, columns))
  let active = false
  return (flights, time, impacts) => {
    const moving = flights.some(queue => queue.length) || impacts.some(t => time - t < 16)
    if (!moving && !active) return
    active = moving
    for (const i of [0, 1]) alerts[i ^ seat](flights[i][0], time, rate)
    canvas.hidden = !moving || quiet.matches
    if (canvas.hidden) return
    const scale = Math.min(2, devicePixelRatio)
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
    }
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    for (const i of [0, 1]) {
      const dst = i ^ seat
      const age = time - impacts[i]
      if (!flights[i].length && age >= 16) continue
      const from = players[1 - dst].querySelector('.board').getBoundingClientRect()
      const to = players[dst].querySelector('.incoming').getBoundingClientRect()
      const start = { x:from.left + from.width / 2, y:from.bottom - 28 }
      const end = { x:to.left + to.width / 2, y:to.top + to.height / 2 }
      const color = dst ? '#55ffdf' : '#ff82b0'
      for (const f of flights[i]) {
        comet(ctx, start, end, Math.max(0, 1 - (f.due - time) / f.delay), color, f.count, !dst)
      }
      if (age >= 0 && age < 16) {
        ctx.save()
        ctx.globalAlpha = 1 - age / 16
        ctx.lineWidth = 4
        ctx.strokeStyle = color
        ctx.beginPath()
        ctx.arc(end.x, end.y, 10 + age * 3, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }
    }
  }
}
