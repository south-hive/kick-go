const { test, expect } = require('@playwright/test');

test('arcade launches Twin Orbit and opens the online room from the lounge', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#choose-orbit .overline')).toContainText('v1.0');
  await page.locator('#choose-orbit').click();
  await expect(page.locator('.gameVersion')).toHaveText('v1.0');
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#start').click();
  await expect(page.locator('#game')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#back').click();
  await page.locator('a.mark').click();
  await page.locator('#choose-online').click();
  await page.locator('a[href^="../twin-orbit/"]').click();
  await expect(page.locator('#createRoom')).toBeVisible();
});

for (const [four,burst] of [[false,false],[true,false],[true,true]]) test('online invite, shared pause and matching Twin Orbit replays · '+(burst ? 'burst' : four ? '7 pieces' : '6 pieces'), async ({ browser }) => {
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
    await host.click('#openRules');
    await expect(host.locator('#tools')).toHaveAttribute('aria-checked', 'false');
    await expect(host.locator('#tools')).toHaveText('꺼짐');
    if (!four) await host.locator('[data-set="orbit-v4"]').click();
    if (four) {
      await host.click('#advanced summary');
      await host.locator('#tools').click();
      await expect(host.locator('#tools')).toHaveText('켜짐');
    }
    if (burst) {
      await host.locator('#mode button').nth(1).click();
      await host.locator('#goal button').nth(1).click();
      await host.locator('#targets button').nth(1).click();
    }
    await host.click('#applyRules');
    await host.locator('#online').click();
    if (burst) {
      await expect(host.locator('#roomMode [aria-pressed=true]')).toHaveText('나란히');
      await host.locator('#roomMode [data-mode=burst]').click();
      await expect(host.locator('#roomSummary')).toHaveText('테트로미노 · 40줄 선착순 · 도구 켜짐');
    }
    await host.locator('#createRoom').click();
    const code = await host.locator('#roomCode').innerText();
    expect(code).toMatch(/^[A-F0-9]{6}$/);
    await host.locator('#copy').click();
    const url = await host.locator('#invite').inputValue();
    expect(url).toBe(host.url() + '#' + code);
    await guest.goto(url);
    await expect(guest.locator('#joinCode')).toHaveValue(code);
    await expect(guest.locator('#hostSetup')).toBeHidden();
    await expect(guest.locator('#createRoom')).toBeHidden();
    await guest.locator('#joinRoom').click();
    await both(page => expect(page.locator('#content')).toContainText(four ? '도구 켜짐' : '도구 꺼짐'));
    if (four) await both(page => expect(page.locator('#content')).toContainText('테트로미노 10×20'));
    if (burst) {
      await both(page => expect(page.locator('#content')).toContainText('모아치기'));
      await both(page => expect(page.locator('#content')).toContainText('40줄 선착순'));
    }
    await both(page => page.locator('#ready').click());
    await both(page => expect(page.locator('#game')).toBeVisible());
    const opening = await host.locator('#stageName').innerText();
    await expect(guest.locator('#stageName')).toHaveText(opening);
    await guest.locator('#stageName').tap();
    await expect(guest.locator('#stageName')).not.toHaveText(opening);
    await expect(host.locator('#stageName')).toHaveText(opening);
    await both(page => expect(page.locator('dialog[open]')).toHaveCount(0));
    if (burst) {
      await expect(guest.locator('#detonate')).toBeVisible();
      await expect(host.locator('#hint')).toContainText('F 터뜨리기');
      await host.keyboard.press('KeyF');
      await guest.locator('#detonate').tap();
    }
    await host.keyboard.press('ArrowLeft');
    await guest.locator('#touch button:last-child').tap();
    await host.keyboard.press('Escape');
    await both(page => expect(page.locator('#resume')).toBeVisible());
    await both(page => page.locator('#resume').click());
    await both(page => expect(page.locator('dialog[open]')).toHaveCount(0));
    for (const page of [guest, host]) {
      await expect.poll(async () => {
        if (await page.locator('#p0.out').count()) return true;
        await page.keyboard.press('Space');
        return false;
      }, { intervals: [100], timeout: 9000 }).toBe(true);
      if (page === guest) await expect(host.locator('dialog[open]')).toHaveCount(0);
    }
    await both(page => expect(page.locator('#rematch')).toBeVisible());
    const [a, b] = await both(page => page.evaluate(() => JSON.parse(localStorage.getItem('orbit.tape'))));
    expect(a.inputs.length).toBeGreaterThan(0);
    expect(a.flags >>> 16).toBeGreaterThanOrEqual(42);
    expect(a).toEqual(b);
    expect(a.ruleset).toBe(four ? 'tetromino-v1' : 'orbit-v4');
    expect(a.flags & 64).toBe(four ? 64 : 0);
    expect(a.flags & 2).toBe(four ? 2 : 0);
    expect(a.flags & 256).toBe(burst ? 256 : 0);
    expect((a.flags >>> 9) & 7).toBe(burst ? 2 : 0);
    if (burst) {
      expect(a.inputs.some(k => k & 32)).toBe(true);
      expect(a.inputs.some(k => k & (32 << 8))).toBe(true);
    }
    expect(a).not.toHaveProperty('theme');
    await both(page => page.locator('#rematch').click());
    await both(page => expect(page.locator('dialog[open]')).toHaveCount(0));
    if (burst) {
      await both(page => expect(page.locator('#modeName')).toContainText('모아치기'));
      await both(page => expect(page.locator('#p0 .distance')).toContainText('40줄'));
    }
    const seeds = await both(page => page.locator('#seedName').textContent());
    expect(seeds[0]).toBe(seeds[1]);
    expect(seeds[0]).not.toBe('시드 ' + a.seed);
    await both(page => expect(page.locator('#p0 .board canvas')).toHaveAttribute('width','320'));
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

test('both seats respond before any server echo and converge on pause', async ({ browser }) => {
  const players = await Promise.all([browser.newPage(), browser.newPage({ hasTouch: true })]);
  const [a, b] = players;
  const both = fn => Promise.all(players.map(fn));
  const board = (p, id) => p.locator('#p' + id + ' .board canvas').evaluate(c => c.toDataURL());
  try {
    await both(async page => {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
      await page.addInitScript(() => {
        localStorage.setItem('orbit.music', 'false');
        // Stall the return path after both clients start. Keep outbound inputs live.
        window.backlog = [];
        window.WebSocket = class extends WebSocket {
          set onmessage(fn) {
            this.addEventListener('message', e => {
              const data = JSON.parse(e.data);
              if (window.stalled && Array.isArray(data)) {
                window.backlog.push(() => fn(e));
              } else fn(e);
            });
          }
        };
      });
    });
    await a.goto('/twin-orbit/?online=1');
    await a.locator('#createRoom').click();
    await b.goto('/twin-orbit/#' + await a.locator('#roomCode').innerText());
    await b.locator('#joinRoom').click();
    await both(p => p.locator('#ready').click());
    await both(p => expect(p.locator('#game')).toBeVisible());
    // Exclude launch and page setup from the simulated latency. Stop
    // acknowledgements just before the commands whose prediction we check.
    await both(p => p.evaluate(() => { window.stalled = true; }));
    const start = await board(a, 0);
    await Promise.all([a.keyboard.down('ArrowLeft'), b.locator('#touch button:last-child').tap()]);
    await both(async p => {
      await expect.poll(() => board(p, 0)).not.toBe(start);
      expect(await board(p, 1)).toBe(start);
    });
    await a.keyboard.up('ArrowLeft');
    await a.keyboard.press('ArrowUp');
    await a.keyboard.press('Space');
    await both(p => p.waitForFunction(() => window.backlog.length > 12));
    await both(p => p.evaluate(() => {
      window.stalled = false;
      for (const run of window.backlog.splice(0)) run();
    }));
    await a.keyboard.press('Escape');
    await both(p => expect(p.locator('#resume')).toBeVisible());
    await expect.poll(() => board(b, 1)).toBe(await board(a, 0));
    expect(await board(a, 1)).toBe(await board(b, 0));
  } finally {
    await both(p => p.close());
  }
});

test('prediction uses the live rules without changing the recording or authoritative match', async ({page}) => {
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  const result = await page.evaluate(async () => {
    const {Orbit} = await import('/twin-orbit/engine/engine.js?burst=1');
    const {Prediction} = await import('/twin-orbit/online/prediction.js');
    const before = new Orbit(2026, 27, false);
    const state = before.state().join();
    for (const seat of [0, 1]) {
      const actual = new Orbit(2026, 27, false);
      const keys = Uint8Array.of(1,1,1,1,1,1,1,1,1,1,1,0,4,8,8,16,0,2,16);
      for (const key of keys) actual.step(seat ? 0 : key, seat ? key : 0, false);
      if (before.preview(seat, keys).join() !== actual.state().join()) return 'preview mismatch';
      if (before.state().join() !== state) return 'live match changed';
      actual.free();
    }
    before.free();
    for (const legacy of [true, false]) {
      const prediction = new Prediction();
      prediction.send(1, 1, 0);
      prediction.send(0, 0, 30);
      prediction.send(0, 16, 60);
      prediction.confirm(1, legacy ? undefined : 1, 210);
      prediction.confirm(0, legacy ? undefined : 2, 240);
      const pending = prediction.forecast(250);
      if (pending.filter(m => m === 16).length !== 1) return 'missing pending drop';
      prediction.confirm(16, legacy ? undefined : 3, 270);
      if (prediction.forecast(280).some(Boolean)) return 'duplicate drop';
    }
    return 'ok';
  });
  expect(result).toBe('ok');
});

test('different clocks seal the same tick and stall before an unknown attack', async ({ page }) => {
  await page.goto('/twin-orbit/');
  const timelines = await page.evaluate(async () => {
    const {Clock, Timeline} = await import('/twin-orbit/online/timeline.js');
    return [100, 100000].map((origin, i) => {
      const clock = new Clock();
      const sent = [];
      const ping = i ? 180 : 20;
      clock.measure(origin - ping / 2, 5000, origin + ping / 2);
      const line = new Timeline({run: 2, startAt: 6000, base: 100, flight: 42}, clock, m => sent.push(m));
      const start = origin + 1000;
      for (let ms = 0; ms < 150; ms += i ? 50 : 16) line.advance(start + ms);
      line.capture(0, 16, start + 155);
      line.advance(start + 201, true);
      const inputs = sent.flatMap(m => m.keys);
      const sealed = [...inputs];
      for (let n = 0; n < inputs.length; n++) {
        if (!line.confirm(101 + n, inputs[n])) throw Error('invalid local history');
      }
      line.advance(start + 3000);
      const batch = sent.at(-1);
      const blocked = { confirmed: line.confirmed, local: line.local, frozen: line.frozen,
        waiting: line.waiting, lastBatch: [batch.first, batch.keys.length] };
      if (!line.confirm(113, batch.keys[0])) throw Error('invalid recovery');
      line.advance(start + 3100);
      const reopened = line.local;
      line.rebase(line.startAt + 2900);
      line.advance(start + 3200);
      return { sealed, blocked, reopened, local: line.local, waiting: line.waiting,
        framesOnly: sent.every(m => m.type === 'frames') };
    });
  });
  expect(timelines[0]).toEqual(timelines[1]);
  expect(timelines[0].sealed.indexOf(16)).toBe(9);
  expect(timelines[0]).toMatchObject({
    blocked: { confirmed: 112, local: 142, frozen: false, waiting: true, lastBatch: [113,30] },
    reopened: 143, local: 143, waiting: false, framesOnly: true
  });
});

test('live stage changes switch three independent channels, preserve preferences and reset the seed', async ({ page }) => {
  await page.addInitScript(() => {
    window.tracks = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.buffer.getChannelData(0).some(x => x > 0.01))
        window.tracks.push(Number(this.buffer.duration.toFixed(2)));
      return start.apply(this, args);
    };
  });
  await page.goto('/twin-orbit/');
  await page.click('#openRules');
  await page.click('#advanced summary');
  await page.locator('#seed').fill('0');
  await page.click('#applyRules');
  await page.locator('#start').click();
  await expect(page.locator('#seedName')).toHaveText('시드 0');
  const snapshot = () => page.evaluate(() => ['#space', '#p0 .info canvas'].map(
    selector => document.querySelector(selector).toDataURL()));
  const song = () => page.evaluate(() => window.tracks.at(-1));
  await expect(page.locator('#roseScreen')).toBeHidden();
  const scenes = [];
  for (const [name, seconds] of [['눈꽃 광장', 90], ['붉은 달', 91.39], ['해안 드라이브', 105],
      ['심야 서킷', 99.245], ['노을 궤도', 91.2], ['오로라 항로', 92.16]]) {
    if (scenes.length) await page.locator('#stageName').click();
    await expect(page.locator('#stageName')).toContainText(name);
    await expect.poll(song).toBeCloseTo(seconds, 1);
    scenes.push(await snapshot());
  }
  expect(new Set(scenes.map(([sky]) => sky)).size).toBe(6);
  expect(new Set(scenes.map(([,blocks]) => blocks)).size).toBe(3);
  await expect(page.locator('#seedName')).toHaveText('시드 0');
  await expect(page.locator('#clock')).not.toHaveText('00:00');
  await page.locator('#settings').click();
  await page.locator('.themes summary').click();
  await page.locator('[data-channel=blocks]').selectOption('ice');
  await page.locator('[data-channel=music]').selectOption('happy');
  await page.keyboard.press('Escape');
  await expect.poll(song).toBe(91.2);
  await page.locator('#stageName').click();
  const pinned = await snapshot();
  expect(pinned[0] === scenes[4][0] && pinned[1] === scenes[5][1]).toBe(true);
  await page.locator('#pause').click();
  await page.locator('#restart').click();
  await expect(page.locator('#seedName')).not.toHaveText('시드 0');
  await page.reload();
  await page.locator('#settings').click();
  await page.locator('.themes summary').click();
  await expect(page.locator('[data-channel=blocks]')).toHaveValue('ice');
  await expect(page.locator('[data-channel=sky]')).toHaveValue('auto');
  await expect(page.locator('[data-channel=music]')).toHaveValue('happy');
});

