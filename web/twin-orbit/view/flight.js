import { volley, contact, warningRail } from './volley.js'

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
    const title = (first.counter ? '역공 ' : '') + first.count + '줄 착탄까지'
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
  // setupBoards replaces article contents but keeps the article elements.
  for (const article of players) {
    delete article.dataset.flight
    delete article.dataset.impact
  }
  const alerts = players.map(article => warning(article, columns))
  let active = false
  const boards = players.map(article => article.querySelector('.board'))
  return (flights, time, impacts) => {
    const moving = flights.some(queue => queue.length) || impacts.some(e => e && time - e.tick < 23)
    if (!moving && !active) return
    active = moving
    const animate = moving && !quiet.matches
    canvas.hidden = !animate
    for (const i of [0, 1]) {
      const dst = i ^ seat, first = flights[i][0]
      alerts[dst](first, time, rate)
      const article = players[dst]
      const kind = !first ? '' : first.counter ? 'counter' : first.count >= 10 ? 'heavy'
        : first.count >= 6 ? 'danger' : first.count >= 3 ? 'chain' : 'single'
      if (article.dataset.flight !== kind) article.dataset.flight = kind
      const hit = impacts[i]
      const age = hit ? time - hit.tick : Infinity
      const effect = age >= 18 ? '' : hit.blocked ? (hit.counter ? 'counter' : 'block') : 'hit'
      if (article.dataset.impact !== effect) article.dataset.impact = effect
      // Shake the pixels, never the playfield coordinates or the simulation.
      const shake = animate && age < 12 && !hit.blocked && hit.count >= 6
        ? Math.cos(age * 1.3) * (1 - age / 12) * Math.min(6, hit.count * .7) : 0
      boards[dst].style.translate = shake ? shake.toFixed(2) + 'px' : ''
    }
    if (!animate) return
    const scale = Math.min(2, devicePixelRatio)
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
    }
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    const rects = boards.map(b => b.getBoundingClientRect())
    for (const i of [0, 1]) {
      const dst = i ^ seat, direction = dst ? 1 : -1
      const from = rects[1 - dst], to = rects[dst]
      if (flights[i].length) warningRail(ctx, to, direction, flights[i][0], time)
      for (const f of flights[i]) volley(ctx, from, to, direction, f, time)
      const hit = impacts[i]
      if (hit && time - hit.tick < 23) contact(ctx, to, direction, hit, time - hit.tick)
    }
  }
}
