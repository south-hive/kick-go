import { youtube, practice, mv } from '../stages/show.js'
import { danceFrame, firstHook } from '../view/dance.js'

const $ = id => document.getElementById(id)
const withMV = new URLSearchParams(location.search).get('clip') === 'mv'
const offset = withMV ? 3 : 0
if (withMV) {
  $('alternate').href = './rose.html'
  $('alternate').textContent = '안무 영상으로 전환'
}
const canvas = $('solo')
const context = canvas.getContext('2d')
const message = text => { if ($('status').textContent !== text) $('status').textContent = text }
const sheets = ['free','show-0','show-1'].map(name => {
  const img = new Image()
  img.src = './view/rose-' + name + '.png'
  return img
})
const art = Promise.all(sheets.map(image=>image.decode()))
let player, animation, previous = -1
function draw(time) {
  const { hook, frame } = danceFrame(time + offset)
  const id = hook ? 64 + frame : frame
  if (id === previous) return
  previous = id
  canvas.dataset.part = hook ? 'hook' : 'free'
  const { width, height } = canvas
  context.clearRect(0,0,width,height)
  context.drawImage(sheets[Math.floor(id/64)], (id%8)*width, Math.floor(id%64/8)*height,
    width, height, 0, 0, width, height)
}
function update() {
  const seconds = player.getCurrentTime()
  draw(seconds)
  message(canvas.dataset.part === 'hook' ? '후렴　·　장미 신사의 16박 포인트 안무' : '자유 댄스　·　장미 신사')
  animation = requestAnimationFrame(update)
}
function play(start) {
  if (typeof start === 'number') player.seekTo(start,true)
  player.unMute()
  if (player.getVolume() === 0) player.setVolume(65)
  player.playVideo()
}
function unavailable() {
  cancelAnimationFrame(animation)
  message('공식 영상을 불러오지 못했습니다. 인터넷 연결과 YouTube 재생 설정을 확인해 주세요.')
}
art.then(()=>draw(0)).catch(unavailable)
Promise.all([youtube(), art]).then(([YT])=>{
  player = new YT.Player('player', {
    width:'100%',height:'100%',videoId:withMV ? mv : practice,
    playerVars:{playsinline:1,origin:location.origin,rel:0},
    events:{
      onReady() {
        player.setVolume(70)
        $('play').onclick = () => player.getPlayerState() === 1 ? player.pauseVideo() : play()
        $('reset').onclick = () => play(0)
        $('hook').onclick = () => play(firstHook-offset)
        for(const button of document.querySelectorAll('button')) button.disabled = false
        message('공연 시작을 누르면 노래와 춤이 함께 시작됩니다.')
      },
      onStateChange({ data }) {
        cancelAnimationFrame(animation)
        $('play').textContent = data === 1 ? 'Ⅱ 일시정지' : data === 2 ? '▶ 이어보기' : '▶ 공연 시작'
        if (data === 1) update()
        else if (data === 0) message('함께해 주셔서 고맙습니다. 장미 신사였습니다.')
        else if (data === 2) { draw(player.getCurrentTime()); message('일시정지') }
        else if (data === 3) message('영상을 불러오는 중입니다.')
      },
      onError:unavailable,
    },
  })
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && player.getPlayerState?.() === 1) player.pauseVideo()
  })
}).catch(unavailable)
