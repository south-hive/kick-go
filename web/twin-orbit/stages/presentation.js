import { createStageDirector, options, tracks, durationText } from './stages.js?shuffle=1'
import { sky } from './space.js?race=1'
import { soundtrack, prepareTrack } from '../audio/music.js?race=1'

// Coordinates the three independent presentation channels. Nothing here writes match data.
export function createPresentation({ preferences, save, getAudio, isAudible, repaint }) {
  let skin
  const stage = document.getElementById('stageName')
  function play(track, reset) {
    return soundtrack(getAudio(), isAudible(), reset, track).catch(console.error)
  }
  const director = createStageDirector({
    preferences,
    initialSky: new URLSearchParams(location.search).get('stage'),
    preload: (id) => {
      if (isAudible()) prepareTrack(getAudio(), id)
    },
    sky,
    blocks: (id) => {
      skin = id
    },
    music: play,
    label(scene, changed) {
      stage.textContent = String(scene.index + 1).padStart(2, '0') + ' · ' + scene.name + ' ›'
      stage.title = options.music[scene.music] + ' · 다음 스테이지로 전환'
      if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.getElementById('space').animate([{ opacity: 0.28 }, { opacity: 1 }], { duration: 650 })
      }
    },
  })
  function songText() {
    const track = tracks[director.scene.music]
    return '♫　' + track.title + ' · ' + track.style + ' · ' + durationText(track.seconds)
  }
  stage.onclick = () => {
    director.next()
    stage.blur()
    repaint()
  }
  addEventListener('resize', () => sky(director.scene.sky))
  director.begin(60)
  return {
    get blocks() {
      return skin
    },
    music: (reset = false) => play(director.scene.music, reset),
    begin: director.begin,
    advance: director.advance,
    settings() {
      const user = director.preferences
      const rows = Object.entries({ sky: '배경', blocks: '블록', music: '음악' }).map(([channel, label]) => {
        const choices = { auto: '자동', ...options[channel] }
        return (
          '<label>' +
          label +
          '<select data-channel="' +
          channel +
          '">' +
          Object.entries(choices)
            .map(
              ([key, text]) =>
                '<option value="' +
                key +
                '"' +
                (user[channel] === key ? ' selected' : '') +
                '>' +
                text +
                '</option>',
            )
            .join('') +
          '</select></label>'
        )
      })
      return (
        '<p class="song">' +
        songText() +
        '</p>' +
        '<details class="themes"><summary>스테이지 설정</summary><div>' +
        rows.join('') +
        '</div><small>자동은 다섯 곡을 한 번씩 듣고 다시 섞습니다.　<a style="color:var(--mint)" href="./listen.html?track=' +
        director.scene.music +
        '" target="_blank" rel="noopener">다섯 곡 듣기 ↗</a></small></details>'
      )
    },
    bind() {
      for (const el of document.querySelectorAll('[data-channel]')) {
        el.onchange = () => {
          director.set(el.dataset.channel, el.value)
          save(director.preferences)
          document.querySelector('.song').textContent = songText()
          document.querySelector('.themes a').href = './listen.html?track=' + director.scene.music
          repaint()
        }
      }
    },
  }
}
