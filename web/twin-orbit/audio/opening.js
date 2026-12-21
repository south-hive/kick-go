// Store a single user-selected recording in this browser, outside preferences,
// replays and the game server. Storage failures still allow session playback.
function recording(key, action, file) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('twin-orbit-music', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('songs')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('songs', action === 'get' ? 'readonly' : 'readwrite')
      const songs = tx.objectStore('songs')
      const result = action === 'put' ? songs.put(file, key) : songs[action](key)
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

export function openingAudio(onSelect, source, track) {
  document.body.dataset.release = track.release
  document.body.dataset.concert = track.revision || track.id
  const idle = source ? '대전 시작 시 배경음악 자동 재생' : '음원이 없으면 기본 음악으로 시작해요.'
  const $ = id => document.getElementById(id)
  const input = $('openingFile')
  const pick = $('openingPick')
  const remove = $('openingRemove')
  const status = $('openingStatus')
  const label = $('openingCredit')
  label.textContent = track.artist + ' · ' + track.title + (track.credit ? ' ↗' : '')
  if (track.credit) label.href = track.credit
  input.setAttribute('aria-label', track.title + ' 음원')
  status.textContent = idle
  pick.textContent = source ? '♫ 내 음원으로 변경' : '♫ 음원 선택'
  let url, revision = 0, filename = ''
  function update(file) {
    if (url) URL.revokeObjectURL(url)
    url = file && URL.createObjectURL(file)
    filename = file?.name || ''
    pick.textContent = url ? '♫ 음원 변경' : source ? '♫ 내 음원으로 변경' : '♫ 음원 선택'
    remove.hidden = !url
    status.textContent = url ? '첫 곡 준비 완료 · 이 브라우저에 저장됨' : idle
    status.title = filename
  }
  savedRecording(track).then(file => {
    if (file && !revision) update(file)
  }).catch(() => {}) // Private browsing may disable IndexedDB.

  async function choose(file) {
    const job = ++revision
    if (file) {
      const sample = new Audio()
      const temp = URL.createObjectURL(file)
      const playable = await new Promise(resolve => {
        sample.preload = 'metadata'
        sample.onloadedmetadata = () => resolve(Number.isFinite(sample.duration) && sample.duration > 0)
        sample.onerror = () => resolve(false)
        sample.src = temp
      })
      URL.revokeObjectURL(temp)
      if (job !== revision) return
      if (!playable || file.type.startsWith('video/')) {
        status.textContent = '재생할 수 없어요. MP3나 FLAC 음원을 선택해 주세요.'
        return
      }
    }
    update(file)
    if (file) onSelect()
    status.textContent = file ? '음원 저장 중…' : '음원 해제 중…'
    try {
      await recording(track.id, file ? 'put' : 'delete', file)
      if (job === revision) status.textContent = file ? '첫 곡 준비 완료 · 이 브라우저에 저장됨' : idle
    } catch {
      if (job === revision) status.textContent = file ? '첫 곡 준비 완료 · 이 탭에서만 재생' : '이 탭에서 해제됨 · 저장소 삭제 실패'
    }
  }
  pick.onclick = () => input.click()
  input.onchange = () => {
    const file = input.files[0]
    input.value = ''
    if (file) choose(file)
  }
  remove.onclick = () => choose(null)
  return {
    get url() { return url },
    get filename() { return filename },
  }
}

// Both players resolve the same browser override, audio clock and silent take.
export function savedRecording(track) {
  return recording(track.id, 'get').catch(() => null)
}

export function concertAudio(track, src, {ended, failed} = {}) {
  const media = new Audio()
  media.id = 'roseAudio'
  media.volume = track.volume
  media.preload = 'auto'
  media.onended = ended || null
  media.onerror = failed || null
  media.dataset.track = track.id
  media.src = src
  return media
}

export function motionTime(track, media) {
  if (!track.performance || !media || Math.abs(media.duration - track.seconds) >= .65 ||
      !Number.isFinite(media.duration)) return null
  return media.currentTime
}
