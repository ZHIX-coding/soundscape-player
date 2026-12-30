import edition from './edition.json'

export function profileFor(name) {
  return Object.hasOwn(edition.artists, name) ? edition.artists[name] : null
}

// Bundled artwork is local. Never replace the tags supplied by a separate API.
export function editionFor(key, row, base) {
  const profile = profileFor(row.artist)
  if (!profile || !Object.hasOwn(edition.tracks, key)) return {}
  const source = new URL(base)
  if (
    source.origin !== location.origin ||
    !/\/(music-library|music-library\.local)\/catalog\.json$/.test(source.pathname)
  )
    return {}
  const root = import.meta.env.BASE_URL + 'music-library/artwork/'
  const release = edition.releases[edition.tracks[key]]
  return {
    portrait: row.portrait ? '' : root + profile.image,
    album: row.album ? '' : release?.name,
    cover: row.album || !release ? '' : root + release.image,
  }
}

export function albumLink(song) {
  return { name: 'album', params: { name: song.artist, album: song.album } }
}

export function releasesFor(tracks) {
  const groups = new Map()
  for (const song of tracks) {
    if (!song.album) continue
    const key = JSON.stringify([song.artist, song.album])
    if (!groups.has(key))
      groups.set(key, { name: song.album, cover: song.cover, link: albumLink(song), tracks: [] })
    groups.get(key).tracks.push(song)
  }
  return [...groups.values()]
}
