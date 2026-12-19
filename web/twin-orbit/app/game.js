import { createRecords, playerNames } from '../online/records.js?records=1'
import { rooms, invitation } from '../online/online.js?records=1'
import { Prediction } from '../online/prediction.js'
import { setupBoards, draw, rememberNotice } from '../view/draw.js?burst=1'
import { side, resultView, matchView } from '../view/view-model.js?burst=1'
import { setupRace } from '../view/race.js'
import { goalFor, ROOM_FLAGS, loadRules, rulesFor, setForFlags, nextSeed, ruleFlags } from '../game/rules.js?burst=1'
import { attackSound } from '../audio/attack.js'
import { attackDemo } from '../game/attack-demo.js'
import { attachEffects } from '../view/effects.js?burst=1'
import { createPresentation } from '../stages/presentation.js?shuffle=1'
import { connectControls } from '../input/controls.js?burst=1'
import { getAudio, unlock, sound } from '../audio/audio.js'
import { keyProfiles, createInput } from '../input/input.js?burst=1'
import { createMatch } from '../game/match-engine.js?burst=1'
const $ = (id) => document.getElementById(id)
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
const records = createRecords({ modal, get, save, replay: record => begin(record, true) })
$('bookOpen').onclick = records.book
const { solo, duo } = keyProfiles(get, save)
const input = createInput()
function profile() {
  return (live ? tape.online || tape.flags & 4 : cpu || online) ? solo : duo
}
let rules, selectedSet, previousSeed, activeEffects
const preferences = { music: get('music', true), effects: get('fx', true) }
let last = get('tape', null)
let online = false,
  cpu = true,
  modeIndex = 0,
  tools = false,
  level = 3,
  api,
  match,
  state,
  tape,
  replay = false,
  paused = false,
  live = false,
  choice = false,
  names = []
const presentation = createPresentation({
  preferences: get('theme', {}),
  save: (value) => save('theme', value),
  getAudio,
  isAudible: () => preferences.music && live && !paused && !choice,
  repaint: () => {
    if (live && state) renderMatch()
  },
})
const syncMusic = presentation.music
let goal = 0, drawRace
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
group('mode', 0, (i) => {
  modeIndex = i
  const bank = $('mode').children[i].id === 'burstMode'
  $('mode').previousElementSibling.textContent = bank ? '줄 모으기' : '경기 방식'
  $('burstTip').hidden = !bank
})
$('tools').onclick = () => {
  tools = !tools
  $('tools').setAttribute('aria-checked', tools)
  $('tools').lastChild.textContent = tools ? '켜짐' : '꺼짐'
}
$('dice').onclick = () => ($('seed').value = nextSeed(previousSeed))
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
      resetBinding()
      action()
    }
    row.append(b)
  }
  if (!$('dialog').open) $('dialog').showModal()
}
$('how').disabled = true
$('how').onclick = () =>
  modal(
    `<h2>게임 방법</h2><p>두 규칙 모두 10×20 판을 사용합니다. 쌍궤도는 크기가 다른 6종, 테트로미노는 네 칸짜리 7종입니다. 조각은 종류별로 하나씩 섞어 뽑습니다. 온라인은 방장이 선택합니다. 공격 시연은 쌍궤도 규칙입니다.</p><p>기본 공방전은 한 번에 <em>두 줄 이상</em>을 지우면 마지막 조각이 메운 열을 비워 상대에게 한 줄을 보냅니다. 예고의 빗금이 빈칸입니다. 착탄까지 남은 시간과 첫 줄의 빈칸을 확인하세요. 도착한 뒤부터 방어할 수 있습니다. 다음 일반 조각으로 한 줄을 지우면 가장 오래된 예고 하나를 막습니다.</p><p><em>모아치기</em>에서는 완성한 줄이 남아 공간을 차지합니다. F로 한꺼번에 터뜨리세요. 한 기기 2P는 오른쪽 Shift, 휴대폰은 터뜨리기 버튼입니다. 즉시 낙하와 동시에 누르면 마지막 조각도 포함합니다.</p><p>한 줄은 방어만, 두 줄부터는 모은 줄보다 한 줄 적게 공격합니다. 대기와 비행 중인 공격을 먼저 상쇄하고 남은 줄은 역공합니다. 네 줄을 터뜨려 두 줄을 막으면 한 줄을 돌려보냅니다. 세 줄부터 주의, 여섯 줄부터 위험입니다.</p><p>도구는 기본으로 꺼져 있습니다. 메뉴에서 켜면 일반 조각으로 ${rules.toolLines}줄을 지울 때마다 도구가 등장합니다. 좌우로 겨냥하고 회전으로 메움과 절삭을 바꾼 뒤 즉시 낙하로 확정하세요. 제한 시간은 ${rules.toolTicks / rules.tickRate}초입니다. 도구로는 점수나 방어를 얻지 못합니다.</p><p>일반 점수는 ${rules.scoreUnit} × 삭제 줄 수²입니다. <em>최종 점수</em>에서는 두 판이 모두 끝나면 합계가 높은 쪽이 이깁니다. 공방전에서 혼자 남으면 ${rules.survivalBonus}점을 한 번 받고 계속 플레이합니다. 이미 도착한 예고는 남습니다. 나란히는 공격과 보너스가 없습니다.</p><p><em>줄 수 경쟁 · 점수 경쟁</em>은 목표를 먼저 달성하면 승리합니다. 동시 달성 또는 양쪽 모두 목표 미달이면 무승부입니다. 먼저 탈락한 판은 멈추고 상대는 계속합니다. 생존 보너스는 없습니다.</p><p>` +
      controls() +
      '</p>',
    [
      ['닫기', () => {}],
      ['공격 시연', demo],
    ],
  )
