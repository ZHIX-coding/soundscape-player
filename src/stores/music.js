import { computed, ref, watch, onScopeDispose } from 'vue'
import { openSpectrum } from '../soundfield'
import { defineStore } from 'pinia'
import { songs } from '../data/songs'
import { createId, read, save, isRecord } from '../persistence'
const catalog = computed(() => new Map(songs.map((s) => [s.id, s])))
function validIds(value) {
  return Array.isArray(value) ? [...new Set(value.filter((id) => catalog.value.has(id)))] : []
}
export const useMusic = defineStore('music', () => {
  const state = read('collection', {})
  // Missing at startup is different from a deliberate deletion during this session.
  const unavailable = new Map()
  function restoreIds(key, raw) {
    if (!Array.isArray(raw)) return []
    const unique = [...new Set(raw.filter((id) => typeof id === 'string' && id))]
    const missing = [...unique.entries()].filter(([, id]) => !catalog.value.has(id))
    if (missing.length) unavailable.set(key, missing)
    return validIds(unique)
  }
  function storedIds(key, ids) {
    if (!unavailable.has(key)) return ids
    const result = [...ids]
    for (const [index, id] of unavailable.get(key)) {
      if (!catalog.value.has(id)) result.splice(index, 0, id)
    }
    return result
  }
  const favorites = ref(restoreIds('favorites', state?.favorites))
  const lists = ref(
    (Array.isArray(state?.lists) ? state.lists : [])
      .filter((p) => isRecord(p) && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        ...p,
        theme: typeof p.theme === 'string' ? p.theme : '',
        songIds: restoreIds(p.id, p.songIds),
        description: typeof p.description === 'string' ? p.description : '',
      })),
  )
  const message = ref('')
  let timeout
  function notify(text) {
    message.value = text
    clearTimeout(timeout)
    timeout = setTimeout(() => (message.value = ''), 3200)
  }
  const collectionSaved = ref(true)
  watch(
    [favorites, lists],
    () => {
      const stored = unavailable.size
        ? lists.value.map((list) => ({ ...list, songIds: storedIds(list.id, list.songIds) }))
        : lists.value
      collectionSaved.value = save('collection', {
        favorites: storedIds('favorites', favorites.value),
        lists: stored,
      })
      // Actions may post a success message after this synchronous watcher runs.
      if (!collectionSaved.value)
        queueMicrotask(() => {
          if (!collectionSaved.value) notify('浏览器存储不可用，本次更改仅在当前页面保留')
        })
    },
    { deep: true, flush: 'sync' },
  )
  function favorite(id) {
    const liked = favorites.value.includes(id)
    notify(liked ? '已取消收藏' : '已添加到我喜欢的音乐')
    favorites.value = liked ? favorites.value.filter((x) => x !== id) : [...favorites.value, id]
  }
  function putList(id, name, description, theme = '', initial = []) {
    name = name.trim()
    if (!name) return '请输入歌单名称'
    if (name.length > 24) return '歌单名称最多 24 个字符'
    if (lists.value.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase()))
      return '已有同名歌单，请换一个名称'
    const list = lists.value.find((p) => p.id === id)
    if (list) Object.assign(list, { name, theme, description: description.trim() })
    else
      lists.value.push({
        id: createId(),
        name,
        theme,
        description: description.trim(),
        songIds: validIds(initial),
      })
    notify(list ? '已保存歌单' : '已创建歌单')
    return ''
  }
  function pinList(id) {
    const list = lists.value.find((item) => item.id === id)
    if (list) list.pinned = !list.pinned
  }
  function moveList(id, delta) {
    const list = lists.value.find((item) => item.id === id)
    if (!list) return
    const order = [...lists.value].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
    const from = order.indexOf(list)
    const group = order.filter((item) => !!item.pinned === !!list.pinned)
    const to = Math.max(0, Math.min(group.length - 1, group.indexOf(list) + delta))
    const target = order.indexOf(group[to])
    order.splice(from, 1)
    order.splice(target, 0, list)
    lists.value = order
  }
  function add(id, songId) {
    const p = lists.value.find((x) => x.id === id)
    if (!p) return
    if (p.songIds.includes(songId)) {
      notify('这首歌已在歌单中')
      return
    }
    p.songIds.push(songId)
    notify('已加入「' + p.name + '」')
  }
  return { favorites, lists, collectionSaved, message, notify, favorite, putList, pinList, moveList, add }
})
export const usePlayer = defineStore('player', () => {
  const music = useMusic()
  const old = read('player', {})
  const queue = ref(validIds(old?.queue))
  const queuedTracks = computed(() =>
    queue.value.map((id) => catalog.value.get(id)).filter(Boolean),
  )
  const savedEmptyQueue = Array.isArray(old?.queue) && old.queue.length === 0
  if (!queue.value.length && !savedEmptyQueue) queue.value = songs.map((s) => s.id)
  const id = ref(queue.value.includes(old?.id) ? old.id : queue.value[0])
  const song = computed(() => catalog.value.get(id.value))
  const audio = new Audio()
  audio.preload = 'metadata'
  const playing = ref(false),
    position = ref(id.value && old?.id === id.value ? Math.max(0, Number(old?.position) || 0) : 0),
    duration = ref(song.value?.duration ?? 0)
  const volume = ref(Math.min(1, Math.max(0, Number.isFinite(old?.volume) ? old.volume : 0.7)))
  let savedVolume =
    volume.value || (old?.savedVolume > 0 && old.savedVolume <= 1 ? Number(old.savedVolume) : 0.7)
  const modes = ['顺序播放', '随机播放', '单曲循环', '列表循环']
  const mode = ref(modes.includes(old?.mode) ? old.mode : modes[0])
  const counts = read('listenCounts', {})
  const listenCounts = ref(isRecord(counts) ? counts : {})
  let counted = false,
    heard = 0,
    lastPosition = 0
  const recent = ref(validIds(read('recentTracks', [])).slice(0, 80))
  function clearRecent() {
    listenCounts.value = {}
    save('listenCounts', {})
    recent.value = []
    save('recentTracks', [])
  }
  const previous = Array.isArray(old?.previous)
    ? old.previous.filter((key) => queue.value.includes(key)).slice(-80)
    : []
  const pending = ref(
    validIds(old?.pending).filter((key) => queue.value.includes(key) && key !== id.value),
  )
  const source = ref(typeof old?.source === 'string' ? old.source : old?.queue ? '' : '发现')
  const interruption = ref(
    queue.value.includes(old?.interruption?.id) && old.interruption.id !== id.value
      ? {
          id: old.interruption.id,
          temporary: old.interruption.temporary === true,
          position: Number.isFinite(old.interruption.position)
            ? Math.max(0, old.interruption.position)
            : 0,
        }
      : null,
  )
  const priorSlots = new Map(
    Array.isArray(old?.priorSlots)
      ? old.priorSlots.filter((pair) => Array.isArray(pair) && pending.value.includes(pair[0]))
      : [],
  )
  const heardRound = new Set(validIds(old?.round).filter((key) => queue.value.includes(key)))
  let forward = validIds(old?.forward).filter((key) => queue.value.includes(key))
  function resetRound() {
    heardRound.clear()
    forward = []
    if (id.value) heardRound.add(id.value)
  }
  if (id.value) heardRound.add(id.value)
  function shuffled(q) {
    let choices = q.filter((key) => !heardRound.has(key) && key !== id.value)
    if (!choices.length) {
      resetRound()
      choices = q.filter((key) => key !== id.value)
    }
    const recentKeys = new Set(previous.slice(-Math.min(4, Math.max(0, q.length - 2))))
    const fresh = choices.filter((key) => !recentKeys.has(key))
    if (fresh.length) choices = fresh
    const artist = song.value?.artist
    const varied = choices.filter((key) => catalog.value.get(key)?.artist !== artist)
    if (varied.length) choices = varied
    return choices[Math.floor(Math.random() * choices.length)]
  }
  const seekVersion = ref(0)
  function persist() {
    save('player', {
      previous,
      savedVolume,
      round: [...heardRound],
      forward,
      pending: pending.value,
      source: source.value,
      interruption: interruption.value,
      priorSlots: [...priorSlots],
      queue: queue.value,
      id: id.value,
      volume: volume.value,
      mode: mode.value,
      position: position.value,
    })
  }
  let resumeAt = position.value,
    lastSecond = -1,
    mediaRevision = 0
  function checkpoint() {
    if (!song.value) return
    if (audio.readyState && !audio.ended && Number.isFinite(audio.currentTime))
      position.value = audio.currentTime
    persist()
  }
  function onVisibility() {
    if (document.hidden) checkpoint()
  }
  window.addEventListener('pagehide', checkpoint)
  document.addEventListener('visibilitychange', onVisibility)
  onScopeDispose(() => {
    window.removeEventListener('pagehide', checkpoint)
    document.removeEventListener('visibilitychange', onVisibility)
  })
  function load() {
    if (!song.value) return
    mediaRevision++
    playing.value = false
    counted = false
    heard = lastPosition = 0
    audio.src = song.value.audio
    duration.value = song.value.duration
    audio.load()
  }
  audio.onseeking = () => {
    lastPosition = audio.currentTime
  }
  audio.onloadedmetadata = () => {
    if (!song.value || audio.readyState < HTMLMediaElement.HAVE_METADATA) return
    duration.value = audio.duration
    if (Number.isFinite(duration.value)) audio.currentTime = Math.min(resumeAt, duration.value)
    resumeAt = 0
  }
  audio.ontimeupdate = () => {
    if (!song.value || audio.readyState < HTMLMediaElement.HAVE_METADATA) return
    position.value = audio.currentTime
    const delta = position.value - lastPosition
    lastPosition = position.value
    if (playing.value && !audio.seeking && delta > 0 && delta < 2) heard += delta
    if (
      !counted &&
      playing.value &&
      duration.value > 0 &&
      heard >= Math.min(15, duration.value * 0.5)
    ) {
      counted = true
      listenCounts.value[id.value] = (Number(listenCounts.value[id.value]) || 0) + 1
      save('listenCounts', listenCounts.value)
    }
    const n = Math.floor(position.value)
    if (n !== lastSecond) {
      lastSecond = n
      persist()
    }
  }
  audio.onplaying = () => {
    if (!song.value || audio.paused || audio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return
    playing.value = true
    if (recent.value[0] !== id.value) {
      recent.value = [id.value, ...recent.value.filter((key) => key !== id.value)].slice(0, 80)
      save('recentTracks', recent.value)
    }
  }
  audio.onpause = () => {
    if (!audio.paused) return
    playing.value = false
    checkpoint()
  }
  audio.onerror = () => {
    if (!song.value || !audio.error) return
    playing.value = false
    music.notify('无法读取这首歌的音频，请重试或切换曲目')
  }
  async function play() {
    if (!song.value) return
    if (audio.error) {
      resumeAt = position.value
      load()
    }
    const revision = mediaRevision
    try {
      await audio.play()
    } catch (e) {
      if (revision === mediaRevision && e.name !== 'AbortError')
        music.notify('播放未成功，请再点一次播放或切歌')
    }
  }
  function stopPreview() {
    if (interruption.value?.temporary) {
      heardRound.delete(id.value)
      queue.value = queue.value.filter((key) => key !== id.value)
    }
    interruption.value = null
  }
  function previewTrack(key) {
    if (!catalog.value.has(key)) return
    if (key === id.value) return toggle()
    if (!id.value) return select(key, [key], '搜索单曲')
    const saved = interruption.value || { id: id.value, position: mediaTime() }
    stopPreview()
    if (key === saved.id)
      return select(key, undefined, '', { backward: true, start: saved.position })
    const temporary = !queue.value.includes(key)
    const result = select(key, undefined, '', { backward: true })
    interruption.value = { ...saved, temporary }
    persist()
    return result
  }
  function consumePending(next) {
    priorSlots.delete(next)
    pending.value = pending.value.filter((key) => key !== next)
  }
  function select(next, ids, origin = '', { backward = false, start = 0 } = {}) {
    if (!catalog.value.has(next)) return
    if (next !== id.value || ids?.length) stopPreview()
    if (ids?.length) {
      source.value = origin
      queue.value = validIds(ids)
      pending.value = []
      priorSlots.clear()
      previous.length = 0
      heardRound.clear()
      forward = []
    }
    if (mode.value === '随机播放') heardRound.add(next)
    forward = forward.filter((key) => key !== next)
    consumePending(next)
    if (!queue.value.includes(next)) queue.value.push(next)
    if (id.value !== next) {
      if (!ids?.length && !backward && id.value && queue.value.includes(id.value)) {
        previous.push(id.value)
        if (previous.length > 80) previous.shift()
      }
      id.value = next
      resumeAt = position.value = start
      load()
    }
    persist()
    return play()
  }
  function isSameQueue(ids) {
    return (
      Array.isArray(ids) &&
      ids.length === queue.value.length &&
      ids.every((key, i) => key === queue.value[i])
    )
  }
  function playFromList(key, tracks, { source: origin = '', expand = false } = {}) {
    const ids = tracks.map((track) => track.id)
    const keep = isSameQueue(ids)
    if (keep && key === id.value && playing.value) {
      if (!expand) toggle()
      return
    }
    if (origin) source.value = origin
    return select(key, keep ? undefined : ids, origin)
  }
  function toggle() {
    if (audio.error || audio.paused) play()
    else audio.pause()
  }
  function step(delta, ended = false) {
    const q = queue.value,
      idx = q.indexOf(id.value)
    if (!q.length) return
    if (delta > 0 && pending.value.length) return select(pending.value[0])
    const saved = interruption.value
    if (saved && q.includes(saved.id))
      return select(saved.id, undefined, '', { backward: delta < 0, start: saved.position })
    if (delta > 0 && mode.value === '随机播放' && forward.length) return select(forward.pop())
    if (delta < 0 && mode.value === '随机播放') {
      while (previous.length) {
        const prior = previous.pop()
        if (prior !== id.value && q.includes(prior)) {
          forward.push(id.value)
          return select(prior, undefined, '', { backward: true })
        }
      }
    }
    if (ended && mode.value === '单曲循环') {
      seek(0)
      return play()
    }
    if (ended && mode.value === '顺序播放' && idx === q.length - 1) {
      playing.value = false
      seek(0)
      return
    }
    const next =
      delta > 0 && mode.value === '随机播放' && q.length > 1
        ? shuffled(q)
        : q[(idx + delta + q.length) % q.length]
    if (next === id.value) seek(0)
    return select(next)
  }
  audio.onended = () => {
    if (!song.value || !audio.ended) return
    counted = false
    heard = lastPosition = 0
    step(1, true)
  }
  function seek(v) {
    seekVersion.value++
    const value = Math.min(duration.value, Math.max(0, Number(v) || 0))
    position.value = value
    if (audio.readyState) audio.currentTime = value
    else resumeAt = value
    persist()
  }
  function clearQueue() {
    mediaRevision++
    pending.value = []
    priorSlots.clear()
    previous.length = 0
    source.value = ''
    interruption.value = null
    queue.value = []
    id.value = undefined
    resetRound()
    playing.value = false
    position.value = 0
    duration.value = 0
    resumeAt = 0
    lastSecond = -1
    seekVersion.value++
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    persist()
  }
  function originalOrder() {
    // Undo pending moves in reverse insertion order. A neighbour may itself
    // have moved since the original slot was recorded.
    const original = [...queue.value]
    for (const [moved, anchor] of [...priorSlots].reverse()) {
      const index = original.indexOf(moved)
      if (index < 0) continue
      original.splice(index, 1)
      if (anchor !== false) {
        const at = original.indexOf(anchor)
        original.splice(at < 0 ? original.length : at, 0, moved)
      }
    }
    return original
  }
  function rebaseSlots(original) {
    // Rebase the remaining moves so the next cancellation also works after reload.
    const moved = new Set()
    for (const pendingKey of priorSlots.keys()) {
      const at = original.indexOf(pendingKey)
      if (at >= 0)
        priorSlots.set(pendingKey, original.slice(at + 1).find((k) => !moved.has(k)) ?? null)
      moved.add(pendingKey)
    }
  }
  function forgetSlots(removed) {
    // If a saved neighbour disappears, restore against the next surviving track.
    const lostAnchor = [...priorSlots.values()].some((anchor) => removed.has(anchor))
    const original = lostAnchor && originalOrder().filter((id) => !removed.has(id))
    for (const key of removed) priorSlots.delete(key)
    if (original) rebaseSlots(original)
  }
  function cancelNext(key) {
    if (!pending.value.includes(key)) return
    pending.value = pending.value.filter((k) => k !== key)
    if (priorSlots.has(key)) {
      const original = originalOrder()
      priorSlots.delete(key)
      const ids = queue.value.filter((k) => k !== key)
      const index = original.indexOf(key)
      if (index >= 0) {
        const next = original.slice(index + 1).find((k) => !priorSlots.has(k))
        ids.splice(next === undefined ? ids.length : ids.indexOf(next), 0, key)
      }
      rebaseSlots(original)
      queue.value = ids
    }
    persist()
    music.notify('已取消插播')
  }
  function playNext(key) {
    if (!catalog.value.has(key) || key === id.value) return
    if (!id.value) return select(key)
    const at = queue.value.indexOf(key)
    // false means newly inserted. Otherwise restore before the original neighbour (null for tail).
    if (!priorSlots.has(key)) priorSlots.set(key, at < 0 ? false : (queue.value[at + 1] ?? null))
    const ids = queue.value.filter((k) => k !== key)
    ids.splice(ids.indexOf(id.value) + 1, 0, key)
    queue.value = ids
    pending.value = [key, ...pending.value.filter((k) => k !== key)]
    persist()
    music.notify('下一首播放「' + catalog.value.get(key).title + '」')
  }
  function enqueue(key) {
    if (!catalog.value.has(key)) return
    if (queue.value.includes(key)) {
      music.notify('这首歌已在队列中')
      return
    }
    queue.value.push(key)
    if (!id.value) {
      id.value = key
      load()
    }
    music.notify('已加入播放队列')
    persist()
  }
  function forgetImports(ids) {
    const removed = new Set(ids)
    const keep = (key) => !removed.has(key)
    music.favorites = music.favorites.filter(keep)
    for (const list of music.lists)
      if (list.songIds.some((key) => removed.has(key))) list.songIds = list.songIds.filter(keep)
    recent.value = recent.value.filter(keep)
    for (const key of ids) delete listenCounts.value[key]
    save('listenCounts', listenCounts.value)
    save('recentTracks', recent.value)
    for (const key of ids) priorSlots.delete(key)
    if (removed.has(interruption.value?.id) || removed.has(id.value)) interruption.value = null
    pending.value = pending.value.filter(keep)
    forward = forward.filter(keep)
    for (const key of removed) heardRound.delete(key)
    for (let i = previous.length - 1; i >= 0; i--)
      if (removed.has(previous[i])) previous.splice(i, 1)
    const oldIndex = queue.value.indexOf(id.value)
    const next = queue.value.slice(oldIndex + 1).find(keep)
    queue.value = queue.value.filter(keep)
    if (removed.has(id.value)) {
      if (!queue.value.length) return clearQueue()
      const resume = playing.value
      id.value = pending.value[0] || next || queue.value[0]
      consumePending(id.value)
      heardRound.add(id.value)
      position.value = resumeAt = 0
      seekVersion.value++
      load()
      if (resume) play()
    }
    persist()
  }
  function enqueueMany(ids) {
    const added = validIds(ids).filter((key) => !queue.value.includes(key))
    queue.value.push(...added)
    if (!id.value && added.length) {
      id.value = added[0]
      load()
    }
    persist()
    return added.length
  }
  function remove(key) {
    if (key === id.value) {
      music.notify('请先切换当前曲目')
      return
    }
    forgetSlots(new Set([key]))
    if (interruption.value?.id === key) interruption.value = null
    heardRound.delete(key)
    forward = forward.filter((k) => k !== key)
    pending.value = pending.value.filter((k) => k !== key)
    queue.value = queue.value.filter((x) => x !== key)
    persist()
  }
  function move(key, delta) {
    const ids = [...queue.value],
      index = ids.indexOf(key),
      next = index + delta
    if (index < 0 || next < 0 || next >= ids.length) return
    ids.splice(index, 1)
    ids.splice(next, 0, key)
    queue.value = ids
    persist()
  }
  function seekBy(delta) {
    if (!song.value || !duration.value) return
    seek(mediaTime() + delta)
  }
  function adjustVolume(delta) {
    const next = Math.round(Math.min(1, Math.max(0, volume.value + delta)) * 100) / 100
    volume.value = next
    music.notify(next === 0 ? '已静音' : '音量 ' + Math.round(next * 100) + '%')
  }
  function toggleMute() {
    if (volume.value > 0) {
      savedVolume = volume.value
      volume.value = 0
      music.notify('已静音')
    } else {
      volume.value = savedVolume > 0 ? savedVolume : 0.7
      music.notify('音量 ' + Math.round(volume.value * 100) + '%')
    }
  }
  function cycleMode() {
    mode.value = modes[(modes.indexOf(mode.value) + 1) % modes.length]
    music.notify(mode.value)
  }
  function mediaTime() {
    return audio.readyState ? audio.currentTime : position.value
  }
  watch(
    volume,
    (v) => {
      if (v > 0) savedVolume = v
      audio.volume = v
      persist()
    },
    { flush: 'sync' },
  )
  watch(
    mode,
    () => {
      resetRound()
      persist()
    },
    { flush: 'sync' },
  )
  audio.volume = volume.value
  load()
  return {
    queue,
    queuedTracks,
    source,
    interruption,
    previewTrack,
    pending,
    cancelNext,
    openSpectrum: () => openSpectrum(audio),
    mediaTime,
    id,
    song,
    playing,
    position,
    duration,
    volume,
    mode,
    modes,
    seekVersion,
    select,
    isSameQueue,
    playFromList,
    toggle,
    step,
    seek,
    seekBy,
    adjustVolume,
    toggleMute,
    cycleMode,
    clearQueue,
    enqueue,
    forgetImports,
    enqueueMany,
    playNext,
    recent,
    listenCounts,
    clearRecent,
    remove,
    move,
  }
})
