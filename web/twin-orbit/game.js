import { soundtrack } from './music.js'
import { rooms, invitation } from './online.js?sync=1'
import { Prediction } from './prediction.js'
import { sky } from './space.js'
import { setupBoards, draw, side, score, rememberNotice } from './draw.js?sync=1'
const $ = (id) => document.getElementById(id)
sky()
addEventListener('resize', sky)
const get = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem('orbit.' + k)) ?? d
  } catch {
    return d
  }
}
const save = (k, v) => {
  try {
    localStorage.setItem('orbit.' + k, JSON.stringify(v))
  } catch {}
}
const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
const soloDefaults = [...arrows, 'Space']
const duoDefaults = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', ...arrows, 'Enter']
function keyProfile(id, defaults, fallback = defaults) {
  const saved = get(id, fallback)
  const valid =
    Array.isArray(saved) &&
    saved.length === defaults.length &&
    new Set(saved).size === defaults.length &&
    saved.every((k) => typeof k === 'string' && /^[a-zA-Z0-9]+$/.test(k))
  return { id, defaults, keys: valid ? saved.slice() : defaults.slice() }
}
// Preserve the old 1P bindings if the player had customized them before profiles existed.
const duo = keyProfile('keys', duoDefaults)
const oldPlayer = duo.keys.slice(0, 5)
const customized = oldPlayer.some((key, i) => key !== duoDefaults[i])
const solo = keyProfile('soloKeys', soloDefaults, customized ? oldPlayer : soloDefaults)
if (get(solo.id, null) === null) save(solo.id, solo.keys)
function profile() {
  return (live ? tape.online || tape.flags & 4 : cpu || online) ? solo : duo
}
const version = 3
let music = get('music', true),
  effects = get('fx', true),
  last = get('tape', null)
let online = false,
  cpu = true,
  battle = true,
  tools = true,
  level = 3,
  api,
  match,
  state,
  tape,
  replay = false,
  paused = false,
  live = false,
  bind = -1,
  choice = false,
  names = []
