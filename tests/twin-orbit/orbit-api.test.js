'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { randomBytes, randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { dataApi, makeStore, schema } = require('../../server/twin-orbit/records')

test('Supabase RPC is closed without a server token and matches PostgreSQL', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec('create role anon; create role authenticated;'+schema)
  const migration = readFileSync(require.resolve('../../server/twin-orbit/db/orbit-rpc.sql'),'utf8')
  await db.exec(migration)
  await db.exec(migration)
  const config = {ref:'a'.repeat(20),key:'sb_publishable_test',token:randomBytes(32).toString('hex')}
  const query = async (sql,args) => (await db.query(sql,args)).rows
  await query("insert into arcade_private.orbit_access values ('match-server',sha256(convert_to($1,'UTF8')))",[config.token])
  const send = async (url, request) => {
    assert.equal(url,'https://'+config.ref+'.supabase.co/rest/v1/rpc/twin_orbit_v1')
    assert.equal(request.redirect,'error')
    const {op,args} = JSON.parse(request.body)
    assert.deepEqual(Object.keys(JSON.parse(request.body)),['op','args'])
    await db.exec('set role anon')
    try {
      await query("select set_config('request.headers',$1,false)",[JSON.stringify(request.headers)])
      const [row] = await query('select public.twin_orbit_v1($1,$2::jsonb) as result',[op,JSON.stringify(args)])
      return Response.json(row.result)
    } finally { await db.exec('reset role') }
  }
  await db.exec('set role anon')
  await assert.rejects(db.exec("select public.twin_orbit_v1('ready','[]')"),/authentication required/)
  await assert.rejects(db.exec("select * from arcade_private.players"),/permission denied/)
  await db.exec('reset role')
  assert.throws(()=>dataApi({...config,ref:'example.com'}))
  const bad = dataApi({...config,token:'0'.repeat(64)},send)
  await assert.rejects(bad(null,[],'cpu'),/authentication required/)
  const call = dataApi(config,send)
  assert.deepEqual(await call(null,[],'ready'),[{ready:true}])
  await assert.rejects(call(null,[],'unlisted'),/Unknown Orbit operation/)
  const api=makeStore(call), pg=makeStore(query)
  const a='first', b='second', c='third'
  await api.name({id:a,name:'달'})
  await api.name({id:a,name:'별'})
  assert.deepEqual(await query('select nickname from arcade_private.players'),[{nickname:'별'}])
  const count={kind:29,games:3,wins:2}
  assert.deepEqual(await api.cpu(a,count),[count])
  assert.deepEqual(await api.cpu(a,{...count,games:1,wins:0}),await pg.cpu(a))
  const ids=[]
  for (let i=0;i<13;i++) {
    const game = {id:randomUUID(),time:Date.now()+i,players:i%2?[a,b]:[b,a],
      winner:i%3+1,details:{scores:['18446744073709551615','100'],seed:i},bytes:Buffer.from([0,16])}
    ids.push(game.id)
    await api.record(game)
    await api.record(game)
  }
  for(const player of [a,b,c]) {
    for(const offset of [0,10]) assert.deepEqual(await api.history(player,offset),await pg.history(player,offset))
    assert.deepEqual(await api.stats(a,player),await pg.stats(a,player))
    assert.deepEqual(await api.replay(player,ids[0]),await pg.replay(player,ids[0]))
  }
  assert.equal(await api.replay(c,ids[0]),null)
})
