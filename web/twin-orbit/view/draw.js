import { side, score, fieldRows, pressure } from './view-model.js?burst=1'
import { paintBlock, skins } from './blocks.js?burst=1'
const u = 32
let shapes
export function setupBoards(shape, rules) {
  const { columns, rows, first } = rules
  const pitch = rules.flag ? 4 : 3
  const game = document.querySelector('#game')
  game.dataset.ruleset = rules.id
  game.style.setProperty('--field-width', (columns * 16) / rows)
  shapes = []
  notices.forEach((note) => {
    note.tick = note.until = 0
  })
  rules.shapes.forEach((_, i) => {
    const k = first + i
    shapes[k] = Array.from({ length: 4 }, (_, r) => {
      let m = shape(k, r),
        a = []
      for (let i = 0; i < pitch * pitch; i++) if (m & (1 << i)) a.push([i % pitch, Math.floor(i / pitch)])
      return a
    })
  })
  for (const el of document.querySelectorAll('article')) {
    el.innerHTML = `<div class="stat"><span></span><strong class="alert" role="status" hidden></strong><b></b></div><div class="board"><canvas width="${columns * u}" height="${rows * u}"></canvas></div><div class="info"><div>다음 조각<canvas width="180" height="76"></canvas></div><div class="incoming">예고<b>0</b><canvas width="${columns * 20}" height="76"></canvas></div><div class="readout">레벨<b></b></div><div class="readout">줄 수<b></b></div><div class="caption"></div></div>`
  }
}
const texts = ['공격 발신', '방어 성공', '장애물 도착', '도구 사용', '', '줄 삭제', '탈락', '대기열 초과']
const notices = [{}, {}]
function set(el, v) {
  if (el.textContent !== String(v)) el.textContent = v
}
// Preserve transient events even when a board skips a paint.
export function rememberNotice(i, flags, tick) {
  const note = notices[i]
  if (note.tick > tick) note.until = 0
  note.tick = tick
  if (flags)
    for (let j of [6, 7, 1, 2, 0, 3, 5])
      if (flags & (1 << j)) {
        note.msg = texts[j]
        note.until = tick + 65
        break
      }
}
export function draw({ state: s, names, both, clock, waiting, arrivals, airborne, rules }, blocks) {
  const skin = skins[blocks] ?? skins.arcade
  const { columns, rows: height, first } = rules
  // Colour lane 7 is neutral in old replays and the seventh piece in the new bag.
  const pieceColor = (k) => (k - first === 6 ? 8 : k - first + 1)
  const tile = (c, x, y, n, k) => paintBlock(c, x, y, n, k, skin)
  for (let i = 0; i < 2; i++) {
    if (i === 1 && !both) continue
    const el = document.querySelector('#p' + i),
      b = side(s, i),
      [field, next, echo] = [...el.querySelectorAll('canvas')].map((x) => x.getContext('2d'))
    rememberNotice(i, b[66], s[3])
    el.classList.toggle('out', !!b[64])
    set(el.querySelector('.stat span'), names[i])
    set(el.querySelector('.stat b'), score(b).toLocaleString())
    const [level, lines] = el.querySelectorAll('.readout b')
    set(level, 1 + Math.floor(b[60] / rules.levelLines))
    set(lines, b[60])
    const incoming = el.querySelector('.incoming')
    incoming.classList.toggle('active', !!b[45])
    set(incoming.querySelector('b'), b[45])
    const { rows, colors } = fieldRows(b, height)
    const { level: threat, count } = pressure(b, rules, airborne[i])
    const alert = el.querySelector('.alert')
    if (el.dataset.threat !== threat) el.dataset.threat = threat
    alert.hidden = !threat
    set(alert, threat ? (threat === 'danger' ? '⚠ 위험 ' : '△ 주의 ') + count + '줄' : '')
    const full = (1 << columns) - 1
    const ready = rules.manual ? rows.reduce((n, row) => n + (row === full), 0) : 0
    const marked = rules.manual ? b.subarray(81, 101).filter(Boolean).length : 0
    if (!i && rules.manual) {
      const button = document.getElementById('detonate')
      button.classList.toggle('loaded', ready > 0)
      set(button, ready ? '터뜨리기 ' + ready : '터뜨리기')
    }
    const c = field
    c.fillStyle = skin.border
    c.fillRect(0, 0, field.canvas.width, field.canvas.height)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < columns; x++) {
        c.fillStyle = skin.grid
        c.fillRect(x * u + 1, y * u + 1, u - 2, u - 2)
        if (rows[y] & (1 << x)) {
          const lane = (colors[y] >>> (x * 3)) & 7
          tile(c, x * u, y * u, u, lane ? pieceColor(first + lane - 1) : 7)
        }
      }
    if (ready) {
      // Diagonal hatching stays visible with every skin, even without animation.
      for (let y = 0; y < height; y++) {
        if (rows[y] !== full) continue
        c.fillStyle = b[81 + y] ? '#ffbe28bb' : '#bcc9d5bb'
        c.fillRect(0, y * u + 1, columns * u, u - 2)
        c.fillStyle = '#39245287'
        for (let x = 0; x < columns; x++) {
          c.beginPath()
          c.moveTo(x*u, y*u + 29)
          c.lineTo(x*u + 20, y*u + 3)
          c.lineTo(x*u + 30, y*u + 3)
          c.lineTo(x*u + 10, y*u + 29)
          c.fill()
        }
        c.fillStyle = '#fff7bc'
        c.fillRect(0, y*u + 1, columns*u, 3)
      }
    }
    if (!b[64] && b[58]) {
      let x = b[46] * u,
        y = b[71] * u
      c.fillStyle = '#ffe99b26'
      c.fillRect(x, 0, u, field.canvas.height)
      c.strokeStyle = b[47] ? '#ff7dac' : '#66ffd9'
      c.lineWidth = 4
      c.strokeRect(x + 2, y + 2, u - 4, (b[47] ? u * 2 : u) - 4)
    } else if (!b[64]) {
      const cells = shapes[b[32]][b[35]],
        x = b[33],
        y = b[34]
      let g = y
      while (cells.every(([a, d]) => g + d + 1 < height && !(rows[g + d + 1] & (1 << (x + a))))) g++
      for (const [a, d] of cells) {
        c.strokeStyle = skin.colors[pieceColor(b[32])]
        c.globalAlpha = 0.55
        c.lineWidth = 2
        c.strokeRect((x + a) * u + 3, (g + d) * u + 3, u - 6, u - 6)
        c.globalAlpha = 1
        tile(c, (x + a) * u, (y + d) * u, u, pieceColor(b[32]))
      }
    } else {
      c.fillStyle = '#070b23b0'
      c.fillRect(0, 0, field.canvas.width, field.canvas.height)
      c.fillStyle = '#fff'
      c.font = '30px Display'
      c.textAlign = 'center'
      c.fillText('탈락', (columns * u) / 2, (height * u) / 2)
    }
    next.clearRect(0, 0, 180, 76)
    echo.clearRect(0, 0, columns * 20, 76)
    for (let j = 0; j < 2; j++) {
      let k = b[36 + j],
        cells = shapes[k][0],
        w = Math.max(...cells.map((p) => p[0])),
        h = Math.max(...cells.map((p) => p[1]))
      for (let [a, d] of cells)
        tile(next, 34 + 90 * j + (a - w / 2) * 22, 27 + (d - h / 2) * 22, 22, pieceColor(k))
    }
    for (let j = 0; j < 4; j++)
      for (let x = 0; x < columns; x++) {
        const a = x * 20,
          y = j * 19
        if (j >= b[45]) {
          echo.fillStyle = '#293454'
          echo.fillRect(a + 1, y + 1, 17, 16)
        } else if (b[48 + j] & (1 << x)) tile(echo, a, y, 19, 7)
        else {
          echo.strokeStyle = '#ffe58c'
          echo.lineWidth = 2
          echo.strokeRect(a + 1, y + 1, 16, 16)
          echo.beginPath()
          echo.moveTo(a + 3, y + 14)
          echo.lineTo(a + 14, y + 3)
          echo.stroke()
        }
      }
    const note = notices[i]
    if (rules.manual && (b[117] || b[118])) {
      note.msg = [b[118] && b[118] + '줄 방어', b[117] && b[117] + '줄 ' + (b[118] ? '역공' : '공격')].filter(Boolean).join(' · ')
      note.until = s[3] + 65
    }
    const bank = ready ? '모음 ' + ready + '줄 · ' + (marked > 1 ? '공격 ' + (marked - 1) : marked ? '방어 1' : '도구') : ''
    set(
      el.querySelector('.caption'),
      b[64]
        ? '탈락'
        : arrivals[i] ||
            (b[58]
              ? (b[47] ? '절삭 ' : '메움 ') +
                (b[58] / rules.tickRate).toFixed(1) +
                '초' +
                (b[71] >= height ? ' · 무효' : '')
              : bank || (note.until > s[3]
                ? note.msg
                : b[63]
                  ? '생존 +' + b[63] + '점'
                  : '')),
    )
  }
  const time = Math.floor(clock / rules.tickRate)
  set(document.querySelector('#clock'),
    [Math.floor(time / 60), time % 60].map((v) => String(v).padStart(2, '0')).join(':'))
  const status = document.querySelector('#networkStatus')
  set(status, waiting || '')
  status.hidden = !waiting
}
