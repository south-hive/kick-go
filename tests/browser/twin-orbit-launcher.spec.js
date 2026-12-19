const { test, expect } = require('@playwright/test');

test('quick start shows the active keyboard mapping and responds to key presses', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  await expect(page.locator('#online')).toBeVisible();
  await expect(page.locator('#ruleSummary')).toHaveText('테트로미노 · 공방전 · 최종 점수');
  await expect(page.locator('#pieceSet')).toBeHidden();
  await page.click('#settings');
  await page.click('[data-bind="0"]');
  await page.keyboard.press('j');
  await page.getByRole('button', { name: '완료' }).click();
  await page.click('#start');
  const key = page.locator('#keyBar [data-code="KeyJ"]');
  await expect(key).toBeVisible();
  await expect(key).toHaveText('J');
  await expect(page.locator('.keyRow')).toHaveCount(1);
  await expect(page.locator('.keyRow span')).toHaveText(['J → 이동', '↑ 회전', '↓ 빠른 낙하', 'Space 즉시 낙하']);
  await page.keyboard.down('j');
  await expect(key).toHaveClass(/held/);
  await page.keyboard.up('j');
  await expect(key).not.toHaveClass(/held/);
});

test('advanced options stay tucked away and both local key guides fit below a race', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto('/twin-orbit/');
  await page.click('#openRules');
  await expect(page.locator('#seed')).toBeHidden();
  await page.click('#burstMode');
  await page.locator('#goal button').nth(1).click();
  await page.click('#applyRules');
  await expect(page.locator('#ruleSummary')).toContainText('모아치기');
  await page.click('#local');
  await expect(page.locator('.keyRow .trigger')).toHaveText(['F 터뜨리기', '우 Shift 터뜨리기']);
  await expect(page.locator('#keyBar')).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => document.body.scrollHeight)).toBeLessThanOrEqual(700);
});
