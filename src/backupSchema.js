const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const fields = {
  collection: (value) =>
    record(value) && Array.isArray(value.favorites) && Array.isArray(value.lists),
  listenCounts: record,
  recentTracks: Array.isArray,
  followedArtists: Array.isArray,
  appearance: record,
  activeCollection: (value) => typeof value === 'string',
  playlistGrid: (value) => typeof value === 'boolean',
  librarySearches: Array.isArray,
  player: record,
}
export const backupKeys = Object.keys(fields)
export function validBackupEntry(key, value) {
  return Object.hasOwn(fields, key) && fields[key](value)
}