test('stage adapters and effect subscribers cannot alter the deterministic match', async ({page}) => {
  await page.goto('/twin-orbit/');
  await expect(page.locator('#start')).toBeEnabled();
  const result = await page.evaluate(async () => {
    const {Orbit} = await import('/twin-orbit/engine/engine.js?burst=1');
    const {createMatch} = await import('/twin-orbit/game/match-engine.js');
    const {createStageDirector} = await import('/twin-orbit/stages/stages.js');
    const {nextSeed} = await import('/twin-orbit/game/rules.js');
    const errors = [], scenes = [], attacks = [];
    const director = createStageDirector({
      sky: () => { throw Error('sky'); }, music: () => {}, blocks: () => {},
      label: s => scenes.push(s.index), onError: e => errors.push(e.message)
    });
    director.begin(60, 0);
    for (const tick of [1, 5399, 5400, 10883, 10884, 17183, 17184, 23138, 23139, 28610, 28611, 34140, 34141]) director.advance(tick);
    const tape = {version: 4, seed: 6, demo: true, flags: 27, defend: true, inputs: []};
    const match = createMatch(Orbit, tape, false, e => errors.push(e.message));
    const reference = new Orbit(6, 27, true);
    match.on('attack', event => {
      if (Object.isFrozen(event)) throw Error('isolated');
    });
    match.on('attack', event => attacks.push([event.tick, event.holes]));
    for (let i = 0; i < 150; i++) {
      const state = match.step();
      reference.step(i === 50 ? 16 : 0, i === 120 ? 16 : 0, true);
      if (state.join() !== reference.state().join()) throw Error('state divergence at ' + i);
      state.fill(0);
    }
    const final = match.snapshot.join();
    match.free();
    reference.free();
    const replay = createMatch(Orbit, tape, true);
    for (let i = 0; i < 150; i++) replay.step();
    const same = final === replay.snapshot.join();
    replay.free();
    return {scenes, errors, attacks, same, seed: nextSeed(0xffffffff, () => 0xffffffff)};
  });
  expect(result).toEqual({ scenes: [5,2,3,4,0,1,0], errors: [...Array(7).fill('sky'),'isolated'],
    attacks: [[51,6]], same: true, seed: 0 });
});

