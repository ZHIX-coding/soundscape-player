import { songs } from './songs'
import { formatLrc, parseLrc, validLyrics } from './lrc'
import { editSongs, importSong, readLocalExportData, saveRestoredLocalTrack } from './local'
import { createZipBlob, readZipEntries } from './zipArchive'
import { createId, isRecord, save } from '../persistence'

const MANIFEST_NAME = 'soundscape-bundle.json'
const AUDIO_RE = /\.(mp3|flac|m4a|wav|ogg|aac|opus)$/i
const IMAGE_RE = /\.(png|jpe?g|webp)$/i

function safeFilePart(text, fallback = 'track') {
  const cleaned = String(text || '')
    // eslint-disable-next-line no-control-regex -- ZIP filenames must exclude all C0 controls.
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
  return (cleaned || fallback).slice(0, 80)
}

function pathnameOf(urlLike = '') {
  try {
    return new URL(urlLike, window.location.href).pathname
  } catch {
    return String(urlLike)
  }
}

function guessAudioExt(fileName = '', mime = '') {
  const match = String(fileName).match(/\.(mp3|flac|m4a|wav|ogg|aac|opus)$/i)
  if (match) return '.' + match[1].toLowerCase()
  if (mime.includes('flac')) return '.flac'
  if (mime.includes('mp4') || mime.includes('m4a')) return '.m4a'
  if (mime.includes('wav')) return '.wav'
  if (mime.includes('ogg') || mime.includes('opus')) return '.ogg'
  return '.mp3'
}

function guessImageExt(mime = '', fileName = '') {
  const match = String(fileName).match(/\.(png|jpe?g|webp)$/i)
  if (match) {
    const ext = match[1].toLowerCase()
    return '.' + (ext === 'jpeg' ? 'jpg' : ext)
  }
  if (mime.includes('svg')) return '.svg'
  if (mime.includes('png')) return '.png'
  if (mime.includes('webp')) return '.webp'
  return '.jpg'
}

function mimeFromExt(path = '') {
  const lower = path.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.flac')) return 'audio/flac'
  if (lower.endsWith('.m4a')) return 'audio/mp4'
  if (lower.endsWith('.wav')) return 'audio/wav'
  if (lower.endsWith('.ogg')) return 'audio/ogg'
  return 'audio/mpeg'
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  return (n / (1024 * 1024)).toFixed(1) + ' MB'
}

async function fetchBlobSafe(url) {
  if (!url) return null
  try {
    const response = await fetch(url)
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return null
    return await response.blob()
  } catch {
    return null
  }
}

function pushTrackToZip({
  index,
  id,
  source,
  title,
  english,
  artist,
  album,
  genre,
  vocal,
  duration,
  importedAt,
  fileName,
  audioBlob,
  coverBlob,
  lyrics,
  plainLyrics,
  usedBases,
  zipEntries,
  manifestTracks,
  folder = 'tracks',
}) {
  const digits = Math.max(2, String(index).length)
  const indexPrefix = String(index).padStart(digits, '0')
  const rawBase = `${indexPrefix} - ${safeFilePart(artist, '未知艺术家')} - ${safeFilePart(title, '未命名')}`
  let base = rawBase
  let suffix = 2
  while (usedBases.has(base.toLowerCase())) {
    base = `${rawBase} (${suffix++})`
  }
  usedBases.add(base.toLowerCase())

  const audioExt = guessAudioExt(fileName, audioBlob.type || '')
  const prefix = folder ? folder + '/' : ''
  const audioPath = `${prefix}${base}${audioExt}`
  zipEntries.push({ path: audioPath, data: audioBlob })

  let coverPath = ''
  let coverMime = ''
  if (coverBlob instanceof Blob && coverBlob.size > 0) {
    coverMime = coverBlob.type || 'image/jpeg'
    coverPath = `${prefix}${base}${guessImageExt(coverMime)}`
    zipEntries.push({ path: coverPath, data: coverBlob })
  }

  let lrcPath = ''
  const lrcText = formatLrc(lyrics)
  if (lrcText) {
    lrcPath = `${prefix}${base}.lrc`
    zipEntries.push({ path: lrcPath, data: lrcText })
  } else if (plainLyrics) {
    lrcPath = `${prefix}${base}.txt`
    zipEntries.push({ path: lrcPath, data: plainLyrics })
  }

  if (manifestTracks) {
    manifestTracks.push({
      id,
      source,
      importedAt,
      fileName: fileName || `${safeFilePart(title)}${audioExt}`,
      title,
      english: english || title,
      artist: artist || '未知艺术家',
      album: album || '',
      genre: genre || '本地音乐',
      vocal: vocal !== false,
      duration,
      audioPath,
      audioMime: audioBlob.type || mimeFromExt(audioPath),
      coverPath,
      coverMime,
      lrcPath,
      lyrics: lyrics || [],
      plainLyrics: plainLyrics || '',
    })
  }
}

