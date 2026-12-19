'use strict'
const { createHash, randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { gzip, gunzip } = require('node:zlib')
const { promisify } = require('node:util')
const pack = promisify(gzip), unpack = promisify(gunzip)
const schema = readFileSync(require.resolve('./db/orbit.sql'), 'utf8')
const validId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const maxBytes = 2 * 60 * 60 * 60 // Two input bytes per tick for one hour of play.
function identity(message) {
  // The browser retains a random bearer token. Never send it or the derived id to opponents.
  const token = message.playerToken
  const id = typeof token === 'string' && /^[0-9a-f]{64}$/.test(token)
    ? createHash('sha256').update('arcade/player/v1/' + token).digest('hex') : null
  const name = typeof message.nickname === 'string' ?
    [...message.nickname.replace(/[\p{Cc}\p{Cf}<>]/gu,'').trim()].slice(0,16).join('') : ''
  return {id, name}
}
function summary(rows) {
  let wins = 0, draws = 0, streak = 0, best = 0, high = 0n
  for (const { outcome, score } of rows) {
    if (outcome === 'W') {
      wins++
      best = Math.max(best, ++streak)
    } else {
      if (outcome === 'D') draws++
      streak = 0
    }
    if (BigInt(score) > high) high = BigInt(score)
  }
  const firstNonWin = rows.findIndex(r=>r.outcome!=='W')
  return { games:rows.length, wins, draws, losses:rows.length-wins-draws,
    streak:firstNonWin < 0 ? rows.length : firstNonWin,
    best, high:String(high), recent:rows.slice(0,5).map(r=>r.outcome) }
}

// Collect only server-sealed frames. No database awaits in the simulation loop.
class Recording {
  constructor() {
    this.id = randomUUID()
    this.data = Buffer.alloc(8192)
    this.size = 0
  }
  append(a,b) {
    if (!this.data) return
    if (this.size >= maxBytes) { this.data = null; return }
    if (this.size === this.data.length) this.data = Buffer.concat([this.data,Buffer.alloc(this.size)])
    this.data[this.size++] = a
    this.data[this.size++] = b
  }
  finish(room, state) {
    const scores=[], lines=[], bonuses=[]
    for (let i=0; i<2; i++) {
      const at=6 + i*state[5]
      const total=BigInt(state[at+61])+(BigInt(state[at+62])<<32n)+BigInt(state[at+63])
      scores.push(String(total > 0xffffffffffffffffn ? 0xffffffffffffffffn : total))
      lines.push(state[at+60])
      bonuses.push(state[at+63])
    }
    return {id:this.id, time:Date.now(), winner:state[4], players:room.players.map(p=>p.player.id),
      details:{version:state[0], seed:room.seed, flags:room.flags, ruleset:room.ruleset, ticks:state[3],
        names:room.names, scores, bonuses, lines},
      bytes:this.data?.subarray(0,this.size)}
  }
}

function makeStore(query) {
  const table='arcade_private.orbit_duels'
  const mine='(player_a=$1 or player_b=$1)'
  const stats=`select case when winner=3 then 'D' when (winner=1)=(player_a=$1) then 'W' else 'L' end as outcome,
    details->'scores'->>(case when player_a=$1 then 0 else 1 end) as score from ${table} where ${mine}`
  return {
    async name(player) {
      if (!player.id || !player.name) return
      await query(`insert into arcade_private.players (id,nickname) values ($1,$2)
        on conflict (id) do update set nickname=excluded.nickname,updated_at=now()
        where arcade_private.players.nickname <> excluded.nickname`,[player.id,player.name], 'name')
    },
    async record({id,time,players,winner,details,bytes}) {
      if (!players[0] || !players[1] || players[0] === players[1] || !winner) return false
      const replay=bytes ? (await pack(bytes)).toString('base64') : null
      await query(`insert into ${table}(id,finished_at,player_a,player_b,winner,details,replay)
        values ($1,$2,$3,$4,$5,$6::text::jsonb,$7) on conflict(id) do nothing`,
        [id,new Date(time).toISOString(),...players,winner,JSON.stringify(details),replay], 'record')
      return true
    },
    async stats(id, rival) {
      const extra=rival ? ' and (player_a=$2 or player_b=$2)' : ''
      return summary(await query(stats + extra + ' order by finished_at desc,id desc',rival?[id,rival]:[id], 'stats'))
    },
    async history(id, offset=0) {
      const page=await query(`select id, (extract(epoch from finished_at)*1000)::bigint::text as time,
        case when player_a=$1 then 0 else 1 end as seat,winner,details,replay is not null as playable
        from ${table} where ${mine} order by finished_at desc,id desc limit 11 offset $2`,[id,offset], 'history')
      return {stats:await this.stats(id), more:page.length>10, rows:page.slice(0,10).map(r=>({...r,time:Number(r.time)}))}
    },
    async replay(id, game) {
      if (!validId.test(game)) return null
      const [row]=await query(`select details,replay from ${table} where ${mine} and id=$2`,[id,game], 'replay')
      if (!row?.replay) return null
      const raw=await unpack(Buffer.from(row.replay,'base64'),{maxOutputLength:maxBytes})
      return {...row.details,online:true,packed:raw.toString('base64')}
    },
    async cpu(id, counter) {
      if (counter) {
        const {kind,games,wins}=counter
        if (![kind,games,wins].every(Number.isSafeInteger) || kind<0 || kind>=30 ||
            wins<0 || games<wins || games>2147483647) throw Error('Invalid CPU totals')
        await query(`insert into arcade_private.orbit_cpu as c (player,kind,games,wins) values ($1,$2,$3,$4)
          on conflict(player,kind) do update set games=greatest(c.games,excluded.games),
          wins=greatest(c.wins,excluded.wins)`,[id,kind,games,wins], 'counter')
      }
      return query('select kind,games,wins from arcade_private.orbit_cpu where player=$1 order by kind',[id], 'cpu')
    }
  }
}

// On hosts without IPv6, a private server token can authorize fixed operations
// over the Supabase Data API. SQL text and client-supplied operations never cross it.
function dataApi({ref,key,token}, send=fetch) {
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key) ||
      !/^[0-9a-f]{64}$/.test(token)) throw Error('Invalid Orbit Data API configuration')
  const endpoint = 'https://' + ref + '.supabase.co/rest/v1/rpc/twin_orbit_v1'
  return async function request(_sql, args, op) {
    const response = await send(endpoint, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(5500),
      headers:{'content-type':'application/json', apikey:key, 'x-orbit-token':token},
      body:JSON.stringify({op,args}),
    })
    if (!response.ok) throw Error('Orbit Data API status ' + response.status)
    const rows = await response.json()
    if (!Array.isArray(rows)) throw Error('Unexpected Orbit Data API response')
    return rows
  }
}

