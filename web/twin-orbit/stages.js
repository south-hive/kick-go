// The stage timeline is presentation data, independent of board speed and rules.
export const stages = Object.freeze(
  [
    { name: '노을 궤도', seconds: 40, sky: 'sunset', blocks: 'arcade', music: 'happy' },
    { name: '오로라 항로', seconds: 40, sky: 'aurora', blocks: 'ice', music: 'tide' },
    { name: '붉은 달', seconds: 40, sky: 'ember', blocks: 'neon', music: 'meteor' },
  ].map(Object.freeze),
)

export const options = {
  sky: { sunset: '노을 궤도', aurora: '오로라 항로', ember: '붉은 달' },
  blocks: { arcade: '클래식', ice: '크리스털', neon: '네온' },
  music: { happy: 'Happy Song', tide: '별빛 왈츠', meteor: '유성 열차' },
}
export function stageAt(tick, rate, overrides = {}) {
  const cycle = stages.reduce((sum, s) => sum + s.seconds, 0)
  let elapsed = Math.floor(tick / rate) % cycle
  const index = stages.findIndex((stage) => {
    if (elapsed < stage.seconds) return true
    elapsed -= stage.seconds
    return false
  })
  const scene = { ...stages[index], index }
  for (const key of Object.keys(options)) {
    if (Object.hasOwn(options[key], overrides?.[key])) scene[key] = overrides[key]
  }
  scene.nextTick = (Math.floor(tick / rate) + scene.seconds - elapsed) * rate
  return scene
}

// Single presentation clock. A manual change shifts only this clock and lasts
// until the next automatic change. The caller supplies the rendering adapters.
export function createStageDirector({ preferences, sky, blocks, music, label, onError = console.error }) {
  const user = { ...preferences }
  let rate, tick, offset, current
  function notify(adapter, ...args) {
    try {
      adapter(...args)
    } catch (error) {
      onError(error)
    }
  }
  function update(reset = false) {
    const previous = current
    current = Object.freeze(stageAt(tick + offset, rate, user))
    if (previous?.sky !== current.sky) notify(sky, current.sky)
    if (previous?.blocks !== current.blocks) notify(blocks, current.blocks)
    if (reset || previous?.music !== current.music) notify(music, current.music, reset)
    notify(label, current, !reset && previous?.index !== current.index)
  }
  return {
    get scene() {
      return current
    },
    get preferences() {
      return { ...user }
    },
    begin(ticksPerSecond) {
      rate = ticksPerSecond
      tick = offset = 0
      update(true)
    },
    advance(time) {
      const change = time < tick || time + offset >= current.nextTick
      tick = time
      if (change) update()
    },
    next() {
      offset = current.nextTick - tick
      update()
    },
    set(channel, value) {
      if (!Object.hasOwn(options, channel) || (value !== 'auto' && !Object.hasOwn(options[channel], value)))
        return
      user[channel] = value
      update()
    },
  }
}
