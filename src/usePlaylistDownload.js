import { ref } from 'vue'
import { useMusic } from './stores/music'

const exportingZip = ref(false)

export function usePlaylistDownload(getPlaylist) {
  const music = useMusic()
  async function downloadPlaylist() {
    if (exportingZip.value) return
    const playlist = getPlaylist()
    if (!playlist?.tracks?.length) return
    exportingZip.value = true
    try {
      const { exportPlaylistZip, formatBytes, triggerBlobDownload } = await import('./data/bundle')
      const { blob, fileName, trackCount } = await exportPlaylistZip(playlist)
      triggerBlobDownload(blob, fileName)
      music.notify(
        '已打包「' + playlist.name + '」（' + trackCount + ' 首 · ' + formatBytes(blob.size) + '）',
      )
    } catch (e) {
      music.notify(e.message || '打包下载失败，请重试')
    } finally {
      exportingZip.value = false
    }
  }
  return { exportingZip, downloadPlaylist }
}
