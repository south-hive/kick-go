import score from './happy-score.js'
import { playScore } from './music.js?stages=1'
import { sky } from './space.js'

sky()
addEventListener('resize', sky)
const $ = (id) => document.getElementById(id)
const keys = $('keys').getContext('2d')
const slider = $('position'),
  button = $('play')
const duration = score.length * score.step
slider.max = duration
const piano = []
let white = 0
for (let note = 41; note <= 100; note++) {
  const black = [1, 3, 6, 8, 10].includes(note % 12)
  piano.push({ note, black, x: white - (black ? 0.32 : 0) })
  if (!black) white++
}
piano.sort((a, b) => a.black - b.black)
const width = keys.canvas.width / white
let audio, source, buffer, origin, frame
function display() {
  const t = Number(slider.value)
  $('time').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
  const active = new Map()
  score.voices.forEach((v, i) => {
    const hit = v.find(
      ([start, , length]) => t >= start * score.step + 0.031 && t < (start + length) * score.step + 0.031,
    )
    if (hit) active.set(hit[1], ['#5cfbd4', '#ff91ba', '#ffdc75'][i])
  })
  keys.fillStyle = '#0b142d'
  keys.fillRect(0, 0, keys.canvas.width, keys.canvas.height)
  for (const { note, black, x } of piano) {
    keys.fillStyle = active.get(note) || (black ? '#101933' : '#e3eafa')
    keys.fillRect(x * width + 1, 0, black ? width * 0.64 : width - 2, black ? 103 : 165)
  }
}
function update() {
  slider.value = (audio.currentTime - origin) % duration
  display()
  frame = requestAnimationFrame(update)
}
function stop() {
  cancelAnimationFrame(frame)
  source?.stop()
  source?.disconnect()
  source = null
  button.textContent = '재생'
}
function start() {
  source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const gain = audio.createGain()
  gain.gain.value = 0.58
  source.connect(gain).connect(audio.destination)
  origin = audio.currentTime - Number(slider.value)
  source.start(0, Number(slider.value) % duration)
  button.textContent = '정지'
  update()
}
slider.oninput = () => {
  if (source) {
    stop()
    start()
  } else display()
}
display()
try {
  const { channels, rate } = await playScore()
  buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: 2, sampleRate: rate })
  channels.forEach((pcm, i) => buffer.copyToChannel(pcm, i))
  button.disabled = false
  button.textContent = '재생'
  button.onclick = () => {
    audio ??= new AudioContext()
    audio.resume()
    if (source) stop()
    else start()
  }
  addEventListener('pagehide', stop)
} catch (e) {
  $('status').textContent = '악보를 불러오지 못했습니다. ' + e.message
}
