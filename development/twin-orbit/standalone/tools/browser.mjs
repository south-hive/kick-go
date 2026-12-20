import puppeteer from 'puppeteer'
import { createServer } from 'node:http'
import fs from 'node:fs'
import { extname, resolve } from 'node:path'
import assert from 'node:assert/strict'

let broken = false,
  reference
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (reference && path === '/twin-orbit/reference.bin') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(reference)
    return
  }
  if (broken && path.endsWith('.wasm')) {
    res.writeHead(503).end()
    return
  }
  const f = resolve('dist', path.replace(/^\/twin-orbit\//, '') || 'index.html')
  if (!f.startsWith(resolve('dist') + '/') || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
    res.writeHead(404).end()
    return
  }
  res.setHeader(
    'Content-Type',
    {
      '.json': 'application/json',
      '.js': 'text/javascript',
      '.wasm': 'application/wasm',
      '.html': 'text/html',
      '.css': 'text/css',
      '.woff2': 'font/woff2',
      '.m4a': 'audio/mp4',
      '.mp3': 'audio/mpeg',
      '.svg': 'image/svg+xml',
    }[extname(f)] || 'text/plain',
  )
  fs.createReadStream(f).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = 'http://127.0.0.1:' + server.address().port + '/twin-orbit/'
const b = await puppeteer.launch({ pipe: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
try {
  const page = await b.newPage()
  const errors = []
  const requests = new Set()
  page.on('request', (r) => requests.add(new URL(r.url()).pathname.split('/').pop()))
  page.on('pageerror', (e) => errors.push(String(e)))
  const click = async (s) => {
    await page.waitForSelector(s, { visible: true, timeout: 7000 })
    await page.click(s)
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  await page.setViewport({ width: 1280, height: 800 })
  await page.goto(url)
  await page.waitForSelector('#start:enabled', { timeout: 6000 })
  await page.evaluate(() => document.fonts.ready)
  if (['online', 'render'].includes(process.argv[2])) {
    await (await import('./online-test.mjs')).checkOnline(b, process.argv[2] === 'render')
  } else if (['compare', 'compare-four'].includes(process.argv[2])) {
    await (
      await import('./check.mjs')
    ).compare(page, await b.version(), (bytes) => {
      reference = bytes
    })
  } else {
    const shot = async (name) => {
      await wait(200)
      await page.screenshot({ path: 'reports/' + name + '.png' })
    }
    const tests = []
    const passed = (name) => {
      console.log('OK', name)
      tests.push(name)
    }
    const text = (s) => page.$eval(s, (n) => n.textContent)
    const key = (k) => page.keyboard.press(k)
    const ready = () => page.waitForSelector('#start:enabled', { timeout: 6000 })
    const menu = async () => {
      await click('#pause')
      await click('#back')
    }
    const checkSize = async () => {
      console.log(
        await page.evaluate(() => [
          innerWidth,
          innerHeight,
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ]),
      )
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            document.documentElement.scrollHeight <= innerHeight + 1,
        ),
        'viewport overflow',
      )
    }
    fs.rmSync('reports/browser.json', { force: true })
    await page.waitForFunction(() => document.getElementById('pilot').naturalWidth > 0)
    await shot('menu')
    await page.reload()
    await ready()
    await page.evaluate(() => {
      window.musicLog = []
      for (const method of ['start', 'stop']) {
        const original = AudioBufferSourceNode.prototype[method]
        AudioBufferSourceNode.prototype[method] = function (...args) {
          if (this.loop) {
            window.musicLog.push([
              method,
              args[1],
              this.buffer.duration,
              this.buffer.numberOfChannels,
              this.buffer
                .getChannelData(0)
                .subarray(0, this.buffer.sampleRate / 10)
                .some((x) => x > 0.02),
              Math.abs(this.buffer.getChannelData(0)[0]),
              Math.abs(this.buffer.getChannelData(0).at(-1)),
            ])
          }
          return original.apply(this, args)
        }
      }
    })
    const log = () => page.evaluate(() => window.musicLog)
    await page.$eval('#seed', el => { el.value = '81' })
    await click('#start')
    await page.waitForFunction(() => window.musicLog.length > 0, { timeout: 5000 })
    assert.deepEqual(await log(), [['start', 0, 91.2, 2, true, 0, 0]])
    for (const file of ['piano-worker.js', 'happy-score.js', 'piano.js']) assert(requests.has(file), file)
    assert(!requests.has('happysong.m4a') && !requests.has('forecast.mp3'))
    const pixels = () => page.$eval('#p0 canvas', (el) => el.toDataURL())
    const originalSeed = await text('#seedName')
    const initial = await pixels()
    assert.deepEqual(await page.$$eval('.keyRow span', items => items.map(item => item.textContent)),
      ['← → 이동', '↑ 회전', '↓ 빠른 낙하', 'Space 즉시 낙하'])
    await key('ArrowLeft')
    await wait(70)
    assert.notEqual(initial, await pixels())
    passed('하위 경로 새로고침과 첫 이동')
    await key('Escape')
    const frozen = await pixels()
    await wait(200)
    assert.equal(frozen, await pixels())
    assert.equal((await log()).at(-1)[0], 'stop')
    await click('#resume')
    const continued = (await log()).at(-1)
    assert.equal(continued[0], 'start')
    assert(continued[1] > 0)
    await key('Space')
    await wait(80)
    assert.notEqual(frozen, await pixels())
    await click('#pause')
    await click('#restart')
    await wait(50)
    assert.notEqual(originalSeed, await text('#seedName'))
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await click('#back')
    passed('일시정지·복귀·재시작·포커스 이탈')
    assert.equal((await log()).at(-1)[0], 'stop')
    await click('#settings')
    assert.match(await text('.song'), /Happy Song · 피아노/)
    await click('#music')
    assert.match(await text('#music'), /꺼짐/)
    await key('Escape')
    const muted = (await log()).length
    await click('#start')
    assert.equal((await log()).length, muted)
    await menu()
    await click('#settings')
    await click('#music')
    await key('Escape')
    await click('#start')
    assert.equal((await log()).at(-1)[0], 'start')
    passed(
      'Happy Song 악보 합성·녹음 파일 요청 없음·91.2초 스테레오 반복·첫 음과 양 끝 확인·일시정지 후 이어 듣기·음악 끄기와 켜기',
    )
    // Observe actual commands, without waiting for the CPU to finish playing.
    await page.evaluate(async () => {
      const { Orbit } = await import('./engine/engine.js')
      const step = Orbit.prototype.step
      window.commands = []
      Orbit.prototype.step = function (...args) {
        const input = step.apply(this, args)
        if (input & 255) window.commands.push(input & 255)
        return input
      }
    })
    for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']) {
      await key(code)
      await wait(55)
    }
    assert.deepEqual(await page.evaluate(() => window.commands.slice(0, 5)), [1, 2, 4, 8, 16])
    const dropUntilOut = async (player, code) => {
      for (let i = 0; i < 24 && !(await page.$(player + '.out')); i++) {
        await key(code)
        await wait(50)
      }
      assert(await page.$(player + '.out'))
    }
    await dropUntilOut('#p0', 'Space')
    assert.match(await text('#hint'), /CPU 3 경기 계속/)
    assert.equal(await page.$('#dialog[open]'), null)
    await menu()
    passed('컴퓨터 대전 방향키 4개와 Space의 논리 입력 및 1P 탈락 후 경기 유지')
    await click('#settings')
    await click('#switchProfile')
    await click('[data-bind="0"]')
    await key('q')
    await page.reload()
    await ready()
    await click('#settings')
    assert.equal(await text('[data-bind="0"]'), '←')
    await click('[data-bind="0"]')
    await key('j')
    await page.reload()
    await ready()
    await click('#settings')
    assert.equal(await text('[data-bind="0"]'), 'J')
    await key('Escape')
    await click('#settings')
    await click('#switchProfile')
    assert.equal(await text('[data-bind="0"]'), '1P Q')
    await click('#content > .actions:last-child button:first-child')
    assert.equal(await text('[data-bind="0"]'), '1P A')
    assert.equal(await text('[data-bind="5"]'), '2P ←')
    await key('Escape')
    await click('#settings')
    await click('#switchProfile')
    await click('#content > .actions:last-child button:first-child')
    assert.equal(await text('[data-bind="0"]'), '←')
    await key('Escape')
    passed('모드별 키 저장·새로고침·기본 키 복원')
    for (let n = 1; n <= 5; n++) {
      await click('#openRules')
      await click('#levels button:nth-child(' + n + ')')
      await click('#applyRules')
      await click('#start')
      assert.equal(await text('#p1 .stat span'), 'CPU ' + n)
      await wait(140)
      await menu()
    }
    passed('컴퓨터 1~5단계')
    await click('#openRules')
    await click('#mode button:nth-child(2)')
    assert.equal(await text('#tools'), '꺼짐')
    await click('#advanced summary')
    await click('#tools')
    assert.equal(await text('#tools'), '켜짐')
    await click('#applyRules')
    await click('#local')
    assert.equal(await text('#modeName'), '나란히')
    await page.keyboard.down('Space')
    await page.keyboard.down('Enter')
    await wait(70)
    await page.keyboard.up('Space')
    await page.keyboard.up('Enter')
    const filled = await page.$$eval('.board canvas', (items) =>
      items.map((el) => {
        const data = el.getContext('2d').getImageData(0, el.height-16, el.width, 1).data
        return Array.from({ length: 10 }, (_, i) => data[(i * 32 + 16) * 4]).some((x) => x > 45)
      }),
    )
    assert.deepEqual(filled, [true, true])
    for (let i = 0; i < 25 && !(await page.$('#replay')); i++) {
      await key('Space')
      await key('Enter')
      await wait(45)
    }
    await page.waitForSelector('#replay', { timeout: 4000 })
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('orbit.tape')).flags & 2), 2)
    const outcome = await text('table')
    await shot('result')
    await click('#replay')
    await page.waitForSelector('#rematch', { timeout: 5000 })
    assert.equal(await text('table'), outcome)
    await click('#rematch')
    await menu()
    passed('2인 나란히 동시 입력·종료·결과 재생·재대전')
    await click('#openRules')
    await click('#mode button:first-child')
    await click('#applyRules')
    await click('#local')
    await dropUntilOut('#p1', 'Enter')
    assert.equal(await page.$('#dialog[open]'), null)
    assert.match(await text('#hint'), /1P 경기 계속.*300점/)
    const other = () => page.$eval('#p1 canvas', (el) => el.toDataURL())
    const out = await other(),
      beforeDrop = await pixels()
    await key('Enter')
    await key('Space')
    await wait(90)
    assert.equal(out, await other())
    assert.notEqual(beforeDrop, await pixels())
    await shot('survivor')
    await dropUntilOut('#p0', 'Space')
    const battleResult = await text('#content')
    assert.match(battleResult, /1P 생존 보너스 300점/)
    assert.match(battleResult, /1P 승리/)
    await click('#replay')
    await page.waitForSelector('#rematch', { timeout: 6000 })
    assert.equal(await text('#content'), battleResult)
    await click('#back')
    passed('2인 공방전 탈락 판 동결·추가 플레이·생존 보너스·최종 판정 재생')
    for (const block of [true, false]) {
      await click('#watch')
      await click('#demo')
      await page.waitForSelector('#defend', { visible: true })
      assert.equal(await text('#p0 .stat b'), '400')
      assert.equal(await text('#p1 .incoming b'), '1')
      if (block) await shot('attack')
      await click(block ? '#defend' : '#accept')
      await page.waitForSelector('#replay', { visible: true })
      assert.equal(await text('#p1 .stat b'), block ? '100' : '0')
      assert.equal(await text('#p1 .incoming b'), '0')
      const final = await text('table')
      await click('#replay')
      await page.waitForSelector('#rematch', { timeout: 6000 })
      assert.equal(await text('table'), final)
      await click('#back')
    }
    passed('공격 시연 방어와 수신 양쪽의 기록 및 재생')
    await page.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true })
    await ready()
    await shot('mobile-menu')
    await checkSize()
    await click('#openRules')
    await click('[data-set="tetromino-v1"]')
    await shot('seven-menu')
    await click('#applyRules')
    await click('#start')
    await key('Space')
    await shot('seven-board')
    await checkSize()
    const fieldSize = () => page.$eval('#p0 .board canvas', (el) => [el.width, el.height])
    assert.deepEqual(await fieldSize(), [320, 640])
    await menu()
    await click('#openRules')
    await click('[data-set="orbit-v4"]')
    await click('#applyRules')
    await click('#start')
    assert.deepEqual(await fieldSize(), [320, 640])
    passed('두 조각 규칙 모두 10×20 고정 확인')
    await shot('mobile')
    await checkSize()
    assert(
      await page.$$eval('#touch button:not([hidden])', (buttons) =>
        buttons.every((b) => b.offsetWidth >= 44 && b.offsetHeight >= 44),
      ),
    )
    const client = await page.createCDPSession()
    const taps = await page.$$eval('#touch button:not([hidden])', (buttons) =>
      buttons.map((b, id) => {
        const { x, y, width, height } = b.getBoundingClientRect()
        return { x: x + width / 2, y: y + height / 2, id }
      }),
    )
    const old = await pixels()
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [taps[0], taps[3]] })
    await wait(120)
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    assert.notEqual(old, await pixels())
    await click('#pause')
    await click('#resume')
    await click('#pause')
    await click('#restart')
    await page.setViewport({ width: 640, height: 360, isMobile: true, hasTouch: true, isLandscape: true })
    await shot('landscape')
    await checkSize()
    await menu()
    await page.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true })
    await click('#openRules')
    await click('#mode button:nth-child(2)')
    await click('#applyRules')
    await click('#start')
    await click('#touch button:last-child')
    await menu()
    await click('#watch')
    await click('#demo')
    await click('#defend')
    await click('#replay')
    await click('#back')
    passed('모바일 에뮬레이션 360×640·두 손가락·회전·두 방식·정지·재시작·재생')
    // Exercise the real match clock with a recording that lasts beyond stage 1.
    const sample = fs.readFileSync('fixtures/81.orb')
    const inputs = []
    for (let i = 12; i < sample.length; i += 2) inputs.push(sample.readUInt16LE(i))
    await page.evaluate((record) => localStorage.setItem('orbit.tape', JSON.stringify(record)), {
      version: sample.readUInt32LE(0),
      seed: sample.readUInt32LE(4),
      flags: sample.readUInt32LE(8),
      demo: false,
      inputs,
    })
    await page.reload()
    await ready()
    await click('#watch')
    await click('#recent')
    assert.match(await text('#stageName'), /노을/)
    await page.evaluate(() => {
      const raf = window.requestAnimationFrame.bind(window)
      let offset = 0
      window.requestAnimationFrame = (fn) =>
        raf((t) => {
          if (document.querySelector('#stageName').textContent.includes('노을')) offset += 250
          fn(t + offset)
        })
    })
    await page.waitForFunction(() => document.querySelector('#stageName').textContent.includes('붉은 달'))
    assert.match(await text('#clock'), /01:3[12]/)
    await shot('ember')
    await click('#stageName')
    assert.match(await text('#stageName'), /해안 드라이브/)
    await wait(720)
    await shot('coast')
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('orbit.tape')).inputs.length),
      inputs.length,
    )
    passed('시드 81 재생 중 91.2초 자동 전환과 경기 중 수동 스테이지 변경')
    broken = true
    await page.reload()
    await page.waitForSelector('#retry', { timeout: 5000 })
    broken = false
    await click('#retry')
    await ready()
    passed('WASM HTTP 오류와 재시도')
    assert.deepEqual(errors, [])
    fs.writeFileSync(
      'reports/browser.json',
      JSON.stringify({ version: await b.version(), platform: process.platform, tests }, null, 2) + '\n',
    )
  }
} finally {
  await b.close()
  server.close()
}
