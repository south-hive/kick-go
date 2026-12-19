import { flightLayer, reconcile } from './flight.js'
import { side } from './view-model.js?burst=1'
const $ = id => document.getElementById(id)

// A new match gets new queues. They describe in-flight visuals only.
export function attachEffects(on, { seat, rate, names, play, showSurvivor, notice, columns }) {
  const flights = [[], []]
  const impacts = [-Infinity, -Infinity]
  const paint = flightLayer(seat, columns, rate)
  on('board', ({ player, flags, tick }) => {
    notice(player ^ seat, flags, tick)
    play(flags & 2 ? 880 : flags & 32 ? 660 : flags & 4 ? 86 : 165)
  })
  on('survivor', ({ player, bonus }) => {
    if (showSurvivor)
      $('hint').textContent =
        names[1 - player] +
        ' 탈락 · ' +
        names[player] +
        ' 경기 계속' +
        (bonus ? ' · 생존 보너스 +' + bonus + '점' : '')
  })
  on('attack', event => {
    const target = 1 - event.player
    if (event.delay) flights[target].push({ ...event })
    else impacts[target] = event.tick
  })
  return (time, state) => {
    for (const i of [0, 1]) {
      const queue = flights[i]
      const board = side(state, i)
      if (board[64]) queue.length = 0
      if (!queue.length) continue
      // A burst can intercept any number of rows before their arrival.
      // Use the authoritative in-flight count before projecting the local clock.
      if (queue[0].due <= time && !(board[118] && !board[119] && !board[45])) {
        impacts[i] = queue[0].due
      }
      reconcile(queue, state[3], board[119])
      reconcile(queue, time)
    }
    paint(flights, time, impacts)
    return flights.map(queue => queue.map(row => row.due))
  }
}
