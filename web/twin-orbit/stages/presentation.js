import { createStageDirector, options, tracks, durationText } from './stages.js?shuffle=1'
import { sky } from './space.js?race=1'
import trackData from '../audio/opening-track.json' with { type:'json' }
import { createShow } from './show.js?stage=3'
import { rosePerformance } from '../view/performance.js?stage=3'
import { soundtrack, prepareTrack, trackSeconds } from '../audio/music.js?race=1'

// Coordinates the three independent presentation channels. Nothing here writes match data.
export function createPresentation({ preferences, save, getAudio, isAudible, isPlaying, repaint }) {
  let skin
  const stage = document.getElementById('stageName')
  const perform = rosePerformance()
  let rate = 60, elapsed = 0, started = 0
  // An opener never consumes a slot in the seeded local playlist.
  let opening = false, playlistStart = 0, matchSeed
  const extra = { openingMode: preferences.openingMode, clip: preferences.clip }
  const persist = () => save({ ...director.preferences, ...extra })
  const show = createShow({
    preferences, isPlaying, isAudible,
    save(value) { Object.assign(extra, value); persist() },
    ended: () => { if (opening) shuffle() },
    fallback() {
      if (opening) {
        shuffle()
        stage.title = '첫 곡을 재생할 수 없어 기본 음악을 재생합니다.'
      } else play(director.scene.music, false)
    },
  })
  function play(track, reset) {
    if (reset || !isPlaying()) perform.pause()
    const external = show.use(opening ? 'opening' : track, reset)
    return soundtrack(getAudio(), isAudible() && !external, reset, track).catch(console.error)
  }
  const director = createStageDirector({
    preferences,
    initialSky: new URLSearchParams(location.search).get('stage'),
    preload: (id) => {
      if (isAudible()) prepareTrack(getAudio(), id)
    },
    sky: id => sky(opening ? 'coast' : id),
    blocks: (id) => {
      skin = id
    },
    music: play,
    label(scene, changed) {
      if (opening) {
        stage.textContent = '♫ ' + trackData.title + ' ›'
        stage.title = trackData.artist + ' · ' + trackData.title + '　다음 곡으로'
        return
      }
      if (changed) started = elapsed
      stage.textContent = String(scene.index + 1).padStart(2, '0') + ' · ' + scene.name + ' ›'
      stage.title = options.music[scene.music] + ' · 다음 스테이지로 전환'
      if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.getElementById('space').animate([{ opacity: 0.28 }, { opacity: 1 }], { duration: 650 })
      }
    },
  })
  function shuffle() {
    opening = false
    started = playlistStart = elapsed
    director.begin(rate, matchSeed)
    repaint()
  }
  function songText() {
    if (opening) return '♪　' + trackData.artist + ' · ' + trackData.title + '　/　장미 신사'
    const track = tracks[director.scene.music]
    if (show.selected && director.scene.music === 'coast') return '♫　' + show.title
    return '♫　' + track.title + ' · ' + track.style + ' · ' + durationText(track.seconds)
  }
  stage.onclick = () => {
    if (opening) shuffle()
    else director.next()
    stage.blur()
    repaint()
  }
  addEventListener('resize', () => sky(opening ? 'coast' : director.scene.sky))
  director.begin(60)
  perform.lobby(show.concert)
  return {
    get blocks() {
      return skin
    },
    music: (reset = false) => play(director.scene.music, reset),
    begin(hz, seed, match = false) {
      perform.lobby(!match && show.concert)
      rate = hz
      started = elapsed = playlistStart = 0
      matchSeed = seed
      opening = match && show.available
      director.begin(hz, seed, opening ? 'coast' : undefined, match)
    },
    advance(tick) {
      elapsed = tick
      // If the browser blocks playback or stops delivering player events,
      // the stage button and the match clock can still advance the playlist.
      if (opening && tick >= rate * 240 && !show.running) shuffle()
      if (!opening) director.advance(tick - playlistStart)
      const track = director.scene.music
      const special = opening || (show.selected && track === 'coast')
      const style = !opening && track === 'snow' ? 'folk' : special && show.dance ? 'pop' : 'air'
      const time = (special ? show.seconds : trackSeconds(track)) ?? (tick-started)/rate
      perform(style, time, special ? null : track, show.relayTime, isPlaying() && show.running)
    },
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
        '</div><small>첫 곡은 Lovesick입니다. 내 음원을 선택하면 영상 없이 춤과 음악을 재생합니다. 내장곡 여섯 곡은 한 번씩 듣고 다시 섞습니다.　<a style="color:var(--mint)" href="./listen.html?track=' +
        director.scene.music +
        '" target="_blank" rel="noopener">여섯 곡 듣기 ↗</a></small></details>' + show.settings
      )
    },
    bind() {
      const refresh = () => {
        document.querySelector('.song').textContent = songText()
        document.querySelector('.themes a').href = './listen.html?track=' + director.scene.music
        repaint()
      }
      show.bind(() => {
        if (opening && (!show.enabled || !show.available)) shuffle()
        else if (show.selected) {
          if (opening) shuffle()
          director.set('music','auto')
          document.querySelector('[data-channel=music]').value = 'auto'
          director.select('coast')
          persist()
        }
        refresh()
      })
      for (const el of document.querySelectorAll('[data-channel]')) {
        el.onchange = () => {
          if (opening && el.dataset.channel === 'music' && el.value !== 'auto') shuffle()
          director.set(el.dataset.channel, el.value)
          persist()
          refresh()
        }
      }
    },
  }
}
