import trackData from '../audio/opening-track.json' with { type:'json' }
import { openingAudio } from '../audio/opening.js?bgm=1'
export const mv = 'pe-rk1ekb4w'
export const practice = 'blkJjO2QoIs'
const valid = id => /^[a-zA-Z0-9_-]{11}$/.test(id)
export function videoId(input) {
  try {
    const url = new URL(input)
    const domain = url.hostname.replace(/^(www|m|music)\./, '')
    let id
    if (domain === 'youtu.be') id = url.pathname.slice(1)
    if (domain === 'youtube.com' || domain === 'youtube-nocookie.com')
      id = url.pathname === '/watch' ? url.searchParams.get('v') :
        url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
    return valid(id) ? id : null
  } catch { return null }
}

let loading
export function youtube() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timer = setTimeout(fail, 12000)
    function fail() {
      clearTimeout(timer)
      script.remove()
      loading = undefined
      reject(Error('YouTube unavailable'))
    }
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); resolve(window.YT) }
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = fail
    document.head.append(script)
  })
  return loading
}

export function createShow({ preferences, save, isPlaying, isAudible, fallback, ended }) {
  const $ = id => document.getElementById(id)
  const query = new URLSearchParams(location.search)
  // Hosted play opens with Lovesick. Local practice stays offline by default.
  const concert = query.has('concert') ? query.get('concert') === 'lovesick'
    : location.protocol === 'https:' && !query.has('stage')
  const mode = query.get('show') || preferences.openingMode
  let choice = !concert && mode === 'video' ? 'video' : 'dance'
  let id = valid(preferences.clip) ? preferences.clip : mv
  const source = concert && trackData.source
  const audio = openingAudio(() => {
    choice = 'dance'
    save({openingMode: choice, clip: id})
  }, source, trackData)
  const bgm = () => audio.url || source
  let opening = false
  let player, ready, file, media, generation = 0, active = false, failed = false
  const screen = document.createElement('section')
  screen.id = 'roseScreen'
  screen.hidden = true
  const lane = document.createElement('div')
  lane.id = 'matchLane'
  const arena = document.querySelector('.arena')
  arena.before(lane)
  lane.append(arena, screen)
  // Preserve the geometry of the two boards as a pair. Reserve a separate,
  // unobstructed rectangle only while an embedded player is on screen.
  function fit() {
    if (screen.hidden || !arena.offsetWidth) return
    const stack = getComputedStyle(lane).flexDirection === 'column'
    const w = lane.clientWidth - (stack ? 0 : screen.offsetWidth + 10)
    const h = lane.clientHeight - (stack ? screen.offsetHeight + 10 : 0)
    // Portrait phones have spare width after the video reserves its height.
    // Enlarge the centre column without taking pixels from either board.
    const link = arena.querySelector('.link')
    const target = Math.min(1, h / arena.offsetHeight)
    if (stack && target > 0 && innerWidth <= 700) {
      const room = w - 3 - (arena.offsetWidth - link.offsetWidth)*target
      link.style.width = Math.floor(Math.min(114, Math.max(45,room))/target) + 'px'
    } else link.style.width = ''
    const scale = Math.min(target, w / arena.offsetWidth)
    if (scale > 0 && Math.abs(Number(arena.style.zoom || 1) - scale) > .0001) {
      arena.style.zoom = scale
      window.dispatchEvent(new Event('orbit-layout'))
    }
  }
  const resize = new ResizeObserver(fit)
  for (const el of [lane,screen,arena]) resize.observe(el)
  function clear() {
    generation++
    player?.destroy()
    player = ready = null
    if (media) {
      media.onended = media.onerror = null
      media.pause()
      media.removeAttribute('src')
      media.load()
      media.remove()
      media = null
    }
    screen.replaceChildren()
    screen.hidden = true
    arena.querySelector('.link').style.width = ''
    if (arena.style.zoom) {
      arena.style.zoom = ''
      window.dispatchEvent(new Event('orbit-layout'))
    }
    delete $('game').dataset.screen
    active = false
  }
  function error(job) {
    if (job !== generation) return
    clear()
    failed = true
    $('stageName').title = '영상 재생 불가 · 기본 음악으로 전환했습니다.'
    fallback()
  }
  function sync() {
    const play = isPlaying()
    if (media) {
      media.muted = !isAudible()
      const job = generation
      if (play) media.play().catch(e => { if (e.name !== 'AbortError') error(job) })
      else media.pause()
    }
    if (!ready) return
    if (isAudible()) player.unMute()
    else player.mute()
    if (play) player.playVideo()
    else player.pauseVideo()
  }
  function start() {
    const first = opening
    const clip = first && id !== practice ? mv : id
    const job = ++generation
    active = true
    if (first && choice === 'dance') {
      if (!bgm()) return error(job)
      media = new Audio()
      media.id = 'roseAudio'
      media.volume = trackData.volume
      media.onended = () => { if (job === generation) ended() }
      media.onerror = () => error(job)
      media.src = bgm()
      screen.append(media)
      return
    }
    if (file && !first) {
      media = document.createElement('video')
      media.id = 'roseBackdrop'
      media.hidden = choice !== 'video'
      media.loop = media.playsInline = true
      media.volume = .36
      media.onerror = () => error(job)
      media.src = file.url
      $('space').after(media)
      return
    }
    $('game').dataset.screen = choice
    screen.hidden = false
    const mount = document.createElement('div')
    const note = document.createElement('small')
    note.textContent = 'YouTube 연결 중…'
    screen.append(mount,note)
    fit()
    youtube().then(YT => {
      if (job !== generation) return
      player = new YT.Player(mount, {
        videoId:clip, width:'100%', height:'100%',
        playerVars:{ playsinline:1, origin:location.origin, disablekb:1, ...(first ? {} : { loop:1, playlist:clip }) },
        events:{
          onReady() {
            if (job !== generation) return
            ready = true
            player.setVolume(36)
            note.textContent = '영상을 누르면 재생됩니다.'
            sync()
          },
          onStateChange(e) {
            if (job !== generation || !ready) return
            if (e.data === 0 && first) return ended()
            if (e.data === 1 && !isPlaying()) player.pauseVideo()
            note.textContent = e.data === 1 ? '게임판을 누르면 키보드로 조작할 수 있어요.' : '영상에서 재생을 눌러 주세요.'
          },
          onError:() => error(job),
        },
      })
    }).catch(() => error(job))
  }
  return {
    get available() { return choice === 'video' || !!bgm() },
    get concert() { return concert },
    get relayTime() {
      if (!opening || !active || choice !== 'dance') return null
      if (!media || !trackData.performance) return null
      return Math.abs(media.duration - trackData.seconds) < .65 ? media.currentTime : null
    },
    get selected() { return choice === 'video' && !!(file || (id !== mv && id !== practice)) },
    get enabled() { return choice !== 'off' },
    get running() { return media ? !media.paused : !!(ready && player.getPlayerState?.() === 1) },
    get dance() { return (opening ? choice !== 'video' : choice === 'dance') && active },
    get seconds() {
      const time = media?.currentTime ?? (ready ? player.getCurrentTime() : null)
      if (time == null) return null
      // The practice clip includes a short count-in before the song.
      return id === practice && !media ? time : time + 3
    },
    get title() { return file?.name || (id === mv || id === practice ? '채령 · Lovesick' : 'YouTube') },
    use(track,reset) {
      const first = track === 'opening'
      const useMedia = first || (track === 'coast' && this.selected)
      if (first && reset && choice === 'off') choice = 'dance'
      if (reset || !useMedia || first !== opening) { clear(); failed = false }
      opening = first
      if (!useMedia || failed) return false
      if (!active && isPlaying()) start()
      sync()
      return true
    },
    settings: `<details class="concert"><summary>장미 신사의 무대</summary>
      <label>공연 모드<select id="roseMode">
        <option value="off">현재 공연 건너뛰기</option>
        <option value="dance">1　음악만 · 장미 신사 댄스</option>
        <option value="video">2　영상 켜기 · 장미 신사 중계</option>
      </select></label>
      <small id="audioNote"></small>
      <div id="roseSources">
        <label>재생할 영상<select id="roseClip">
          <option value="${mv}">채령 · Lovesick 공식 MV</option>
          <option value="${practice}">채령 · Lovesick 안무 연습</option>
          <option value="other">다른 YouTube 영상</option>
          <option value="file">내 기기의 파일</option>
        </select></label>
        <input type="url" id="roseUrl" aria-label="YouTube 주소" placeholder="YouTube 주소 붙여넣기" hidden>
        <input type="file" id="roseFile" aria-label="배경 영상 선택" accept="video/*" hidden>
        <small id="roseNote" role="status"></small>
      </div></details>`,
    bind(change) {
      const select = $('roseMode'), clip = $('roseClip'), url = $('roseUrl'), input = $('roseFile')
      select.value = choice
      select.querySelector('[value=off]').hidden = !opening
      clip.value = file ? 'file' : [mv,practice].includes(id) ? id : 'other'
      if (clip.value === 'other') url.value = 'https://youtu.be/' + id
      function refresh() {
        $('roseSources').hidden = choice !== 'video'
        $('audioNote').hidden = choice !== 'dance'
        $('audioNote').textContent = audio.url
          ? '첫 곡 · ' + audio.filename + '　/　시작 화면에서 변경하거나 삭제할 수 있습니다.'
          : source ? '첫 곡 · ' + trackData.title + '　/　대전 시작과 함께 배경음악이 재생됩니다.'
          : '시작 화면에서 음원을 지정하세요. 파일이 없으면 내장곡을 재생합니다.'
        url.hidden = clip.value !== 'other'
        input.hidden = clip.value !== 'file'
        $('roseNote').textContent = clip.value === 'file'
          ? (file ? file.name + ' · 이 탭에서만 사용' : '선택한 파일은 첫 곡 이후 해안 무대에서 재생합니다.') +
            ' 영상은 전체 배경에 표시됩니다.'
          : '첫 곡은 YouTube의 Lovesick입니다. 다른 영상은 이후 해안 무대에서 재생합니다.' +
            ' 전체 배경은 내 기기의 영상 파일로 바꿀 수 있습니다.'
      }
      function apply() {
        clear()
        failed = false
        save({openingMode:choice === 'off' ? 'dance' : choice,clip:id})
        refresh()
        change()
      }
      function releaseFile() {
        if (file) URL.revokeObjectURL(file.url)
        file = null
        input.value = ''
      }
      select.onchange = () => {
        choice = select.value
        apply()
      }
      clip.onchange = () => {
        releaseFile()
        if (valid(clip.value)) id = clip.value
        apply()
      }
      url.onchange = () => {
        const next = videoId(url.value.trim())
        if (!next) { $('roseNote').textContent = '주소를 확인해 주세요. 기존 영상을 유지합니다.'; return }
        id = next
        apply()
      }
      input.onchange = () => {
        const item = input.files[0]
        if (!item) return
        if (choice === 'video' && !item.type.startsWith('video/')) {
          $('roseNote').textContent = '전체 배경에는 영상 파일이 필요합니다.'
          return
        }
        releaseFile()
        file = {url:URL.createObjectURL(item),name:item.name}
        apply()
      }
      refresh()
    },
  }
}
