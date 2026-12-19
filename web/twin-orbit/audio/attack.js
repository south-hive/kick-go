import { getAudio } from './audio.js'

let hiss
// Only short, individual voices. Flight ticks drive the sequence so a pause
// never schedules a future impact and an interception can stop the volley.
export function attackSound(cue, count, { index = 0, duration = .1 } = {}) {
  const audio = getAudio()
  if (!audio || audio.state !== 'running') return
  const now = audio.currentTime
  const power = Math.min(1.6, 1 + count * .06)
  function envelope(node, duration, volume) {
    const g = audio.createGain()
    g.gain.setValueAtTime(.0001, now)
    g.gain.linearRampToValueAtTime(volume, now + .006)
    g.gain.exponentialRampToValueAtTime(.0001, now + duration)
    node.connect(g)
    g.connect(audio.destination)
  }
  function sweep(hz, end, duration, volume, type = 'sine') {
    const osc = audio.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(hz, now)
    osc.frequency.exponentialRampToValueAtTime(end, now + duration)
    envelope(osc, duration, volume)
    osc.start(now)
    osc.stop(now + duration)
  }
  function whoosh(start, end, duration, volume) {
    if (!hiss) {
      hiss = audio.createBuffer(1, Math.ceil(audio.sampleRate * .38), audio.sampleRate)
      const data = hiss.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter()
    source.buffer = hiss
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(start, now)
    filter.frequency.exponentialRampToValueAtTime(end, now + duration)
    source.connect(filter)
    envelope(filter, duration, volume)
    source.start(now, 0, duration)
  }
  if (cue === 'charge') {
    sweep(125, count >= 10 ? 930 : 540, duration, .075, 'triangle')
    whoosh(420, 2100, duration, .11)
  } else if (cue === 'shot') {
    sweep(560 + index * 112, 87, .135, .075, 'triangle')
    whoosh(3200, 360, .15, .13)
  } else if (cue === 'impact') {
    sweep(178, 42, .27, .12 * power)
    whoosh(2700, 130, .26, .16 * power)
    if (count >= 6) sweep(98, 32, .36, .09)
  } else if (cue === 'block' || cue === 'counter') {
    sweep(470, 690, .16, .085)
    sweep(710, 1030, .22, .065)
    whoosh(4400, 830, .14, .12)
    if (cue === 'counter') sweep(240, 1250, .3, .09, 'triangle')
  }
}
