import { tracks } from '../stages/stages.js?race=1'
// Render each score off the game thread once. A stale load cannot restart a paused game.
const cache = new Map()
const fading = new Set()
let playingSource,
  offset = 0,
  request = 0,
  currentTrack = 'happy'
function renderInWorker(track) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./piano-worker.js?race=1', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => finish(reject, Error('Piano render timeout')), 12000)
    function finish(callback, value) {
      clearTimeout(timer)
      worker.terminate()
      callback(value)
    }
    worker.onmessage = ({ data }) => finish(resolve, data)
    worker.onerror = (event) => {
      event.preventDefault()
      finish(reject, Error(event.message))
    }
    worker.postMessage(track)
  })
}

export async function playScore(track = 'happy') {
  try {
    return await renderInWorker(track)
  } catch {
    const { perform, rate } = await import('./piano.js?race=1')
    return { channels: perform(track), rate }
  }
}

export async function loadTrack(audio, track) {
  const { file } = tracks[track]
  if (file) {
    const response = await fetch(new URL(file, import.meta.url))
    if (!response.ok) throw Error(file + ' HTTP ' + response.status)
    return audio.decodeAudioData(await response.arrayBuffer())
  }
  const { channels, rate } = await playScore(track)
  const buffer = audio.createBuffer(channels.length, channels[0].length, rate)
  channels.forEach((pcm, i) => buffer.copyToChannel(pcm, i))
  return buffer
}

// Bound decoded PCM memory to two tracks even after several laps on a phone.
export function prepareTrack(audio, track) {
  if (!audio) return null
  if (cache.has(track)) {
    const entry = cache.get(track)
    cache.delete(track)
    cache.set(track, entry)
    return entry
  }
  if (cache.size >= 2) cache.delete(cache.keys().next().value)
  const entry = loadTrack(audio, track).catch((error) => {
    if (cache.get(track) === entry) cache.delete(track)
    console.warn('음악을 불러오지 못했습니다.', error)
    return null
  })
  cache.set(track, entry)
  return entry
}

function stop(audio, fade = 0) {
  if (!playingSource) return
  const { source, gain } = playingSource
  const now = audio.currentTime
  if (fade) {
    fading.add(source)
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + fade)
  }
  source.stop(now + fade)
  playingSource = null
}

export async function soundtrack(audio, playing, reset = false, track = 'happy') {
  const job = ++request
  const changed = track !== currentTrack
  currentTrack = track
  if (changed || reset) offset = 0
  if (!playing || reset) {
    for (const old of fading) old.stop()
    fading.clear()
    if (playingSource && !reset && playingSource.track === track)
      offset = (audio.currentTime - playingSource.origin) % playingSource.source.buffer.duration
    stop(audio)
  }
  if (!audio || !playing || playingSource?.track === track) return
  const buffer = await prepareTrack(audio, track)
  if (request !== job || !buffer) return
  const fade = playingSource ? 0.75 : 0
  stop(audio, fade)
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const gain = audio.createGain()
  gain.gain.setValueAtTime(fade ? 0 : tracks[track].gain, audio.currentTime)
  if (fade) gain.gain.linearRampToValueAtTime(tracks[track].gain, audio.currentTime + fade)
  source.connect(gain).connect(audio.destination)
  source.onended = () => {
    fading.delete(source)
    source.disconnect()
    gain.disconnect()
  }
  playingSource = { source, gain, track, origin: audio.currentTime - offset }
  source.start(0, offset)
}

// Follow the audio clock after decoding, crossfades, pauses and loop boundaries.
export function trackSeconds(track) {
  if (playingSource?.track !== track) return null
  const { source, origin } = playingSource
  return (source.context.currentTime - origin) % source.buffer.duration
}
