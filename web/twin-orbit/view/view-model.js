import { goalFor } from '../game/rules.js?burst=1'
// Pure projections. No DOM, storage, timers or network access.
export function side(s, i) {
  return s.subarray(6 + i * s[5], 6 + (i + 1) * s[5])
}
// V3 stored 16 rows, with any additional rows in the extension after word 71.
export function fieldRows(board, height) {
  const rows = board.slice(0, height),
    colors = board.slice(16, 16 + height)
  if (height > 16) {
    rows.set(board.subarray(72, 76), 16)
    colors.set(board.subarray(76, 80), 16)
  }
  return { rows, colors }
}
// Confirmed flight counts are supplied by the engine after interceptions.
export function pressure(b, rules, airborne = 0) {
  const flight = rules.manual ? b[119] : airborne
  const count = b[64] ? 0 : b[45] + flight
  const { warn, danger } = rules.burst
  const level = count >= danger ? 'danger' : count >= warn ? 'warn' : ''
  return { count, level }
}
export function score(b) {
  return BigInt(b[61]) + (BigInt(b[62]) << 32n)
}

export function resultView(state, names, tape) {
  const a = side(state, 0),
    b = side(state, 1)
  const max = (1n << 64n) - 1n
  const totals = [a, b].map((r) => {
    const sum = score(r) + BigInt(r[63])
    return sum > max ? max : sum
  })
  // Older local replays ended at the first elimination.
  let v = state[4]
  if (tape.version === 2 && !v) v = totals[0] === totals[1] ? 3 : totals[0] > totals[1] ? 1 : 2
  let title = v === 3 ? '무승부' : names[v - 1] + ' 승리'
  const goal = goalFor(tape.flags)
  if (goal) {
    const values = [a, b].map(board => goal.lines ? board[60] : score(board))
    const finish = v === 3
      ? (values.every(value => value >= goal.target) ? '두 선수 동시 달성' : '두 선수 모두 목표 미달')
      : names[v - 1] + ' 목표 달성'
    return {
      title,
      reason: goal.label + ' · ' + finish + ' · ' + (state[3] / 60).toFixed(2) + '초',
      rows: [
        ['삭제한 줄', a[60], b[60]],
        ['남은 ' + (goal.lines ? '줄' : '점수'), ...values.map(value => Math.max(0, goal.target - Number(value)))],
        ['점수', ...totals],
      ],
    }
  }
  let reason =
    (tape.flags & 1
      ? !a[63] && !b[63]
        ? '동시 탈락으로 보너스가 없습니다.'
        : names[a[63] ? 0 : 1] + ' 생존 보너스 ' + (a[63] || b[63]) + '점.'
      : '나란히 두 판 모두 종료. 생존 보너스가 없습니다.') +
    (v === 3
      ? ' 합계가 같습니다.'
      : ' 최종 ' + (totals[v - 1] - totals[2 - v]).toLocaleString() + '점 차이입니다.')
  if (tape.demo) {
    title = '시연 완료'
    reason = '꺾쇠가 만든 예고 행을 ' + (b[60] ? '한 줄로 막았습니다.' : '그대로 받았습니다.')
  }
  return {
    title,
    reason,
    rows: [
      ['기본 점수', score(a), score(b)],
      ['생존 보너스', a[63], b[63]],
      ['합계', ...totals],
    ],
  }
}

export function matchView({
  state,
  names,
  seat,
  preview,
  synced,
  clock = state[3],
  waiting,
  both,
  deliveries,
  rules,
}) {
  const view = seat == null && !preview ? state : state.slice()
  if (seat === 1) {
    side(view, 0).set(side(state, 1))
    side(view, 1).set(side(state, 0))
  }
  const local = side(view, 0)
  if (preview && !local[64]) {
    const future = side(preview, seat)
    // Only paint the local field, piece, next pieces and tool cursor.
    // Scores, attacks, effects, elimination and tape always use confirmed ticks.
    if (!future[64]) {
      local.set(future.subarray(0, 38))
      if (future.length > 72) local.set(future.subarray(72, 80), 72)
      if (synced) local.set(future.subarray(45, 52), 45)
      if (rules.manual) {
        local.set(future.subarray(81, 117), 81)
        local.set(future.subarray(119, 121), 119)
      }
      for (const j of [46, 47, 58, 71]) local[j] = future[j]
    }
  }
  const airborne = [0, 0]
  const arrivals = [0, 1].map((i) => {
    if (rules.manual) {
      const b = side(view, i)
      return b[119] ? '접근 ' + b[119] + '줄 · ' + (Math.ceil(10 * b[120] / rules.tickRate) / 10).toFixed(1) + '초' : ''
    }
    const queue = deliveries[i ^ (seat ?? 0)]
    const index = queue.findIndex((t) => t > clock)
    if (index < 0) return ''
    airborne[i] = queue.length - index
    const seconds = (Math.ceil((queue[index] - clock) * 10 / rules.tickRate) / 10).toFixed(1)
    return '접근 ' + (queue.length - index) + '줄 · ' + seconds + '초'
  })
  return { state: view, names: seat ? [names[1], names[0]] : names, both, clock, waiting, arrivals, airborne, rules }
}
