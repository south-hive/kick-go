// Use the same legal inputs on both seats, then release on different ticks.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const wasm = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('dist/engine/engine_bg.wasm'))).exports
const flags = 281 | (42 << 16)
const seed = 87
const header = Buffer.alloc(12)
;[4,seed,flags].forEach((n,i) => header.writeUInt32LE(n,i*4))
const commands=[1,1,1,1,16,2,16,1,1,16,2,2,2,2,16,2,2,2,2,16,1,16,4,2,2,16,1,16,2,2,2,16,4,1,1,1,1,16,4,2,16,4,2,2,2,2,2,16,1,1,16,1,1,1,16,4,16,4,1,1,16,2,2,2,2,16,1,16,4,2,2,16,4,1,1,1,16,2,16,4,4,2,2,2,2,16,4,2,2,2,2,2,16,4,1,1,16]
const result=[]
for (const lines of [4,7]) {
  const inputs=[], states=[]
  wasm.start(seed,flags,0)
  const advance = (a=0,b=0) => {
    inputs.push(a,b)
    wasm.step(a,b,0)
    const view = new Uint32Array(wasm.memory.buffer,wasm.state(),248)
    assert.equal(view[5],121)
    states.push(Buffer.from(new Uint8Array(view.buffer,view.byteOffset,view.byteLength)))
    return [view.slice(6,127),view.slice(127)]
  }
  let stop=false
  for (const k of commands){
    advance(k,stop?0:k)
    const [,b]=advance()
    if (b.slice(81,101).filter(Boolean).length>=lines) stop=true
  }
  const [,attacker]=advance(0,32)
  const incoming=attacker[117]
  assert.equal(incoming,lines-1)
  for(let i=0;i<30;i++) assert.equal(advance()[0][119],incoming)
  const [counter]=advance(32)
  assert.equal(counter[118],incoming)
  assert.equal(counter[117],6-incoming)
  assert.equal(counter[119],0)
  for(let i=0;i<42;i++) advance()
  const [a,b]=advance()
  assert.equal(a[45],0)
  assert.equal(b[45],6-incoming)
  const tape=Buffer.concat([header,Buffer.from(inputs)])
  const filename = 'fixtures/burst-'+lines+'.orb'
  fs.writeFileSync(filename,tape)
  const fd = fs.openSync(filename,'r')
  const bytes=execFileSync('target/release/orbit-game',['replay'],{stdio:[fd,'pipe','inherit'],timeout:5000})
  fs.closeSync(fd)
  assert.ok(bytes.equals(Buffer.concat(states)))
  result.push({seed,ticks:states.length,incoming,blocked:counter[118],returned:counter[117],differences:0})
}
fs.writeFileSync('reports/burst.json',JSON.stringify(result,null,2)+'\n')
console.log(result)
