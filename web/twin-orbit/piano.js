import happy from './happy-score.js'
import { composition } from './stage-scores.js?race=1'

// A bank of resonant partials fitted to five registers of the supplied performance.
// Rows hold frequency in Hz, relative level, decay rate and attack time in ms.
// Frequencies include the stretch of the high notes and the stiff-string overtones.
const registers = [
  [
    50,
    48,
    [
      [130.6, 2030, 4.4, 20],
      [261.4, 1570, 1.55, 51],
      [392.3, 1070, 1.1, 26],
      [523.5, 500, 1.6, 26],
      [654.0, 760, 2.35, 23],
      [784.8, 610, 1.35, 40],
      [916.7, 320, 1.5, 30],
      [1049, 60, 9, 8],
      [1180, 209, 2.2, 21],
      [1312.6, 106, 1.4, 21],
      [1444.9, 135, 1.5, 22],
      [1576.6, 176, 6, 7],
      [1711, 198, 2.6, 27],
      [1844.8, 220, 1.95, 24],
      [1978, 162, 3, 15],
      [2247.7, 88, 3.4, 20],
      [2381, 48, 3, 15],
      [2513.7, 52, 3, 12],
    ],
  ],
  [
    62,
    60,
    [
      [261.0, 2340, 3.3, 24],
      [522.8, 748, 0.9, 11],
      [784.5, 1260, 3.25, 34],
      [1047, 228, 16, 7],
      [1310, 75, 16, 7],
      [1574.1, 351, 3.7, 22],
      [1839.6, 179, 2.2, 92],
      [2106.7, 118, 4, 22],
      [2374, 87, 3.7, 18],
      [2645.6, 71, 3.7, 22],
      [2917.2, 49, 4, 16],
      [3189.7, 50, 5, 12],
      [3467.2, 90, 5.7, 31],
      [3742.9, 86, 9, 17],
      [4019.5, 27, 5, 8],
    ],
  ],
  [
    76,
    72,
    [
      [522.8, 560, 1.9, 9],
      [1048.1, 987, 2.6, 26],
      [1574, 981, 6.45, 23],
      [2104.2, 534, 6.45, 18],
      [2636.8, 275, 9.1, 26],
      [3177.2, 315, 11.2, 23],
      [3722.6, 100, 8.5, 20],
      [4286.1, 38, 12, 15],
    ],
  ],
  [
    88,
    84,
    [
      [1049.5, 3430, 6.65, 52],
      [2103.4, 383, 10.3, 51],
      [3172.4, 99, 10.6, 8],
      [4258, 33, 9.8, 32],
    ],
  ],
  [
    127,
    96,
    [
      [2107.3, 2800, 12.5, 29],
      [4214.9, 124, 18.5, 16],
    ],
  ],
]
export const rate = 24000
const tau = 2 * Math.PI

// Generate a new struck key from oscillators only. Each pitch is computed once.
function pianoKey(note) {
  const [, base, partials] = registers.find(([limit]) => note <= limit)
  const ratio = 2 ** ((note - base) / 12)
  const wave = new Float32Array(rate * 1.6)
  for (const [index, [freq, level, decay, peak]] of partials.entries()) {
    const w = (tau * freq * ratio) / rate
    const attack = (rate * peak) / 1000 / ratio
    const phase = (index * 2.4 + note * 0.11) % tau
    const damp = Math.exp((-decay * ratio) / rate)
    let amp = level / 32768
    for (let k = 0; k < wave.length; k++) {
      if (k > attack) amp *= damp
      const rise = k < attack ? 0.52 + 0.48 * Math.sin((1.57 * k) / attack) : 1
      const bend = 0.7 * (1 - Math.exp(-k / (0.013 * rate)))
      wave[k] += Math.sin(w * k + phase + bend) * amp * rise
    }
  }
  // Hammer contact and short-lived soundboard resonances at each strike.
  const fundamental = (tau * partials[0][0] * ratio) / rate
  const body = note < 77 ? 1.12 : 0.8
  let seed = note,
    noise = 0
  for (let k = 0; k < rate * 0.22; k++) {
    const t = k / rate
    const phase = fundamental * k
    const thump =
      body *
      (0.012 * Math.sin(tau * 103 * t) +
        0.008 * Math.sin(tau * 148 * t + 0.61) +
        0.006 * Math.sin(tau * 380 * t + 1.3)) *
      Math.exp(-21 * t)
    const transient =
      0.034 *
      Math.exp(-70 * t) *
      (Math.sin(1.044 * phase + 1.2) +
        0.72 * Math.sin(0.946 * phase - 0.3) +
        0.32 * Math.sin(1.31 * phase) +
        0.28 * Math.sin(2.03 * phase))
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    noise = 0.72 * noise + 0.28 * (seed / 2147483648 - 1)
    const contact = (0.038 * noise + 0.013 * Math.sin(2.47 * phase)) * Math.exp(-98 * t)
    const echo = 0.019 * Math.exp(-39 * t) * Math.sin(1.021 * phase + 1.3)
    wave[k] = (wave[k] + thump + transient + contact + echo) * Math.min(1, t / 0.0023)
  }
  return wave
}

export function perform(track = 'happy') {
  const score = track === 'happy' ? happy : composition(track)
  const frames = Math.round(score.step * score.length * rate)
  const left = new Float32Array(frames),
    right = new Float32Array(frames)
  const keys = new Map()
  for (const voice of score.voices)
    for (const [start, note, duration, velocity] of voice) {
      if (!keys.has(note)) keys.set(note, pianoKey(note))
      const wave = keys.get(note)
      const at = Math.round((start * score.step + 0.031 + 0.008 * Math.sin(start * 4.1 + note)) * rate)
      const hold = Math.round(duration * score.step * rate)
      const release = Math.round(0.16 * rate)
      const pan = (note - 72) * 0.004
      const end = Math.min(wave.length, hold + release, frames - at)
      for (let i = 0; i < end; i++) {
        const env = i < hold ? 1 : (1 - (i - hold) / release) ** 2
        const v = (wave[i] * env * velocity) / 100
        left[at + i] += v * (1 - pan)
        right[at + i] += v * (1 + pan)
      }
    }
  // Early room reflections and a short fade on the tail of the last chord.
  for (let i = 0; i < frames; i++) {
    if (i > 1128) {
      left[i] += 0.085 * right[i - 691] + 0.026 * left[i - 1128]
      right[i] += 0.086 * left[i - 782] + 0.027 * right[i - 1021]
    }
    const gain = 1.1 * Math.min(1, (frames - 1 - i) / (0.15 * rate))
    left[i] *= gain
    right[i] *= gain
  }
  return [left, right]
}
