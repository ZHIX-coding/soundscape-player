<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ChevronDown,
  ChevronUp,
  PictureInPicture2,
  Volume2,
  VolumeX,
  ListOrdered,
  AudioLines,
  Heart,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-vue-next'
import '../floating-ball.css'
import floatingBallCss from '../pip-window.css?inline'
import { useTimedLyrics, indexAt } from '../useLyricTimeline'
import { installPlaybackShortcuts } from '../mediaControls'
import { time } from '../persistence'
import { useFloatingBall } from '../stores/floatingBall'
import { useMusic, usePlayer } from '../stores/music'

const SVG_PATHS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  music: 'M12 3v12.2a4 4 0 1 0 2 3.5V7h5V3z',
}

const player = usePlayer()
const music = useMusic()
const fb = useFloatingBall()

const confirmCardRef = ref(null)
const pipLyricBox = ref(null)
const pipQueueBox = ref(null)
const activeTab = ref('playlist')
const viewport = ref({
  w: typeof window !== 'undefined' ? window.innerWidth : 1280,
  h: typeof window !== 'undefined' ? window.innerHeight : 800,
})

const pipMount = ref(null)
const pipExpanded = ref(false)
let opening = false
let pipWin = null
let disposePipShortcuts = null
let fallbackVideo = null
let fallbackTimer = null

const duration = computed(() => (Number.isFinite(player.duration) ? player.duration : 0))
const progress = computed(() =>
  duration.value > 0 ? Math.min(100, (player.position / duration.value) * 100) : 0,
)
const volumePercent = computed(() => Math.round(player.volume * 100))
const isLiked = computed(() => Boolean(player.id && music.favorites.includes(player.id)))
const lyricLines = useTimedLyrics()
const activeLyricIndex = computed(() =>
  fb.pipActive ? indexAt(lyricLines.value, player.position + 0.001) : -1,
)
const currentLyricText = computed(() => {
  const line = lyricLines.value[activeLyricIndex.value]
  return line && player.position <= (line.end ?? line.words?.at(-1)?.end ?? line.start + 8)
    ? line.text
    : ''
})

const confirmStyle = computed(() => {
  const rect = fb.anchorRect
  const cardW = Math.min(288, viewport.value.w - 24)
  if (!rect) {
    return {
      left: `${Math.max(12, Math.round((viewport.value.w - cardW) / 2))}px`,
      bottom: '92px',
    }
  }
  const centerX = rect.left + rect.width / 2
  const left = Math.min(
    Math.max(12, Math.round(centerX - cardW / 2)),
    Math.max(12, viewport.value.w - cardW - 12),
  )
  const bottom = Math.max(
    12,
    Math.min(viewport.value.h - 200, Math.round(viewport.value.h - rect.top + 14)),
  )
  return {
    left: `${left}px`,
    bottom: `${bottom}px`,
  }
})

function toggleFavorite() {
  if (player.id) music.favorite(player.id)
}

function selectTab(tab) {
  activeTab.value = tab
}

function onSkipConfirmChange(event) {
  fb.setSkipConfirm(event.target.checked)
}

const browsing = ref(false)
const previewTime = ref(null)
function previewSeek(event) {
  const box = event.currentTarget.getBoundingClientRect()
  previewTime.value = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
}
function centerCurrentRow(container, smooth = false) {
  if (!container) return
  const active = container.querySelector('.is-current')
  if (!active) return
  const row = active.getBoundingClientRect()
  const delta =
    row.top - container.getBoundingClientRect().top + (row.height - container.clientHeight) / 2
  container.scrollBy({
    top: delta,
    behavior:
      smooth && !pipWin?.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'smooth'
        : 'instant',
  })
}