// Only back up edits for included songs. Reuse the packed cover instead of copying it twice.
function packedEdits(tracks, editById) {
  return tracks
    .filter((track) => editById.has(track.id))
    .map((track) => {
      const patch = editById.get(track.id)
      return {
        id: track.id,
        coverPath: patch.image ? track.coverPath : '',
        coverMime: patch.image ? track.coverMime : '',
        lyrics: Array.isArray(patch.lyrics) ? patch.lyrics : null,
      }
    })
}

export async function exportPlaylistZip({ id, name, description, theme, tracks, onProgress }) {
  if (!Array.isArray(tracks) || !tracks.length) {
    throw new Error('当前歌单为空，没有可打包导出的歌曲')
  }
  const { localTracks, remoteEdits } = await readLocalExportData()
  const localById = new Map(localTracks.map((r) => [r.id, r]))
  const editById = new Map(remoteEdits.map((r) => [r.id, r]))

  const manifestTracks = []
  const zipEntries = []
  const usedBases = new Set()
  const totalSteps = tracks.length * 2
  let step = 0

  for (let i = 0; i < tracks.length; i++) {
    const song = tracks[i]
    const localRec = localById.get(song.id)
    let audioBlob
    let coverBlob
    let fileName
    if (localRec) {
      audioBlob = localRec.file
      coverBlob = localRec.image
      fileName = localRec.fileName
    } else {
      audioBlob = await fetchBlobSafe(song.audio)
      if (!audioBlob) throw new Error(`无法读取曲目「${song.title}」的音频文件`)
      const edit = editById.get(song.id)
      coverBlob = edit?.image || (await fetchBlobSafe(song.cover))
      fileName = pathnameOf(song.audio).split('/').pop() || `${song.title}.mp3`
    }
    step++
    onProgress?.(step, totalSteps)

    pushTrackToZip({
      index: i + 1,
      ...song,
      source: localRec ? 'local' : 'catalog',
      importedAt: song.importedAt,
      fileName,
      audioBlob,
      coverBlob,
      usedBases,
      zipEntries,
      manifestTracks,
      folder: safeFilePart(name, '歌单导出'),
    })
  }

  const songIds = tracks.map((song) => song.id)
  const collection =
    id === 'favorites'
      ? { favorites: songIds, lists: [] }
      : { favorites: [], lists: [{ id, name, description, theme, songIds }] }
  zipEntries.unshift({
    path: MANIFEST_NAME,
    data: JSON.stringify({
      format: 'soundscape-bundle',
      version: 1,
      tracks: manifestTracks,
      remoteEdits: packedEdits(manifestTracks, editById),
      collection,
      exportedAt: new Date().toISOString(),
    }),
  })
  const blob = await createZipBlob(zipEntries, (done, total) => {
    onProgress?.(tracks.length + Math.round((done / total) * tracks.length), totalSteps)
  })
  return {
    blob,
    fileName: `${safeFilePart(name, 'soundscape-playlist')}.zip`,
    trackCount: tracks.length,
  }
}

