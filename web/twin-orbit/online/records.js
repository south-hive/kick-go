import { goalFor } from '../game/rules.js?burst=1'
// Personal match book. Identity is separate from names, recorded inputs and invitations.
const $ = id => document.getElementById(id)
const clean = value => [...String(value || '').replace(/[\p{Cc}\p{Cf}<>]/gu, '').trim()].slice(0,16).join('')
const modes = ['공방전','나란히','모아치기']
const mode = flags => flags & 256 ? 2 : flags & 1 ? 0 : 1
const label = flags => (flags & 64 ? '7종' : '6종') + ' · ' + modes[mode(flags)] + (goalFor(flags) ? ' · ' + goalFor(flags).label : '')
const outcome = (winner, seat) => winner === 3 ? 'D' : winner === seat + 1 ? 'W' : 'L'
const resultName = {W:'승',D:'무',L:'패'}
const points = n => BigInt(n).toLocaleString()
const shortStats = s => s.wins+'승 '+s.losses+'패 '+s.draws+'무'
function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')
}
export function serverUrl() {
  const url = new URL('/ws/twin-orbit', window.KICK_GO_SERVER || location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url
}
export function playerNames(names, cpu = '') {
  return [clean(names?.[0]) || '1P', cpu || clean(names?.[1]) || '2P']
}
function element(tag, text, parent, className='') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = className
  parent.append(el)
  return el
}
function button(text, parent, click) {
  const b = element('button',text,parent)
  b.onclick = click
  return b
}
function totals(rows) {
  let wins=0, losses=0, best=0, streak=0, run=0, high=0n
  for(const [i,row] of rows.entries()) {
    const r=outcome(row.winner,row.seat)
    if(r==='W') {
      wins++
      best=Math.max(best,++run)
      if(i===streak) streak++
    } else {
      if(r==='L') losses++
      run=0
    }
    const score=BigInt(row.details.scores[row.seat])
    if(score>high) high=score
  }
  return {games:rows.length,wins,losses,draws:rows.length-wins-losses,best,streak,high:String(high)}
}
function request(identity, params) {
  return new Promise(resolve=>{
    let ws, timer
    const finish = value => {
      clearTimeout(timer)
      resolve(value)
      ws?.close()
    }
    try {
      const url=serverUrl()
      if(url.protocol!=='wss:' && url.host!==location.host) return finish(null)
      ws=new WebSocket(url)
      timer=setTimeout(()=>finish(null),7000)
      ws.onopen=()=>ws.send(JSON.stringify({type:'records',...identity,...params}))
      ws.onmessage=e=>{
        const reply=JSON.parse(e.data)
        finish(reply.type==='book' && reply.available ? reply.data : null)
      }
      ws.onclose=()=>finish(null)
    } catch {finish(null)}
  })
}

// Local PvP replay blobs are kept out of synchronous localStorage.
function archive() {
  let opening
  const memory = new Map()
  async function run(method, ...args) {
    try {
      opening ??= new Promise((resolve,reject)=>{
        const req=indexedDB.open('orbit.duels',1)
        req.onupgradeneeded=()=>req.result.createObjectStore('replays')
        req.onsuccess=()=>resolve(req.result)
        req.onerror=reject
      })
      const db=await opening
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('replays',method==='get'?'readonly':'readwrite')
        const req=tx.objectStore('replays')[method](...args)
        tx.oncomplete=()=>resolve(req.result)
        tx.onabort=reject
      })
    } catch {
      if(method==='put') memory.set(args[1],args[0])
      if(method==='delete') memory.delete(args[0])
      if(method==='get') return memory.get(args[0])
    }
  }
  return run
}