let audio
function syncMusic(reset = false) {
  soundtrack(audio, music && live && !paused && !choice, reset)
}
function sound(f, d = 0.07, v = 0.04, type = 'sine') {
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
function unlock() {
  if (window.AudioContext) {
    audio ??= new AudioContext()
    audio.resume()
  }
}
function group(id, initial, fn) {
  const buttons = [...$(id).children]
  function pick(i) {
    buttons.forEach((b, j) => {
      b.classList.toggle('on', i === j)
      b.setAttribute('aria-pressed', i === j)
    })
    fn(i)
  }
  buttons.forEach((b, i) => (b.onclick = () => pick(i)))
  pick(initial)
}
group('levels', 2, (i) => {
  level = i + 1
  $('difficulty').textContent = ['입문', '쉬움', '보통', '어려움', '전문가'][i]
})
group('opponent', 0, (i) => {
  online = i === 2
  if (api) $('start').textContent = online ? '온라인 대전 열기' : '▶　대전 시작'
  cpu = i === 0
  for (let b of $('levels').children) b.disabled = !cpu
  $('difficulty').hidden = !cpu
})
group('mode', 0, (i) => (battle = i === 0))
$('tools').onclick = () => {
  tools = !tools
  $('tools').setAttribute('aria-checked', tools)
  $('tools').lastChild.textContent = tools ? '켜짐' : '꺼짐'
}
$('dice').onclick = () => ($('seed').value = crypto.getRandomValues(new Uint32Array(1))[0])
$('seed').oninput = () => {
  $('seed').value = $('seed').value.replace(/[^0-9]/g, '')
}
function modal(html, buttons) {
  $('content').innerHTML = html + '<div class="actions"></div>'
  const row = $('content').lastChild
  for (const [label, action, id] of buttons) {
    const b = document.createElement('button')
    b.textContent = label
    if (id) b.id = id
    b.onclick = () => {
      $('dialog').close()
      bind = -1
      action()
    }
    row.append(b)
  }
  if (!$('dialog').open) $('dialog').showModal()
}
$('how').onclick = () =>
  modal(
    '<h2>게임 방법</h2><p>한 번에 <em>두 줄 이상</em>을 지우면 마지막 조각이 메운 열을 비워 상대에게 한 줄을 보냅니다. 예고의 빗금이 빈칸입니다. 온라인에서 비행 시간이 표시되면 공격이 도착한 뒤부터 적용됩니다. 다음 일반 조각으로 한 줄을 지우면 가장 오래된 예고 하나를 막습니다.</p><p>일반 6줄마다 도구가 등장합니다. 좌우로 겨냥하고 회전으로 메움과 절삭을 바꾼 뒤 즉시 낙하로 확정하세요. 제한 시간은 1.5초입니다. 도구로는 점수나 방어를 얻지 못합니다.</p><p>일반 점수는 100 × 삭제 줄 수²입니다. 두 판이 모두 끝나면 합계가 높은 쪽이 이깁니다. 공방전에서 혼자 남으면 300점을 한 번 받고 계속 플레이합니다. 이미 도착한 예고는 남습니다. 나란히는 공격과 보너스가 없습니다.</p><p>' +
      controls() +
      '</p>',
    [
      ['닫기', () => {}],
      ['공격 시연', demo],
    ],
  )
const keyName = (k) =>
  k
    .replace('Key', '')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
function controls() {
  const { keys } = profile()
  const describe = (offset) => {
    const [left, right, up, down, drop] = keys.slice(offset, offset + 5).map(keyName)
    return `${left} ${right} 이동 · ${up} 회전 · ${down} 빠른 낙하 · ${drop} 즉시 낙하`
  }
  return keys.length === 5 ? describe(0) : '1P ' + describe(0) + '　2P ' + describe(5)
}
function updateHint() {
  if (live && !replay && !tape.demo && !side(state, 0)[64] && !side(state, 1)[64])
    $('hint').textContent = controls()
}
function settings() {
  bind = -1
  const layout = profile()
  const both = layout === duo
  const keyButton = (i, prefix) => `<button data-bind="${i}">${prefix}${keyName(layout.keys[i])}</button>`
  modal(
    `<h2>조작 및 소리</h2><p><em>${both ? '2인 대전' : (live ? tape.online : online) ? '온라인 대전' : '컴퓨터 대전'}</em> · 바꿀 키를 선택하고 새 키를 누르세요. Esc는 일시정지입니다.</p>` +
      ['왼쪽', '오른쪽', '회전', '빠른 낙하', '즉시 낙하']
        .map(
          (label, i) =>
            `<div class="keys">${both ? keyButton(i, '1P ') : ''}${label}${both ? keyButton(i + 5, '2P ') : keyButton(i, '')}</div>`,
        )
        .join('') +
      '<p class="song">♫　Happy Song · 피아노</p><div class="actions"><button id="music">음악 ' +
      (music ? '켜짐' : '꺼짐') +
      '</button><button id="fx">효과음 ' +
      (effects ? '켜짐' : '꺼짐') +
      '</button></div>',
    [
      [
        '기본 키',
        () => {
          layout.keys = layout.defaults.slice()
          save(layout.id, layout.keys)
          updateHint()
          settings()
        },
      ],
      [
        '완료',
        () => {
          if (live) pause()
        },
      ],
    ],
  )
  document.querySelectorAll('[data-bind]').forEach(
    (b) =>
      (b.onclick = () => {
        bind = +b.dataset.bind
        b.textContent = '키 입력…'
      }),
  )
  $('music').onclick = () => {
    unlock()
    music = !music
    save('music', music)
    if (music) sound(294)
    settings()
  }
  $('fx').onclick = () => {
    unlock()
    effects = !effects
    save('fx', effects)
    if (effects) sound(587)
    settings()
  }
}
$('settings').onclick = () => {
  if (live && net.connected) {
    paused = true
    syncMusic()
    net.pause()
    clear()
    settings()
    return
  }
  if (live) {
    paused = true
    syncMusic()
    clear()
  }
  settings()
}
let prediction = new Prediction()
let nextOpponentPaint = 0
let held = new Map(),
  edges = [0, 0],
  pulses = [0, 0]
function clear() {
  prediction = new Prediction()
  held.clear()
  edges = [0, 0]
  pulses = [0, 0]
  document.querySelectorAll('.held').forEach((el) => el.classList.remove('held'))
}
function allowed() {
  return live && !paused && !replay && !tape.demo && !$('dialog').open
}
function press(id, i, bit) {
  if (!allowed() || held.has(id)) return
  held.set(id, [i, bit])
  if (net.connected) sendInput(bit)
  else if (bit & 20) edges[i] |= bit
  else pulses[i] |= bit
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    e.preventDefault()
    if (e.repeat) return
    if (bind !== -1) {
      bind = -1
      settings()
      return
    }
    if (net.connected) {
      if (!live) menu()
      else if (!$('dialog').open) pause()
      else if ($('music')) onlinePause()
      else if ($('resume')) net.ready()
      else menu()
      return
    }
    if (live) {
      if (paused) resume()
      else pause()
    } else if (!live && !$('game').hidden) menu()
    else if (api) $('dialog').close()
    return
  }
  if (bind !== -1) {
    e.preventDefault()
    if (e.repeat || !/^[a-zA-Z0-9]+$/.test(e.code)) return
    const { id, keys } = profile()
    const old = keys.indexOf(e.code)
    if (old >= 0) keys[old] = keys[bind]
    keys[bind] = e.code
    bind = -1
    save(id, keys)
    updateHint()
    settings()
    return
  }
  if (!allowed()) return
  const n = profile().keys.indexOf(e.code)
  if (n >= 0) {
    e.preventDefault()
    if (!e.repeat) press(e.code, Math.floor(n / 5), 1 << n % 5)
  }
})
$('dialog').oncancel = (e) => e.preventDefault()
// Send edges immediately, even if a press and release fall between two frames.
function sendInput(hit) {
  let mask = 0
  for (const [, bit] of held.values()) mask |= bit & 11
  net.keys(mask, hit, prediction)
}
function release(id) {
  if (held.delete(id) && net.connected && allowed()) sendInput(0)
}
addEventListener('keyup', (e) => release(e.code))
for (const el of document.querySelectorAll('[data-key]')) {
  el.onpointerdown = (e) => {
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    press(e.pointerId, 0, +el.dataset.key)
    el.classList.add('held')
  }
  el.onlostpointercapture =
    el.onpointerup =
    el.onpointercancel =
      (e) => {
        release(e.pointerId)
        el.classList.remove('held')
      }
}
function loseFocus() {
  clear()
  if (live && !paused) pause()
}
addEventListener('blur', loseFocus)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) loseFocus()
})
function menu() {
  net.close()
  bind = -1
  live = false
  syncMusic(true)
  paused = false
  choice = false
  clear()
  $('menu').hidden = false
  $('game').hidden = true
  $('pause').hidden = true
  $('recent').disabled = false
  $('recent').textContent = last ? '↻　최근 리플레이' : '↻　예제 리플레이'
  document.body.classList.remove('playing')
  $('dialog').close()
}
function pause() {
  if (!live) return
  if (net.connected) {
    clear()
    net.pause()
    onlinePause()
    return
  }
  paused = true
  syncMusic()
  clear()
  modal('<h2>일시정지</h2><p>' + controls() + '</p>', [
    ['계속하기', resume, 'resume'],
    ['다시 시작', restart, 'restart'],
    ['메뉴', menu, 'back'],
  ])
}
function resume() {
  $('dialog').close()
  bind = -1
  clear()
  paused = false
  syncMusic()
  prev = performance.now()
  acc = 0
}
$('pause').onclick = pause
function restart() {
  if (net.connected) return net.ready()
  if (tape.online) {
    menu()
    $('online').click()
    net.choose(tape.seed, tape.flags & 3)
    return
  }
  begin({ ...tape, version, inputs: [], defend: undefined }, false)
}
function demo() {
  begin({ version, seed: 6, flags: 27, demo: true, inputs: [], defend: undefined }, false)
}
function start() {
  const seed = Number($('seed').value) >>> 0
  $('seed').value = seed
  if (online) return net.choose(seed, 2 * tools + Number(battle), invitation())
  begin(
    { version, seed, flags: 8 * level + 4 * cpu + 2 * tools + Number(battle), demo: false, inputs: [] },
    false,
  )
}
function begin(record, playback) {
  if (!api || !record || (record.version !== version && !(playback && record.version === 2))) return
  flight = 0
  deliveries = [[], []]
  unlock()
  clear()
  match?.free()
  tape = record
  replay = playback
  live = true
  paused = false
  choice = false
  syncMusic(true)
  nextOpponentPaint = 0
  match = new api.Orbit(tape.seed, tape.flags, tape.demo)
  state = match.state()
  names = ['1P', tape.flags & 4 ? 'CPU ' + (tape.flags >> 3) : '2P']
  if (net.connected) names[net.seat] += ' (나)'
  $('menu').hidden = true
  $('game').hidden = false
  $('pause').hidden = false
  $('demoButtons').hidden = true
  $('touch').hidden = replay || tape.demo
  $('modeName').textContent =
    (replay ? '재생 · ' : '') + (tape.demo ? '공격 시연' : tape.flags & 1 ? '공방전' : '나란히')
  const travel = tape.flags >>> 16
  if (travel && (tape.flags & 1)) $('modeName').textContent += ' · 비행 ' + travel + '틱'
  $('seedName').textContent = '시드 ' + tape.seed
  $('hint').textContent = tape.demo
    ? '1P 꺾쇠가 두 줄을 완성합니다.'
    : replay
      ? '기록된 입력을 재생하고 있습니다.'
      : controls()
  $('transfer').textContent = ''
  document.body.classList.add('playing')
  document.activeElement?.blur()
  renderMatch()
  prev = performance.now()
  acc = 0
}
$('start').onclick = start
$('demo').onclick = demo
$('recent').onclick = async () => {
  if (last) {
    begin(last, true)
    return
  }
  try {
    const response = await fetch('./sample.orb')
    if (!response.ok) throw Error('HTTP ' + response.status)
    const view = new DataView(await response.arrayBuffer())
    const record = {
      version: view.getUint32(0, true),
      seed: view.getUint32(4, true),
      flags: view.getUint32(8, true),
      demo: false,
      inputs: [],
    }
    for (let i = 12; i < view.byteLength; i += 2) record.inputs.push(view.getUint16(i, true))
    begin(record, true)
  } catch (e) {
    modal('<h2>리플레이를 불러오지 못했습니다</h2>', [['닫기', menu]])
  }
}
function decide(block) {
  choice = false
  $('demoButtons').hidden = true
  resume()
  tape.defend = block
}
$('defend').onclick = () => decide(true)
$('accept').onclick = () => decide(false)
function finish() {
  live = false
  syncMusic(true)
  clear()
  if (!replay) {
    last = tape
    save('tape', last)
  }
  const a = side(state, 0),
    b = side(state, 1)
  const max = (1n << 64n) - 1n
  const totals = [a, b].map((r) => {
    const sum = score(r) + BigInt(r[63])
    return sum > max ? max : sum
  })
  // Older local replays ended at the first elimination.
  let v = state[4]
  if (tape.version === 2 && !v) v = totals[0] === totals[1] ? 3 : totals[0] > totals[1] ? 1 : 2
  let title = v === 3 ? '무승부' : names[v - 1] + ' 승리'
  let reason =
    (tape.flags & 1
      ? !a[63] && !b[63]
        ? '동시 탈락으로 보너스가 없습니다.'
        : names[a[63] ? 0 : 1] + ' 생존 보너스 300점.'
      : '나란히 두 판 모두 종료. 생존 보너스가 없습니다.') +
    (v === 3
      ? ' 합계가 같습니다.'
      : ' 최종 ' + (totals[v - 1] - totals[2 - v]).toLocaleString() + '점 차이입니다.')
  if (tape.demo) {
    title = '시연 완료'
    reason = '꺾쇠가 만든 예고 행 505를 ' + (b[60] ? '한 줄로 막았습니다.' : '그대로 받았습니다.')
  }
  modal(
    '<h2>' +
      title +
      '</h2><table><tr><th>구분</th><th>' +
      names[0] +
      '</th><th>' +
      names[1] +
      '</th></tr>' +
      [
        ['기본 점수', score(a), score(b)],
        ['생존 보너스', a[63], b[63]],
        ['합계', ...totals],
      ]
        .map((r) => '<tr>' + r.map((v) => '<td>' + v.toLocaleString() + '</td>').join('') + '</tr>')
        .join('') +
      '</table><p>' +
      reason +
      '</p>',
    [
      [tape.demo ? '다시 시연' : '재대전', restart, 'rematch'],
      [
        '↻ 재생',
        () => {
          net.close()
          begin(tape, true)
        },
        'replay',
      ],
      ['메뉴', menu, 'back'],
    ],
  )
}
// Keep recordings in server order. Present the guest's board on the left.
function renderMatch(now) {
  const seat = net.seat
  if (seat == null) {
    draw(state, names)
    if (tape.flags >>> 16) showFlights(state[3])
    return
  }
  const view = state.slice()
  if (seat === 1) {
    side(view, 0).set(side(state, 1))
    side(view, 1).set(side(state, 0))
  }
  const local = side(view, 0)
  if (now !== undefined && !local[64]) {
    const inputs = net.timeline ? Uint8Array.from(net.timeline.history) : prediction.forecast(now)
    const preview = inputs.length && match.preview?.(seat, inputs)
    if (preview) {
      const future = side(preview, seat)
      // Only paint the local field, piece, next pieces and tool cursor.
      // Scores, attacks, effects, elimination and tape always use confirmed ticks.
      if (!future[64]) {
        local.set(future.subarray(0, 38))
        if (net.timeline) local.set(future.subarray(45, 52), 45)
        for (const j of [46, 47, 58, 71]) local[j] = future[j]
      }
    }
  }
  const both = now === undefined || now >= nextOpponentPaint
  if (both) nextOpponentPaint = (now ?? performance.now()) + 50
  draw(view, seat ? [names[1], names[0]] : names, both, net.timeline?.local)
  if (net.timeline?.waiting) $('clock').textContent = '동기화 중'
  if (net.timeline && !net.timeline.frozen) showFlights(net.timeline.local)
}
// Show the destination and time remaining before an incoming row becomes active.
function showFlights(now) {
  for (let seat = 0; seat < 2; seat++) {
    const queue = deliveries[seat]
    while (queue.length && queue[0] <= now) queue.shift()
    if (!queue.length) continue
    const panel = $('p' + (seat ^ (net.seat || 0)))
    panel.querySelector('.caption').textContent =
      '접근 ' + queue.length + '줄 · ' + ((queue[0] - now) / 60).toFixed(1) + '초'
  }
}
function transfer(i, holes, duration) {
  if (net.seat === 1) i = 1 - i
  const from = $('p' + i)
    .querySelector('.board')
    .getBoundingClientRect()
  const to = $('p' + (1 - i))
    .querySelector('.incoming')
    .getBoundingClientRect()
  const strip = document.createElement('div')
  strip.className = 'flying'
  for (let x = 0; x < 9; x++) {
    const tile = document.createElement('i')
    if (holes & (1 << x)) tile.className = 'hole'
    strip.append(tile)
  }
  document.body.append(strip)
  const start = from.left + from.width / 2 - 54,
    end = to.left + to.width / 2 - 54
  strip.style.left = start + 'px'
  strip.style.top = from.bottom - 30 + 'px'
  const anim = strip.animate(
    [
      { transform: 'translate(0,0) scale(1.4)' },
      { transform: 'translate(' + (end - start) + 'px,' + (to.top - from.bottom + 66) + 'px) scale(.84)' },
    ],
    { duration, easing: 'ease-in-out' },
  )
  anim.onfinish = () => strip.remove()
}
let flight = 0, deliveries = [[], []]
function tick(pair) {
  const t = state[3]
  let a = 0,
    b = 0
  if (pair) {
    ;[a, b] = pair
  } else if (replay) {
    const input = tape.inputs[t]
    a = input & 255
    b = input >> 8
  } else if (tape.demo) {
    if (t === 50) a = 16
    if (t === 96 && tape.defend === undefined) {
      choice = true
      syncMusic()
      $('demoButtons').hidden = false
      clear()
      return
    }
    if (t === 97 && !tape.defend) b = 1
    if (t === 120) b = 16
  } else {
    let k = [edges[0] | pulses[0], edges[1] | pulses[1]]
    for (let [i, bit] of held.values()) k[i] |= bit & 11
    ;[a, b] = k
    edges = [0, 0]
    pulses = [0, 0]
  }
  const saved = match.step(a, b, !replay && !pair)
  if (!replay) tape.inputs.push(saved)
  state = match.state()
  for (let i = 0; i < 2; i++) {
    const board = side(state, i),
      ev = board[66]
    if (pair && ev) rememberNotice(i ^ net.seat, board, state[3])
    if (ev & 64 && !state[4] && tape.version === version) {
      const survivor = 1 - i
      $('hint').textContent =
        names[i] +
        ' 탈락 · ' +
        names[survivor] +
        ' 경기 계속' +
        (side(state, survivor)[63] ? ' · 생존 보너스 +300점' : '')
    }
    if (ev & 1) {
      const delay = tape.flags >>> 16
      const due = state[3] + delay
      if (delay) deliveries[1 - i].push(due)
      const left = due - (net.timeline?.local ?? state[3])
      transfer(i, board[67], delay ? Math.max(1, left) * 1000 / 60 : 650)
      flight = t + 45
      $('transfer').textContent = (net.seat === 1 ? 1 - i : i) ? '◀◀' : '▶▶'
    }
    if (effects && ev) sound(ev & 2 ? 880 : ev & 32 ? 660 : ev & 4 ? 86 : 165, 0.13, 0.07, 'triangle')
  }
  if (t >= flight) $('transfer').textContent = ''
  if (tape.demo && t === 50)
    $('hint').textContent = '예고 505 · 왼쪽에서 두 번째와 세 번째 칸이 비었습니다. 2P가 대응을 선택합니다.'
  if (tape.demo && t === 120)
    $('hint').textContent = side(state, 1)[60]
      ? '한 줄 삭제 · 100점 획득 · 방어 성공'
      : '장애물이 들어오고 판이 한 칸 올라갔습니다.'
  // Several packets can arrive in one frame. Advance every tick but paint once.
  if (!pair || (paused && !net.timeline) || state[4]) renderMatch()
  if (state[4] || (tape.demo && state[3] >= 200) || (replay && state[3] >= tape.inputs.length)) finish()
}
let prev = 0,
  acc = 0
