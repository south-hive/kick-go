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
  const res = await fetch(new URL('./rules-v3.json?sets=1', import.meta.url))
  if (!res.ok) throw Error('Rules HTTP ' + res.status)
  const spec = freeze(await res.json())
  if (spec.version !== 3 || spec.id !== 'orbit-v3') throw Error('지원하지 않는 규칙 버전')
  let first = 0
  for (const set of spec.sets) {
    registry.set(set.id, freeze({ ...spec, ...set, first }))
    first += set.shapes.length
  }
  return registry.get(spec.id)
}
export function rulesFor(record) {
  const rules = setForFlags(record.flags)
  if (
    (record.ruleset && record.ruleset !== rules.id) ||
    (record.version !== rules.version && !(record.version === 2 && !rules.flag))
  )
    throw Error('리플레이 규칙을 확인하세요.')
  return rules
}
export function setForFlags(flags) {
  for (const rules of registry.values()) if ((flags & 64) === rules.flag) return rules
  throw Error('지원하지 않는 조각 규칙')
}
export function ruleFlags(set, mode, tools, cpu = false, level = 0) {
  return set.flag | Number(mode.attack) | (Number(tools) << 1) | (Number(cpu) << 2) | (level << 3)
}
export function nextSeed(previous, random = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const candidate = random() >>> 0
  return candidate === previous ? (candidate + 1) >>> 0 : candidate
}
