import { computed, ref, watch } from 'vue'
import { openSpectrum } from '../soundfield'
import { defineStore } from 'pinia'
import { songs } from '../data/songs'
import { read, save, isRecord } from '../persistence'
const catalog = computed(() => new Map(songs.map((s) => [s.id, s])))
function validIds(value) {
  return Array.isArray(value) ? [...new Set(value.filter((id) => catalog.value.has(id)))] : []
}
export const useMusic = defineStore('music', () => {
  const state = read('collection', {})
  const favorites = ref(validIds(state?.favorites))
  const lists = ref(
    (Array.isArray(state?.lists) ? state.lists : [])
      .filter((p) => isRecord(p) && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        ...p,
        theme: typeof p.theme === 'string' ? p.theme : '',
        songIds: validIds(p.songIds),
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
  watch(
    [favorites, lists],
    () => {
      if (!save('collection', { favorites: favorites.value, lists: lists.value }))
        notify('浏览器存储不可用，本次更改仅在当前页面保留')
    },
    { deep: true, flush: 'sync' },
  )
  function favorite(id) {
    const liked = favorites.value.includes(id)
    notify(liked ? '已取消收藏' : '已添加到我喜欢的音乐')
    favorites.value = liked ? favorites.value.filter((x) => x !== id) : [...favorites.value, id]
  }
  function putList(id, name, description, theme = '') {
    name = name.trim()
    if (!name) return '请输入歌单名称'
    if (name.length > 24) return '歌单名称最多 24 个字符'
    if (lists.value.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase()))
      return '已有同名歌单，请换一个名称'
    const list = lists.value.find((p) => p.id === id)
    if (list) Object.assign(list, { name, theme, description: description.trim() })
    else
      lists.value.push({
        id: crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2),
        name,
        theme,
        description: description.trim(),
        songIds: [],
      })
    notify(list ? '已保存歌单' : '已创建歌单')
    return ''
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
  return { favorites, lists, message, notify, favorite, putList, add }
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
  let savedVolume = volume.value > 0 ? volume.value : 0.7
  const modes = ['顺序播放', '随机播放', '单曲循环']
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
  let pending = validIds(old?.pending).filter(
    (key) => queue.value.includes(key) && key !== id.value,
  )
  const seekVersion = ref(0)
  function persist() {
    save('player', {
      previous,
      pending,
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
  function load() {
    if (!song.value) return
    mediaRevision++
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
    persist()
  }
  audio.onerror = () => {
    if (!song.value || !audio.error) return
    playing.value = false
    music.notify('无法读取这首歌的音频，请重试或切换曲目')
  }
  async function play() {
    if (!song.value) return
    if (audio.error) load()
    const revision = mediaRevision
    try {
      await audio.play()
    } catch (e) {
      if (revision === mediaRevision && e.name !== 'AbortError')
        music.notify('播放未成功，请再点一次播放或切歌')
    }
  }
  function select(next, ids, backward = false) {
    if (!catalog.value.has(next)) return
    if (ids?.length) {
      queue.value = validIds(ids)
      pending = []
      previous.length = 0
    }
    pending = pending.filter((key) => key !== next)
    if (!queue.value.includes(next)) queue.value.push(next)
    if (id.value !== next) {
      if (!backward && id.value && queue.value.includes(id.value)) {
        previous.push(id.value)
        if (previous.length > 80) previous.shift()
      }
      id.value = next
      resumeAt = 0
      position.value = 0
      load()
    }
    persist()
    return play()
  }
  function playFromList(key, tracks, { preserve = false, expand = false } = {}) {
    const ids = tracks.map((track) => track.id)
    const keep =
      (preserve && queue.value.length > 0) ||
      (ids.length === queue.value.length && ids.every((key, i) => key === queue.value[i]))
    if (keep && key === id.value && playing.value) {
      if (!expand) toggle()
      return
    }
    return select(key, keep ? undefined : ids)
  }
  function toggle() {
    if (audio.error || audio.paused) play()
    else audio.pause()
  }
  function step(delta, ended = false) {
    const q = queue.value,
      idx = q.indexOf(id.value)
    if (!q.length) return
    if (delta > 0 && pending.length) return select(pending.shift())
    if (delta < 0 && mode.value === '随机播放') {
      while (previous.length) {
        const prior = previous.pop()
        if (prior !== id.value && q.includes(prior)) return select(prior, undefined, true)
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
    const offset =
      delta > 0 && mode.value === '随机播放' && q.length > 1
        ? 1 + Math.floor(Math.random() * (q.length - 1))
        : delta
    const next = q[(idx + offset + q.length) % q.length]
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
    pending = []
    previous.length = 0
    queue.value = []
    id.value = undefined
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
  function playNext(key) {
    if (!catalog.value.has(key) || key === id.value) return
    if (!id.value) return select(key)
    const ids = queue.value.filter((k) => k !== key)
    ids.splice(ids.indexOf(id.value) + 1, 0, key)
    queue.value = ids
    pending = [key, ...pending.filter((k) => k !== key)]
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
    pending = pending.filter(keep)
    for (let i = previous.length - 1; i >= 0; i--)
      if (removed.has(previous[i])) previous.splice(i, 1)
    const oldIndex = queue.value.indexOf(id.value)
    const next = queue.value.slice(oldIndex + 1).find(keep)
    queue.value = queue.value.filter(keep)
    if (removed.has(id.value)) {
      if (!queue.value.length) return clearQueue()
      const resume = playing.value
      id.value = next || queue.value[0]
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
    pending = pending.filter((k) => k !== key)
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
    pending = []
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
  watch(mode, persist)
  audio.volume = volume.value
  load()
  return {
    queue,
    queuedTracks,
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
