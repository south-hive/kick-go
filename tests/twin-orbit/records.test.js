'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { PGlite } = require('@electric-sql/pglite')
const WebSocket = require('ws')
const { schema, makeStore, identity, Recording } = require('../../server/twin-orbit/records')
const { createGameServer } = require('../../server')

test('private records, per-kind CPU totals and a full server-recorded duel', {timeout:30000}, async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(schema)
  await db.exec(schema)
  const store = makeStore(async (sql, args) => (await db.query(sql,args)).rows)
  const tokens = ['a','b','c'].map(v=>v.repeat(64))
  const [a,b,c] = tokens.map(playerToken => identity({playerToken,nickname:'<동명>'}))
  assert.equal(a.name,'동명')
  assert.notEqual(a.id,b.id)
  assert.notEqual(a.id,tokens[0])
  assert.equal(identity({playerToken:'bad'}).id,null)
  await store.name(a)
  await store.name({...a,name:'변경'})
  await store.name(b)
  const counter = {kind:29,games:3,wins:2}
  await store.cpu(a.id,counter)
  await store.cpu(a.id,counter)
  assert.deepEqual(await store.cpu(a.id,{...counter,games:1,wins:1}),[counter])
  await assert.rejects(store.cpu(a.id,{kind:30,games:1,wins:0}))
  assert.deepEqual(await store.cpu(b.id),[])
  assert.equal((await store.history(a.id)).stats.games,0)

  const game = createGameServer({records:store})
  game.server.listen(0,'127.0.0.1')
  await once(game.server,'listening')
  const host = '127.0.0.1:'+game.server.address().port
  const clients = []
  t.after(async()=>{for(const p of clients) p.terminate(); await game.close()})
  function open(index,request) {
    const p = new WebSocket('ws://'+host+'/ws/twin-orbit',{origin:'http://'+host})
    clients.push(p)
    p.sendJson = msg=>p.send(JSON.stringify(msg))
    p.on('open',()=>p.sendJson({...request,playerToken:tokens[index],nickname:'선수'+index,version:4}))
    p.on('message',raw=>{for(const key of tokens) assert.ok(!raw.toString().includes(key))})
    return p
  }
  function message(p,type) {
    return new Promise((resolve,reject)=>{
      const wait=setTimeout(()=>reject(Error('Missing message '+type)),5000)
      function read(raw) {
        const m=JSON.parse(raw)
        if(m.type!==type) return
        p.off('message',read)
        clearTimeout(wait)
        resolve(m)
      }
      p.on('message',read)
    })
  }
  const first=open(0,{type:'create',seed:77,flags:1})
  const {code}=await message(first,'room')
  const second=open(1,{type:'join',code})
  const stats=await message(first,'matchup')
  assert.equal(stats.duels.games,0)
  const start=message(first,'start')
  first.sendJson({type:'ready'})
  second.sendJson({type:'ready'})
  const round=await start
  assert.equal(round.ranked,true)
  const timer=setInterval(()=>{for(const p of [first,second]) p.sendJson({type:'keys',held:0,hit:16})},40)
  t.after(()=>clearInterval(timer))
  const result=await message(first,'recorded')
  clearInterval(timer)
  assert.equal(result.saved,true)
  assert.equal(result.id,round.matchId)
  const [row]=(await store.history(b.id)).rows
  assert.equal(row.seat,1)
  assert.equal(row.details.version,4)
  assert.equal(row.details.seed,77)
  assert.deepEqual(row.details.names,['선수0','선수1'])
  const query={type:'records',page:'replay',id:row.id}
  const replay=(await message(open(1,query),'book')).data
  assert.equal(Buffer.from(replay.packed,'base64').length,2*row.details.ticks)
  assert.equal((await message(open(2,query),'book')).data,null)
  assert.equal((await store.history(c.id)).rows.length,0)
  const entry={...row,players:[a.id,b.id],bytes:Buffer.alloc(2)}
  await store.record(entry)
  assert.equal((await store.stats(a.id)).games,1)
  assert.equal(await store.record({...entry,players:[a.id,a.id]}),false)
  for(let i=1;i<=11;i++) await store.record({...entry,id:new Recording().id,time:row.time+i,winner:i<9?3:1})
  const book=await store.history(a.id)
  assert.equal(book.stats.streak,3)
  assert.equal(book.stats.best,3)
  assert.equal(book.more,true)
  assert.equal((await store.history(a.id,10)).rows.length,2)
  assert.equal((await store.stats(a.id,c.id)).games,0)
  assert.equal((await store.stats(b.id,a.id)).recent[0],'L')
})