function frame(now) {
  if (live && !paused && net.connected) {
    net.timeline?.advance(performance.now())
    renderMatch(now)
  } else if (live && !paused && !choice) {
    acc += Math.min(250, Math.max(0, now - prev))
    while (acc >= 1000 / 60 && live && !paused && !choice) {
      acc -= 1000 / 60
      tick()
    }
  }
  prev = now
  requestAnimationFrame(frame)
}
function onlinePause() {
  paused = true
  syncMusic()
  clear()
  modal('<h2>온라인 대전 일시정지</h2><p>두 사람이 계속하기를 누르면 경기가 이어집니다.</p>', [
    ['계속하기', net.ready, 'resume'],
    ['방 나가기', menu, 'back'],
  ])
}
const net = rooms({
  modal,
  menu,
  unlock,
  begin,
  version,
  timelineVersion: 1,
  onTick(t, a, b, result, ackA, ackB) {
    if (!live || state[3] + 1 !== t) return false
    if (!net.timeline)
      prediction.confirm(net.seat ? b : a, net.seat ? ackB : ackA, performance.now())
    tick([a, b])
    return result === state[4]
  },
  onPause() {
    renderMatch()
    // A late server acknowledgement must not replace a local pause or settings dialog.
    if (!paused) onlinePause()
  },
  onResume: resume,
  onWait() {
    modal('<h2>준비 완료</h2><p>상대의 준비를 기다리고 있습니다.</p>', [['방 나가기', menu, 'leave']])
  },
  onExit(reason) {
    if (!live && $('dialog').open && $('rematch')) {
      $('rematch').textContent = '새 방 열기'
      $('content').querySelector('p').textContent += ' ' + reason
      return
    }
    menu()
    modal('<h2>온라인 대전</h2><p id="networkError"></p>', [['메뉴', menu, 'back']])
    $('networkError').textContent = reason
  },
})
addEventListener('pagehide', () => {
  if (net.connected) menu()
})
async function load() {
  try {
    const engine = await import('./engine.js?sync=1')
    await engine.default()
    setupBoards(engine.shape)
    api = engine
    $('start').disabled = false
    $('start').textContent = online ? '온라인 대전 열기' : '▶　대전 시작'
    menu()
    if (invitation() || new URLSearchParams(location.search).get('online') === '1') {
      $('online').click()
      start()
      history.replaceState(null, '', location.pathname + location.search)
    }
    requestAnimationFrame(frame)
  } catch (e) {
    modal('<h2>게임을 불러오지 못했습니다</h2><p></p>', [['다시 시도', () => location.reload(), 'retry']])
    $('content').querySelector('p').textContent = String(e)
  }
}
load()