test('tetromino bag, four orientations, replay and switching piece sets on a fixed board', async ({page}) => {
  await page.goto('/twin-orbit/');
  const first = page.locator('#pieceSet button').first();
  await expect(first).toHaveAttribute('data-set', 'tetromino-v1');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await page.click('#openRules');
  await page.locator('[data-set="orbit-v4"]').click();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('orbit.pieceSet'))).toBeNull();
  await page.evaluate(() => localStorage.setItem('orbit.pieceSet', JSON.stringify('orbit-v4')));
  await page.reload();
  await expect(page.locator('[data-set="tetromino-v1"]')).toHaveAttribute('aria-pressed','true');
  const data = await page.evaluate(async () => {
    const { Orbit, shape } = await import('/twin-orbit/engine/engine.js?burst=1');
    const game = new Orbit(17, 95, false);
    const ids = [];
    const mask = [];
    for (let i=0;i<7;i++) {
      const state = game.state();
      if (state.length!==168 || state[5]!==81) throw Error('wrong state layout');
      ids.push(state[38]);
      const forecast = game.preview(0,Uint8Array.of(16));
      game.step(16,0,false);
      if (forecast.join()!==game.state().join()) throw Error('preview mismatch');
      for (let rotation=0;rotation<4;rotation++) mask.push(shape(6+i,rotation));
    }
    game.free();
    return {ids:ids.sort((a,b)=>a-b),mask};
  });
  expect(data.ids).toEqual([6,7,8,9,10,11,12]);
  expect(data.mask.every(m=>m.toString(2).split('1').length===5)).toBe(true);
  expect(data.mask.slice(0,2)).toEqual([15,4369]);
  await page.click('#local');
  const canvas = page.locator('#p0 .board canvas');
  await expect(canvas).toHaveAttribute('height','640');
  await expect(page.locator('#p0 .incoming canvas')).toHaveAttribute('width','200');
  for (let i=0; i<23 && !(await page.locator('#rematch').count());i++){
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(55);
  }
  await expect(page.locator('#rematch')).toBeVisible();
  const result = await page.locator('#content table').textContent();
  await page.locator('#back').click();
  await page.click('#openRules');
  await page.locator('[data-set="orbit-v4"]').click();
  await page.click('#applyRules');
  await page.click('#watch');
  await page.locator('#recent').click();
  await expect(canvas).toHaveAttribute('height','640');
  await expect(page.locator('#content table')).toHaveText(result);
  await page.locator('#back').click();
  await page.locator('#start').click();
  await expect(canvas).toHaveAttribute('height','640');
});

