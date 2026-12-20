// Use the repository's Playwright Chromium. No game server or external requests.
import { test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { compare } from './check.mjs'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
for (const set of ['orbit', 'tetromino']) test(set, async ({ browser, page }) => {
  let reference
  await page.route('**/*', route => {
    switch (new URL(route.request().url()).pathname) {
      case '/': return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
      case '/engine/engine.js': return route.fulfill({ path: 'dist/engine/engine.js', contentType: 'text/javascript' })
      case '/engine/engine_bg.wasm': return route.fulfill({ path: 'dist/engine/engine_bg.wasm', contentType: 'application/wasm' })
      case '/reference.bin': return route.fulfill({ contentType: 'application/octet-stream', body: reference })
      default: return route.abort()
    }
  })
  await page.goto('http://twin-orbit.test/')
  await page.evaluate(async () => (await import('./engine/engine.js')).default())
  await compare(page, browser.version(), bytes => { reference = bytes }, set === 'tetromino')
})