async function followCurrent(smooth = true) {
  browsing.value = false
  await nextTick()
  centerCurrentRow(activeTab.value === 'lyrics' ? pipLyricBox.value : pipQueueBox.value, smooth)
}
function seekLine(line) {
  player.seek(line.start)
  followCurrent()
}
watch([activeTab, pipExpanded, () => player.id], () => followCurrent(false), { flush: 'post' })
watch(
  activeLyricIndex,
  () => {
    if (pipExpanded.value && activeTab.value === 'lyrics' && !browsing.value)
      centerCurrentRow(pipLyricBox.value, true)
  },
  { flush: 'post' },
)

watch(
  () => player.song?.title,
  (title) => {
    if (pipWin && !pipWin.closed) {
      pipWin.document.title = (title ? `${title} · ` : '') + '声境悬浮窗'
    }
  },
)

function cleanupPip() {
  if (disposePipShortcuts) {
    disposePipShortcuts()
    disposePipShortcuts = null
  }
  pipWin?.removeEventListener('resize', recenterDrawer)
  pipWin?.removeEventListener('pagehide', cleanupPip)
  previewTime.value = null
  pipMount.value = null
  pipExpanded.value = false
  if (pipWin && !pipWin.closed) {
    try {
      pipWin.close()
    } catch {
      // Ignore already-closing window errors.
    }
  }
  pipWin = null
  if (fallbackTimer) {
    clearInterval(fallbackTimer)
    fallbackTimer = null
  }
  if (fallbackVideo) {
    if (document.pictureInPictureElement === fallbackVideo) {
      document.exitPictureInPicture().catch(() => {})
    }
    fallbackVideo.removeEventListener('leavepictureinpicture', cleanupPip)
    fallbackVideo.srcObject?.getTracks().forEach((track) => track.stop())
    fallbackVideo.srcObject = null
    fallbackVideo = null
  }
  fb.pipActive = false
}

async function openFallbackVideoPip() {
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 188
  const ctx = canvas.getContext('2d')
  let coverImg = null
  let coverSrc = ''
  let angle = 0

  function loadCover(src) {
    if (src === coverSrc) return
    coverImg = null
    coverSrc = src
    if (!src) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (coverSrc === src) coverImg = img
    }
    img.src = src
  }

  function drawFrame() {
    if (!ctx) return
    const song = player.song
    loadCover(song?.cover || '')
    if (player.playing) angle = (angle + 0.022) % (Math.PI * 2)

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const cx = 72
    const cy = 88
    const radius = 48
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.translate(cx, cy)
    ctx.rotate(angle)
    if (coverImg) {
      ctx.drawImage(coverImg, -radius, -radius, radius * 2, radius * 2)
    } else {
      ctx.fillStyle = '#22242a'
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
    }
    ctx.restore()

    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.stroke()

    ctx.fillStyle = '#161618'
    ctx.font = '700 22px system-ui, sans-serif'
    ctx.fillText((song?.title || '暂无曲目').slice(0, 16), 142, 64)

    ctx.fillStyle = '#6c6e76'
    ctx.font = '500 15px system-ui, sans-serif'
    ctx.fillText((song?.artist || '声境 · Soundscape').slice(0, 22), 142, 92)

    ctx.fillStyle = '#18181a'
    ctx.font = '600 16px system-ui, sans-serif'
    const lyric = currentLyricText.value || (player.playing ? '正在播放…' : '已暂停')
    ctx.fillText(lyric.slice(0, 20), 142, 128)

    const barX = 142
    const barY = 152
    const barW = 310
    ctx.fillStyle = '#e6e8ec'
    ctx.fillRect(barX, barY, barW, 5)
    const ratio = duration.value > 0 ? Math.min(1, player.position / duration.value) : 0
    ctx.fillStyle = '#18181a'
    ctx.fillRect(barX, barY, barW * ratio, 5)
  }

  drawFrame()
  fallbackTimer = setInterval(drawFrame, 66)
  const stream = canvas.captureStream(15)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  fallbackVideo = video
  await video.play()
  await video.requestPictureInPicture()
  video.addEventListener('leavepictureinpicture', cleanupPip, { once: true })
  fb.pipActive = true
  fb.confirmingPip = false
}

