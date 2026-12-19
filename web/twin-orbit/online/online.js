import { serverUrl, playerNames } from './records.js?records=1'
import { goalFor, ROOM_FLAGS, setForFlags } from '../game/rules.js?burst=1'
import { Clock, Timeline } from './timeline.js?sync=2'
const $ = (id) => document.getElementById(id)
const valid = /^[0-9A-F]{6}$/
export function invitation() {
  const code = location.hash.slice(1).toUpperCase()
  return valid.test(code) ? code : ''
}

export function rooms({
  records,
  onRecorded,
  modal,
  menu,
  unlock,
  begin,
  getRules,
  timelineVersion,
  onTick,
  onPause,
  onResume,
  onExit,
  onWait,
}) {
  let socket,
    room,
    previous = 0,
    timeout
  let clock,
    timeline,
    launch,
    probes,
    nextProbe,
    remaining = 0,
    deferredReady = false
  const pendingProbes = new Set()
  function stopClock() {
    clearTimeout(launch)
    clearInterval(probes)
    clearTimeout(nextProbe)
    pendingProbes.clear()
    timeline = null
    remaining = 0
  }
  function close() {
    stopClock()
    deferredReady = false
    const old = socket
    socket = null
    room = null
    previous = 0
    clearTimeout(timeout)
    old?.close()
  }
  function send(message) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
  function ready() {
    unlock()
    onWait()
    if (timeline?.frozen) deferredReady = true
    else calibrate()
  }
  function probe() {
    const sent = performance.now()
    pendingProbes.add(sent)
    send({ type: 'clock', sent })
  }
  function calibrate() {
    if (!room.timeline) return send({ type: 'ready' })
    if (remaining) return
    clock = new Clock()
    remaining = 3
    let count = 0
    function sample() {
      probe()
      if (++count < 3) nextProbe = setTimeout(sample, 75)
    }
    sample()
  }
  function launchRound(m) {
    stopClock()
    previous = 0
    const start = () => {
      if (m.type === 'resume') return onResume()
      $('dialog').close()
      begin(
        {
          version: getRules().version,
          seed: m.seed ?? room.seed,
          flags: m.flags ?? room.flags,
          demo: false,
          inputs: [],
          online: true,
          names: playerNames(room.names),
          matchId: m.matchId,
          ranked: !!m.ranked,
        },
        false,
      )
    }
    if (!m.flight) return start()
    timeline = new Timeline(m, clock, send, getRules())
    probes = setInterval(probe, 4000)
    // Both clients use the same server epoch, not arrival time.
    launch = setTimeout(start, Math.max(0, m.startAt - clock.best.offset - performance.now()))
  }
  function fail(reason) {
    close()
    onExit(reason)
  }
  function copyLink() {
    const url = new URL(location.href)
    url.hash = room.code
    const input = $('invite')
    input.value = url.href
    input.hidden = false
    input.select()
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(input.value)
      } catch {
        if (!document.execCommand('copy')) return '주소를 직접 복사하세요'
      }
      return '복사 완료'
    }
    const btn = $('copy')
    copy().then((label) => {
      btn.textContent = label
    })
  }
  function lobby() {
    const { flags, seed, code, seat, count } = room
    const joined = count === 2
    const set = setForFlags(flags)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    modal(
      '<h2>온라인 대전</h2><div class="room-label">방 코드</div><strong id="roomCode">' +
        code +
        '</strong>' +
        '<p class="room-label">' +
        set.label +
        ' ' +
        set.columns +
        '×' +
        set.rows +
        ' · ' +
        (flags & 256 ? '모아치기' : flags & 1 ? '공방전' : '나란히') +
        (goalFor(flags) ? ' · ' + goalFor(flags).label : '') +
        ' · 도구 ' +
        (flags & 2 ? '켜짐' : '꺼짐') +
        ' · 시드 ' +
        seed +
        '</p>' +
        '<div id="versusNames"></div><div id="rivalStats"></div>' +
        '<p id="roomStatus" role="status">' +
        (joined
          ? '두 명이 모였습니다. 양쪽이 준비하면 시작합니다.'
          : '상대가 들어오기를 기다리고 있습니다.') +
        '</p>' +
        (!joined && local
          ? '<p class="local-note">이 주소는 이 컴퓨터에서만 열립니다. 다른 기기와 대전하려면 두 기기에서 같은 서버의 네트워크 주소를 여세요.</p>'
          : '') +
        '<input id="invite" aria-label="초대 주소" readonly hidden>',
      [['방 나가기', menu, 'leave'], ...(joined ? [['준비 완료', ready, 'ready']] : [])],
    )
    $('versusNames').textContent = playerNames(room.names).slice(0,count).join('  vs  ')
    if (!joined && seat === 0) {
      const button = document.createElement('button')
      button.id = 'copy'
      button.textContent = '초대 링크 복사'
      button.onclick = copyLink
      $('content').lastChild.append(button)
    }
  }
  function connect(request) {
    close()
    unlock()
    modal('<h2>서버 연결 중…</h2><p>서버가 쉬고 있으면 첫 연결에 1분 정도 걸릴 수 있습니다.</p>', [
      ['취소', menu, 'leave'],
    ])
    const url = serverUrl()
    const unavailable = '대전 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'
    const handshakeError = request.flags & 256
      ? '모아치기 방을 열지 못했습니다. 서버가 모아치기를 지원하는지 확인해 주세요.'
      : '서버에서 방 정보를 받지 못했습니다. 두 기기에서 새로고침해 주세요. 계속되면 서버의 10×20 규칙 지원 여부를 확인해 주세요.'
    let ws, opened = false
    try {
      ws = socket = new WebSocket(url)
    } catch {
      return fail(unavailable)
    }
    timeout = setTimeout(() => fail(unavailable), 90000)
    ws.onopen = () => {
      if (socket !== ws) return
      opened = true
      clearTimeout(timeout)
      timeout = setTimeout(() => fail(handshakeError), 8000)
      send({
        ...request,
        ...(url.protocol === 'wss:' || url.host === location.host ? records.identity() : {}),
        version: getRules().version,
        ruleset: setForFlags(request.flags ?? 0).id,
        sets: getRules().sets.map((s) => s.id),
        timeline: timelineVersion,
        rebase: 1,
        burst: 1,
        goals: 1,
      })
    }
    ws.onclose = (event) => {
      if (socket === ws && room && event.reason === 'timeline timeout')
        return fail('15초 동안 양쪽 입력을 확인하지 못해 경기가 중단됐습니다. 연결을 확인한 뒤 새 방에서 시작해 주세요.')
      if (socket === ws && !room && event.code === 1008)
        return fail('대전 서버가 10×20 규칙을 지원하지 않습니다. 서버 업데이트 후 다시 시도해 주세요.')
      if (socket === ws) fail(room ? '서버 연결이 끊어졌습니다.' : opened ? handshakeError : unavailable)
    }
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return
      clearTimeout(timeout)
      const m = JSON.parse(data)
      if (Array.isArray(m)) {
        const valid = !timeline || timeline.confirm(m[0], m[1 + room.seat])
        if (m[3]) stopClock()
        if (!valid || !onTick(...m))
          fail('경기 상태가 일치하지 않아 대전을 중단했습니다. 두 기기에서 새로고침해 주세요.')
        return
      }
      switch (m.type) {
        case 'unsupported':
          return fail('이 방의 경기 방식을 지원하지 않습니다. 새로고침해 주세요.')
        case 'unavailable':
          return fail('없는 방이거나 이미 두 명이 참가한 방입니다.')
        case 'left':
          return fail('상대가 방을 나갔습니다.')
        case 'room':
          if (
            m.ruleset !== setForFlags(m.flags).id ||
            (request.type === 'create' && (m.flags & ROOM_FLAGS) !== (request.flags & ROOM_FLAGS))
          )
            return fail('경기 규칙이 다릅니다. 새로고침해 주세요.')
          if (!valid.test(m.code) || !Number.isInteger(m.seed)) return fail(unavailable)
          room = m
          lobby()
          break
        case 'recorded':
          onRecorded(m)
          break
        case 'matchup':
          records.matchup(m, room.seat)
          break
        case 'stall':
          if (timeline && m.run === timeline.run)
            timeline.notice = m.peer ? '상대방 응답 대기 중…' : '네트워크 응답 대기 중…'
          break
        case 'rebase':
          if (timeline && m.run === timeline.run) timeline.rebase(m.startAt)
          break
        case 'clock':
          if (!pendingProbes.delete(m.sent)) break
          clock.measure(m.sent, m.server, performance.now())
          if (remaining && --remaining === 0) send({ type: 'ready', rtt: clock.best.rtt })
          break
        case 'start':
        case 'resume':
          launchRound(m)
          break
        case 'freeze':
          if (m.run === timeline?.run) timeline.freeze(performance.now())
          break
        case 'pause':
          stopClock()
          previous = 0
          onPause()
          if (deferredReady) {
            deferredReady = false
            calibrate()
          }
          break
      }
    }
  }
  function choose(seed, flags, invite = '') {
    modal(
      '<h2>온라인 대전</h2><p>방을 만들면 선택한 경기 방식과 도구, 시드로 대전합니다. 초대받았다면 방 코드를 입력하세요.</p>' +
        '<label for="roomNickname">내 닉네임</label><input id="roomNickname" maxlength="16" autocomplete="off" placeholder="이름 입력">' +
        '<label for="joinCode">방 코드</label><input id="joinCode" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="예시 A3F72B">',
      [
        ['취소', menu, 'leave'],
        ['방 만들기', () => connect({ type: 'create', seed, flags }), 'createRoom'],
        ['입장', () => connect({ type: 'join', code: $('joinCode').value }), 'joinRoom'],
      ],
    )
    const alias = $('roomNickname')
    alias.value = records.identity().nickname
    alias.oninput = () => records.setName(alias.value)
    const input = $('joinCode')
    input.value = invite
    input.oninput = () => {
      input.value = input.value.toUpperCase().replace(/[^A-F0-9]/g, '')
      $('joinRoom').disabled = !valid.test(input.value)
    }
    input.oninput()
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        $('joinRoom').click()
      }
    }
    if (invite) $('joinRoom').focus()
  }
  return {
    choose,
    close,
    ready,
    get connected() {
      return !!socket
    },
    get seat() {
      return room?.seat
    },
    pause() {
      send({ type: 'pause', run: timeline?.run })
      timeline?.freeze(performance.now())
    },
    get timeline() {
      return timeline
    },
    keys(held, hit, prediction) {
      if (timeline) return timeline.capture(held, hit, performance.now())
      if (previous !== held || hit) {
        const seq = prediction.send(held, hit, performance.now())
        send({ type: 'keys', held, hit, seq })
      }
      previous = held
    },
  }
}
