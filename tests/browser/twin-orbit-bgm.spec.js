const { test, expect } = require('@playwright/test')
const opening = require('../../web/twin-orbit/audio/opening-track.json')
const fixture = require('node:path').resolve(__dirname, '../../web/twin-orbit/audio/tracks/night.mp3')

test('첫 곡 데이터를 교체해도 유튜브 없이 배경음악만 재생한다', async ({page}) => {
  const videos = []
  page.on('request', req => { if (/youtube|googlevideo|ytimg/.test(req.url())) videos.push(req.url()) })
  const replacement = { ...opening, id:'test', title:'새 곡', artist:'쌍궤도',
    performance:null, source:'https://music.example/alternate.mp3' }
  await page.route('**/audio/opening-track.json', r => r.fulfill({json:replacement}))
  await page.route(replacement.source, r => r.fulfill({path:fixture,contentType:'audio/mpeg'}))
  await page.goto('/twin-orbit/?concert=lovesick')
  await expect(page.locator('#openingCredit')).toContainText('쌍궤도 · 새 곡')
  await page.click('#start')
  const a = page.locator('#roseAudio')
  await expect.poll(() => a.evaluate(el => el.currentTime)).toBeGreaterThan(.01)
  await expect(a).toHaveAttribute('src',replacement.source)
  await expect(page.locator('#stageName')).toContainText('새 곡')
  await expect(page.locator('#roseScreen')).toBeHidden()
  await expect(page.locator('iframe,.roseRelay')).toHaveCount(0)
  await page.click('#pause')
  expect(await a.evaluate(el=>el.paused)).toBe(true)
  await page.click('#resume')
  await expect.poll(()=>a.evaluate(el=>el.paused)).toBe(false)
  await page.click('#stageName')
  await expect(a).toHaveCount(0)
  expect(videos).toEqual([])
})

test('첫 곡을 내리면 대전은 내장 곡으로 계속된다',async ({page})=>{
  await page.route('**/audio/opening-track.json', r=>r.fulfill({json:{...opening,source:'https://music.example/missing.mp3'}}))
  await page.route('https://music.example/missing.mp3',r=>r.fulfill({status:404,body:''}))
  await page.goto('/twin-orbit/?concert=lovesick')
  await page.click('#start')
  await expect(page.locator('#game')).toBeVisible()
  await expect(page.locator('#stageName')).not.toContainText(opening.title)
  await expect(page.locator('#roseAudio,iframe')).toHaveCount(0)
  await expect(page.locator('#clock')).not.toHaveText('00:00')
})
