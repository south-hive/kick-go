// Rust includes checkout-specific symbol hashes in the optional name section.
// Compare all other bytes, including exports, code, data and target features.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

function normalized(path) {
  const bytes = readFileSync(path)
  console.log(createHash('sha256').update(bytes).digest('hex'), path)
  const sections = WebAssembly.Module.customSections(new WebAssembly.Module(bytes), 'name')
  assert.equal(sections.length, 1)
  const names = Buffer.from(sections[0])
  const start = bytes.indexOf(names)
  assert.ok(start >= 0 && start === bytes.lastIndexOf(names))
  return bytes.fill(0, start, start + names.length)
}
const built = normalized('dist/engine/engine_bg.wasm')
const published = normalized('../../web/twin-orbit/engine/engine_bg.wasm')
assert.ok(built.equals(published), 'WASM differs outside the name section')
console.log('All WASM bytes outside the name section match')
