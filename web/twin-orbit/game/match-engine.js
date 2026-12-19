// The only owner of the live WASM instance. A presentation subscriber receives
// immutable values, never the engine, the input log, or a writable board.
export function createMatch(Orbit, tape, playback, onError = console.error) {
  const legacy = playback && tape.version < 4 && !(tape.flags & 64)
  const engine = new Orbit(tape.seed, tape.flags | (legacy ? 128 : 0), tape.demo)
  const listeners = new Map()
  let state = engine.state()
  const delay = tape.flags >>> 16

  function emit(type, detail) {
    const event = Object.freeze({ type, tick: state[3], ...detail })
    for (const handler of listeners.get(type) ?? []) {
      try {
        handler(event)
      } catch (error) {
        onError(error)
      }
    }
  }
  return {
    on(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      const handlers = listeners.get(type)
      handlers.add(handler)
      return () => handlers.delete(handler)
    },
    get snapshot() {
      return state.slice()
    },
    preview(seat, inputs) {
      return engine.preview?.(seat, inputs)
    },
    step(pair, readLocal) {
      const t = state[3]
      let keys
      if (pair) keys = pair
      else if (playback) {
        const saved = tape.inputs[t]
        keys = [saved & 255, saved >>> 8]
      } else if (tape.demo) {
        if (t === 96 && tape.defend === undefined) return null
        keys = [t === 50 ? 16 : 0, t === 120 ? 16 : t === 97 && !tape.defend ? 1 : 0]
      } else keys = readLocal()
      const saved = engine.step(keys[0], keys[1], !playback && !pair)
      if (!playback) tape.inputs.push(saved)
      const before = state
      state = engine.state()
      for (let player = 0; player < 2; player++) {
        const base = 6 + player * state[5]
        const flags = state[base + 66]
        if (!flags) continue
        const blocked = tape.flags & 256 ? state[base + 118] : 0
        // Burst power consumes pending rows before any in-flight rows.
        const intercepted = Math.max(0, blocked - before[base + 45])
        emit('board', { player, flags, blocked, intercepted })
        if (flags & 1) {
          const count = tape.flags & 256 ? state[base + 117] : 1
          emit('attack', { player, counter: !!(flags & 2), holes: state[base + 67], count, delay, due: state[3] + delay })
        }
        if (flags & 64 && !state[4])
          emit('survivor', { player: 1 - player, bonus: state[6 + (1 - player) * state[5] + 63] })
      }
      return state.slice()
    },
    free() {
      listeners.clear()
      engine.free()
    },
  }
}
