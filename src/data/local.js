import { songs } from './songs'
import { readLyrics } from './lrc'
let opened
function database() {
  if (!opened)
    opened = new Promise((resolve, reject) => {
      const request = indexedDB.open('soundscape-media', 2)
      request.onupgradeneeded = () => {
        for (const store of ['tracks', 'edits'])
          if (!request.result.objectStoreNames.contains(store))
            request.result.createObjectStore(store, { keyPath: 'id' })
      }
      request.onblocked = () => reject(new Error('请关闭其他旧版播放器标签页，再刷新页面。'))
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          opened = undefined
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch((error) => {
      opened = undefined
      throw error
    })
  return opened
}
function materialize(record) {
  const { file, image, ...meta } = record
  return {
    ...meta,
    fileName: file.name ?? meta.fileName,
    fileSize: file.size,
    audio: URL.createObjectURL(file),
    cover: image ? URL.createObjectURL(image) : import.meta.env.BASE_URL + 'media/afterglow.webp',
  }
}
export async function restoreImports() {
  const db = await database()
  const records = await new Promise((resolve, reject) => {
    const req = db.transaction('tracks').objectStore('tracks').getAll()
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  for (const record of records)
    if (record.file instanceof Blob && !songs.some((s) => s.id === record.id))
      songs.push(materialize(record))
}
async function audioDuration(file) {
  const audio = new Audio(),
    url = URL.createObjectURL(file)
  try {
    return await new Promise((resolve, reject) => {
      const fail = () =>
        reject(new Error('浏览器无法读取这份音频，请选择可播放的 MP3、M4A、WAV 或 OGG 文件。'))
      const timer = setTimeout(fail, 12000)
      audio.onloadedmetadata = () => {
        clearTimeout(timer)
        if (Number.isFinite(audio.duration) && audio.duration > 0) resolve(audio.duration)
        else fail()
      }
      audio.onerror = () => {
        clearTimeout(timer)
        fail()
      }
      audio.preload = 'metadata'
      audio.src = url
    })
  } finally {
    audio.onloadedmetadata = null
    audio.onerror = null
    audio.removeAttribute('src')
    audio.load()
    URL.revokeObjectURL(url)
  }
}
export async function importSong({ file, image, lrc, title, artist, embedded = {} }) {
  if (!file || !title.trim()) throw new Error('请选择音频并填写歌名。')
  const duration = await audioDuration(file)
  const lyrics = lrc
    ? await readLyrics(lrc)
    : (embedded.lyrics ?? []).filter((line) => line.start < duration)
  if (lyrics.length && lyrics[0].start >= duration)
    throw new Error('歌词的首句超过歌曲时长，请检查是否选对 LRC。')
  if (image) {
    const bitmap = await createImageBitmap(image).catch(() => {
      throw new Error('封面无法读取，请选择 JPG、PNG 或 WebP。')
    })
    bitmap.close()
  }
  const record = {
    importedAt: Date.now(),
    id:
      'local-' +
      (crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)),
    fileName: file.name,
    fileSize: file.size,
    title: title.trim(),
    english: title.trim(),
    artist: artist.trim() || '未知艺术家',
    genre: '本地音乐',
    vocal: true,
    duration,
    lyrics,
    file,
    image: image || embedded.image,
    plainLyrics: lyrics.length ? '' : embedded.plainLyrics,
  }
  const db = await database()
  await new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite')
    tx.objectStore('tracks').add(record)
    tx.oncomplete = resolve
    tx.onabort = () => reject(new Error('本地空间不足或浏览器禁止保存，请检查存储设置。'))
  })
  const song = materialize(record)
  songs.unshift(song)
  return song
}

const originals = new Map()
const changes = new Map()

function applyEdit(id, patch) {
  const index = songs.findIndex((t) => t.id === id)
  if (index < 0) return
  const old = songs[index]
  const source = originals.get(id) || old
  if (old.cover !== source.cover && old.cover.startsWith('blob:')) URL.revokeObjectURL(old.cover)
  if (!patch) {
    songs[index] = source
    originals.delete(id)
    changes.delete(id)
    return
  }
  originals.set(id, source)
  changes.set(id, patch)
  const { image, lyrics } = patch
  if (!image && !lyrics) return
  const next = { ...source, edited: true }
  if (lyrics) {
    next.lyrics = lyrics
    next.plainLyrics = ''
  }
  if (image) next.cover = URL.createObjectURL(image)
  songs[index] = next
}

export async function restoreEdits() {
  const db = await database()
  const patches = await new Promise((resolve, reject) => {
    const req = db.transaction('edits').objectStore('edits').getAll()
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  for (const patch of patches) applyEdit(patch.id, patch)
}

async function writeBatch(stores, write) {
  const db = await database()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite')
    tx.oncomplete = resolve
    tx.onabort = () => reject(new Error('未能保存，请检查浏览器存储空间。'))
    try {
      write(tx)
    } catch (error) {
      tx.abort()
      reject(error)
    }
  })
}

export async function editSongs(ids, fields) {
  const updates = ids.map((id) => [id, fields ? { ...changes.get(id), ...fields, id } : null])
  await writeBatch(['edits'], (tx) => {
    const store = tx.objectStore('edits')
    for (const [id, patch] of updates)
      if (patch) store.put(patch)
      else store.delete(id)
  })
  for (const [id, patch] of updates) applyEdit(id, patch)
}

export async function deleteImports(ids, player) {
  if (!ids.length || ids.some((id) => !id.startsWith('local-')))
    throw new Error('只能移除本地导入的歌曲')
  await writeBatch(['tracks', 'edits'], (tx) => {
    for (const id of ids) {
      tx.objectStore('tracks').delete(id)
      tx.objectStore('edits').delete(id)
    }
  })
  player.forgetImports(ids)
  const removed = new Set(ids)
  for (let i = songs.length - 1; i >= 0; i--) {
    const song = songs[i]
    if (!removed.has(song.id)) continue
    songs.splice(i, 1)
    for (const url of new Set([song.audio, song.cover, originals.get(song.id)?.cover])) {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
    }
    changes.delete(song.id)
    originals.delete(song.id)
  }
}

export async function readLocalExportData() {
  const db = await database()
  const [records, patches] = await Promise.all(
    ['tracks', 'edits'].map(
      (name) =>
        new Promise((resolve, reject) => {
          const req = db.transaction(name).objectStore(name).getAll()
          req.onsuccess = () => resolve(req.result)
          req.onerror = () => reject(req.error)
        }),
    ),
  )
  const patchMap = new Map(patches.map((item) => [item.id, item]))
  const localTracks = records
    .filter((record) => record?.file instanceof Blob)
    .map((record) => {
      const edit = changes.get(record.id) || patchMap.get(record.id)
      return {
        ...record,
        image: edit?.image || record.image || null,
        lyrics: edit?.lyrics || record.lyrics || [],
        plainLyrics: edit?.lyrics ? '' : (record.plainLyrics ?? ''),
      }
    })
  const remoteEdits = patches.filter(
    (patch) => typeof patch?.id === 'string' && !patch.id.startsWith('local-'),
  )
  return { localTracks, remoteEdits }
}

export async function saveRestoredLocalTrack(input) {
  const { file, image } = input
  if (!(file instanceof Blob)) throw new Error('曲目缺少有效的音频数据')
  const duration =
    Number.isFinite(input.duration) && input.duration > 0
      ? input.duration
      : await audioDuration(file)
  let validImage = null
  if (image instanceof Blob && image.size > 0) {
    const bitmap = await createImageBitmap(image).catch(() => null)
    if (bitmap) {
      bitmap.close()
      validImage = image
    }
  }
  const title = String(input.title || '').trim() || '未命名曲目'
  const record = {
    importedAt: Number.isFinite(input.importedAt) ? input.importedAt : Date.now(),
    id:
      typeof input.id === 'string' && input.id.startsWith('local-')
        ? input.id
        : 'local-' +
          (crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)),
    fileName: String(input.fileName || file.name || title + '.mp3'),
    fileSize: file.size,
    title,
    english: String(input.english || title).trim() || title,
    artist: String(input.artist || '').trim() || '未知艺术家',
    album: typeof input.album === 'string' ? input.album.trim() : '',
    genre: String(input.genre || '').trim() || '本地音乐',
    vocal: input.vocal !== false,
    duration,
    lyrics: Array.isArray(input.lyrics) ? input.lyrics : [],
    plainLyrics:
      Array.isArray(input.lyrics) && input.lyrics.length ? '' : String(input.plainLyrics || ''),
    file,
    image: validImage,
  }
  await writeBatch(['tracks'], (tx) => {
    tx.objectStore('tracks').put(record)
  })
  const materialized = materialize(record)
  const existingIdx = songs.findIndex((s) => s.id === record.id)
  if (existingIdx >= 0) songs[existingIdx] = materialized
  else songs.unshift(materialized)
  return materialized
}
