// Record the actual CPU commands in WASM, then replay them in native Rust.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const engine = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('dist/engine/engine_bg.wasm'))).exports
const runs = []
for (const [index, target] of [20,40,100,3000,5000,10000].entries()) {
  const flags = 64 | 4 | 3 << 3 | (index+1) << 9 | 1 | 60 << 16
  const seed = 684
  const header = Buffer.alloc(12)
  ;[4,seed,flags].forEach((n,i) => header.writeUInt32LE(n,i*4))
  const states = [], inputs = []
  engine.start(seed, flags, 0)
  for (;;) {
    const keys = engine.step(16,0,1)
    inputs.push(keys & 255,keys >>> 8)
    const state = new Uint32Array(engine.memory.buffer,engine.state(),168)
    states.push(Buffer.from(new Uint8Array(state.buffer,state.byteOffset,state.byteLength)))
    if (state[4]) {
      const value = state[6+81+(index<3?60:61)]
      assert.equal(state[4],2)
      assert.ok(value >= target)
      assert.equal(state[6+81+63],0)
      const input = Buffer.concat([header,Buffer.from(inputs)])
      const tape = 'target/goal-'+target+'.orb'
      fs.writeFileSync(tape, input)
      const fd = fs.openSync(tape,'r')
      let output
      try {
        output = execFileSync('target/release/orbit-game',['replay'],{
          stdio:[fd,'pipe','inherit'],maxBuffer:128<<20,timeout:10000
        })
      } finally {
        fs.closeSync(fd)
      }
      assert.ok(output.equals(Buffer.concat(states)))
      runs.push({target, value, ticks:state[3], differences:0})
      break
    }
    assert.ok(state[3] < 108000)
  }
}
fs.writeFileSync('reports/goals.json',JSON.stringify(runs,null,2)+'\n')
console.log(runs)
