const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 1280, height: 720 } });

test('banked demo intercepts in flight, reverses, then shows a six-row hit', async ({page}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  await page.click('#watch');
  await page.click('#volleyDemo');
  await page.waitForSelector('#p0[data-flight="chain"]');
  await page.waitForSelector('#p1[data-flight="counter"]');
  await expect(page.locator('#p0 .eta')).toBeHidden();
  await expect(page.locator('#p1 .eta')).toContainText('역공 3줄');
  await page.waitForTimeout(510);
  await page.screenshot({path:test.info().outputPath('counter.png')});
  await expect(page.locator('#content')).toContainText('예고 2줄');
  await page.click('#otherAttack');
  await page.waitForSelector('#p1[data-flight="danger"]');
  await page.waitForTimeout(610);
  await page.screenshot({path:test.info().outputPath('six.png')});
  await expect(page.locator('#content')).toContainText('예고 5줄');
  await page.click('#back');
  expect(await page.evaluate(()=>localStorage.getItem('orbit.tape'))).toBeNull();
  expect(errors).toEqual([]);
});

test('real attack and block cues use the replay ticks and do not mutate the tape', async ({page})=>{
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  await page.click('#start');
  await page.keyboard.press('Escape');
  const result = await page.evaluate(async () => {
    const {Orbit} = await import('/twin-orbit/engine/engine.js?burst=1');
    const {createMatch} = await import('/twin-orbit/game/match-engine.js?burst=1');
    const {attackDemo} = await import('/twin-orbit/game/attack-demo.js');
    const {attachEffects} = await import('/twin-orbit/view/effects.js?burst=1');
    const tape = attackDemo(), original = JSON.stringify(tape);
    const ref = new Orbit(tape.seed,tape.flags,false);
    const match = createMatch(Orbit,tape,true);
    const cues = [];
    let tick = 0;
    const paint = attachEffects(match.on,{
      seat:1,rate:60,columns:10,play:()=>{},notice:()=>{},
      cue:(type,count)=>cues.push([tick,type,count])
    });
    for (const k of tape.inputs) {
      tick++;
      ref.step(k & 255,k >>> 8,false);
      const s=match.step();
      if (ref.state().join()!==s.join()) throw Error('simulation drift at '+tick);
      paint(tick,s);
      paint(tick,s);
      if (tick===261 && document.querySelector('#p0').dataset.flight!=='counter') throw Error('guest order');
    }
    match.free();
    ref.free();
    return {events:cues.filter(c=>c[1]!=='shot'), shots:cues.filter(c=>c[1]==='shot').length, unchanged: original===JSON.stringify(tape)};
  });
  expect(result.events).toEqual([[216,'charge',3],[260,'counter',3],[320,'impact',3]]);
  expect(result.shots).toBe(6);
  expect(result.unchanged).toBe(true);
});

test('charge, fan and heavy salvos share their original deadline, including partial blocks', async ({page}) => {
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  await page.click('#start');
  await page.keyboard.press('Escape');
  const run = async () => page.evaluate(async () => {
    const {attachEffects} = await import('/twin-orbit/view/effects.js?burst=1');
    const {pattern} = await import('/twin-orbit/view/volley.js');
    // Each injected renderer gets its own panels, as in a new match.
    document.querySelectorAll('.eta').forEach(el=>el.remove());
    const handlers = {}, sounds = [];
    const paint = attachEffects((name,fn) => {handlers[name] = fn}, {
      seat:0, columns:10, rate:60, play:()=>{}, notice:()=>{},
      cue:(name,count)=>sounds.push([name,count])
    });
    const state = new Uint32Array(248);
    const lane = document.querySelector('#p1');
    state[5] = 121;
    const tick = (t,rows) => {
      state[3] = t;
      state[127 + 119] = rows;
      paint(t,state);
    };
    const flight = (tick,count,delay) => handlers.attack({tick,player:0,holes:6,count,delay,due:tick+delay});
    flight(1,19,96);
    for(let i=1;i<=96;i++) tick(i,19);
    const heavy = lane.dataset.flight;
    const eta = document.querySelector('#p1 .eta:not([hidden]) strong').textContent;
    const drawn = !document.getElementById('orbitFlight').hidden;
    tick(97,0);
    const shaken = !!lane.querySelector('.board').style.translate;
    tick(125,0);
    flight(126,6,42);
    tick(126,6);
    handlers.board({tick:133,player:1,flags:2,blocked:4,intercepted:4});
    tick(133,2);
    const afterBlock = lane.dataset.flight;
    tick(168,0);
    return {heavy,eta,drawn,shaken,afterBlock,impacts:sounds.filter(([type])=>type==='impact'),
      patterns:[1,2,3,6,9,10,19].map(n=>pattern(n).shots)};
  });
  expect(await run()).toEqual({heavy:'heavy',eta:'0.1초',drawn:true,shaken:true,afterBlock:'single',
    impacts:[['impact',19],['impact',2]],patterns:[1,1,3,6,9,10,19]});
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await run()).toMatchObject({drawn:false,shaken:false,eta:'0.1초'});
});