export async function buildMigrationZip({
  includeTracks = true,
  catalogTrackIds = [],
  includeCollection = true,
  includeStats = true,
  music,
  player,
  onProgress,
}) {
  const { localTracks, remoteEdits } = await readLocalExportData()
  const editById = new Map(remoteEdits.map((r) => [r.id, r]))
  const byId = new Map(songs.map((s) => [s.id, s]))

  const selectedCatalogSongs = [...new Set(catalogTrackIds)]
    .filter((id) => !String(id).startsWith('local-'))
    .map((id) => byId.get(id))
    .filter(Boolean)

  const hasLocalToPack = includeTracks && localTracks.length > 0
  const hasCatalogToPack = selectedCatalogSongs.length > 0

  if (!hasLocalToPack && !hasCatalogToPack && !includeCollection && !includeStats) {
    throw new Error('请至少勾选一项要导出的内容')
  }

  const zipEntries = []
  const manifestTracks = []
  const usedBases = new Set()
  let trackIndex = 1

  if (hasLocalToPack) {
    for (const rec of localTracks) {
      pushTrackToZip({
        index: trackIndex++,
        id: rec.id,
        source: 'local',
        title: rec.title,
        english: rec.english,
        artist: rec.artist,
        album: rec.album,
        genre: rec.genre,
        vocal: rec.vocal,
        duration: rec.duration,
        importedAt: rec.importedAt,
        fileName: rec.fileName,
        audioBlob: rec.file,
        coverBlob: rec.image,
        lyrics: rec.lyrics,
        plainLyrics: rec.plainLyrics,
        usedBases,
        zipEntries,
        manifestTracks,
        folder: 'tracks',
      })
    }
  }

  if (hasCatalogToPack) {
    for (let i = 0; i < selectedCatalogSongs.length; i++) {
      const song = selectedCatalogSongs[i]
      const audioBlob = await fetchBlobSafe(song.audio)
      if (!audioBlob) throw new Error('无法读取曲目「' + song.title + '」的音频文件')
      const edit = editById.get(song.id)
      const coverBlob = edit?.image || (await fetchBlobSafe(song.cover))
      const fileName = pathnameOf(song.audio).split('/').pop() || `${song.title}.mp3`
      pushTrackToZip({
        index: trackIndex++,
        ...song,
        source: 'catalog',
        importedAt: Date.now(),
        fileName,
        audioBlob,
        coverBlob,
        usedBases,
        zipEntries,
        manifestTracks,
        folder: 'tracks',
      })
    }
  }

  const manifest = {
    format: 'soundscape-bundle',
    version: 1,
    exportedAt: new Date().toISOString(),
    tracks: manifestTracks,
    remoteEdits: packedEdits(manifestTracks, editById),
    collection: includeCollection
      ? {
          favorites: [...music.favorites],
          lists: music.lists.map((list) => ({
            id: list.id,
            name: list.name,
            description: list.description || '',
            theme: list.theme || '',
            pinned: list.pinned === true,
            songIds: [...list.songIds],
          })),
        }
      : null,
    listenStats: includeStats
      ? {
          listenCounts: { ...player.listenCounts },
          recent: [...player.recent],
        }
      : null,
  }

  zipEntries.unshift({
    path: MANIFEST_NAME,
    data: JSON.stringify(manifest, null, 2),
  })

  const blob = await createZipBlob(zipEntries, onProgress)
  const stamp = new Date().toISOString().slice(0, 10)
  return {
    blob,
    fileName: `soundscape-backup-${stamp}.zip`,
    trackCount: manifestTracks.length,
  }
}

export function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 15000)
}

function archiveKey(path) {
  return path.replace(/\.[^.]+$/, '').toLowerCase()
}