test('an old six-piece replay keeps its geometry only until restart', async ({page}) => {
  await page.goto('/twin-orbit/');
  await page.evaluate(() => localStorage.setItem('orbit.tape',JSON.stringify({
    version:3, ruleset:'orbit-v3', flags:27, seed:6, demo:true, inputs:Array(600).fill(0)
  })));
  await page.reload();
  await page.click('#watch');
  await page.locator('#recent').click();
  const canvas = page.locator('#p0 .board canvas');
  await expect(canvas).toHaveAttribute('width','288');
  await page.locator('#pause').click();
  await page.locator('#restart').click();
  await expect(canvas).toHaveAttribute('width','320');
  await expect(canvas).toHaveAttribute('height','640');
  await expect(page.locator('#p1 .incoming b')).toHaveText('1');
  await page.locator('#defend').click();
  await expect(page.locator('#p1 .stat b')).toHaveText('100');
});

test('room creation explains a server version mismatch and can retry', async ({ page }) => {
  let oldServer = true;
  await page.routeWebSocket('**/ws/twin-orbit', socket => {
    if (!oldServer) return socket.connectToServer();
    socket.onMessage(() => socket.close({ code: 1008, reason: 'version' }));
  });
  const create = async () => {
    await page.locator('#online').click();
    await expect(page.locator('#roomMode [aria-pressed=true]')).toHaveText('공방전');
    await page.click('#roomMode [data-mode=parallel]');
    await page.locator('#createRoom').click();
  };
  await page.goto('/twin-orbit/');
  await create();
  await expect(page.locator('#networkError')).toContainText('10×20');
  oldServer = false;
  await page.click('#back');
  await create();
  await expect(page.locator('#roomCode')).toHaveText(/^[A-F0-9]{6}$/);
});