function connectStore(url=process.env.ORBIT_DATABASE_URL, api=process.env.ORBIT_SUPABASE) {
  if (api) {
    let request
    try { request = dataApi(JSON.parse(api)) }
    catch {
      console.warn('Invalid ORBIT_SUPABASE, using local records only')
      return null
    }
    request(null, [], 'ready').then(rows => {
      if (!rows[0]?.ready) throw Error()
      console.log('Orbit records ready (HTTPS)')
    }).catch(() => console.warn('Orbit Data API check failed'))
    return makeStore(request)
  }
  if (!url) return null
  let db
  try {
    const address = new URL(url)
    if (!['postgres:', 'postgresql:'].includes(address.protocol) || !address.hostname) throw Error()
    db = require('postgres')(url,{max:3,prepare:false,connect_timeout:5,idle_timeout:30,
      ssl:{rejectUnauthorized:true},onnotice:()=>{},connection:{statement_timeout:6000}})
  } catch {
    console.warn('Invalid ORBIT_DATABASE_URL, using local records only')
    return null
  }
  let setup
  const init=()=>setup ??= db.unsafe(schema).simple().then(()=>true).catch(err=>{setup=null;throw err})
  const store=makeStore(async (sql,args)=>{await init();return db.unsafe(sql,args)})
  store.close=()=>db.end({timeout:4})
  init().then(()=>console.log('Orbit records ready')).catch(()=>console.warn('Orbit database initialization failed'))
  return store
}
module.exports={identity,Recording,makeStore,connectStore,schema,summary,dataApi}