export async function inspectBundleZip(file) {
  const entries = await readZipEntries(file)
  const manifestEntry = entries.get(MANIFEST_NAME)

  if (manifestEntry) {
    let manifest
    try {
      manifest = JSON.parse(await manifestEntry.extractText())
    } catch {
      throw new Error('迁移包内的清单文件已损坏，无法解析 JSON')
    }
    if (
      !isRecord(manifest) ||
      manifest.format !== 'soundscape-bundle' ||
      manifest.version !== 1 ||
      !Array.isArray(manifest.tracks)
    ) {
      throw new Error('清单格式不匹配，请选择由声境导出的迁移包')
    }
    const tracks = manifest.tracks
    for (const track of tracks) {
      if (
        !isRecord(track) ||
        typeof track.id !== 'string' ||
        !track.id ||
        !entries.has(track.audioPath) ||
        (track.lrcPath && typeof track.lrcPath !== 'string')
      ) {
        throw new Error('迁移包曲目信息不完整，请重新导出')
      }
    }
    const edits = Array.isArray(manifest.remoteEdits) ? manifest.remoteEdits : []
    for (const item of [...tracks, ...edits]) {
      if (!isRecord(item)) throw new Error('迁移包编辑记录格式错误')
      if (item.lyrics != null && !validLyrics(item.lyrics))
        throw new Error('迁移包歌词格式错误，请检查歌词和逐字时间顺序')
    }
    const lists = Array.isArray(manifest.collection?.lists) ? manifest.collection.lists : []
    const favorites = Array.isArray(manifest.collection?.favorites)
      ? manifest.collection.favorites
      : []
    const statCount = isRecord(manifest.listenStats?.listenCounts)
      ? Object.keys(manifest.listenStats.listenCounts).length
      : 0
    const recentCount = Array.isArray(manifest.listenStats?.recent)
      ? manifest.listenStats.recent.length
      : 0
    return {
      kind: 'bundle',
      fileName: file.name,
      fileSize: file.size,
      entries,
      manifest,
      summary: {
        trackCount: tracks.length,
        playlistCount: lists.length,
        favoriteCount: favorites.length,
        hasCollection: Boolean(manifest.collection && (lists.length || favorites.length)),
        hasStats: Boolean(manifest.listenStats && (statCount || recentCount)),
        statCount: Math.max(statCount, recentCount),
      },
    }
  }

  const audioEntries = []
  const lrcByKey = new Map()
  const imageByKey = new Map()
  for (const [path, entry] of entries) {
    if (path.startsWith('__MACOSX/') || path.split('/').some((seg) => seg.startsWith('.'))) continue
    if (AUDIO_RE.test(path)) audioEntries.push(entry)
    else if (/\.lrc$/i.test(path)) lrcByKey.set(archiveKey(path), entry)
    else if (IMAGE_RE.test(path)) imageByKey.set(archiveKey(path), entry)
  }

  if (!audioEntries.length) {
    throw new Error('压缩包内未找到声境迁移清单或支持的音频文件（MP3/FLAC/M4A/WAV/OGG）')
  }

  return {
    kind: 'archive',
    fileName: file.name,
    fileSize: file.size,
    entries,
    audioEntries,
    lrcByKey,
    imageByKey,
    summary: {
      trackCount: audioEntries.length,
      lrcCount: lrcByKey.size,
      coverCount: imageByKey.size,
      playlistCount: 0,
      favoriteCount: 0,
      hasCollection: false,
      hasStats: false,
      statCount: 0,
    },
  }
}

