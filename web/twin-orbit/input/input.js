const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
const soloDefaults = [...arrows, 'Space']
const duoDefaults = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', ...arrows, 'Enter']
export function keyProfiles(get, save) {
  function keyProfile(id, defaults, fallback = defaults) {
    // Append release bindings without moving or shadowing an existing key.
    const extra = id === 'keys' ? ['KeyF', 'ShiftRight'] : ['KeyF']
    const all = [...defaults, ...extra]
    const saved = get(id, fallback)
    const valid = Array.isArray(saved) && [defaults.length, all.length].includes(saved.length) &&
      new Set(saved).size === saved.length &&
      saved.every(k => typeof k === 'string' && /^[a-zA-Z0-9]+$/.test(k))
    const keys = valid ? saved.slice() : defaults.slice()
    if (keys.length === defaults.length) {
      const spares = Array.from('FGHJKLVBMNYU', letter => 'Key' + letter)
      for (const key of extra) keys.push([key, ...spares].find(k => !keys.includes(k)))
    }
    return { id, defaults: all, keys }
  }
  // Preserve the old 1P bindings if the player had customized them before profiles existed.
  const duo = keyProfile('keys', duoDefaults)
  const oldPlayer = duo.keys.slice(0, 5)
  const customized = oldPlayer.some((key, i) => key !== duoDefaults[i])
  const solo = keyProfile('soloKeys', soloDefaults, customized ? oldPlayer : soloDefaults)
  if (get(solo.id, null) === null) save(solo.id, solo.keys)
  return { solo, duo }
}
export const keyName = (k) =>
  k
    .replace('Key', '')
    .replace('ShiftRight', '우 Shift')
    .replace('ShiftLeft', '좌 Shift')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')

// Capture short taps between ticks and maintain independent pointer holds.
export function createInput() {
  const held = new Map()
  const taps = [0, 0]
  function heldMask(player) {
    let mask = 0
    for (const [owner, bit] of held.values()) if (owner === player) mask |= bit & 11
    return mask
  }
  return {
    press(id, player, bit, send) {
      if (held.has(id)) return
      held.set(id, [player, bit])
      if (send) send(heldMask(player), bit)
      else taps[player] |= bit
    },
    release(id, send) {
      if (held.delete(id) && send) send(heldMask(0), 0)
    },
    read() {
      const keys = [heldMask(0) | taps[0], heldMask(1) | taps[1]]
      taps.fill(0)
      return keys
    },
    clear() {
      held.clear()
      taps.fill(0)
    },
  }
}
