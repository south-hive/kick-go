// Clock samples are relative to performance.now(), never to the users' wall clocks.
export class Clock {
  samples = []
  measure(sent, server, received) {
    this.samples.push({ rtt: received - sent, offset: server - (sent + received) / 2 })
    if (this.samples.length > 6) this.samples.shift()
    // Prefer the least congested round trip.
    return this.best
  }
  get best() {
    return this.samples.reduce((a, b) => a.rtt < b.rtt ? a : b)
  }
}

export class Timeline {
  constructor({ run, startAt, base, flight }, clock, send, rules) {
    this.run = run
    this.startAt = startAt
    this.clock = clock
    this.offset = clock.best.offset
    this.send = send
    this.confirmed = this.local = this.sent = this.base = base
    this.history = []
    this.held = this.hit = 0
    // If C is confirmed, the earliest unknown attack can arrive on
    // C + 1 + flight. Never simulate up to that point, even during a stall.
    this.limit = flight - (rules?.network.guardTicks ?? 12)
    this.rate = rules?.tickRate ?? 60
    this.waiting = this.frozen = false
    this.blockedAt = null
    this.notice = ''
    this.last = 0
  }

  capture(held, hit, now) {
    this.advance(now)
    if (this.frozen) return
    // Releases still matter during a stall. Never queue delayed hard drops.
    this.held = held
    if (!this.waiting && !this.notice) this.hit |= hit
  }

  advance(now, flush = false) {
    if (this.frozen) return
    const elapsed = Math.max(0, now + this.offset - this.startAt)
    // Seal a final press when pausing between two tick boundaries.
    const due = Math.max(this.local + (flush && this.hit ? 1 : 0),
      this.base + Math.floor(elapsed * this.rate / 1000))
    // confirmed <= server tick, so this is always at least as strict as
    // the server's input window. A slow acknowledgement just fills the window.
    const ceiling = this.confirmed + this.limit
    const end = Math.min(due, ceiling)
    this.waiting = due > ceiling
    this.blockedAt = this.waiting ? (this.blockedAt ?? now) : null
    while (this.local < end) {
      this.history.push(this.held | this.hit)
      this.local++
      this.hit = 0
    }
    // Always send the last one or two inputs at the limit. The server may
    // need that tail before it can advance and reopen the window.
    const batch = !flush && end < ceiling
    // Each contiguous batch implicitly stamps keys[i] with first + i.
    while (this.local > this.sent) {
      const first = this.sent + 1
      const offset = this.sent - this.confirmed
      const keys = this.history.slice(offset, offset + 32)
      if (batch && keys.length < 3 && keys.every(k => k === this.last)) break
      this.last = keys[keys.length - 1]
      this.sent += keys.length
      this.send({ type: 'frames', run: this.run, first, keys })
    }
  }

  status(now) {
    if (this.frozen) return ''
    if (this.notice) return this.notice
    return this.blockedAt !== null && now - this.blockedAt >= 200 ? '네트워크 응답 대기 중…' : ''
  }

  rebase(startAt) {
    // The server excluded a long idle interval, without changing sealed inputs.
    this.startAt = startAt
    this.notice = ''
    this.blockedAt = null
    this.waiting = false
  }

  confirm(tick, mask) {
    if (tick !== this.confirmed + 1) return false
    if (this.history.length) {
      if (this.history.shift() !== mask) return false
    } else if (!this.frozen || mask !== 0) return false
    this.confirmed = tick
    // Slew by at most 1 ms per confirmed tick. Never rewrite a sealed input.
    this.offset += Math.max(-1, Math.min(1, this.clock.best.offset - this.offset))
    return true
  }

  freeze(now) {
    if (this.frozen) return
    this.advance(now, true)
    this.frozen = true
    this.send({ type: 'frozen', run: this.run })
  }
}