async function confirmOpenPip() {
  if (fb.pipActive) {
    cleanupPip()
    return
  }
  if (opening) return
  opening = true
  try {
    if (typeof window.documentPictureInPicture?.requestWindow === 'function') {
      const win = await window.documentPictureInPicture.requestWindow({
        width: 348,
        height: 132,
      })
      pipWin = win
      win.document.documentElement.lang = 'zh-CN'
      win.document.title = (player.song?.title ? `${player.song.title} · ` : '') + '声境悬浮窗'
      win.document.body.className = 'fpip-body'

      const styleEl = win.document.createElement('style')
      styleEl.textContent = floatingBallCss
      win.document.head.appendChild(styleEl)

      const mountEl = win.document.createElement('div')
      win.document.body.appendChild(mountEl)
      pipMount.value = mountEl
      pipExpanded.value = false
      disposePipShortcuts = installPlaybackShortcuts({
        player,
        music,
        helpOpen: ref(false),
        targetWindow: win,
      })

      win.addEventListener('resize', recenterDrawer)
      win.addEventListener('pagehide', cleanupPip, { once: true })
      fb.pipActive = true
      fb.confirmingPip = false
      return
    }
    if (document.pictureInPictureEnabled) {
      await openFallbackVideoPip()
      return
    }
    music.notify('当前浏览器环境暂不支持系统级置顶小窗')
  } catch (err) {
    cleanupPip()
    fb.confirmingPip = false
    music.notify(
      err?.name === 'NotAllowedError'
        ? '浏览器未允许开启画中画，请检查网站权限'
        : '未能开启桌面置顶小窗，请重试',
    )
  } finally {
    opening = false
  }
}

function recenterDrawer() {
  if (pipExpanded.value && !browsing.value) followCurrent(false)
}
function togglePipDrawer() {
  pipExpanded.value = !pipExpanded.value
  if (pipWin && !pipWin.closed) {
    try {
      pipWin.resizeTo(pipExpanded.value ? 356 : 348, pipExpanded.value ? 456 : 132)
    } catch {
      // Ignore if browser restricts programmatic resize.
    }
  }
}

function onWindowResize() {
  viewport.value = { w: window.innerWidth, h: window.innerHeight }
}

function onDocumentPointerDown(event) {
  if (!fb.confirmingPip) return
  if (confirmCardRef.value?.contains(event.target)) return
  if (event.target.closest?.('[data-pip-toggle]')) return
  fb.confirmingPip = false
}

function onDocumentKeydown(event) {
  if (event.key === 'Escape' && fb.confirmingPip) {
    fb.confirmingPip = false
  }
}

