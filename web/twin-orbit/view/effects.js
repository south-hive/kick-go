const $ = (id) => document.getElementById(id)
export function transfer(i, holes, duration, columns) {
  const from = $('p' + i)
    .querySelector('.board')
    .getBoundingClientRect()
  const to = $('p' + (1 - i))
    .querySelector('.incoming')
    .getBoundingClientRect()
  const strip = document.createElement('div')
  strip.className = 'flying'
  for (let x = 0; x < columns; x++) {
    const tile = document.createElement('i')
    if (holes & (1 << x)) tile.className = 'hole'
    strip.append(tile)
  }
  document.body.append(strip)
  const start = from.left + from.width / 2 - 6 * columns,
    end = to.left + to.width / 2 - 6 * columns
  strip.style.left = start + 'px'
  strip.style.top = from.bottom - 30 + 'px'
  const anim = strip.animate(
    [
      { transform: 'translate(0,0) scale(1.4)' },
      { transform: 'translate(' + (end - start) + 'px,' + (to.top - from.bottom + 66) + 'px) scale(.84)' },
    ],
    { duration, easing: 'ease-in-out' },
  )
  anim.onfinish = () => strip.remove()
}

// A new match gets new queues. They describe in-flight visuals only.
export function attachEffects(on, { seat, clock, rate, names, play, showSurvivor, notice, columns }) {
  let until = 0
  const deliveries = [[], []]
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
  on('attack', ({ player, holes, count = 1, delay, tick, due }) => {
    if (delay) deliveries[1 - player].push(due)
    const left = due - (clock() ?? tick)
    until = tick + 45
    const from = player ^ seat
    $('transfer').textContent = (from ? '◀' : '▶') + (count > 1 ? ' ×' + count : '')
    transfer(from, holes, delay ? (Math.max(1, left) * 1000) / rate : 650, columns)
  })
  return (time) => {
    if (until && time >= until) {
      $('transfer').textContent = ''
      until = 0
    }
    for (const queue of deliveries) while (queue.length && queue[0] <= time) queue.shift()
    return deliveries
  }
}
