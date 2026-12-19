import { bindings } from '../view/key-guide.js'
import { keyName } from './input.js?burst=1'
import { unlock, sound } from '../audio/audio.js'
const $ = (id) => document.getElementById(id)

// Browser bindings and settings have no access to the game state or WebSocket.
export function connectControls({
  profile,
  manual,
  save,
  updateHint,
  modal,
  presentation,
  preferences,
  isOnline,
  canSwitch,
  switchProfile,
  done,
  escape,
  allowed,
  press,
  release,
}) {
  let bind = -1
  function controls() {
    const { keys } = profile()
    const players = bindings(keys, manual())
    return players.map((actions, i) =>
      (players.length === 1 ? '' : (i+1) + 'P ') +
      actions.map(([codes, name]) => codes.map(keyName).join(' ') + ' ' + name).join(' · ')
    ).join('　')
  }
  function settings() {
    bind = -1
    const layout = profile()
    const both = layout.keys.length === 12
    const keyButton = (i, prefix) => `<button data-bind="${i}">${prefix}${keyName(layout.keys[i])}</button>`
    modal(
      '<h2>조작 및 소리</h2>' +
        (canSwitch() ? '<button id="switchProfile">' + (both ? '컴퓨터 · 온라인 키 설정' : '한 기기 2인 키 설정') + '</button>' : '') +
        `<p><em>${both ? '2인 대전' : isOnline() ? '온라인 대전' : '컴퓨터 대전'}</em> · 바꿀 키를 선택하고 새 키를 누르세요. Esc는 일시정지입니다.</p>` +
        ['왼쪽', '오른쪽', '회전', '빠른 낙하', '즉시 낙하']
          .map(
            (label, i) =>
              `<div class="keys">${both ? keyButton(i, '1P ') : ''}${label}${both ? keyButton(i + 5, '2P ') : keyButton(i, '')}</div>`,
          )
          .join('') +
        (manual() ? `<div class="keys">${both ? keyButton(10, '1P ') : ''}터뜨리기${both ? keyButton(11, '2P ') : keyButton(5, '')}</div>` : '') +
        presentation.settings() +
        '<div class="actions"><button id="music">음악 ' +
        (preferences.music ? '켜짐' : '꺼짐') +
        '</button><button id="fx">효과음 ' +
        (preferences.effects ? '켜짐' : '꺼짐') +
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
            done()
          },
        ],
      ],
    )
    if ($('switchProfile')) $('switchProfile').onclick = () => {
      switchProfile()
      settings()
    }
    presentation.bind()
    document.querySelectorAll('[data-bind]').forEach(
      (b) =>
        (b.onclick = () => {
          bind = +b.dataset.bind
          b.textContent = '키 입력…'
        }),
    )
    for (const [id, key, tone] of [
      ['music', 'music', 294],
      ['fx', 'effects', 587],
    ]) {
      $(id).onclick = () => {
        unlock()
        preferences[key] = !preferences[key]
        save(id, preferences[key])
        if (preferences[key]) sound(tone)
        settings()
      }
    }
  }
  addEventListener('keydown', (e) => {
    if ($('ruleDialog').open || $('watchDialog').open) return
    if (e.code === 'Escape') {
      e.preventDefault()
      if (e.repeat) return
      if (bind !== -1) {
        bind = -1
        settings()
        return
      }
      return escape()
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
      if (e.repeat) return
      const base = profile().keys.length === 6 ? 5 : 10
      if (n < base) press(e.code, Math.floor(n / 5), 1 << n % 5)
      else if (manual()) press(e.code, n - base, 32)
    }
  })
  $('dialog').oncancel = (e) => e.preventDefault()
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
  return {
    controls,
    settings,
    resetBinding: () => {
      bind = -1
    },
  }
}
