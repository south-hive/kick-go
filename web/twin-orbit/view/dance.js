// Practice clip clock. Align the cheek sweep at 0:51 and the corresponding
// returns 112 and 212 quarter notes later. Other sections use free steps.
export const firstHook = 47.25
const beat = 60 / 128
const hooks = [0,112,212].map(count => firstHook + count*beat)
export function danceFrame(seconds) {
  const start = hooks.find(t => seconds >= t && seconds < t+32*beat)
  const hook = start !== undefined
  const time = seconds - (start ?? 0)
  const frame = Math.floor((time/beat + (hook ? 8 : 0))*8) % (hook ? 128 : 64)
  return { hook, frame }
}

// Eight poses per beat. Use the score's exact eighth-note lengths instead of
// rounded BPM labels. The racing track changes tempo during the middle break.
export function bandFrame(track, seconds) {
  const t = Math.max(0, seconds)
  let beats
  switch (track) {
    case 'happy': beats = t / .8; break
    case 'tide': beats = t / .64; break
    case 'meteor': beats = t / .476; break
    case 'night': {
      const fast = Math.min(64 * 60 / 174, Math.max(0, t - 38.4))
      beats = (t - fast) * 150 / 60 + fast * 174 / 60
      break
    }
    default: beats = t * 128 / 60
  }
  const part = track === 'snow' ? '' :
    track === 'coast' || track === 'night' || Math.floor(beats / 8) % 2 === 0 ? 'free' : ''
  return { part, frame: Math.floor(beats * 8) % 64 }
}
