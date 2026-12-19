// The playback gain compensates for the different levels of the piano and studio mixes.
export const tracks = {
  happy: { title: 'Happy Song', style: '피아노', tempo: '75', seconds: 91.2, gain: 0.58 },
  tide: { title: '별빛 왈츠', style: '피아노', tempo: '94', seconds: 92.16, gain: 0.88 },
  meteor: { title: '유성 열차', style: '피아노', tempo: '126', seconds: 91.392, gain: 0.8 },
  coast: {
    title: '파도를 추월해',
    style: '피아노 팝',
    tempo: '128',
    seconds: 105,
    gain: 0.22,
    file: 'coast.mp3',
  },
  night: {
    title: '레드라인',
    style: '레이싱 EDM',
    tempo: '150 → 174 → 150',
    seconds: 99.245,
    gain: 0.21,
    file: 'night.mp3',
  },
}

export function durationText(seconds) {
  const tenths = Math.round(seconds * 10)
  return (
    Math.floor(tenths / 600) +
    ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
    (tenths % 10 ? '.' + (tenths % 10) : '')
  )
}

// The stage timeline is presentation data, independent of board speed and rules.
export const stages = Object.freeze(
  [
    { name: '노을 궤도', sky: 'sunset', blocks: 'arcade', music: 'happy' },
    { name: '오로라 항로', sky: 'aurora', blocks: 'ice', music: 'tide' },
    { name: '붉은 달', sky: 'ember', blocks: 'neon', music: 'meteor' },
    { name: '해안 드라이브', sky: 'coast', blocks: 'ice', music: 'coast' },
    { name: '심야 서킷', sky: 'night', blocks: 'neon', music: 'night' },
  ].map((stage) => Object.freeze({ seconds: tracks[stage.music].seconds, ...stage })),
)

export const options = {
  sky: Object.fromEntries(stages.map((stage) => [stage.sky, stage.name])),
  blocks: { arcade: '클래식', ice: '크리스털', neon: '네온' },
  music: Object.fromEntries(Object.entries(tracks).map(([id, track]) => [id, track.title])),
}
export function stageAt(tick, rate, overrides = {}) {
  const lengths = stages.map((s) => Math.round(s.seconds * rate))
  const cycle = lengths.reduce((sum, length) => sum + length, 0)
  let elapsed = tick % cycle
  const index = lengths.findIndex((length) => {
    if (elapsed < length) return true
    elapsed -= length
    return false
  })
  const scene = { ...stages[index], index }
  for (const key of Object.keys(options)) {
    if (Object.hasOwn(options[key], overrides?.[key])) scene[key] = overrides[key]
  }
  scene.nextTick = tick + lengths[index] - elapsed
  return scene
}

// Single presentation clock. A manual change shifts only this clock and lasts
// until the next automatic change. The caller supplies the rendering adapters.
export function createStageDirector({
  preferences,
  initialSky,
  sky,
  blocks,
  music,
  label,
  preload,
  onError = console.error,
}) {
  const user = { ...preferences }
  let rate, tick, offset, current, prepared
  function notify(adapter, ...args) {
    try {
      adapter(...args)
    } catch (error) {
      onError(error)
    }
  }
  function update(reset = false) {
    prepared = false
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
      tick = 0
      const first = Math.max(
        0,
        stages.findIndex((s) => s.sky === initialSky),
      )
      offset = stages.slice(0, first).reduce((n, s) => n + Math.round(s.seconds * rate), 0)
      update(true)
    },
    advance(time) {
      const change = time < tick || time + offset >= current.nextTick
      tick = time
      if (change) update()
      if (preload && !prepared && current.nextTick - tick - offset <= rate * 6) {
        const next = stageAt(current.nextTick, rate, user)
        if (next.music !== current.music) notify(preload, next.music)
        prepared = true
      }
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
