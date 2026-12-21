// Transparent render of the original Rose Gentleman, baked in recording time.
// The video has no sound. Its clock always follows the selected player and is
// never read by the simulation, the network adapter or the replay recorder.
export function relayStage(actor, performance) {
  const canvas = document.createElement('canvas')
  canvas.width = performance?.width || 1
  canvas.height = performance?.height || 1
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'roseRelay'
  const ctx = canvas.getContext('2d', { alpha:true })
  let video, failed = false, checked = false, last = -1, starting = false
  function stop() {
    if (!video) return
    video.pause()
    canvas.remove()
    delete actor.dataset.relay
    delete actor.dataset.relayTime
    delete actor.dataset.model
    last = -1
  }
  function fallback() {
    failed = true
    stop()
  }
  function prepare() {
    video = document.createElement('video')
    video.muted = video.defaultMuted = video.playsInline = true
    video.preload = 'auto'
    video.disablePictureInPicture = true
    video.onerror = fallback
    // Blob URLs also seek on static hosts without byte-range support.
    fetch(new URL(performance.file, import.meta.url))
      .then(response => {
        if (!response.ok) throw Error('Stage HTTP ' + response.status)
        return response.blob()
      })
      .then(blob => {
        const url = URL.createObjectURL(blob)
        // Later seeks still read from this URL. Keep it for the page lifetime.
        addEventListener('pagehide', event => {
          if (!event.persisted) URL.revokeObjectURL(url)
        })
        video.src = url
      }).catch(fallback)
  }
  function update(target, seconds, running) {
    if (!performance || failed || !ctx || !Number.isFinite(seconds)) return
    try {
      if (!video) prepare()
      if (video.readyState < 1 || video.seeking) return
      const t = Math.max(0, Math.min(seconds, video.duration - .05))
      const delta = t - video.currentTime
      if (Math.abs(delta) > (running ? .12 : .009) && video.readyState >= 1) {
        video.currentTime = t
        return
      }
      if (running && video.paused && !starting && !video.ended) {
        starting = true
        video.play().catch(error => { if (error.name !== 'AbortError') fallback() })
          .finally(() => { starting = false })
      } else if (!running && !video.paused) video.pause()
      video.playbackRate = Math.abs(delta) < .025 ? 1 : Math.max(.9, Math.min(1.1, 1 + delta * .8))
      if (video.readyState < 2 || video.currentTime === last) return
      last = video.currentTime
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      // Some devices decode VP9 but discard its alpha plane. Keep the atlas
      // in that case instead of painting a solid rectangle over the stage.
      if (!checked) {
        if (ctx.getImageData(0, 0, 1, 1).data[3] > 20) return fallback()
        checked = true
      }
      if (canvas.parentNode !== target) target.append(canvas)
      if (target === actor) {
        actor.dataset.relay = performance.id
        actor.dataset.relayTime = last.toFixed(3)
        actor.dataset.model = performance.model
      }
    } catch { fallback() }
  }
  return {
    update, stop, pause() { video?.pause() },
    get settled() { return !performance || !ctx || failed || !!(last >= 0 && video && !video.seeking) },
    get failed() { return failed },
  }
}