test('burst pressure drops from danger to warning to clear, with independent local keys', async ({page}) => {
  await page.goto('/twin-orbit/');
  await page.click('#openRules');
  await page.locator('#burstMode').click();
  await page.click('#applyRules');
  await page.click('#local');
  await expect(page.locator('#hint')).toContainText('우 Shift 터뜨리기');
  const levels = await page.evaluate(async () => {
    const { pressure } = await import('/twin-orbit/view/view-model.js?burst=1');
    const { rulesFor } = await import('/twin-orbit/game/rules.js?burst=1');
    const rules = rulesFor({flags: 281, version: 4});
    const b = new Uint32Array(121);
    b[45] = 2;
    return [17,4,3,1,0].map(n => {b[119] = n; return pressure(b, rules).level});
  });
  expect(levels).toEqual(['danger','danger','warn','warn','']);
  await page.keyboard.press('KeyF');
  await page.keyboard.press('ShiftRight');
  await expect.poll(async () => {
    if (await page.locator('#rematch').count()) return true;
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    return false;
  }, {intervals:[80],timeout:8000}).toBe(true);
  const tape = await page.evaluate(() => JSON.parse(localStorage.getItem('orbit.tape')));
  expect(tape.flags & 256).toBe(256);
  expect(tape.inputs.some(k => k & 32)).toBe(true);
  expect(tape.inputs.some(k => k & 8192)).toBe(true);
  const result = await page.locator('table').textContent();
  await page.locator('#replay').click();
  await expect(page.locator('table')).toHaveText(result);
});

