import trackData from '../audio/opening-track.json' with { type:'json' }
import happy from '../audio/happy-score.js'
import { composition } from '../audio/stage-scores.js?race=1'
import { tracks, stages, durationText } from '../stages/stages.js?race=1'
import { prepareTrack } from '../audio/music.js?race=1'
import { sky } from '../stages/space.js?race=1'

const $ = (id) => document.getElementById(id)
const concert = document.querySelector('.concertLink')
concert.textContent = '♫ ' + trackData.title
if (trackData.performance?.poster) {
  const portrait = document.querySelector('img[alt="장미 신사"]')
  if (portrait) portrait.src = new URL('../view/' + trackData.performance.poster, import.meta.url).href
}
const keys = $('keys').getContext('2d')
const slider = $('position'),
  button = $('play')
const select = $('track')
for (const [id, track] of Object.entries(tracks))
  select.add(new Option(track.title + '　·　' + durationText(track.seconds), id))
const query = new URLSearchParams(location.search).get('track')
if (Object.hasOwn(tracks, query)) select.value = query
let score,
  duration,
  peaks,
  theme,
  job = 0
new ResizeObserver(() => sky(theme)).observe($('space'))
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
function waveform(buffer) {
  const samples = buffer.getChannelData(0)
  const bars = new Float32Array(210)
  for (let i = 0; i < samples.length; i += 8) {
    const k = Math.floor((i * bars.length) / samples.length)
    bars[k] = Math.max(bars[k], Math.abs(samples[i]))
  }
  return bars
}
function display() {
  const t = Number(slider.value)
  $('time').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
  if (!score) {
    const { width, height } = keys.canvas
    keys.fillStyle = '#0b142d'
    keys.fillRect(0, 0, width, height)
    if (peaks)
      peaks.forEach((value, i) => {
        const h = Math.max(3, value * height)
        keys.fillStyle = i / peaks.length <= t / duration ? '#62f8d5' : '#6272aa'
        keys.fillRect(i * 5, (height - h) / 2, 3, h)
      })
    return
  }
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
  gain.gain.value = tracks[select.value].gain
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
function selectTrack() {
  const resume = !!source || button.disabled
  job++
  stop()
  button.disabled = false
  const id = select.value,
    track = tracks[id]
  theme = stages.find((s) => s.music === id).sky
  document.body.dataset.sky = theme
  $('open-game').href = './?stage=' + theme
  $('status').textContent = track.style + ' · ' + track.tempo + ' BPM'
  $('jump').hidden = !track.file
  $('jump').textContent = id === 'night' ? '가속과 드리프트 듣기　0:38' : '기타 솔로 듣기　0:15'
  score = track.file ? null : id === 'happy' ? happy : composition(id)
  buffer = peaks = null
  duration = track.seconds
  slider.max = duration
  slider.value = 0
  $('keys').ariaLabel = score ? '연주 중인 피아노 건반' : '곡 파형과 재생 위치'
  sky(theme)
  display()
  if (resume) play()
  else if (track.file && window.OfflineAudioContext) {
    const request = job
    // Show the waveform before the first click, without opening an audio output.
    prepareTrack(new OfflineAudioContext(2, 1, 44100), id).then((data) => {
      if (request !== job || !data) return
      peaks = waveform(data)
      buffer = data
      display()
    })
  }
}
async function play() {
  const request = ++job
  button.disabled = true
  button.textContent = '준비 중'
  try {
    audio ??= new AudioContext()
    await audio.resume()
    if (job !== request) return
    const data = await prepareTrack(audio, select.value)
    if (job !== request) return
    if (!data) throw Error('음악을 불러오지 못했습니다.')
    if (buffer !== data) {
      buffer = data
      if (!score) peaks = waveform(data)
    }
    slider.max = duration = data.duration
    const track = tracks[select.value]
    $('status').textContent = track.style + ' · ' + track.tempo + ' BPM'
    start()
  } catch (e) {
    if (job === request) {
      $('status').textContent = e.message
      button.textContent = '재시도'
    }
  } finally {
    if (job === request) button.disabled = false
  }
}
select.onchange = selectTrack
button.onclick = () => (source ? stop() : play())
$('jump').onclick = () => {
  stop()
  slider.value = select.value === 'night' ? 38 : 14.5
  display()
  play()
}
addEventListener('pagehide', () => {
  job++
  button.disabled = false
  stop()
})
button.disabled = false
selectTrack()