export async function restoreBundleZip(
  inspected,
  { importTracks = true, importCollection = true, importStats = true, music, player },
  onProgress,
) {
  let importedTracks = 0
  let skippedTracks = 0
  let mergedPlaylists = 0
  const idMap = new Map()

  if (inspected.kind === 'archive') {
    const { audioEntries, lrcByKey, imageByKey } = inspected
    const known = new Set(
      songs.filter((s) => s.id.startsWith('local-')).map((s) => s.fileName + '|' + s.fileSize),
    )
    const { readEmbedded } = await import('./embedded')

    for (let i = 0; i < audioEntries.length; i++) {
      const entry = audioEntries[i]
      const baseName = entry.path.replace(/^.*\//, '')
      const audioBlob = await entry.extractBlob(mimeFromExt(baseName))
      const dedupeKey = baseName + '|' + audioBlob.size
      if (known.has(dedupeKey)) {
        skippedTracks++
        onProgress?.(i + 1, audioEntries.length)
        continue
      }
      known.add(dedupeKey)
      const audioFile = new File([audioBlob], baseName, { type: audioBlob.type })
      const key = archiveKey(entry.path)
      const lrcEntry = lrcByKey.get(key)
      const imgEntry = imageByKey.get(key)
      const lrcFile = lrcEntry
        ? new File([await lrcEntry.extractBlob('text/plain')], key + '.lrc')
        : null
      const imgFile = imgEntry
        ? new File(
            [await imgEntry.extractBlob(mimeFromExt(imgEntry.path))],
            imgEntry.path.replace(/^.*\//, ''),
            { type: mimeFromExt(imgEntry.path) },
          )
        : null
      const tags = await readEmbedded(audioFile).catch(() => ({}))
      const pieces = baseName.replace(/\.[^.]+$/, '').split(' - ')
      const fallbackTitle = pieces.pop()
      await importSong({
        file: audioFile,
        image: imgFile,
        lrc: lrcFile,
        embedded: tags,
        title: tags.title || fallbackTitle,
        artist: tags.artist || pieces.join(' - '),
      })
      importedTracks++
      onProgress?.(i + 1, audioEntries.length)
    }

    return { importedTracks, skippedTracks, mergedPlaylists }
  }

  const { entries, manifest } = inspected
  const trackItems = Array.isArray(manifest.tracks) ? manifest.tracks : []

  if (importTracks && trackItems.length) {
    for (let i = 0; i < trackItems.length; i++) {
      const item = trackItems[i]
      const sameId = songs.find((s) => s.id === item?.id)
      if (sameId) {
        idMap.set(item.id, sameId.id)
        skippedTracks++
        onProgress?.(i + 1, trackItems.length)
        continue
      }

      const audioEntry = item?.audioPath ? entries.get(item.audioPath) : null
      if (!audioEntry) {
        throw new Error(
          '迁移包缺少曲目「' + (item?.title || item?.id || '未知曲目') + '」的音频文件',
        )
      }

      const audioBlob = await audioEntry.extractBlob(item.audioMime || mimeFromExt(item.audioPath))
      const sameFile = songs.find(
        (s) =>
          s.id.startsWith('local-') &&
          s.fileName === item.fileName &&
          s.fileSize === audioBlob.size,
      )
      if (sameFile) {
        idMap.set(item.id, sameFile.id)
        skippedTracks++
        onProgress?.(i + 1, trackItems.length)
        continue
      }

      const coverEntry = item.coverPath ? entries.get(item.coverPath) : null
      const coverBlob = coverEntry
        ? await coverEntry.extractBlob(item.coverMime || mimeFromExt(item.coverPath))
        : null

      let lyrics = Array.isArray(item.lyrics) ? item.lyrics : []
      if (!lyrics.length && item.lrcPath?.toLowerCase().endsWith('.lrc')) {
        const lrcEntry = entries.get(item.lrcPath)
        if (lrcEntry) lyrics = parseLrc(await lrcEntry.extractText())
      }

      const nextId =
        typeof item.id === 'string' && item.id.startsWith('local-') ? item.id : undefined
      const saved = await saveRestoredLocalTrack({
        ...item,
        id: nextId,
        lyrics,
        file: new File([audioBlob], item.fileName || 'track.mp3', { type: audioBlob.type }),
        image: coverBlob,
      })
      idMap.set(item.id, saved.id)
      importedTracks++
      onProgress?.(i + 1, trackItems.length)
    }
  }

  if (importTracks && Array.isArray(manifest.remoteEdits) && manifest.remoteEdits.length) {
    const { remoteEdits } = await readLocalExportData()
    const protectedIds = new Set(remoteEdits.map((edit) => edit.id))
    for (const editItem of manifest.remoteEdits) {
      if (
        !editItem?.id?.startsWith?.('remote:') ||
        protectedIds.has(editItem.id) ||
        !songs.some((s) => s.id === editItem.id)
      )
        continue
      const fields = {}
      if (editItem.coverPath && entries.has(editItem.coverPath)) {
        fields.image = await entries
          .get(editItem.coverPath)
          .extractBlob(editItem.coverMime || mimeFromExt(editItem.coverPath))
      }
      if (Array.isArray(editItem.lyrics) && editItem.lyrics.length) {
        fields.lyrics = editItem.lyrics
        fields.plainLyrics = ''
      }
      if (Object.keys(fields).length) await editSongs([editItem.id], fields)
    }
  }

  const catalogIds = new Set(songs.map((s) => s.id))
  const resolveId = (rawId) => {
    const mapped = idMap.get(rawId) || rawId
    return catalogIds.has(mapped) ? mapped : ''
  }

  if (importCollection && isRecord(manifest.collection)) {
    if (Array.isArray(manifest.collection.favorites)) {
      const mergedFavs = new Set(music.favorites)
      for (const rawId of manifest.collection.favorites) {
        const valid = resolveId(rawId)
        if (valid) mergedFavs.add(valid)
      }
      music.favorites = [...mergedFavs]
    }
    if (Array.isArray(manifest.collection.lists)) {
      for (const incoming of manifest.collection.lists) {
        const name = typeof incoming?.name === 'string' ? incoming.name.trim().slice(0, 24) : ''
        if (!name) continue
        const validSongIds = [
          ...new Set(
            (Array.isArray(incoming.songIds) ? incoming.songIds : [])
              .map(resolveId)
              .filter(Boolean),
          ),
        ]
        const existing = music.lists.find((p) => p.name.toLowerCase() === name.toLowerCase())
        if (existing) {
          const combined = new Set([...existing.songIds, ...validSongIds])
          existing.songIds = [...combined]
          if (!existing.description && incoming.description)
            existing.description = String(incoming.description).trim()
          mergedPlaylists++
        } else {
          music.lists.push({
            id:
              typeof incoming.id === 'string' &&
              /^[a-z0-9_-]+$/i.test(incoming.id) &&
              incoming.id !== 'favorites' &&
              !music.lists.some((p) => p.id === incoming.id)
                ? incoming.id
                : createId(),
            name,
            description:
              typeof incoming.description === 'string' ? incoming.description.trim() : '',
            pinned: incoming.pinned === true,
            theme: typeof incoming.theme === 'string' ? incoming.theme : '',
            songIds: validSongIds,
          })
          mergedPlaylists++
        }
      }
    }
  }

  let unsaved = importCollection && isRecord(manifest.collection) && !music.collectionSaved
  if (importStats && isRecord(manifest.listenStats)) {
    if (isRecord(manifest.listenStats.listenCounts)) {
      const nextCounts = { ...player.listenCounts }
      for (const [rawId, count] of Object.entries(manifest.listenStats.listenCounts)) {
        const valid = resolveId(rawId)
        const num = Number(count) || 0
        if (valid && Number.isFinite(num) && num > 0) {
          nextCounts[valid] = Math.max(Number(nextCounts[valid]) || 0, num)
        }
      }
      player.listenCounts = nextCounts
      if (!save('listenCounts', nextCounts)) unsaved = true
    }
    if (Array.isArray(manifest.listenStats.recent)) {
      const incomingRecent = manifest.listenStats.recent.map(resolveId).filter(Boolean)
      const combinedRecent = [...new Set([...incomingRecent, ...player.recent])].slice(0, 80)
      player.recent = combinedRecent
      if (!save('recentTracks', combinedRecent)) unsaved = true
    }
  }

  return { importedTracks, skippedTracks, mergedPlaylists, unsaved }
}
