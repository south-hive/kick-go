import { goalFor, nextSeed, ruleFlags, setForFlags } from '../game/rules.js?burst=1'

const $ = id => document.getElementById(id)

function group(id, initial, select) {
  const buttons = [...$(id).children]
  function pick(index) {
    buttons.forEach((button, i) => {
      button.classList.toggle('on', i === index)
      button.setAttribute('aria-pressed', i === index)
    })
    select(index)
  }
  buttons.forEach((button, i) => button.onclick = () => pick(i))
  pick(initial)
}

export function createLauncher(rules, previousSeed, play) {
  let set, level, mode, goal = 0, tools = false
  const choices = [...rules.sets].sort((a, b) =>
    Number(b.id === 'tetromino-v1') - Number(a.id === 'tetromino-v1'))
  for (const choice of choices) {
    const button = document.createElement('button')
    button.dataset.set = choice.id
    button.append(document.createElement('i'), choice.label + ' ' + choice.shapes.length + '종')
    $('pieceSet').append(button)
  }
  group('pieceSet', 0, i => { set = setForFlags(choices[i].flag) })
  group('levels', 2, i => {
    level = i + 1
    const name = ['입문', '쉬움', '보통', '어려움', '전문가'][i]
    $('difficulty').textContent = name
    $('cpuSummary').textContent = level + '단계 · ' + name
  })
  rules.modes.forEach((m, i) => { $('mode').children[i].textContent = m.label })
  group('mode', 0, i => {
    mode = rules.modes[i]
    $('burstTip').hidden = mode.id !== 'burst'
  })
  group('goal', 0, i => {
    $('targets').hidden = $('targetLabel').hidden = !i
    goal = 0
    if (!i) return
    const lines = i === 1
    const targets = lines ? rules.goals.lines : rules.goals.points
    targets.forEach((n, j) => {
      $('targets').children[j].textContent = n.toLocaleString('ko-KR') + (lines ? '줄' : '점')
    })
    group('targets', 0, j => { goal = (lines ? 1 : 4) + j })
  })
  $('tools').onclick = () => {
    tools = !tools
    $('tools').setAttribute('aria-checked', tools)
    $('tools').lastChild.textContent = tools ? '켜짐' : '꺼짐'
  }
  $('dice').onclick = () => { $('seed').value = nextSeed(previousSeed()) }
  $('seed').oninput = () => { $('seed').value = $('seed').value.replace(/[^0-9]/g, '') }
  function summary() {
    const target = goalFor(goal << 9)
    const labels = [set.label, mode.label, target ? target.label : '최종 점수']
    if (tools) labels.push('도구 켜짐')
    if ($('seed').value) labels.push('지정 시드')
    $('ruleSummary').textContent = labels.join(' · ')
  }
  summary()
  $('openRules').onclick = () => $('ruleDialog').showModal()
  $('applyRules').onclick = () => $('ruleDialog').close()
  $('ruleDialog').onclose = summary
  $('watch').onclick = () => $('watchDialog').showModal()
  $('closeWatch').onclick = () => $('watchDialog').close()
  function start(opponent) {
    const value = $('seed').value.trim()
    const seed = value === '' ? nextSeed(previousSeed()) : Number(value) >>> 0
    $('seed').value = ''
    summary()
    const online = opponent === 'online'
    const flags = ruleFlags(set, mode, tools, opponent === 'start', online ? 0 : level, goal)
    const flight = !online && mode.attack ? rules.localFlight << 16 : 0
    play(seed, flags | flight, online)
  }
  for (const id of ['start','local','online']) $(id).onclick = () => start(id)
  for (const id of ['start','local','online','openRules','watch']) $(id).disabled = false
  return { get manual() { return mode.id === 'burst' } }
}