onMounted(() => {
  fb.registerPipHandlers({ open: confirmOpenPip, close: cleanupPip })
  window.addEventListener('resize', onWindowResize)
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  cleanupPip()
  fb.registerPipHandlers({})
  window.removeEventListener('resize', onWindowResize)
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<template>
  <!-- Confirmation Popover Anchored Above Status Bar Button -->
  <div
    v-if="fb.confirmingPip && !fb.pipActive"
    ref="confirmCardRef"
    class="fpip-confirm-card"
    :style="confirmStyle"
    role="dialog"
    aria-label="确认开启桌面置顶悬浮窗"
  >
    <strong class="fpip-confirm-title">悬浮在所有应用最上层？</strong>
    <p class="fpip-confirm-desc">
      确定后将弹出独立旋转唱片悬浮窗，切换到其他软件或最小化浏览器时仍会置顶显示。
    </p>
    <div class="fpip-confirm-foot">
      <label class="fpip-remember">
        <input type="checkbox" :checked="fb.skipConfirm" @change="onSkipConfirmChange" />
        <span>下次直接开启</span>
      </label>
      <div class="fpip-confirm-btns">
        <button
          type="button"
          class="fpip-btn-cancel"
          aria-label="取消桌面置顶"
          @click="fb.cancelPipConfirm"
        >
          取消
        </button>
        <button
          type="button"
          class="fpip-btn-ok"
          aria-label="确定开启桌面置顶"
          @click="confirmOpenPip"
        >
          确定置顶
        </button>
      </div>
    </div>
  </div>

  <!-- Always-On-Top Desktop Floating Window (Document Picture-in-Picture) -->
  <Teleport v-if="pipMount" :to="pipMount">
    <div
      class="fpip-shell"
      :class="{ expanded: pipExpanded }"
      @keydown.esc="pipExpanded && togglePipDrawer()"
    >
      <div class="fpip-top">
        <div class="fball-disc-wrap">
          <button
            type="button"
            class="fball-disc"
            :class="{ 'is-playing': player.playing }"
            :aria-label="player.playing ? '暂停' : '播放'"
            :disabled="!player.song"
            @click="player.toggle"
          >
            <img v-if="player.song?.cover" class="fball-cover" :src="player.song.cover" alt="" />
            <span v-else class="fball-cover-fallback" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path :d="SVG_PATHS.music" /></svg>
            </span>
            <span class="fball-disc-overlay" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path :d="player.playing ? SVG_PATHS.pause : SVG_PATHS.play" />
              </svg>
            </span>
          </button>
          <button
            type="button"
            class="fball-sub"
            :class="{ 'is-active': pipExpanded }"
            :aria-label="pipExpanded ? '收起列表与歌词' : '展开列表与歌词'"
            :aria-expanded="pipExpanded"
            @click="togglePipDrawer"
          >
            <ChevronUp v-if="pipExpanded" />
            <ChevronDown v-else />
          </button>
        </div>

        <div class="fpip-main">
          <div class="fpip-head-row">
            <div class="fpip-song-meta">
              <strong class="fpip-song-title" :title="player.song?.title">
                {{ player.song?.title || '暂无曲目' }}
              </strong>
              <span
                v-if="player.song?.artist && currentLyricText"
                class="fpip-song-artist"
                :title="player.song.artist"
              >
                {{ player.song.artist }}
              </span>
            </div>
            <button type="button" class="fpip-recall-btn" aria-label="收回小窗" @click="cleanupPip">
              <PictureInPicture2 aria-hidden="true" />
            </button>
          </div>
          <p
            class="fpip-lyric-line"
            :title="currentLyricText || player.song?.artist"
            :class="{ 'is-singing': Boolean(currentLyricText) }"
          >
            {{ currentLyricText || player.song?.artist || '声境 · 桌面置顶悬浮窗' }}
          </p>
          <div class="fpip-bar-row">
            <div class="fpip-mini-btns">
              <button
                type="button"
                class="fpip-mini-btn"
                aria-label="上一首"
                :disabled="!player.song"
                @click="player.step(-1)"
              >
                <SkipBack aria-hidden="true" />
              </button>
              <button
                type="button"
                class="fpip-mini-play"
                :aria-label="player.playing ? '暂停' : '播放'"
                :disabled="!player.song"
                @click="player.toggle"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path :d="player.playing ? SVG_PATHS.pause : SVG_PATHS.play" />
                </svg>
              </button>
              <button
                type="button"
                class="fpip-mini-btn"
                aria-label="下一首"
                :disabled="!player.song"
                @click="player.step(1)"
              >
                <SkipForward aria-hidden="true" />
              </button>
              <button
                type="button"
                class="fpip-mini-btn"
                :class="{ 'is-liked': isLiked }"
                :aria-label="isLiked ? '取消喜欢' : '喜欢'"
                :disabled="!player.song"
                @click="toggleFavorite"
              >
                <Heart :fill="isLiked ? 'currentColor' : 'none'" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="fpip-mini-btn"
                :aria-label="player.mode"
                @click="player.cycleMode"
              >
                <Shuffle v-if="player.mode === '随机播放'" aria-hidden="true" />
                <Repeat1 v-else-if="player.mode === '单曲循环'" aria-hidden="true" />
                <ListOrdered v-else-if="player.mode === '顺序播放'" />
                <Repeat v-else aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="fpip-timeline">
        <span>{{ time(player.position) }}</span>
        <div
          class="fpip-seek"
          :style="{ '--pip-progress': progress + '%' }"
          @pointermove="previewSeek"
          @pointerleave="previewTime = null"
          @pointercancel="previewTime = null"
        >
          <output
            v-if="previewTime !== null && duration"
            :style="{ left: previewTime * 100 + '%' }"
          >
            {{ time(duration * previewTime) }}
          </output>
          <div class="fpip-seek-rail" aria-hidden="true">
            <span class="fpip-seek-fill"></span>
            <span class="fpip-seek-thumb"></span>
          </div>
          <input
            type="range"
            min="0"
            :max="duration"
            step="0.1"
            :value="Math.min(duration, player.position)"
            :disabled="!duration"
            aria-label="置顶窗播放进度"
            @input="player.seek($event.target.value)"
            @change="followCurrent()"
          />
        </div>

        <span>{{ time(duration) }}</span>
      </div>
      <div v-if="pipExpanded" class="fpip-drawer">
        <div class="fpip-tools">
          <div class="fball-volume">
            <button
              type="button"
              :aria-label="player.volume ? '静音' : '恢复音量'"
              @click="player.toggleMute"
            >
              <Volume2 v-if="player.volume" />
              <VolumeX v-else />
            </button>
            <input
              v-model.number="player.volume"
              class="fball-range"
              type="range"
              min="0"
              max="1"
              step="0.01"
              aria-label="置顶窗音量调节"
            />
            <span class="fball-volume-val">{{ volumePercent }}%</span>
          </div>

          <div class="fball-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'playlist'"
              :class="{ 'is-active': activeTab === 'playlist' }"
              @click="selectTab('playlist')"
            >
              播放列表
              <small>{{ player.queuedTracks.length }}</small>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'lyrics'"
              :class="{ 'is-active': activeTab === 'lyrics' }"
              @click="selectTab('lyrics')"
            >
              歌词
            </button>
          </div>
        </div>
        <div v-if="activeTab === 'playlist'" ref="pipQueueBox" class="fball-list">
          <template v-if="player.queuedTracks.length">
            <button
              v-for="track in player.queuedTracks"
              :key="track.id"
              v-memo="[track, track.id === player.id]"
              type="button"
              class="fball-list-row"
              :class="{ 'is-current': track.id === player.id }"
              @click="player.select(track.id)"
            >
              <img :src="track.cover" alt="" loading="lazy" decoding="async" />
              <span class="fball-row-title" :title="track.title">{{ track.title }}</span>
              <small class="fball-row-artist" :title="track.artist">{{ track.artist }}</small>
              <AudioLines v-if="track.id === player.id" aria-label="当前曲目" />
            </button>
          </template>
          <p v-else class="fball-list-empty">播放队列为空</p>
        </div>

        <div
          v-else
          ref="pipLyricBox"
          class="fball-list fball-lyric-list"
          :class="{ browsing }"
          @wheel.passive="browsing = true"
          @touchmove.passive="browsing = true"
          @keydown.page-down="browsing = true"
          @keydown.page-up="browsing = true"
          @pointerdown.self="browsing = true"
        >
          <template v-if="lyricLines.length">
            <button
              v-for="(line, idx) in lyricLines"
              :key="idx"
              v-memo="[line, idx === activeLyricIndex]"
              type="button"
              class="fball-list-row"
              :class="{ 'is-current': idx === activeLyricIndex }"
              :data-time="time(line.start)"
              @click="seekLine(line)"
            >
              <span>{{ line.text }}</span>
              <small v-for="caption in line.captions" :key="caption">{{ caption }}</small>
            </button>
          </template>
          <p v-else class="fball-list-empty">当前曲目暂无同步歌词</p>
        </div>
        <button
          v-if="browsing && activeTab === 'lyrics' && activeLyricIndex >= 0"
          class="pip-follow"
          @click="followCurrent()"
        >
          回到当前句
        </button>
      </div>
    </div>
  </Teleport>
</template>
