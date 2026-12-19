import { flightLayer, reconcile } from './flight.js'
import { pattern } from './volley.js'
import { side } from './view-model.js?burst=1'
const $ = id => document.getElementById(id)

// A new match gets new queues. They describe in-flight visuals only.
export function attachEffects(on, { seat, rate, names, play, cue, showSurvivor, notice, columns }) {
  const flights = [[], []]
  const impacts = [null, null]
  const paint = flightLayer(seat, columns, rate)
  on('board', ({ player, flags, tick, blocked, intercepted }) => {
    notice(player ^ seat, flags, tick)
    if (flags & 2) {
      if (intercepted) {
        // The server can deliver multiple ticks between paints. Preserve
        // arrivals from earlier ticks and never cancel a same-tick new send.
        let left = intercepted
        for (const f of flights[player]) {
          if (f.due < tick || f.tick >= tick || !left) continue
          const used = Math.min(f.count, left)
          f.count -= used
          left -= used
          f.holes = 0
        }
        flights[player] = flights[player].filter(f => f.count)
      }
      const counter = !!(flags & 1)
      impacts[player] = { tick, blocked: true, count: blocked || 1, counter }
      cue(counter ? 'counter' : 'block', blocked || 1)
    } else if (!(flags & 1)) play(flags & 32 ? 660 : flags & 4 ? 86 : 165)
  })
  on('survivor', ({ player, bonus }) => {
    if (showSurvivor)
      $('matchNote').textContent =
        names[1 - player] +
        ' 탈락 · ' +
        names[player] +
        ' 경기 계속' +
        (bonus ? ' · 생존 보너스 +' + bonus + '점' : '')
  })
  function arrive(target, f) {
    impacts[target] = { tick: f.due, count: f.count, counter: f.counter }
    cue('impact', f.count)
  }
  on('attack', event => {
    const target = 1 - event.player
    if (!event.delay) return arrive(target, event)
    flights[target].push({ ...event, played: -1 })
    if (!event.counter) {
      const { charge } = pattern(event.count, event.delay)
      cue('charge', event.count, { duration: charge / rate })
    }
  })
  return (time, state) => {
    const visible = flights.map((queue, i) => {
      const board = side(state, i)
      if (board[64]) queue.length = 0
      // Wait for confirmation of a burst impact: the defender might still
      // cancel it on the arrival tick. The local HUD never shows negative time.
      const confirmed = board[119] === undefined ? time : state[3]
      for (const f of queue) {
        if (f.due > confirmed) break
        if (time - f.due < 18) arrive(i, f)
      }
      reconcile(queue, confirmed, board[119])
      const live = queue.filter(f => f.due > time)
      for (const f of live) {
        const { shots, charge, spacing } = pattern(f.count, f.delay)
        const elapsed = time - f.tick
        const voices = Math.min(6, shots)
        const index = Math.floor(Math.min(1, (elapsed - charge) / spacing) * (voices - 1))
        if (elapsed >= charge && index > f.played) {
          f.played = index
          cue('shot', f.count, { index })
        }
      }
      return live
    })
    paint(visible, time, impacts)
    return visible.map(queue => queue.map(row => row.due))
  }
}
