import { createStageDirector, options } from './stages.js'
import { sky } from './space.js?stages=1'
import { soundtrack } from './music.js?stages=1'

// Coordinates the three independent presentation channels. Nothing here writes match data.
export function createPresentation({ preferences, save, getAudio, isAudible, repaint }) {
  let skin
  const stage = document.getElementById('stageName')
  function play(track, reset) {
    return soundtrack(getAudio(), isAudible(), reset, track).catch(console.error)
  }
  const director = createStageDirector({
    preferences,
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
        '<p class="song">♫　' +
        options.music[director.scene.music] +
        ' · 피아노</p>' +
        '<details class="themes"><summary>스테이지 설정</summary><div>' +
        rows.join('') +
        '</div><small>자동으로 두면 스테이지를 따라 바뀝니다.</small></details>'
      )
    },
    bind() {
      for (const el of document.querySelectorAll('[data-channel]')) {
        el.onchange = () => {
          director.set(el.dataset.channel, el.value)
          save(director.preferences)
          document.querySelector('.song').textContent =
            '♫　' + options.music[director.scene.music] + ' · 피아노'
          repaint()
        }
      }
    },
  }
}
