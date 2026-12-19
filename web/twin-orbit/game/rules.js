// Match configuration only. Themes, input devices and opponent rendering are independent.
const registry = new Map()
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}
export async function loadRules() {
  const res = await fetch(new URL('./rules-v4.json?burst=1', import.meta.url))
  if (!res.ok) throw Error('Rules HTTP ' + res.status)
  const spec = freeze(await res.json())
  if (spec.version !== 4 || spec.id !== 'orbit-v4' || spec.columns !== 10 || spec.rows !== 20 || spec.burst?.key !== 32)
    throw Error('지원하지 않는 규칙 버전')
  let first = 0
  for (const set of spec.sets) {
    registry.set(set.id, freeze({ ...spec, ...set, first }))
    first += set.shapes.length
  }
  return registry.get(spec.id)
}
// Bits 9..11 are stable replay IDs. Never send CPU, difficulty or flight in a room request.
export const ROOM_FLAGS = 323 | (7 << 9)
export function goalFor(flags) {
  const id = (flags >>> 9) & 7
  if (!id) return null
  const lines = id <= 3
  const goals = setForFlags(flags).goals
  const target = lines ? goals.lines[id - 1] : goals.points[id - 4]
  if (!target) throw Error('지원하지 않는 경기 목표')
  const unit = lines ? '줄' : '점'
  return { lines, target, unit, label: target.toLocaleString('ko-KR') + unit + ' 선착순' }
}
export function rulesFor(record) {
  const rules = setForFlags(record.flags)
  const oldSix = record.version < 4 && !rules.flag
  const id = oldSix ? 'orbit-v3' : rules.id
  if (
    ![2, 3, 4].includes(record.version) ||
    (record.ruleset && record.ruleset !== id) ||
    record.flags & 128 ||
    ((record.flags & (7 << 9)) && (record.version !== 4 || record.demo || !goalFor(record.flags))) ||
    ((record.flags & 256) && (record.version !== 4 || record.demo || !(record.flags & 1))) ||
    (record.demo && rules.flag)
  )
    throw Error('리플레이 규칙을 확인하세요.')
  // Historical dimensions are private to this playback, never a selectable set.
  if (oldSix) return Object.freeze({ ...rules, id, columns: 9, rows: 16 })
  return record.flags & 256 ? Object.freeze({ ...rules, manual: true }) : rules
}
export function setForFlags(flags) {
  for (const rules of registry.values()) if ((flags & 64) === rules.flag) return rules
  throw Error('지원하지 않는 조각 규칙')
}
export function ruleFlags(set, mode, tools, cpu = false, level = 0, goal = 0) {
  return (goal << 9) | set.flag | (mode.flag ?? 0) | Number(mode.attack) | (Number(tools) << 1) | (Number(cpu) << 2) | (level << 3)
}
export function nextSeed(previous, random = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const candidate = random() >>> 0
  return candidate === previous ? (candidate + 1) >>> 0 : candidate
}
