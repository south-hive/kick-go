const { test, expect } = require('@playwright/test');

test('arcade launches Twin Orbit and opens the online room from the lounge', async ({ page }) => {
  await page.goto('/');
  await page.locator('#choose-orbit').click();
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#start').click();
  await expect(page.locator('#game')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#back').click();
  await page.locator('a.mark').click();
  await page.locator('#choose-online').click();
  await page.locator('a[href^="twin-orbit/"]').click();
  await expect(page.locator('#createRoom')).toBeVisible();
});

test('online invite, shared pause and matching Twin Orbit replays', async ({ browser }) => {
  const host = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  const guest = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const players = [host, guest];
  const both = fn => Promise.all(players.map(fn));
  try {
    await both(async page => {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    });
    await host.goto('/twin-orbit/');
    await host.locator('#online').click();
    await host.locator('#start').click();
    await host.locator('#createRoom').click();
    const code = await host.locator('#roomCode').innerText();
    expect(code).toMatch(/^[A-F0-9]{6}$/);
    await host.locator('#copy').click();
    const url = await host.locator('#invite').inputValue();
    expect(url).toBe(host.url() + '#' + code);
    await guest.goto(url);
    await expect(guest.locator('#joinCode')).toHaveValue(code);
    await guest.locator('#joinRoom').click();
    await both(page => page.locator('#ready').click());
    await both(page => expect(page.locator('#game')).toBeVisible());
    await host.keyboard.press('ArrowLeft');
    await guest.locator('#touch button:last-child').tap();
    await host.keyboard.press('Escape');
    await both(page => expect(page.locator('#resume')).toBeVisible());
    await both(page => page.locator('#resume').click());
    await both(page => expect(page.locator('dialog')).toBeHidden());
    for (const page of [guest, host]) {
      await expect.poll(async () => {
        if (await page.locator('#p0.out').count()) return true;
        await page.keyboard.press('Space');
        return false;
      }, { intervals: [100], timeout: 9000 }).toBe(true);
      if (page === guest) await expect(host.locator('dialog')).toBeHidden();
    }
    await both(page => expect(page.locator('#rematch')).toBeVisible());
    const [a, b] = await both(page => page.evaluate(() => JSON.parse(localStorage.getItem('orbit.tape'))));
    expect(a.inputs.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
    await both(page => page.locator('#rematch').click());
    await both(page => expect(page.locator('dialog')).toBeHidden());
  } finally {
    await both(page => page.close());
  }
});

test('piano preview works without a module worker or recording', async ({ page }) => {
  await page.addInitScript(() => { window.Worker = undefined; });
  await page.goto('/twin-orbit/listen.html');
  await page.locator('#play').click();
  await expect.poll(() => page.locator('#position').evaluate(e => e.valueAsNumber)).toBeGreaterThan(0);
});
