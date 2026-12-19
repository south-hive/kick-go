const { test, expect } = require('@playwright/test');

test.use({viewport:{width:1280,height:720}});

test('score race, pause, finish distance, guest order and reduced motion', async ({page}) => {
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  await page.click('#openRules');
  await page.locator('#goal button').last().click();
  await page.locator('#targets button').last().click();
  await page.click('#applyRules');
  await page.locator('#start').click();
  await expect(page.locator('#p0 .remaining')).toContainText('10,000점 남음');
  await expect(page.locator('#p1 .distance')).toContainText('10,000점');
  await page.keyboard.press('Escape');
  await expect(page.locator('#p0 .remaining svg')).toHaveCSS('animation-play-state','paused');
  const data = await page.evaluate(async () => {
    const {setupRace} = await import('/twin-orbit/view/race.js');
    const {goalFor} = await import('/twin-orbit/game/rules.js?burst=1');
    const {resultView} = await import('/twin-orbit/view/view-model.js?burst=1');
    document.querySelectorAll('.race').forEach(el => el.remove());
    const draw = setupRace(goalFor(1 << 9),1);
    const state = new Uint32Array(168);
    state[5] = 81;
    const rate = () => parseInt(document.querySelector('#p0 .race').style.getPropertyValue('--pulse'));
    draw(state);
    const start = rate();
    state[6+81+60] = 19;
    draw(state);
    const end = rate();
    state[6+81+60] = 20;
    state[6+61] = 5000;
    state[4] = 2;
    const verdict = resultView(state,['A','B'],{version:4, flags:1<<9});
    return { start, end, title:verdict.title, reason:verdict.reason };
  });
  expect(data.end).toBeLessThan(data.start);
  expect(data.title).toBe('B 승리');
  expect(data.reason).toContain('20줄 선착순');
  await expect(page.locator('#p0 .race')).toHaveAttribute('data-phase','last');
  await expect(page.locator('#p0 .remaining')).toContainText('1줄 남음');
  await expect(page.locator('#p1 .remaining')).toContainText('20줄 남음');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('#p0 .remaining svg')).toHaveCSS('animation-name','none');
});

test('attack preview ticks down, queues holes on arrival and replays a defense', async ({page})=>{
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  await page.click('#watch');
  await page.click('#demo');
  const eta = page.locator('#p1 .eta');
  await expect(eta).toBeVisible();
  await expect(eta.locator('.hole')).toHaveCount(2);
  await expect(page.locator('#orbitFlight')).toBeVisible();
  await expect(page.locator('#defend')).toBeVisible();
  await expect(eta).toBeHidden();
  await expect(page.locator('#p1 .incoming b')).toHaveText('1');
  await page.click('#defend');
  await expect(page.locator('#replay')).toBeVisible();
  const table = await page.locator('table').innerText();
  await page.click('#replay');
  await expect(eta).toBeVisible();
  await expect(page.locator('#rematch')).toBeVisible();
  expect(await page.locator('table').innerText()).toBe(table);
  expect(await page.evaluate(async () => {
    const {reconcile} = await import('/twin-orbit/view/flight.js');
    const queue = [{count:3,holes:6,due:100},{count:4,holes:12,due:110}];
    reconcile(queue,70,2);
    const partial = queue.map(row=>({...row}));
    reconcile(queue,72,0);
    return {partial,queue};
  })).toEqual({partial:[{count:2,holes:0,due:110}],queue:[]});
});
