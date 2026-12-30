import { profileFor } from './data/releases'
// Match punctuation and spacing variants without changing the displayed text.
export function normalizeSearch(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}\p{P}\s]/gu, '')
}
export function findTracks(tracks, query, sorted = false) {
  const parts = query.trim().split(/\s+/).map(normalizeSearch).filter(Boolean)
  if (!parts.length) return query.trim() ? [] : tracks
  const full = parts.join('')
  const ranked = []
  for (const song of tracks) {
    const fields = [
      song.title,
      song.artist,
      song.english,
      song.album,
      song.genre,
      profileFor(song.artist)?.alias,
    ].map(normalizeSearch)
    if (!parts.every((part) => fields.some((field) => field.includes(part)))) continue
    const rank =
      fields[0] === full
        ? 0
        : fields[1] === full
          ? 1
          : fields[0].startsWith(full)
            ? 2
            : fields[0].includes(full)
              ? 3
              : 4
    ranked.push({ song, rank })
  }
  if (!sorted) ranked.sort((a, b) => a.rank - b.rank)
  return ranked.map((item) => item.song)
}
