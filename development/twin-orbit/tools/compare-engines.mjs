import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

// Run after generating both sets of tapes. Supply the candidate server and client engines.
const paths = process.argv.slice(2)
assert.equal(paths.length, 2, 'node tools/compare-engines.mjs SERVER.wasm CLIENT.wasm')
const binaries = paths.map(p => fs.readFileSync(p))
const engines = binaries.map(b => new WebAssembly.Instance(new WebAssembly.Module(b)).exports)
const summary = { sha256: binaries.map(b => createHash('sha256').update(b).digest('hex')), recordings: 0, ticks: 0 }
for (const dir of ['target/tapes', 'target/tapes-four']) {
  for (let n = 1; n <= 100; n++) {
    const file = dir + '/' + n + '.orb'
    const tape = fs.readFileSync(file)
    assert.equal(tape.readUInt32LE(0), 4)
    assert.equal(tape.readUInt32LE(4), n)
    const states = engines.map(api => {
      api.start(n, tape.readUInt32LE(8), 0)
      const view = Buffer.from(api.memory.buffer, api.state(), 168 * 4)
      assert.equal(view.readUInt32LE(20), 81)
      return view
    })
    for (let i = 12; i < tape.length; i += 2) {
      for (const api of engines) {
        api.step(tape[i], tape[i + 1], 0)
        api.state()
      }
      if (!states[0].equals(states[1])) throw Error(file + ' mismatch at tick ' + ((i - 12) / 2 + 1))
      summary.ticks++
    }
    summary.recordings++
  }
}
console.log(JSON.stringify({...summary, differences: 0}, null, 2))
