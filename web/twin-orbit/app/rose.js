import track from '../audio/opening-track.json' with {type:'json'}
import {savedRecording, concertAudio, motionTime} from '../audio/opening.js?stage=3'
import {relayStage} from '../view/relay.js?stage=3'

const $ = id => document.getElementById(id)
const show = track.performance
const clock = seconds => [Math.floor(seconds/60),Math.floor(seconds%60)].map(x=>String(x).padStart(2,'0')).join(':')
const message = text => { if ($('status').textContent !== text) $('status').textContent = text }
const stage = $('solo')
const relay = relayStage(stage,show)
const cues = show?.cues || []
let media,failed=false,raf,finishing=false,loaded=false
$('title').textContent=track.title
$('artist').textContent=track.artist+'  ×  '+(show?.actor || '장미 신사')
document.title=track.title+' · '+$('artist').textContent
stage.setAttribute('aria-label',$('artist').textContent+' 공연')
if(show?.poster)$('poster').src=new URL('../view/'+show.poster,import.meta.url)
$('length').textContent=clock(track.seconds)
$('time').max=track.seconds
$('source').textContent='쌍궤도  /  첫 곡'
document.body.dataset.release=track.release
document.body.dataset.concert=track.revision||track.id
function position(seconds) {
  $('at').textContent=clock(seconds)
  $('time').value=seconds
  $('time').style.setProperty('--pos',seconds/Number($('time').max)*100+'%')
  for(const cue of cues) {
    const active=seconds>=cue.seconds && seconds<cue.seconds+6
    $(cue.id).classList.toggle('active',active)
  }
}
function blocked() {
  failed=true
  message('음원을 열 수 없습니다. 게임에서 음원을 선택해 주세요.')
  relay.pause()
  for(const b of document.querySelectorAll('button')) b.disabled=true
  $('time').disabled=true
}
function update() {
  cancelAnimationFrame(raf)
  if(!media||failed)return
  const active=!media.paused&&!media.ended&&!media.seeking
  const seconds=media.currentTime,t=motionTime(track,media)
  position(seconds)
  if(t!==null)relay.update(stage,t,active)
  else if(!loaded&&show)relay.update(stage,0,false)
  if(active){
    const cue=cues.find(c=>seconds>=c.seconds && seconds<c.seconds+6)
    message(!show||t===null?'음악 재생 중':relay.failed?'안무 미지원 · 음악 재생 중':cue?.title || '공연 중')
  }
  if(active||media.seeking||((t!==null||!loaded)&&!relay.settled))raf=requestAnimationFrame(update)
}
function start(time) {
  if(!media||failed)return
  if(Number.isFinite(time))media.currentTime=time
  finishing=false
  media.play().catch(error=>{
    if(error.name==='AbortError')return
    if(error.name==='NotAllowedError')message('공연 시작을 눌러 주세요.')
    else blocked()
  })
  update()
}
for(const cue of cues){
  const button=document.createElement('button'),time=document.createElement('time')
  button.id=cue.id
  button.disabled=true
  time.textContent=clock(cue.seconds)
  button.append(time,cue.title)
  button.onclick=()=>start(cue.seconds)
  $('cues').append(button)
  const mark=document.createElement('i')
  mark.style.left=cue.seconds/track.seconds*100+'%'
  $('pins').append(mark)
}
$('time').disabled=true
async function setup(){
  const file=await savedRecording(track)
  const url=file?URL.createObjectURL(file):track.source
  if(!url)return blocked()
  if(file){
    $('source').textContent='쌍궤도  /  내 음원'
    addEventListener('pagehide',e=>{if(!e.persisted)URL.revokeObjectURL(url)})
  }
  media=concertAudio(track,url,{failed:blocked,ended:()=>{
    finishing=true
    $('play').textContent='▶　다시 보기'
    message('공연이 끝났습니다.')
    update()
  }})
  document.body.append(media)
  media.onloadedmetadata=()=>{
    loaded=true
    $('time').max=media.duration
    $('length').textContent=clock(media.duration)
    $('time').disabled=false
    for(const c of cues)$(c.id).disabled=motionTime(track,media)===null
    if(motionTime(track,media)===null){relay.stop();$('cues').hidden=true}
    if(media.paused)message('재생 준비 완료')
    update()
  }
  media.onplaying=()=>{
    $('play').textContent='Ⅱ　일시정지'
    update()
  }
  media.onpause=()=>{
    if(!media.ended&&!finishing){
      $('play').textContent='▶　이어 보기'
      message('일시정지')
    }
    update()
  }
  media.onseeking=media.onseeked=update
  $('play').onclick=()=>media.paused?start(media.ended?0:undefined):media.pause()
  $('reset').onclick=()=>start(0)
  $('mute').onclick=()=>{
    media.muted=!media.muted
    $('mute').setAttribute('aria-pressed',media.muted)
    $('mute').setAttribute('aria-label',$('mute').title=media.muted?'소리 켜기':'음소거')
  }
  $('time').oninput=()=>{media.currentTime=Number($('time').value);update()}
  $('play').disabled=$('reset').disabled=false
  message('버튼을 누르면 음악과 춤이 시작됩니다.')
  document.addEventListener('visibilitychange',()=>{ if(document.hidden)media.pause() })
  document.addEventListener('keydown',e=>{
    if(e.target.matches('button,input')||e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code==='Space'){e.preventDefault();$('play').click()}
    if(['ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault()
      media.currentTime=Math.min(track.seconds,Math.max(0,media.currentTime+(e.code==='ArrowLeft'?-5:5)))
    }
  })
  update()
}
setup().catch(blocked)
