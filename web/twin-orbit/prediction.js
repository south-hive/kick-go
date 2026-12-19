// The server advances the recorded match. Only the local board is drawn ahead of it.
const tickMs = 1000 / 60
const maxTicks = 32

export class Prediction {
  constructor() {
    this.inputs = new Uint8Array(maxTicks)
    this.pending = []
    this.held = 0
    this.lead = 0
    this.received = 0
    this.sequence = 0
  }

  send(held, hit, now) {
    const command = { held, hit, seq: ++this.sequence, at: now }
    this.pending.push(command)
    if (this.pending.length > 64) this.pending.shift()
    return command.seq
  }

  confirm(keys, ack, now) {
    this.received = now
    this.held = keys & 11
    const queue = this.pending
    if (!queue.length) return
    let count = 0
    if (Number.isInteger(ack)) {
      while (count < queue.length && queue[count].seq <= ack) count++
    } else {
      // Older servers echo only the combined mask. A short tap may share
      // a tick with its release, and simultaneous presses are ORed together.
      let hits = 0
      for (let i = 0; i < queue.length; i++) {
        const cmd = queue[i]
        hits |= cmd.hit
        if ((cmd.held | hits) === keys) {
          count = i + 1
          if (queue[count]?.hit) break
        }
      }
    }
    if (count) {
      const last = queue[count - 1]
      this.held = last.held
      const sample = Math.min(maxTicks, Math.round((now - last.at) / tickMs))
      this.lead = this.lead ? this.lead * 0.8 + sample * 0.2 : sample
      queue.splice(0, count)
    }
    // A missing legacy echo must never leave a ghost input on screen.
    while (queue.length && now - queue[0].at > 1000) queue.shift()
  }

  forecast(now) {
    const queue = this.pending
    const age = at => Math.max(0, Math.floor((now - at) / tickMs))
    const ahead = Math.round(this.lead) + (this.received ? age(this.received) : 0)
    const length = Math.min(maxTicks, Math.max(ahead, queue.length ? age(queue[0].at) + 1 : 0))
    const keys = this.inputs.subarray(0, length)
    keys.fill(this.held)
    let last = -1, hits = 0
    for (const cmd of queue) {
      const index = Math.max(0, length - 1 - age(cmd.at))
      hits = (last === index ? hits : 0) | cmd.hit
      keys.fill(cmd.held, index)
      keys[index] |= hits
      last = index
    }
    return keys
  }
}