test('match book keeps CPU totals only and separates local duels from playbacks', async ({ page }) => {
  await page.setViewportSize({width:360,height:640});
  await page.goto('/twin-orbit/');
  await page.locator('#bookOpen').click();
  await page.fill('#playerName','은하');
  await page.click('[data-book=local]');
  await page.fill('#partner','유성');
  await page.click('#bookClose');
  await page.evaluate(async () => {
    const {createRecords}=await import('/twin-orbit/online/records.js?records=1');
    const get=(k,d)=>JSON.parse(localStorage.getItem('orbit.'+k))??d;
    const save=(k,v)=>localStorage.setItem('orbit.'+k,JSON.stringify(v));
    const book=createRecords({get,save});
    for(const [flags,winner,demo] of [[29,1,true],[29,0],[29,1],[29,2],[365,3]]) {
      book.finish({flags,demo,seed:123,inputs:[16]},[0,0,0,0,winner]);
    }
  });
  const raw = await page.evaluate(()=>[localStorage['orbit.tape'], localStorage['orbit.duels'], JSON.parse(localStorage['orbit.cpuTotals'])]);
  expect(raw).toEqual([undefined,undefined,{'2':{kind:2,games:2,wins:1},'29':{kind:29,games:1,wins:0}}]);
  await page.reload();
  await page.click('#bookOpen');
  await page.click('[data-book=cpu]');
  await expect(page.locator('#matches tr')).toHaveCount(3);
  await expect(page.locator('#matches tr').nth(1).locator('td')).toHaveText(['6종 · 공방전 · 3단계','2','1']);
  await expect(page.locator('#matches tr').nth(2).locator('td')).toHaveText(['7종 · 모아치기 · 5단계','1','0']);
  await page.click('#bookClose');
  await page.click('#local');
  await expect(page.locator('#p0 .stat span')).toHaveText('은하');
  for(let i=0;i<25 && !(await page.locator('#rematch').count());i++) {
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(55);
  }
  await page.click('#back');
  await page.click('#bookOpen');
  await page.click('[data-book=local]');
  await expect(page.locator('.duelRow')).toContainText('은하 vs 유성');
  expect(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.click('.duelRow button');
  await expect(page.locator('#rematch')).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage['orbit.duels']).length)).toBe(1);
});

