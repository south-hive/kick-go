'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const { setTimeout: wait } = require('node:timers/promises');
const { WebSocket } = require('ws');
const { createGameServer } = require('../../server');

test('a late attack keeps its original tick and cannot affect either earlier lock', {timeout: 10000}, async t => {
  const app = createGameServer();
  t.after(() => app.close());
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const host = '127.0.0.1:' + app.server.address().port;
  const players = [0,1].map(() => new WebSocket('ws://' + host + '/ws/twin-orbit', { origin: 'http://' + host }));
  const tapes = [[], []];
  const send = (i, data) => players[i].send(JSON.stringify(data));
  async function until(condition) {
    while (!condition()) await wait(5, undefined, { signal: t.signal });
  }
  const epochs = [];
  let code;
  players.forEach((p,i) => p.on('message', bytes => {
    const m = JSON.parse(bytes);
    if (m.type === 'room') code = m.code;
    if (m.type === 'start') epochs[i] = m;
    if (Array.isArray(m)) tapes[i].push(m);
  }));
  await Promise.all(players.map(p => once(p,'open')));
  send(0, {type:'create', seed:23, flags:3, version:4, timeline:1});
  await until(() => code);
  send(1, {type:'join', code, version:4, timeline:1});
  await until(() => app.orbit.rooms.get(code).players.length === 2);
  for (const i of [0,1]) send(i, {type:'ready', rtt:60});
  await until(() => epochs[0] && epochs[1]);
  assert.deepEqual(epochs[0],epochs[1]);
  const {run, flags, flight, startAt} = epochs[0];
  assert.equal(flight,42);
  // Seed 23 clears two rows in column 8 and 9 on the last command.
  const moves = [1,0,1,0,1,16,16,2,0,2,0,2,0,2,16,4,4,1,16,4,1,0,1,0,1,0,1,16,4,2,16,2,0,2,0,2,16,2,0,2,16,4,4,2,0,2,0,2,0,2,16];
  const keys = (i,tick) => i ? ([75,93,94].includes(tick) ? 16 : 0) : (moves[tick-1] || 0);
  const batch = (i,first,last) => send(i,{type:'frames',run,first,
    keys:Array.from({length:last-first+1},(_,n)=>keys(i,first+n))});
  for (const i of [0,1]) batch(i,1,25);
  await until(() => tapes[1].length === 25);
  for (const i of [0,1]) batch(i,26,50);
  await until(() => tapes[1].length === 50);
  batch(1,51,75);
  await wait(170); // Defender submitted tick 75 before the attack on tick 51 arrived.
  assert.ok(performance.now() > startAt + 51 * 1000 / 60);
  assert.equal(tapes[1].length,50);
  batch(0,51,75);
  await until(() => tapes[0].length === 75);
  for (const i of [0,1]) batch(i,76,94);
  await until(() => tapes.every(a=>a.length === 94));
  assert.deepEqual(tapes[0],tapes[1]);
  const replay = new WebAssembly.Instance(new WebAssembly.Module(
    readFileSync('web/twin-orbit/engine/engine_bg.wasm'))).exports;
  replay.start(23,flags,0);
  for (const [index,[tick,a,b]] of tapes[0].entries()) {
    assert.deepEqual([tick,a,b],[index+1,keys(0,tick),keys(1,tick)]);
    replay.step(a,b,0);
    const s = new Uint32Array(replay.memory.buffer,replay.state(),168);
    const target = s.subarray(6+s[5]);
    if (tick === 51) assert.equal(s[6+67],768);
    if (tick < 93) assert.equal(target[45],0);
    if (tick === 93) assert.deepEqual([target[45],target[48],target[75]],[1,255,16]);
    if (tick === 94) assert.deepEqual([target[45],target[75]],[0,255]);
  }
});