export function createRecords({modal, get, save, replay}) {
  let nickname=''
  try { nickname=clean(localStorage.getItem('arcade-nickname')) } catch {}
  const key=get('device',null)
  const token=/^[0-9a-f]{64}$/.test(key) ? key : randomId()
  if(token!==key) save('device',token)
  const identity=()=>({playerToken:token,nickname})
  const sync=params=>request(identity(),params)
  const cache=archive()
  let partner=clean(get('partner',''))
  const localNames = () => playerNames([nickname,partner])
  let cpu=get('cpuTotals',{})
  let history=get('duels',[])
  let tab='online'
  let page=0
  let generation=0
  function setName(value) {
    nickname=clean(value)
    try {localStorage.setItem('arcade-nickname',nickname)} catch {}
  }
  function finish(tape,state,names,seat,scores) {
    if(tape.demo || !state[4]) return
    if(tape.flags & 4) {
      const kind=((tape.flags & 64 ? 3 : 0)+mode(tape.flags))*5+((tape.flags>>3)&7)-1
      const prior=get('cpuTotals',cpu)
      const old=prior[kind] || {games:0,wins:0}
      const counter={kind,games:old.games+1,wins:old.wins+Number(state[4]===1)}
      cpu={...prior,[kind]:counter}
      save('cpuTotals',cpu)
      void sync({page:'cpu',counter})
      return
    }
    const id=tape.matchId || randomId()
    history=get('duels',history)
    if(history.some(row=>row.id===id)) return
    const details={names,scores:scores.map(String),flags:tape.flags,seed:tape.seed,ticks:state[3],
      bonuses:[state[6+63],state[6+state[5]+63]],lines:[state[6+60],state[6+state[5]+60]]}
    const row={id,details,seat:seat??0,winner:state[4],online:!!tape.online,time:Date.now(),playable:true}
    history.unshift(row)
    // Keep summaries even after an old replay ages out of the device cache.
    const old=history.filter(r=>r.online===row.online && r.playable)[50]
    if(old) {old.playable=false;void cache('delete',old.id)}
    save('duels',history)
    void cache('put',{...tape,inputs:new Uint16Array(tape.inputs)},id)
  }
  async function watch(row, b) {
    b.disabled=true
    const current=generation
    let tape
    if(row.cloud) {
      tape=await sync({page:'replay',id:row.id})
      if(tape?.packed) {
        const raw=atob(tape.packed)
        delete tape.packed
        tape.inputs=Array.from({length:raw.length/2},(_,i)=>raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8))
      }
    }
    if(!tape?.inputs?.length) {
      tape=await cache('get',row.id)
      if(tape) tape.inputs=Array.from(tape.inputs)
    }
    if(!b.isConnected || current!==generation || !$('dialog').open) return
    if(!tape?.inputs?.length) {
      b.textContent='재생 불가'
      return
    }
    $('dialog').close()
    replay(tape)
  }
  function showCPU(list) {
    const items=Object.values(cpu).sort((a,b)=>a.kind-b.kind)
    if(!items.length) return element('p','컴퓨터와 한 판을 마치면 여기에 판수와 승수가 표시됩니다.',list)
    const table=element('table','',list)
    const header=element('tr','',table)
    for(const title of ['조각 · 방식 · 난이도','판수','승수']) element('th',title,header)
    for(const {kind,games,wins} of items) {
      const row=element('tr','',table)
      element('td',(kind>=15?'7종':'6종')+' · '+modes[Math.floor(kind/5)%3]+' · '+(kind%5+1)+'단계',row)
      element('td',games,row)
      element('td',wins,row)
    }
  }
  function showDuels(list,rows,stats,more) {
    if(!stats.games) return element('p','아직 완료한 대인전이 없습니다.',list)
    const panel=element('section','',list,'duelTotals')
    element('strong',stats.games+'전  '+shortStats(stats),panel)
    element('em','승률 '+(100*stats.wins/stats.games).toFixed(1)+'%',panel)
    element('small','현재 '+stats.streak+'연승 · 최고 '+stats.best+'연승 · 최고 '+points(stats.high)+'점',panel)
    for(const row of rows) {
      const {details:d,seat:i}=row
      const code=outcome(row.winner,i)
      const entry=element('div','',list,'duelRow')
      element('strong',resultName[code],entry,'outcome '+code)
      const line=element('div','',entry)
      element('b',d.names[i]+'  vs  '+d.names[1-i],line)
      const lineRace = goalFor(d.flags)?.lines
      const value = k => lineRace ? d.lines[k] + '줄' : points(d.scores[k])
      element('div',value(i)+'  :  '+value(1-i),line,'duelScore')
      const date=new Date(row.time).toLocaleString('ko-KR',{dateStyle:'short',timeStyle:'short'})
      element('div',date+' · '+label(d.flags),line)
      const info=element('details','',line)
      element('summary','경기 정보',info)
      element('div',d.lines[i]+'줄 / '+d.lines[1-i]+'줄 · '+Math.floor(d.ticks/60)+'초',info)
      const detail = goalFor(d.flags) ? '점수 ' + points(d.scores[i]) + ' / ' + points(d.scores[1-i])
        : '생존 보너스 '+d.bonuses[i]+' / '+d.bonuses[1-i]
      element('div',detail+' · 도구 '+(d.flags&2?'켜짐':'꺼짐'),info)
      element('div','시드 '+d.seed,info)
      const play=button(row.playable?'▶ 재생':'기록만',entry,()=>watch(row,play))
      play.disabled=!row.playable
    }
    if(page || more) {
      const pager=element('div','',list,'actions')
      if(page) button('이전',pager,()=>{page--;render()})
      if(more) button('다음',pager,()=>{page++;render()})
    }
  }
  async function render() {
    const list=$('matches'), status=$('recordStatus')
    const g=++generation
    for(const b of document.querySelectorAll('[data-book]')) b.setAttribute('aria-pressed',b.dataset.book===tab)
    $('partnerField').hidden=tab!=='local'
    list.replaceChildren()
    status.textContent=tab==='local'?'이 기기 · 1P 기준':'서버 확인 중…'
    const rows=history.filter(r=>r.online===(tab==='online'))
    if(tab==='cpu') showCPU(list)
    else showDuels(list,rows.slice(page*10,page*10+10),totals(rows),rows.length>(page+1)*10)
    if(tab==='local') return
    const data=await sync({page:tab==='cpu'?'cpu':'history',offset:page*10})
    if(g!==generation || !list.isConnected) return
    if(!data) {status.textContent='기기 기록 · 서버 전적 미연결';return}
    if(tab==='cpu') {
      cpu=get('cpuTotals',cpu)
      for(const c of data) if((cpu[c.kind]?.games??0)<c.games) cpu[c.kind]=c
      // Upload only counters that advanced while the server was unreachable.
      for(const counter of Object.values(cpu)) {
        if(!data.some(c=>c.kind===counter.kind && c.games>=counter.games))
          void sync({page:'cpu',counter})
      }
      save('cpuTotals',cpu)
      status.textContent='종류별 누적 · 판수와 승수만 저장'
      list.replaceChildren()
      showCPU(list)
    } else {
      status.textContent='서버 확정 전적'
      list.replaceChildren()
      showDuels(list,data.rows.map(row=>({...row,cloud:true})),data.stats,data.more)
      if(!page && rows.length) {
        const local=button('기기에 남은 전적 보기',list,()=>{
          generation++
          status.textContent='이 기기에 남은 온라인 기록'
          list.replaceChildren()
          showDuels(list,rows,totals(rows),false)
        })
        local.className='localArchive'
      }
    }
  }
  function book() {
    cpu=get('cpuTotals',cpu)
    history=get('duels',history)
    page=0
    modal('<div id="book"><h2>내 전적</h2><label for="playerName">닉네임</label><input id="playerName" maxlength="16" placeholder="이름 입력" autocomplete="off">' +
      '<div id="partnerField" hidden><label for="partner">한 기기 2P</label><input id="partner" maxlength="16" placeholder="2P"></div>' +
      '<div class="seg"><button data-book="online">온라인</button><button data-book="local">한 기기</button><button data-book="cpu">컴퓨터</button></div>' +
      '<div id="recordStatus" role="status"></div><section id="matches"></section></div>',[['닫기',()=>{},'bookClose']])
    $('playerName').value=nickname
    $('playerName').oninput=e=>setName(e.target.value)
    $('partner').value=partner
    $('partner').oninput=e=>{partner=clean(e.target.value);save('partner',partner)}
    for(const b of document.querySelectorAll('[data-book]')) b.onclick=()=>{tab=b.dataset.book;page=0;render()}
    render()
  }
  function matchup(data,seat) {
    const el=$('rivalStats')
    if(!el) return
    const {totals,duels}=data
    el.replaceChildren()
    element('div','나 '+shortStats(totals[seat])+' · 상대 '+shortStats(totals[1-seat]),el)
    const series=seat?{...duels,wins:duels.losses,losses:duels.wins}:duels
    const recent=duels.recent.map(r=>resultName[seat?({W:'L',L:'W',D:'D'})[r]:r]).join(' ')
    element('em',duels.games?'상대 전적 '+shortStats(series)+' · 최근 '+recent:'첫 대결',el)
  }
  return {identity,setName,localNames,finish,book,matchup}
}
