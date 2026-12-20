// The playback gain compensates for the different levels of the piano and studio mixes.
export const tracks = {
  snow: { title: '코로베이니키', style: '러시아 민요 · 피아노', tempo: '128', seconds: 90, gain: 0.73 },
  happy: { title: 'Happy Song', style: '피아노', tempo: '75', seconds: 91.2, gain: 0.58 },
  tide: { title: '별빛 왈츠', style: '피아노', tempo: '94', seconds: 92.16, gain: 0.88 },
  meteor: { title: '유성 열차', style: '피아노', tempo: '126', seconds: 91.392, gain: 0.8 },
  coast: {
    title: '파도를 추월해',
    style: '피아노 팝',
    tempo: '128',
    seconds: 105,
    gain: 0.22,
    file: 'tracks/coast.mp3',
  },
  night: {
    title: '레드라인',
    style: '레이싱 EDM',
    tempo: '150 → 174 → 150',
    seconds: 99.245,
    gain: 0.21,
    file: 'tracks/night.mp3',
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
    { name: '눈꽃 광장', sky: 'snow', blocks: 'ice', music: 'snow' },
  ].map((stage) => Object.freeze({ seconds: tracks[stage.music].seconds, ...stage })),
)

export const options = {
  sky: Object.fromEntries(stages.map((stage) => [stage.sky, stage.name])),
  blocks: { arcade: '클래식', ice: '크리스털', neon: '네온' },
  music: Object.fromEntries(Object.entries(tracks).map(([id, track]) => [id, track.title])),
}

// Keep the soundtrack's random stream separate from piece and opponent RNG.
// Cache each bag so preloading or rewinding cannot change the next selection.
function stageOrder(seed, initialSky) {
  let state = seed >>> 0
  const bags = []
  const first = stages.findIndex((s) => s.sky === initialSky)
  function pick(count) {
    // Mulberry32, including seed zero.
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) * count) / 4294967296)
  }
  return (round) => {
    while (bags.length <= round) {
      const order = stages.map((_, i) => i)
      for (let i = order.length - 1; i > 0; i--) {
        const j = pick(i + 1)
        ;[order[i], order[j]] = [order[j], order[i]]
      }
      if (!bags.length && first >= 0) {
        const pos = order.indexOf(first)
        ;[order[0], order[pos]] = [order[pos], order[0]]
      } else if (order.length > 1 && order[0] === bags.at(-1)?.at(-1)) {
        const pos = 1 + pick(order.length - 1)
        ;[order[0], order[pos]] = [order[pos], order[0]]
      }
      bags.push(order)
    }
    return bags[round]
  }
}

export function stageAt(tick, rate, overrides = {}, orderAt = stageOrder(0)) {
  const lengths = stages.map((s) => Math.round(s.seconds * rate))
  const cycle = lengths.reduce((sum, length) => sum + length, 0)
  let elapsed = tick % cycle
  const index = orderAt(Math.floor(tick / cycle)).find((id) => {
    if (elapsed < lengths[id]) return true
    elapsed -= lengths[id]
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
  let rate, tick, offset, current, prepared, orderAt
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
    current = Object.freeze(stageAt(tick + offset, rate, user, orderAt))
    if (reset || previous?.sky !== current.sky) notify(sky, current.sky)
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
    begin(ticksPerSecond, seed, firstSky = initialSky, shuffleMusic = false) {
      if (shuffleMusic) user.music = 'auto'
      rate = ticksPerSecond
      tick = offset = 0
      // The menu has no match seed. Keep its original backdrop until play starts.
      orderAt = stageOrder(seed, firstSky ?? (seed === undefined ? 'sunset' : undefined))
      update(true)
    },
    advance(time) {
      const change = time < tick || time + offset >= current.nextTick
      tick = time
      if (change) update()
      if (preload && !prepared && current.nextTick - tick - offset <= rate * 6) {
        const next = stageAt(current.nextTick, rate, user, orderAt)
        if (next.music !== current.music) notify(preload, next.music)
        prepared = true
      }
    },
    select(sky) {
      if (!Object.hasOwn(options.sky, sky)) return
      let next = current
      while (stages[next.index].sky !== sky) {
        offset = next.nextTick - tick
        next = stageAt(tick + offset, rate, user, orderAt)
      }
      update(true)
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
