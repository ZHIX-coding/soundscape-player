export const isRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const fields = {
  collection: (value) =>
    isRecord(value) && Array.isArray(value.favorites) && Array.isArray(value.lists),
  listenCounts: isRecord,
  recentTracks: Array.isArray,
  followedArtists: Array.isArray,
  appearance: isRecord,
  activeCollection: (value) => typeof value === 'string',
  playlistGrid: (value) => typeof value === 'boolean',
  pipSkipConfirm: (value) => typeof value === 'boolean',
  librarySearches: Array.isArray,
  player: isRecord,
}

export const backupKeys = Object.keys(fields)
export function validBackupEntry(key, value) {
  return Object.hasOwn(fields, key) && fields[key](value)
}
