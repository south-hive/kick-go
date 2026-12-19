import { score, side } from './view-model.js?burst=1'

const format = new Intl.NumberFormat('ko-KR')
const heart = '<svg viewBox="0 0 13 11" aria-hidden="true"><path d="M1 0h4v1h1v1h1V1h1V0h4v1h1v4h-1v1h-1v1h-1v1H9v1H8v1H7v1H6v-1H5V9H4V8H3V7H2V6H1V5H0V1h1Z"/><path fill="white" d="M2 1h2v1H2zm-1 1h1v2H1z"/></svg>'

function createGauge(article, goal) {
  const gauge = document.createElement('div')
  gauge.className = 'race'
  gauge.innerHTML = `<div class="distance"><span>목표</span> <b></b> / ${format.format(goal.target)}${goal.unit}</div>
    <div class="remaining">${heart}<strong></strong><span></span></div>
    <div class="track" role="progressbar" aria-label="${goal.label}" aria-valuemin="0" aria-valuemax="${goal.target}"><i></i></div>`
  article.prepend(gauge)
  const current = gauge.querySelector('b'), number = gauge.querySelector('strong')
  const suffix = gauge.querySelector('.remaining span'), track = gauge.querySelector('.track')
  let previous, dead
  return board => {
    const value = goal.lines ? board[60] : Number(score(board))
    if (previous === value && dead === board[64]) return
    previous = value
    dead = board[64]
    const left = Math.max(0, goal.target - value)
    const ratio = 1 - left / goal.target
    const last = left <= (goal.lines ? 1 : 100)
    gauge.dataset.phase = !left ? 'done' : dead ? 'out' : last ? 'last' : ratio >= .9 ? 'close' : 'running'
    current.textContent = format.format(value)
    number.textContent = left ? format.format(left) : '달성!'
    suffix.textContent = !left ? '' : goal.unit + (dead ? ' 부족' : ' 남음')
    track.setAttribute('aria-valuenow', Math.min(value, goal.target))
    gauge.style.setProperty('--progress', (100 * ratio) + '%')
    gauge.style.setProperty('--pulse', last ? '540ms' : Math.round(1750 - 1100 * ratio) + 'ms')
    gauge.style.setProperty('--beat', (1.035 + ratio * .14).toFixed(3))
  }
}

// Only confirmed values count. The guest sees server seat 1 in the left lane.
export function setupRace(goal, seat) {
  document.getElementById('game').classList.toggle('racing', !!goal)
  if (!goal) return () => {}
  const gauges = [0, 1].map(i => createGauge(document.getElementById('p' + i), goal))
  return state => gauges.forEach((update, i) => update(side(state, i ^ seat)))
}
