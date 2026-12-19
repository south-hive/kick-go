import { goalFor, ruleFlags, setForFlags } from '../game/rules.js?burst=1'
import { group } from './choice.js'

const $ = id => document.getElementById(id)
const descriptions = {
  battle: '두 줄 이상 지우면 상대에게 한 줄을 보냅니다.',
  parallel: '공격 없이 각자 같은 순서의 조각으로 겨룹니다.',
  burst: '완성한 줄을 모아 직접 터뜨려 방어하거나 역공합니다.',
}

export function showRoomSetup({ modal, menu, flags, invite, valid, records, create, join }) {
  const nickname = records
    ? '<label for="roomNickname">내 닉네임</label><input id="roomNickname" maxlength="16" autocomplete="off" placeholder="이름 입력">'
    : ''
  const host = invite
    ? '<p>초대받은 방의 경기 설정으로 입장합니다.</p>'
    : `<section id="hostSetup">
        <div class="roomCaption"><span>경기 방식</span><span id="roomSummary"></span></div>
        <div id="roomMode" class="seg" role="group" aria-label="경기 방식" aria-describedby="roomTip"></div>
        <p id="roomTip" aria-live="polite"></p>
        <button id="createRoom">방 만들기</button>
      </section>`
  modal(
    `<div id="roomSetup">
      <h2>${invite ? '초대받은 방' : '온라인 대전'}</h2>
      ${nickname}${host}
      <label for="joinCode">방 코드로 입장</label>
      <div class="joinLine">
        <input id="joinCode" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="예시 A3F72B">
        <button id="joinRoom" disabled>입장</button>
      </div>
    </div>`, [['취소', menu, 'leave']],
  )
  if (records) {
    const alias = $('roomNickname')
    alias.value = records.identity().nickname
    alias.oninput = () => records.setName(alias.value)
  }
  if (!invite) {
    const set = setForFlags(flags)
    const tools = !!(flags & 2)
    const goal = (flags >>> 9) & 7
    const labels = [set.label, goalFor(flags)?.label ?? '최종 점수']
    if (tools) labels.push('도구 켜짐')
    $('roomSummary').textContent = labels.join(' · ')
    // Build each request from the supplied settings, including rooms reopened from a replay.
    const choices = set.modes.map(mode => {
      const button = document.createElement('button')
      button.dataset.mode = mode.id
      button.textContent = mode.label
      $('roomMode').append(button)
      return ruleFlags(set, mode, tools, false, 0, goal)
    })
    group('roomMode', choices.indexOf(flags), index => {
      $('roomTip').textContent = descriptions[set.modes[index].id]
      $('createRoom').onclick = () => create(choices[index], index)
    })
  }
  const input = $('joinCode')
  input.value = invite
  input.oninput = () => {
    input.value = input.value.toUpperCase().replace(/[^A-F0-9]/g, '')
    $('joinRoom').disabled = !valid.test(input.value)
  }
  input.oninput()
  $('joinRoom').onclick = () => join(input.value)
  input.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      $('joinRoom').click()
    }
  }
  if (invite) $('joinRoom').focus()
}
