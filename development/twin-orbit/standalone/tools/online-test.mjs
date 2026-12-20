import assert from 'node:assert/strict'
import fs from 'node:fs'

export async function checkOnline(browser, packaged = false) {
  const { createGameServer } = await import(packaged ? '../target/render/tools/server.mjs' : './server.mjs')
  const server = createGameServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + '/twin-orbit/'
  const pages = [],
    errors = []
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  async function open(path, mobile = false) {
    const page = await (await browser.createBrowserContext()).newPage()
    pages.push(page)
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => {
      console.log(String(e))
      errors.push(String(e))
    })
    await page.setViewport(
      mobile ? { width: 360, height: 640, isMobile: true, hasTouch: true } : { width: 1200, height: 760 },
    )
    const client = await page.createCDPSession()
    await client.send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await page.goto(path)
    await page.waitForSelector('#start:enabled')
    return page
  }
  const both = (selector) =>
    Promise.all(pages.slice(0, 2).map((p) => p.waitForSelector(selector, { visible: true })))
  const click = async (p, s) => {
    await p.waitForSelector(s, { visible: true })
    await p.click(s)
  }
  const text = (p, s) => p.$eval(s, (x) => x.textContent)
  const tape = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('orbit.tape')))
  const canvas = (p, id) => p.$eval(id + ' .board canvas', (x) => x.toDataURL())
  const report = packaged ? 'reports/render.json' : 'reports/online.json'
  fs.rmSync(report, { force: true })
  try {
    const health = await fetch(new URL('/health', url))
    assert.equal(health.status, 200)
    assert.deepEqual(await health.json(), { ok: true })
    if (packaged) {
      assert.equal((await fetch(url + 'happysong.m4a')).status, 404)
      assert.equal((await fetch(url + 'audio/tracks/coast.mp3')).status, 200)
      const player = await browser.newPage()
      await player.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true })
      await player.goto(url + 'listen.html')
      await player.waitForSelector('#play:enabled', { timeout: 6000 })
      await player.click('#play')
      await player.waitForFunction(() => Number(document.querySelector('#position').value) > 0.15)
      assert(await player.evaluate(() => document.documentElement.scrollWidth <= 360))
      await player.screenshot({ path: 'reports/listen.png' })
      await player.click('#play')
      assert.equal(await text(player, '#play'), '재생')
      await player.close()
      console.log('OK synthesized preview, no reference recording')
    }
    const host = await open(url)
    if (!packaged) {
      await click(host, '#openRules')
      await click(host, '[data-set="orbit-v4"]')
      await click(host, '#applyRules')
    }
    await click(host, '#online')
    await click(host, '#createRoom')
    await host.waitForSelector('#roomCode')
    const code = await text(host, '#roomCode')
    assert.match(code, /^[0-9A-F]{6}$/)
    await host.screenshot({ path: 'reports/room.png' })
    await click(host, '#copy')
    const invite = await host.$eval('#invite', (x) => x.value)
    assert.equal(invite, url + '#' + code)
    const guest = await open(invite, true)
    assert.equal(await guest.$eval('#joinCode', (x) => x.value), code)
    await click(guest, '#joinRoom')
    await both('#ready')
    const third = await open(url)
    await click(third, '#online')
    await third.type('#joinCode', code.toLowerCase())
    await click(third, '#joinRoom')
    await third.waitForSelector('#networkError')
    assert.match(await text(third, '#networkError'), /두 명/)
    await third.close()
    console.log('OK invite and full room')
    await click(host, '#ready')
    await click(guest, '#ready')
    await both('#game')
    assert.equal(await text(host, '#p0 .stat span'), '1P (나)')
    assert.equal(await text(guest, '#p0 .stat span'), '2P (나)')
    await host.keyboard.press('ArrowLeft')
    await guest.tap('#touch button:last-child')
    await wait(160)
    await host.keyboard.press('Escape')
    await both('#resume')
    assert.equal(await canvas(host, '#p0'), await canvas(guest, '#p1'))
    assert.equal(await canvas(host, '#p1'), await canvas(guest, '#p0'))
    await click(guest, '#resume')
    await click(host, '#resume')
    await both('body:not(:has(dialog[open])) #game')
    await guest.screenshot({ path: 'reports/online-mobile.png' })
    console.log('OK synced pause, mirrored boards and touch')
    for (const p of [guest, host]) {
      for (let i = 0; i < 20 && !(await p.$('#p0.out')); i++) {
        await p.keyboard.press('Space')
        await wait(55)
      }
      assert(await p.$('#p0.out'))
      if (p === guest) assert.equal(await host.$('#dialog[open]'), null)
    }
    await both('#rematch')
    const a = await tape(host),
      b = await tape(guest)
    assert.deepEqual(a, b)
    assert.equal(a.flags & 2, 0)
    assert.equal(a.ruleset, packaged ? 'tetromino-v1' : 'orbit-v4')
    assert(a.inputs.some((k) => k & 1))
    assert(a.inputs.some((k) => k & 4096))
    assert.match(await text(host, '#content'), /1P \(나\) 승리/)
    assert.match(await text(guest, '#content'), /1P 승리/)
    console.log('OK identical replay and result', a.inputs.length)
    await click(guest, '#rematch')
    await click(host, '#rematch')
    await both('body:not(:has(dialog[open])) #p0:not(.out)')
    assert.notEqual(await text(host, '#seedName'), '시드 ' + a.seed)
    assert.equal(await text(host, '#seedName'), await text(guest, '#seedName'))
    await guest.close()
    await host.waitForSelector('#networkError')
    await click(host, '#back')
    await click(host, '#watch')
    await click(host, '#recent')
    await host.waitForSelector('#rematch')
    assert.match(await text(host, '#content'), /1P 승리/)
    console.log('OK rematch, disconnect and replay')
    await click(host, '#back')
    await click(host, '#openRules')
    await click(host, '#advanced summary')
    await click(host, '#tools')
    await click(host, '#applyRules')
    await click(host, '#online')
    await click(host, '#roomMode [data-mode="parallel"]')
    await click(host, '#createRoom')
    await host.waitForSelector('#roomCode')
    assert.match(await text(host, '#content'), /도구 켜짐/)
    const nextCode = await text(host, '#roomCode')
    const player = await open(url)
    await click(player, '#online')
    await player.type('#joinCode', nextCode)
    await click(player, '#joinRoom')
    await click(player, '#ready')
    await click(host, '#ready')
    await player.waitForSelector('#game', { visible: true })
    assert.equal(await text(player, '#modeName'), '나란히')
    await click(host, '#settings')
    await host.waitForSelector('#music', { visible: true })
    await player.waitForSelector('#resume', { visible: true })
    await host.keyboard.press('Escape')
    await click(host, '#resume')
    await click(player, '#resume')
    await player.waitForSelector('body:not(:has(dialog[open])) #game')
    await player.evaluate(() => window.dispatchEvent(new Event('blur')))
    await host.waitForSelector('#resume', { visible: true })
    await click(host, '#back')
    await player.waitForSelector('#networkError')
    assert.deepEqual(errors, [])
    console.log('OK code join, parallel mode, settings and lost focus')
    fs.writeFileSync(
      report,
      JSON.stringify(
        {
          browser: await browser.version(),
          ticks: a.inputs.length,
          identical: true,
          tests: [
            '초대 링크',
            '정원 제한',
            '터치·키보드',
            '판 교차 확인',
            '공동 정지 및 재개',
            '탈락 후 진행',
            '결과·기록 일치',
            '재대전',
            '연결 종료',
            '리플레이',
            '코드 입장',
            '나란히',
            '설정·포커스 이탈',
          ],
        },
        null,
        2,
      ) + '\n',
    )
  } finally {
    for (const p of pages) if (!p.isClosed()) await p.close()
    server.close()
  }
}
