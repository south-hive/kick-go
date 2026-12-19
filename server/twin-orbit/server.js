'use strict'
const { randomBytes, randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { WebSocketServer, WebSocket } = require('ws')

const rules = require('../../web/twin-orbit/game/rules-v4.json')
const orbitPath = '/ws/twin-orbit'
const engine = new WebAssembly.Module(readFileSync(path.join(__dirname, '../../web/twin-orbit/engine/engine_bg.wasm')))

const { identity, Recording, connectStore } = require('./records')
function attachTwinOrbit(server, records = connectStore()) {
  const allowed = (process.env.ALLOWED_ORIGINS || 'https://south-hive.github.io').split(',').map(s => s.trim())
  const ws = new WebSocketServer({ noServer: true, maxPayload: 512, perMessageDeflate: false })
  const rooms = new Map()
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== orbitPath) return
    const origin = req.headers.origin
    if (
      (!['http://' + req.headers.host, 'https://' + req.headers.host].includes(origin) && !allowed.includes(origin)) ||
      ws.clients.size >= 128
    )
      return socket.destroy()
    ws.handleUpgrade(req, socket, head, (client) => ws.emit('connection', client))
  })
  function send(p, msg) {
    if (p.readyState === WebSocket.OPEN) {
      if (p.bufferedAmount > 65536) return p.terminate()
      p.send(JSON.stringify(msg))
    }
  }
  function broadcast(room, msg) {
    for (const p of room.players) send(p, msg)
  }
  function clear(room) {
    for (const p of room.players) {
      p.ready = false
      p.seq = 0
      p.held = 0
      p.hit = 0
    }
    room.since = Date.now()
  }
  function leave(player) {
    const room = player.room
    if (!room) return
    rooms.delete(room.code)
    room.game = null
    for (const p of room.players) {
      p.room = null
      if (p !== player) {
        send(p, { type: 'left' })
        p.close()
      }
    }
  }
  const writes = new Set()
  function storeResult(room) {
    if (!room.recording) return
    const state = new Uint32Array(room.game.memory.buffer, room.game.state(), 6)
    const length = 6 + 2 * state[5]
    const entry = room.recording.finish(room, new Uint32Array(state.buffer, state.byteOffset, length))
    room.recording = null
    const write = records.record(entry).catch(async () => {
      // Retrying the same match id cannot add a second win.
      await new Promise(resolve => setTimeout(resolve, 500))
      return records.record(entry)
    }).then(saved => broadcast(room,{type:'recorded',id:entry.id,saved}))
      .catch(() => broadcast(room,{type:'recorded',id:entry.id,saved:false}))
      .finally(() => writes.delete(write))
    writes.add(write)
  }
  async function readBook(p, m) {
    p.reading = true
    const player = identity(m)
    try {
      if (!records || !player.id) return send(p,{type:'book',available:false})
      let data
      if (m.page === 'history') {
        await records.name(player)
        data = await records.history(player.id, Number.isSafeInteger(m.offset) && m.offset>=0 && m.offset<=1000000 ? m.offset : 0)
      } else if (m.page === 'cpu') data = await records.cpu(player.id,m.counter)
      else if (m.page === 'replay' && typeof m.id === 'string') data = await records.replay(player.id,m.id)
      else return
      send(p,{ type:'book', available:true, data })
    } catch {
      send(p,{type:'book',available:false})
    } finally {
      p.close()
    }
  }
  function lobby(room) {
    room.names = room.players.map((p,i)=>p.player.name || (i+1)+'P')
    if (room.names[0]===room.names[1]) room.names[1]+=' (2)'

    room.players.forEach((p, seat) =>
      send(p, {
        type: 'room',
        names: room.names,
        code: room.code,
        seat,
        count: room.players.length,
        seed: room.seed,
        ruleset: room.ruleset,
        flags: room.flags,
        timeline: room.players.every(x => x.timeline),
      }),
    )
    if (records && room.players.length===2) {
      const [a,b] = room.players.map(x=>x.player.id)
      if (a && b && a!==b) {
        Promise.all([records.stats(a),records.stats(b),records.stats(a,b)])
          .then(([first,second,duels])=>{
            if (room.phase==='lobby' && rooms.get(room.code)===room)
              broadcast(room,{type:'matchup', totals:[first,second], duels})
          }).catch(()=>{})
      }
    }
  }
  function handle(p, m) {
    if (!m || typeof m !== 'object') return p.close(1008)
    const r = p.room
    if (!r) {
      if (p.reading) return
      if (m.type === 'records') return void readBook(p,m)
      p.player = identity(m)
      const set = rules.sets.find(s => s.id === (m.ruleset ?? rules.id))
      if (!set) return p.close(1008, 'ruleset')
      p.roundSeed = m.ruleset === set.id
      p.timeline = m.timeline === 1
      p.canRebase = m.rebase === 1
      const burstFlag = rules.modes.find(mode => mode.id === 'burst').flag
      if (m.type === 'create' && (m.flags & burstFlag) && m.burst !== 1) return p.close(1008, 'burst')
      if (m.version !== rules.version) return p.close(1008, 'version')
      if (
        m.type === 'create' &&
        Number.isInteger(m.flags) && m.flags >= 0 && m.flags < (7 << 9) &&
        (m.flags < 512 || m.goals === 1) &&
        [0, 1, 2, 3, burstFlag + 1, burstFlag + 3].includes((m.flags & 511) - set.flag) &&
        Number.isInteger(m.seed) &&
        m.seed >>> 0 === m.seed
      ) {
        let code
        do {
          code = randomBytes(3).toString('hex').toUpperCase()
        } while (rooms.has(code))
        p.room = { code, players: [p], phase: 'lobby', seed: m.seed, ruleset: set.id, flags: 24 + m.flags, since: Date.now() }
        rooms.set(code, p.room)
      } else if (m.type === 'join' && typeof m.code === 'string') {
        const target = rooms.get(m.code)
        if (!target || target.players.length !== 1 || target.phase !== 'lobby') {
          send(p, { type: 'unavailable' })
          return p.close()
        }
        if (((target.flags & (7 << 9)) && m.goals !== 1) ||
            ((target.flags & burstFlag) && m.burst !== 1) ||
            (target.ruleset !== rules.id && !(Array.isArray(m.sets) && m.sets.includes(target.ruleset)))) {
          send(p, {type: 'unsupported'})
          return p.close()
        }
        target.players.push(p)
        p.room = target
        target.since = Date.now()
      } else return p.close(1008)
      if (records) records.name(p.player).catch(()=>{})
      lobby(p.room)
      return
    }
    if (m.type === 'clock' && Number.isFinite(m.sent)) {
      send(p, { type: 'clock', sent: m.sent, server: performance.now() })
      return
    }
    const keyMask = (r.flags & 256) ? 63 : 31
    if (r.synced && r.phase === 'play') {
      if (m.run !== r.run) return // Stale input after pause or rematch
      if (m.type === 'frames') {
        if (p.frozen || m.first !== p.through + 1 || !Array.isArray(m.keys) ||
            !m.keys.length || m.keys.length > 32 ||
            m.keys.some(k => !Number.isInteger(k) || k < 0 || k > keyMask) ||
            p.through + m.keys.length > r.tick + r.flight - rules.network.guardTicks)
          return p.close(1008, 'invalid timeline')
        p.frames.push(...m.keys)
        p.through += m.keys.length
      } else if (m.type === 'pause' && !r.stopping) {
        r.stopping = true
        broadcast(r, { type: 'freeze', run: r.run })
      } else if (m.type === 'frozen' && r.stopping) {
        p.frozen = true
      }
      return
    }
    if (r.phase === 'play') {
      if (
        m.type === 'keys' &&
        Number.isInteger(m.held) &&
        (m.held & 11) === m.held &&
        Number.isInteger(m.hit) &&
        (m.hit & keyMask) === m.hit
      ) {
        if (Number.isSafeInteger(m.seq) && m.seq > p.seq) p.seq = m.seq
        p.held = m.held
        p.hit |= m.hit
      } else if (m.type === 'pause') {
        r.phase = 'pause'
        clear(r)
        broadcast(r, { type: 'pause' })
      }
    } else if (m.type === 'ready' && r.players.length === 2 && !p.ready) {
      p.rtt = Number.isFinite(m.rtt) ? Math.max(0, Math.min(1200, m.rtt)) : 0
      p.ready = true
      if (!r.players.every((x) => x.ready)) return
      const resume = r.phase === 'pause'
      const rtt = Math.max(...r.players.map(x => x.rtt))
      if (!resume) {
        if (r.phase === 'done' && r.players.every(player => player.roundSeed)) {
          const next = randomBytes(4).readUInt32LE()
          r.seed = next === r.seed ? (next + 1) >>> 0 : next
        }
        r.synced = r.players.every(x => x.timeline)
        // Freeze the travel time for the entire replay, including resumes.
        r.flight = r.synced ? Math.min(rules.network.maxTravel, Math.max(rules.network.minTravel, Math.ceil(rtt * 0.09) + 24)) : 0
        r.flags = (r.flags & 0xffff) | (r.flight << 16)
        r.game = new WebAssembly.Instance(engine).exports
        r.game.start(r.seed, r.flags, 0)
        r.tick = 0
        const [a,b] = r.players.map(x=>x.player.id)
        r.recording = records && a && b && a!==b ? new Recording() : null
        r.matchId = r.recording?.id ?? randomUUID()
      }
      clear(r)
      r.phase = 'play'
      r.run = (r.run || 0) + 1
      r.stopping = false
      r.stalled = false
      r.startAt = performance.now() + (r.synced ? Math.max(200, rtt + 100) : 0)
      r.lastProgress = r.startAt
      r.base = r.tick
      for (const x of r.players) {
        x.frames = []
        x.through = r.tick
        x.frozen = false
      }
      r.next = r.startAt + 1000 / rules.tickRate
      broadcast(r, { type: resume ? 'resume' : 'start', seed: r.seed, flags: r.flags, matchId: r.matchId, ranked: !!r.recording,
        run: r.run, base: r.base, startAt: r.startAt, flight: r.flight })
    }
  }
  ws.on('connection', (p) => {
    p.alive = true
    p.opened = Date.now()
    p.messages = 0
    p.on('pong', () => {
      p.alive = true
    })
    p.on('message', (data, binary) => {
      if (binary || ++p.messages > 1500) return p.close(1008)
      try {
        handle(p, JSON.parse(data))
      } catch {
        p.close(1008)
      }
    })
    p.on('error', () => p.terminate())
    p.on('close', () => leave(p))
  })
  const heartbeat = setInterval(() => {
    for (const p of ws.clients) {
      if (
        !p.alive ||
        (!p.room && Date.now() - p.opened > 10000) ||
        (p.room && p.room.phase !== 'play' && Date.now() - p.room.since > 600000)
      )
        p.terminate()
      else {
        p.messages = 0
        p.alive = false
        p.ping()
      }
    }
  }, 10000)
  // The server runs the same Rust engine and sends both logical inputs for each tick.
  const timer = setInterval(() => {
    const now = performance.now()
    for (const r of rooms.values()) {
      if (r.phase !== 'play') continue
      if (r.synced && now - r.lastProgress > 15000) {
        for (const p of r.players) p.close(1008, 'timeline timeout')
        continue
      }
      // After a prolonged gap, move the common wall-clock origin forward.
      // Never change flight, the tick counter, or either player's sealed frames.
      if (r.synced && !r.stopping && now - r.lastProgress >= 650 && r.players.every(p => p.canRebase)) {
        if (!r.players.every(p => p.frames.length)) {
          if (!r.stalled) {
            r.stalled = true
            for (const p of r.players) send(p, { type: 'stall', run: r.run, peer: p.frames.length > 0 })
          }
          continue
        }
        r.stalled = false
        r.startAt = now - (r.tick - r.base + 1) * 1000 / rules.tickRate
        r.next = now
        broadcast(r, { type: 'rebase', run: r.run, startAt: r.startAt })
      }
      if (!r.synced && now - r.next > 250) r.next = now
      const stopped = r.stopping && r.players.every(p => p.frozen)
      // No tick is final until both users sealed it. During pause only,
      // pad the shorter, already frozen stream with neutral inputs.
      while (r.phase === 'play' && now >= r.next) {
        if (r.synced && !r.players.every(p => p.frames.length)) {
          if (!stopped) break
          if (r.players.every(p => !p.frames.length)) {
            r.phase = 'pause'
            clear(r)
            broadcast(r, { type: 'pause' })
            break
          }
        }
        r.lastProgress = now
        const [a, b] = r.players.map((p) => {
          if (r.synced) return p.frames.shift() ?? 0
          const keys = p.held | p.hit
          p.hit = 0
          return keys
        })
        r.game.step(a, b, 0)
        r.recording?.append(a,b)
        // The fifth u32 of the engine state is the match result.
        const result = new Uint32Array(r.game.memory.buffer, r.game.state(), 5)[4]
        broadcast(r, [++r.tick, a, b, result, r.players[0].seq, r.players[1].seq])
        r.next = r.synced ? r.startAt + (r.tick - r.base + 1) * 1000 / rules.tickRate : r.next + 1000 / rules.tickRate
        if (result) {
          r.phase = 'done'
          storeResult(r)
          clear(r)
        }
      }
    }
  }, 5)
  timer.unref()
  heartbeat.unref()
  async function close() {
    clearInterval(timer)
    clearInterval(heartbeat)
    for (const p of ws.clients) p.terminate()
    await new Promise(resolve => ws.close(resolve))
    await Promise.allSettled([...writes])
    await records?.close?.()
  }
  return { rooms, close }
}

module.exports = { attachTwinOrbit, orbitPath }
