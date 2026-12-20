// The announcer reads confirmed ticks only. No inputs, predictions, or match writes.
import { side, score } from './view-model.js?burst=1'

const face = pose => new URL('./rose-' + pose + '.png', import.meta.url).href
const pretty = n => n.toLocaleString('ko-KR')
const brief = name => [...name].slice(0, 8).join('')

export function broadcastLine(state, names, goal) {
  const boards = [side(state, 0), side(state, 1)]
  const value = b => goal?.lines ? b[60] : Number(score(b)) + (goal ? 0 : b[63])
  const [a,b] = boards.map(value)
  const unit = goal?.unit || '점'
  if (a === b) return a ? '두 선수 모두 ' + pretty(a) + unit + ', 동률입니다!' : '아직 0 대 0. 첫 득점은 누가 할까요?'
  const lead = brief(names[a > b ? 0 : 1])
  if (goal) return lead + ', 결승까지 ' + pretty(Math.max(0, goal.target - Math.max(a,b))) + unit + ' 남았습니다!'
  return lead + ', ' + pretty(Math.abs(a-b)) + '점 차로 앞서갑니다.'
}

export function roseHost({ get, save }) {
  const live = document.getElementById('roseLive')
  const line = live.querySelector('span')
  const portrait = live.querySelector('img')
  const button = document.getElementById('roseVoice')
  const synth = window.speechSynthesis
  let voice, speaking, enabled = get('roseVoice', false)
  function stop() {
    if (speaking) synth.cancel()
    speaking = null
  }
  function voices() {
    voice = synth?.getVoices().find(v => v.localService && /^ko(-|_|$)/i.test(v.lang))
    button.hidden = !voice
    button.textContent = enabled ? '음성 켜짐' : '음성 꺼짐'
    button.setAttribute('aria-pressed', String(enabled))
  }
  function read(text) {
    if (!voice || !enabled || document.hidden) return
    stop()
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.onend = u.onerror = () => { if (speaking === u) speaking = null }
    speaking = u
    synth.speak(u)
  }
  voices()
  synth?.addEventListener('voiceschanged', voices)
  button.onclick = () => {
    enabled = !enabled
    save('roseVoice', enabled)
    voices()
    if (enabled) read('반갑습니다. 오늘의 진행을 맡은 장미 신사입니다.')
    else stop()
  }
  window.addEventListener('pagehide', stop)
  let next, updateAt, rate, names, goal, demo, showcase, opening, stage
  function say(text, pose = 'glance') {
    if (line.textContent === text && portrait.src === face(pose) && pose !== 'wave') return
    portrait.src = face(pose)
    line.textContent = text
    read(text)
  }
  const venue = () => document.getElementById('stageName').textContent.replace(/^\d+ · | ›$/g, '')
  function begin(tape, players, target, hz, replay) {
    stop()
    names = players
    goal = target
    rate = hz
    demo = tape.demo
    showcase = tape.showcase
    stage = venue()
    opening = true
    next = updateAt = 5 * hz
    const mode = document.getElementById('modeName').textContent
    say(stage.includes('Lovesick') && !replay ? mode + ' 시작! 장미 신사와 함께합니다.' :
      demo ? '두 줄을 지우면 공격이 시작됩니다.' :
      showcase ? '모은 줄을 한꺼번에 터뜨려 볼까요?' :
      (replay ? '다시 보는 ' + mode.replace(/^재생 · /, '') : mode) +
      (goal ? ' · ' + goal.label + '입니다!' : ' 시작! 최종 점수로 겨룹니다.'), 'wave')
  }
  function update(state, before) {
    const t = state[3]
    if (state[4]) return
    if (demo) {
      if (t === 51) say('첫 공격입니다! 한 줄을 지워 막아 볼까요?')
      if (t === 121) say(side(state,1)[60] ? '한 줄로 막아냈군요!' : '장애물이 한 줄 올라왔습니다.', 'wink')
      return
    }
    if (showcase) {
      for (const i of [0,1]) {
        const b = side(state,i)
        if (b[117]) say(names[i] + (b[118] ? ', ' + b[118] + '줄 방어 후 ' : ', ') + b[117] + '줄 공격!', 'wink')
      }
      return
    }
    const boards = [side(state, 0), side(state, 1)]
    const out = boards.findIndex(board => board[66] & 64)
    if (out !== -1 && !(side(before,out)[66] & 64)) {
      say(brief(names[1-out]) + ', 끝까지 지켜보겠습니다.', 'nod')
    } else if (t < next) return
    else if (t >= updateAt || (t % rate === 0 && venue() !== stage)) {
      const current = venue()
      if ((opening || current !== stage) && current) {
        stage = current
        say(current.includes('Lovesick') ? '첫 무대는 채령의 Lovesick입니다!' :
          current === '눈꽃 광장' ? '눈꽃 광장 무대, 코로베이니키에 발을 맞춰요!' :
          current === '해안 드라이브' && document.getElementById('roseActor')?.dataset.style === 'pop' ? '해안 무대에서 저와 한 곡 추실까요?' :
          '이번 무대는 ‘' + current + '’입니다.')
      } else say(broadcastLine(state, names, goal))
      opening = false
      updateAt = t + 9 * rate
    } else {
      const who = boards.findIndex(board => board[66] & 3)
      if (who !== -1) {
        const flags = boards[who][66]
        const action = flags & 2
          ? (flags & 1 ? '막고 바로 역공합니다!' : '멋진 방어입니다!')
          : '공격을 보냅니다!'
        say(brief(names[who]) + ', ' + action, 'wink')
      } else if (boards.some((board,i) => board[60] !== side(before,i)[60])) {
        say(broadcastLine(state, names, goal))
      } else return
    }
    next = t + 4 * rate
  }
  function finish(title, detail) {
    stop()
    const summary = title + '. ' + detail
    const band = document.createElement('div')
    band.className = 'roseResult'
    const img = document.createElement('img')
    img.src = face(/무승부|종료/.test(title) ? 'nod' : 'wink')
    img.alt = ''
    const copy = document.createElement('div')
    const by = document.createElement('b')
    by.textContent = '장미 신사　·　경기 결과'
    const text = document.createElement('div')
    text.textContent = summary
    copy.append(by,text)
    band.append(img,copy)
    document.querySelector('#content h2').after(band)
    read(summary)
  }
  return {begin, update, stop, finish}
}
