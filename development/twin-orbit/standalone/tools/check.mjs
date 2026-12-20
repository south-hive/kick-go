import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const four = process.argv[2] === 'compare-four'
const suffix = four ? '-four' : ''
const field = ['version', 'seed', 'flags', 'tick', 'result', 'stride']
const list = (name, n) => Array.from({ length: n }, (_, i) => name + '[' + i + ']')
for (const who of ['A', 'B'])
  field.push(
    ...[
      ...list('rows', 16),
      ...list('colors', 16),
      'kind',
      'x',
      'y',
      'rotation',
      'next0',
      'next1',
      'rng',
      'cursor',
      'held',
      'repeat',
      'fall',
      'soft',
      'ground',
      'pendingLength',
      'toolColumn',
      'cut',
      ...list('pending', 4),
      ...list('bag', 6),
      'toolTicks',
      'owed',
      'lines',
      'scoreLo',
      'scoreHi',
      'bonus',
      'dead',
      'turns',
      'event',
      'lastMask',
      'overflow',
      'invalid',
      'interval',
      'aim',
      ...[
        'rows[16]',
        'rows[17]',
        'rows[18]',
        'rows[19]',
        'colors[16]',
        'colors[17]',
        'colors[18]',
        'colors[19]',
        'bag[6]',
      ],
    ].map((key) => who + '.' + key),
  )
export async function compare(page, version, publishReference) {
  const summary = {
    version,
    abi: fs.readFileSync('dist/abi.txt', 'utf8').trim(),
    v1: 0,
    v2: 0,
    v3: 0,
    matches: 0,
    ticks: 0,
    aborted: [],
    differences: 0,
  }
  const save = () =>
    fs.writeFileSync('reports/compare' + suffix + '.json', JSON.stringify(summary, null, 2) + '\n')
  const expected = JSON.parse(fs.readFileSync('target/expected.json'))
  const result = await page.evaluate(async (values) => {
    const api = await import('./engine/engine.js')
    let i = 0
    function check(actual) {
      if (actual !== values[i]) throw Error('WASM case ' + i + ' got ' + actual + ' expected ' + values[i])
      i++
    }
    for (let h = 0; h < 65536; h++) check(api.echo(h))
    for (let n = 0; n < 256; n++) for (let t of [false, true]) check(api.points(n, t))
    for (let y = -1; y <= 16; y++) for (let x = -1; x <= 9; x++) check(api.index(x, y))
    for (let n = 0; n <= 255; n++) check(api.burst_points(n))
    for (let h = 0; h < 65536; h++) check(api.echo10(h))
    for (let y = -1; y <= 20; y++) for (let x = -1; x <= 10; x++) check(api.index10(x, y))
    return i
  }, expected)
  assert.equal(result, expected.length)
  Object.assign(summary, { v1: 65536, v2: 512, v3: 198, burstPoints: 256, masks10: 65536, coordinates10: 264 })
  save()
  const lines = fs
    .readFileSync('reports/matches' + suffix + '.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
  assert.equal(lines.length, 100)
  for (let n = 1; n <= 100; n++) {
    const input = fs.readFileSync('target/tapes' + suffix + '/' + n + '.orb')
    const expected = execFileSync('target/release/orbit-game', ['replay'], { input, maxBuffer: 80_000_000 })
    const ticks = (input.length - 12) / 2
    const row = lines[n - 1].split(',')
    assert.equal(+row[0], n)
    assert.equal(+row[4], ticks)
    assert.equal(expected.length, ticks * field.length * 4)
    const outcome = expected.readUInt32LE(expected.length - (field.length - 4) * 4)
    assert.equal(outcome, +row[5])
    if (!outcome) {
      assert.equal(ticks, 108000)
      summary.aborted.push(n)
    }
    const seed = input.readUInt32LE(4),
      flags = input.readUInt32LE(8)
    assert.equal(input.readUInt32LE(0), 4)
    assert.equal(seed, n)
    publishReference(expected)
    {
      const diff = await page.evaluate(
        async (seed, flags, keys, words) => {
          const bin = (text) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0))
          const input = bin(keys),
            all = new Uint32Array(await (await fetch('./reference.bin')).arrayBuffer())
          if (all.length !== (words * input.length) / 2) throw Error('Incomplete reference')
          {
            const { Orbit } = await import('./engine/engine.js')
            window.testMatch?.free()
            window.testMatch = new Orbit(seed, flags, false)
          }
          for (let t = 0; t < input.length / 2; t++) {
            window.testMatch.step(input[t * 2], input[t * 2 + 1], false)
            const actual = window.testMatch.state()
            if (actual.length !== words) throw Error('Unknown state schema')
            let differences = []
            for (let j = 0; j < words; j++) {
              const v = all[t * words + j]
              if (actual[j] !== v) differences.push({ index: j, native: v, wasm: actual[j] })
            }
            if (differences.length) return { seed, tick: t + 1, differences }
          }
        },
        seed,
        flags,
        input.subarray(12).toString('base64'),
        field.length,
      )
      if (diff) {
        for (const item of diff.differences) item.field = field[item.index]
        diff.inputs = Array.from(input.subarray(12 + Math.max(0, diff.tick - 2) * 2, 12 + 2 * diff.tick))
        fs.writeFileSync('reports/mismatch' + suffix + '.json', JSON.stringify(diff, null, 2))
        summary.differences++
        save()
        throw Error('state mismatch: reports/mismatch' + suffix + '.json')
      }
    }
    summary.ticks += ticks
    summary.matches += Number(outcome !== 0)
    if (n % 10 === 0) {
      console.log(n, summary.ticks)
      save()
    }
  }
  console.log(summary)
  if (summary.aborted.length)
    throw Error(
      '108000 tick cutoff on seeds ' +
        summary.aborted.join(', ') +
        '. See reports/compare' +
        suffix +
        '.json',
    )
}
