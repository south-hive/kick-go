import { keyName } from '../input/input.js?burst=1'

// Both the pause screen and the live keycaps use the same saved bindings.
export function bindings(keys, manual, tools = 0) {
  const duo = keys.length === 12
  return (duo ? [0, 1] : [0]).map(player => {
    const [left, right, rotate, soft, hard] = keys.slice(player * 5)
    const tool = tools & (1 << player)
    const actions = [
      [[left, right], tool ? '조준' : '이동'],
      [[rotate], tool ? '도구 전환' : '회전'],
    ]
    if (!tool) actions.push([[soft], '빠른 낙하'])
    actions.push([[hard], tool ? '확정' : '즉시 낙하'])
    if (manual) actions.push([[keys[duo ? 10 + player : 5]], '터뜨리기'])
    return actions
  })
}

export function keyGuide(container) {
  // Reserve only the height used by wrapped controls and match notices.
  const game = container.closest('#game')
  new ResizeObserver(([entry]) => {
    game.style.setProperty('--guide-space', Math.ceil(entry.contentRect.height) + 'px')
  }).observe(container.parentElement)
  const caps = new Map()
  let lastTools
  function render(keys, manual, tools) {
    if (lastTools === tools) return
    lastTools = tools
    const held = new Set([...caps.keys()].filter(code => caps.get(code).classList.contains('held')))
    caps.clear()
    container.replaceChildren()
    if (!keys) return
    const players = bindings(keys, manual, tools)
    players.forEach((actions, i) => {
      const row = document.createElement('div')
      row.className = 'keyRow'
      if (players.length > 1) {
        const seat = document.createElement('b')
        seat.textContent = (i + 1) + 'P'
        row.append(seat)
      }
      for (const [codes, label] of actions) {
        const group = document.createElement('span')
        if (label === '터뜨리기') group.className = 'trigger'
        for (const code of codes) {
          const cap = document.createElement('kbd')
          cap.textContent = keyName(code)
          cap.dataset.code = code
          if (code.startsWith('Arrow')) cap.className = 'arrow'
          if (held.has(code)) cap.classList.add('held')
          caps.set(code, cap)
          group.append(cap, ' ')
        }
        group.append(label)
        row.append(group)
      }
      container.append(row)
    })
  }
  return {
    render,
    reset() { lastTools = undefined },
    highlight(code, down) { caps.get(code)?.classList.toggle('held', down) },
  }
}
