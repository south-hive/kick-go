// Shared Web Audio context for effects and the current stage track.
let audio
export const getAudio = () => audio
export function sound(f, d = 0.07, v = 0.04, type = 'sine') {
  if (!audio) return
  let oscillator = audio.createOscillator(),
    gain = audio.createGain(),
    t = audio.currentTime
  oscillator.type = type
  oscillator.frequency.value = f
  gain.gain.value = v
  gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
  oscillator.connect(gain)
  gain.connect(audio.destination)
  oscillator.start()
  oscillator.stop(t + d)
}
export function unlock() {
  if (window.AudioContext) {
    audio ??= new AudioContext()
    audio.resume()
  }
}
