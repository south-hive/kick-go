const test = require('node:test');
const assert = require('node:assert/strict');

test('short pull-in and accelerating shots keep the same arrival across flight delays', async () => {
  const {pattern, flightPosition} = await import('../../web/twin-orbit/view/volley.js');
  for (const delay of [42, 60, 96]) {
    for (const [count, ticks] of [[1,6], [3,7], [6,7], [10,9], [19,9]]) {
      const {charge, spacing} = pattern(count, delay);
      assert.equal(charge, ticks);
      assert.ok(charge + spacing < delay);
    }
  }
  for (const [dx,dy,bend] of [[310,-76,105],[-310,-76,-42],[205,-190,170],[240,0,0]]) {
    const at = u => {
      const s = flightPosition(u,dx,dy,bend);
      return [s*dx,s*dy-4*bend*s*(1-s)];
    };
    assert.deepEqual(at(1),[dx,dy]);
    let prev = at(0);
    const quarters = [0,0,0,0];
    for (let i=0;i<100;i++) {
      const next = at((i+1)/100);
      quarters[Math.floor(i/25)] += Math.hypot(next[0]-prev[0],next[1]-prev[1]);
      prev = next;
    }
    assert.ok(quarters.every((d,i)=>i === 0 || d > quarters[i-1]));
    assert.ok(quarters[3] > quarters[0]+quarters[1]+quarters[2]);
  }
});