test('mobile listening room seeks the drift, switches songs and starts the chosen stage when no opening audio is set', async ({page}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/twin-orbit/listen.html?track=night');
  const seek = page.locator('#position');
  const position = () => seek.evaluate(el => el.valueAsNumber);
  await expect(page.locator('#track option')).toHaveCount(6);
  await expect(page.locator('#status')).toContainText('174');
  await page.locator('#jump').click();
  await expect.poll(position).toBeGreaterThan(38.05);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  for (const [id, seconds] of [['snow', 90], ['coast', 105], ['tide', 92.16], ['meteor', 91.392], ['happy', 91.2], ['night', 99.245]]) {
    await page.locator('#track').selectOption(id);
    await expect(page.locator('#play')).toHaveText('정지');
    expect(Number(await seek.getAttribute('max'))).toBeCloseTo(seconds, 0);
    await expect.poll(position).toBeGreaterThan(0);
  }
  await page.locator('#open-game').click();
  await page.locator('#start').click();
  await expect(page.locator('#roseScreen')).toBeHidden();
  await expect(page.locator('#stageName')).toContainText('심야 서킷');
  await page.locator('#stageName').click();
  await expect(page.locator('#stageName')).not.toContainText('심야 서킷');
});

test('a missing input stream shows peer wait and recovers without a new ready handshake', async ({browser}) => {
  const players = await Promise.all([browser.newPage(),browser.newPage()]);
  const [host, guest] = players;
  const both = fn => Promise.all(players.map(fn));
  try {
    await both(async p => {
      const cdp = await p.context().newCDPSession(p);
      await cdp.send('Emulation.setFocusEmulationEnabled', {enabled:true});
      await p.addInitScript(() => {
        localStorage.setItem('orbit.music', 'false');
        window.probes = [];
        window.rebases = [];
        window.WebSocket = class extends WebSocket {
          constructor(...args) {
            super(...args);
            this.addEventListener('message', e => {
              const m = JSON.parse(e.data);
              if (m.type === 'rebase') window.rebases.push(m.startAt);
              if (Array.isArray(m)) window.confirmed = m[0];
            });
          }
          send(data) {
            const m = JSON.parse(data);
            if (m.type === 'clock') window.probes.push(m.sent);
            if (window.blocked && m.type === 'frames') {
              window.blocked.push(() => super.send(data));
            } else super.send(data);
          }
        };
      });
    });
    await host.goto('/twin-orbit/?online=1');
    await host.locator('#createRoom').click();
    await guest.goto('/twin-orbit/#' + await host.locator('#roomCode').innerText());
    await guest.locator('#joinRoom').click();
    await both(p => p.locator('#ready').click());
    await both(p => p.waitForFunction(() => window.confirmed >= 5));
    const samples = await host.evaluate(() => window.probes);
    expect(samples[1] - samples[0]).toBeGreaterThanOrEqual(65);
    expect(samples[2] - samples[1]).toBeGreaterThanOrEqual(65);
    await guest.evaluate(() => { window.blocked = []; });
    await expect(host.locator('#networkStatus')).toHaveText('상대방 응답 대기 중…');
    await expect(host.locator('#networkStatus')).toBeVisible();
    const before = await host.evaluate(() => window.confirmed);
    await guest.evaluate(() => {
      const messages = window.blocked;
      window.blocked = null;
      messages.forEach(send => send());
    });
    await both(p => p.waitForFunction(tick => window.confirmed > tick + 4, before));
    await both(p => expect(p.locator('#networkStatus')).toBeHidden());
    await both(p => expect(p.locator('dialog[open]')).toHaveCount(0));
    const times = await both(p => p.evaluate(() => window.rebases));
    expect(times[0].length).toBeGreaterThan(0);
    expect(times[0]).toEqual(times[1]);
  } finally {
    await both(p => p.close());
  }
});