function updateHint() {
  if (live && !replay && !tape.demo && !side(state, 0)[64] && !side(state, 1)[64])
    $('hint').textContent = controls()
}
const { controls, settings, resetBinding } = connectControls({
  profile,
  manual: () => live ? !!rules.manual : selectedSet?.modes[modeIndex]?.id === 'burst',
  save,
  updateHint,
  modal,
  presentation,
  preferences,
  isOnline: () => (live ? tape.online : online),
  done: () => {
    if (live) pause()
  },
  escape,
  allowed,
  press,
  release,
})
$('settings').onclick = () => {
  if (live) {
    paused = true
    syncMusic()
    if (net.connected) net.pause()
    clear()
  }
  settings()
}
let prediction = new Prediction()
let nextOpponentPaint = 0
function clear() {
  prediction = new Prediction()
  input.clear()
  document.querySelectorAll('.held').forEach((el) => el.classList.remove('held'))
}
function allowed() {
  return live && !paused && !replay && !tape.demo && !$('dialog').open
}
function press(id, i, bit) {
  if (allowed() && (bit !== 32 || rules.manual)) input.press(id, i, bit, net.connected ? sendInput : null)
}
function escape() {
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
// Send edges immediately, even if a press and release fall between two frames.
function sendInput(mask, hit) {
  net.keys(mask, hit, prediction)
}
function release(id) {
  input.release(id, net.connected && allowed() ? sendInput : null)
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
  resetBinding()
  live = false
  presentation.begin(rules.tickRate)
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
  resetBinding()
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
    net.choose(nextSeed(tape.seed), tape.flags & ROOM_FLAGS)
    return
  }
  begin(
    {
      ...tape,
      ruleset: setForFlags(tape.flags).id,
      version: rules.version,
      seed: tape.demo ? tape.seed : nextSeed(tape.seed),
      inputs: [],
      defend: undefined,
    },
    false,
  )
}
function demo() {
  begin({ version: rules.version, seed: 6, flags: 27 | (42 << 16), demo: true, inputs: [], defend: undefined }, false)
}
function start() {
  const value = $('seed').value.trim()
  const seed = value === '' ? nextSeed(previousSeed) : Number(value) >>> 0
  $('seed').value = ''
  const mode = selectedSet.modes[modeIndex]
  if (online) return net.choose(seed, ruleFlags(selectedSet, mode, tools, false, 0, goal), invitation())
  begin(
    {
      version: rules.version,
      seed,
      flags: ruleFlags(selectedSet, mode, tools, cpu, level, goal) | (mode.attack ? rules.localFlight << 16 : 0),
      demo: false,
      inputs: [],
    },
    false,
  )
}
function begin(record, playback) {
  if (!api || !record) return
  try {
    rules = rulesFor(record)
  } catch (error) {
    modal('<h2>지원하지 않는 경기 규칙입니다</h2>', [['메뉴', menu]])
    return
  }
  unlock()
  clear()
  match?.free()
  tape = playback ? record : { ...record, ruleset: rules.id }
  if (!playback && !tape.demo) {
    previousSeed = tape.seed
    if (!tape.online) {
      tape.names = records.localNames()
      delete tape.matchId
    }
  }
  replay = playback
  live = true
  paused = false
  choice = false
  presentation.begin(rules.tickRate, tape.seed)
  nextOpponentPaint = 0
  setupBoards(api.shape, rules)
  match = createMatch(api.Orbit, tape, replay)
  state = match.snapshot
  names = playerNames(tape.names, tape.flags & 4 ? 'CPU ' + ((tape.flags >> 3) & 7) : '')
  if (net.connected) names[net.seat] += ' (나)'
  drawRace = setupRace(goalFor(tape.flags), net.seat ?? 0)
  activeEffects = attachEffects(match.on, {
    seat: net.seat ?? 0,
    rate: rules.tickRate,
    columns: rules.columns,
    names,
    notice: rememberNotice,
    showSurvivor: tape.version === rules.version,
    cue: (...args) => {
      if (preferences.effects) attackSound(...args)
    },
    play: (frequency) => {
      if (preferences.effects) sound(frequency, 0.13, 0.07, 'triangle')
    },
  })
  $('menu').hidden = true
  $('game').hidden = false
  $('pause').hidden = false
  $('demoButtons').hidden = true
  $('touch').hidden = replay || tape.demo
  $('detonate').hidden = !rules.manual
  $('game').classList.toggle('manual', !!rules.manual)
  $('modeName').textContent =
    (replay ? '재생 · ' : '') +
    (tape.demo ? '공격 시연' : rules.modes.find((m) => rules.manual ? m.id === 'burst' : !m.flag && m.attack === Boolean(tape.flags & 1)).label)
  const travel = tape.flags >>> 16
  $('modeName').title = rules.label + ' · ' + rules.columns + '×' + rules.rows + (travel && tape.flags & 1 ? ' · 비행 ' + travel + '틱' : '')
  $('seedName').textContent = '시드 ' + tape.seed
  $('hint').textContent = tape.demo
    ? '1P 꺾쇠가 두 줄을 완성합니다.'
    : replay
      ? '기록된 입력을 재생하고 있습니다.'
      : controls()
  if (tape.showcase) {
    $('modeName').textContent = tape.counter ? '연쇄 · 역공 시연' : '6줄 공격 시연'
    $('hint').textContent = tape.counter
      ? '2P가 3줄을 발사합니다. 1P는 7줄을 터뜨려 3줄을 막고 3줄을 돌려보냅니다.'
      : '1P가 7줄을 터뜨려 6줄을 보냅니다. 도착 후 다음 고정에서 한 줄이 올라옵니다.'
  }
  $('transfer').textContent = ''
  document.body.classList.add('playing')
  document.activeElement?.blur()
  renderMatch()
  prev = performance.now()
  acc = 0
}
$('start').onclick = start
$('demo').onclick = demo
$('volleyDemo').onclick = () => begin(attackDemo(), true)
$('recent').onclick = async () => {
  if (last) {
    begin(last, true)
    return
  }
  try {
    const response = await fetch(new URL('../game/sample.orb', import.meta.url))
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
  if (tape.showcase) {
    const result = tape.counter ? '3줄 방어 · 3줄 역공' : '6줄 공격'
    return modal('<h2>' + result + '</h2><p>첫 줄이 올라오고 예고 ' + side(state, 1)[45] + '줄이 남았습니다.</p>', [
      ['다시 보기', () => begin(tape, true), 'replay'],
      [tape.counter ? '6줄 공격 보기' : '역공 보기', () => begin(attackDemo(!tape.counter), true), 'otherAttack'],
      ['메뉴', menu, 'back'],
    ])
  }
  const { title, reason, rows } = resultView(state, names, tape)
  const completed = !replay && !tape.demo && state[4]
  if (completed) {
    records.finish(tape, state, playerNames(tape.names), net.seat, rows[2].slice(1))
    if (!(tape.flags & 4)) {
      last = tape
      save('tape', last)
    }
  }
  modal(
    '<h2></h2><table><tr><th>구분</th><th></th><th></th></tr>' +
      rows
        .map((r) => '<tr>' + r.map((v) => '<td>' + v.toLocaleString() + '</td>').join('') + '</tr>')
        .join('') +
      '</table><p></p><small id="recordNote"></small>',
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
  $('content').querySelector('h2').textContent = title
  $('content').querySelector('p').textContent = reason
  const headers = $('content').querySelectorAll('th')
  names.forEach((name, i) => { headers[i+1].textContent = name })
  if (completed) $('recordNote').textContent = tape.flags & 4 ? '컴퓨터전 · 판수와 승수만 기록'
    : tape.ranked ? '서버 전적 저장 중…' : '이 기기에서만 기록'
}
// Keep recordings in server order. Present the guest's board on the left.
function renderMatch(now) {
  const seat = net.seat
  const timeline = net.timeline
  const both = now === undefined || now >= nextOpponentPaint
  if (both) nextOpponentPaint = (now ?? performance.now()) + 50
  const inputs =
    paused || !net.connected || state[4]
      ? null
      : timeline
        ? Uint8Array.from(timeline.history)
        : prediction.forecast(now ?? performance.now())
  const preview = inputs?.length ? match.preview?.(seat, inputs) : null
  const clock = timeline?.local ?? state[3]
  drawRace(state)
  const deliveries = activeEffects(clock, state)
  presentation.advance(clock)
  draw(
    matchView({
      state,
      names,
      seat,
      preview,
      clock,
      synced: !!timeline,
      both,
      deliveries,
      waiting: timeline?.status(now ?? performance.now()),
      rules,
    }),
    presentation.blocks,
  )
}
function tick(pair) {
  const t = state[3]
  const next = match.step(pair, input.read)
  if (!next) {
    choice = true
    syncMusic()
    $('demoButtons').hidden = false
    clear()
    return
  }
  state = next
  if (tape.demo && t === 50)
    $('hint').textContent =
      '예고 ' +
      ((1 << rules.columns) - 1 - 6) +
      ' · 왼쪽에서 두 번째와 세 번째 칸이 비었습니다. 2P가 대응을 선택합니다.'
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
    while (acc >= 1000 / rules.tickRate && live && !paused && !choice) {
      acc -= 1000 / rules.tickRate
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
  records,
  onRecorded(m) {
    if (m.id === tape?.matchId && !replay && $('recordNote'))
      $('recordNote').textContent = m.saved ? '서버 전적 저장 완료' : '서버 저장 실패 · 기기 기록 확인'
  },
  modal,
  menu,
  unlock,
  begin,
  getRules: () => rules,
  timelineVersion: 1,
  onTick(t, a, b, result, ackA, ackB) {
    if (!live || state[3] + 1 !== t) return false
    if (!net.timeline) prediction.confirm(net.seat ? b : a, net.seat ? ackB : ackA, performance.now())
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
    rules = await loadRules()
    $('how').disabled = false
    $('pieceSet').setAttribute('aria-label', '조각 규칙 · 10×20 판')
    rules.modes.forEach((mode, i) => {
      $('mode').children[i].textContent = mode.label
    })
    const engine = await import('../engine/engine.js?burst=1')
    await engine.default()
    // Display order is independent of the shape offsets in the engine.
    const choices = [...rules.sets].sort((a, b) =>
      Number(b.id === 'tetromino-v1') - Number(a.id === 'tetromino-v1'))
    for (const set of choices) {
      const button = document.createElement('button')
      button.dataset.set = set.id
      button.innerHTML =
        '<i aria-hidden="true"></i><span>' + set.label + ' ' + set.shapes.length + '종</span>'
      $('pieceSet').append(button)
    }
    group('pieceSet', 0, (i) => {
      selectedSet = setForFlags(choices[i].flag)
    })
    group('goal', 0, (i) => {
      $('targets').hidden = $('targetLabel').hidden = !i
      goal = 0
      if (!i) return
      const lines = i === 1
      const targets = lines ? rules.goals.lines : rules.goals.points
      targets.forEach((n, j) => {
        $('targets').children[j].textContent = n.toLocaleString('ko-KR') + (lines ? '줄' : '점')
      })
      group('targets', 0, (j) => { goal = (lines ? 1 : 4) + j })
    })
    api = engine
    $('bookOpen').disabled = false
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
