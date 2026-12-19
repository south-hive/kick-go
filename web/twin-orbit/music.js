// One shared render. A late response must not restart a paused game.
let loading,
  source,
  origin,
  offset = 0,
  request = 0

function renderInWorker() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./piano-worker.js', import.meta.url), { type: 'module' })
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
  })
}

export async function playScore() {
  try {
    return await renderInWorker()
  } catch {
    // Older browsers may support Web Audio but not module workers.
    const { perform, rate } = await import('./piano.js')
    return { channels: perform(), rate }
  }
}

async function loadPiano(audio) {
  const { channels, rate } = await playScore()
  const track = audio.createBuffer(channels.length, channels[0].length, rate)
  channels.forEach((pcm, i) => track.copyToChannel(pcm, i))
  return track
}

export async function soundtrack(audio, playing, reset = false) {
  const current = ++request
  if (source && (!playing || reset)) {
    offset = (audio.currentTime - origin) % source.buffer.duration
    source.stop()
    source.disconnect()
    source = null
  }
  if (reset) offset = 0
  if (!audio || !playing || source) return
  loading ??= loadPiano(audio).catch((error) => {
    loading = null
    console.warn('피아노 음악을 불러오지 못했습니다.', error)
    return null
  })
  const buffer = await loading
  if (current !== request || !buffer) return
  source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const volume = audio.createGain()
  volume.gain.value = 0.58
  source.connect(volume).connect(audio.destination)
  origin = audio.currentTime - offset
  source.start(0, offset)
}
