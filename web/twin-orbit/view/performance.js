import trackData from '../audio/opening-track.json' with { type:'json' }
import { relayStage } from './relay.js?stage=3'
import { danceFrame, bandFrame } from './dance.js'

// A pre-rendered pose atlas keeps the original Radio model off the game thread.
// The stage uses the gap between the two wells. When there is enough height
// below the statistics it expands into that free space as well.
export function rosePerformance() {
  const arena = document.querySelector('.arena')
  const link = arena.querySelector('.link')
  const actor = document.createElement('i')
  actor.id = 'roseActor'
  actor.setAttribute('role','img')
  actor.setAttribute('aria-label','장미 신사')
  arena.append(actor)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const relay = relayStage(actor, trackData.performance)
  const poster = trackData.performance?.poster
  if (poster) {
    const src = new URL(poster,import.meta.url).href
    actor.style.setProperty('--opening-poster', 'url("' + src + '")')
    const pilot = document.getElementById('pilot')
    if (pilot && !reduced.matches) {
      pilot.parentNode.querySelector('source')?.remove()
      pilot.classList.add('openingPoster')
      pilot.src = src
    }
  }
  let info, lastFrame, preview
  function lobby(enabled) {
    cancelAnimationFrame(preview)
    relay.stop()
    if (!enabled || !trackData.performance || reduced.matches) return
    const box = document.querySelector('#roseIntro .roseStage')
    const start = performance.now()
    function loop(now) {
      if (reduced.matches) { relay.stop(); return }
      relay.update(box, (trackData.performance.preview + (now-start)/1000) % trackData.seconds, true)
      preview = requestAnimationFrame(loop)
    }
    loop(start)
  }
  function place() {
    if (!info?.isConnected || !arena.offsetWidth) return
    const rect = arena.getBoundingClientRect()
    const zoom = rect.width / arena.offsetWidth
    const left = arena.querySelector('#p0 .board').getBoundingClientRect()
    const right = arena.querySelector('#p1 .board').getBoundingClientRect()
    const stats = info.getBoundingClientRect()
    const last = [...info.children].filter(child => !child.hidden).at(-1)
    const gap = link.getBoundingClientRect()
    const floor = Math.min(left.bottom, right.bottom)
    const clearance = Math.max(last.getBoundingClientRect().bottom, gap.bottom)
    const room = (floor - clearance)/zoom
    const wide = stats.left >= left.right - 1 && room >= 132
    const x = wide ? left.right + 7*zoom : gap.left
    const width = wide ? right.left - x - 7*zoom : gap.width
    const top = wide ? clearance : Math.max(left.top, right.top, gap.bottom)
    const height = Math.min(262, width*1.23/zoom, (floor-top)/zoom - 6)
    actor.style.height = Math.max(1, Math.floor(height)) + 'px'
    actor.style.left = (x + width/2 - rect.left)/zoom + 'px'
    actor.style.top = ((top + floor)/2 - rect.top)/zoom + 'px'
    actor.classList.toggle('headliner', height*zoom >= 120)
  }
  const observer = new ResizeObserver(place)
  window.addEventListener('resize', place)
  window.addEventListener('orbit-layout', () => requestAnimationFrame(place))
  function perform(style, seconds, track, relayTime, playing) {
    if (!info?.isConnected) {
      info = document.querySelector('#p0 .info')
      if (!info) return
      observer.disconnect()
      for (const node of [arena,link,info,...info.children, ...arena.querySelectorAll('.board')]) observer.observe(node)
      place()
    }
    if (actor.dataset.style !== style) {
      actor.dataset.style = style
      lastFrame = null
    }
    actor.classList.toggle('openingStill', !!poster && relayTime !== null)
    if (relayTime !== null && !reduced.matches) relay.update(actor, relayTime, playing)
    else relay.stop()
    const dance = style === 'pop' ? danceFrame(seconds) : null
    const band = !dance && track ? bandFrame(track, seconds) : null
    const part = dance ? (dance.hook ? 'hook' : 'free') : band?.part ?? ''
    if (actor.dataset.part !== part) {
      actor.dataset.part = part
      lastFrame = null
    }
    const rows = dance?.hook ? 16 : 8
    const frame = reduced.matches ? 8 : dance?.frame ?? band?.frame ?? Math.floor(Math.max(0, seconds)*10)%64
    if (frame === lastFrame) return
    lastFrame = frame
    actor.style.backgroundPosition = (frame%8)*100/7 + '% ' + Math.floor(frame/8)*100/(rows-1) + '%'
  }
  perform.lobby = lobby
  perform.pause = relay.pause
  return perform
}
