<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import '../floating-ball.css'
import { coverPalette, fallbackPalette } from '../soundfield'
import { time } from '../persistence'
import { useAppearance } from '../stores/appearance'
import { useFloatingBall } from '../stores/floatingBall'
import { useMusic, usePlayer } from '../stores/music'
import { indexAt, useTimedLyrics } from '../useLyricTimeline'

const CANVAS_W = 720
const CANVAS_H = 270
const FONT_STACK =
  '"Inter", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", system-ui, -apple-system, sans-serif'

const player = usePlayer()
const music = useMusic()
const appearance = useAppearance()
const fb = useFloatingBall()
const lyricLines = useTimedLyrics()

const confirmCardRef = ref(null)
const viewport = ref({
  w: typeof window !== 'undefined' ? window.innerWidth : 1280,
  h: typeof window !== 'undefined' ? window.innerHeight : 800,
})

let opening = false
let unmounted = false
let sessionToken = 0
let pipVideo = null
let pipTimer = null
let systemReducedMotion = null

const duration = computed(() => (Number.isFinite(player.duration) ? player.duration : 0))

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

function onSkipConfirmChange(event) {
  fb.setSkipConfirm(event.target.checked)
}

function fitText(ctx, raw, maxWidth) {
  const str = String(raw || '')
  if (!str || maxWidth <= 0) return ''
  if (ctx.measureText(str).width <= maxWidth) return str
  const ellipsis = '…'
  let lo = 0
  let hi = str.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1
    if (ctx.measureText(str.slice(0, mid) + ellipsis).width <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? str.slice(0, lo) + ellipsis : ellipsis
}

function drawRoundedBar(ctx, x, y, w, h, r) {
  if (w <= 0) return
  const radius = Math.min(r, h / 2, w / 2)
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius)
  } else {
    ctx.rect(x, y, w, h)
  }
  ctx.fill()
}

function drawKaraokeLine(ctx, line, at, x, y, maxWidth) {
  const full = fitText(ctx, line.text, maxWidth)
  if (!Array.isArray(line.words) || !line.words.length || full !== line.text) {
    ctx.fillStyle = '#fffaf3'
    ctx.fillText(full, x, y)
    return
  }

  let sungWidth = 0
  for (let i = 0; i < line.words.length; i++) {
    const word = line.words[i]
    const wWidth = ctx.measureText(word.text).width
    const end = word.end ?? line.words[i + 1]?.start ?? line.end ?? word.start + 0.45
    if (at >= end) {
      sungWidth += wWidth
    } else if (at > word.start) {
      const span = Math.max(0.05, end - word.start)
      sungWidth += wWidth * Math.min(1, Math.max(0, (at - word.start) / span))
      break
    } else {
      break
    }
  }

  ctx.fillStyle = 'rgba(255, 250, 243, 0.42)'
  ctx.fillText(full, x, y)

  if (sungWidth > 0) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y - 28, Math.min(maxWidth, sungWidth), 40)
    ctx.clip()
    ctx.fillStyle = '#fffaf3'
    ctx.fillText(full, x, y)
    ctx.restore()
  }
}

function cleanupPip() {
  sessionToken++
  if (pipTimer) {
    clearInterval(pipTimer)
    pipTimer = null
  }
  if (pipVideo) {
    const video = pipVideo
    pipVideo = null
    video.removeEventListener('leavepictureinpicture', cleanupPip)
    video.onplay = null
    video.onpause = null
    if (typeof document !== 'undefined' && document.pictureInPictureElement === video) {
      document.exitPictureInPicture().catch(() => {})
    }
    video.srcObject?.getTracks().forEach((track) => track.stop())
    video.srcObject = null
  }
  fb.pipActive = false
}

async function confirmOpenPip() {
  if (fb.pipActive) {
    cleanupPip()
    return
  }
  if (opening || !fb.pipSupported) {
    if (!fb.pipSupported) music.notify('当前浏览器环境暂不支持画中画悬浮窗')
    return
  }
  opening = true
  const token = ++sessionToken

  let localTimer = null
  let localStream = null
  let localVideo = null

  try {
    const canvas = document.createElement('canvas')
    canvas.width = CANVAS_W
    canvas.height = CANVAS_H
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')

    let coverImg = null
    let coverSrc = ''
    let coverLoaded = false
    let palette = fallbackPalette
    let angle = 0
    let lastTick = performance.now()
    let lastSignature = ''

    function loadCover(src) {
      if (src === coverSrc) return
      coverSrc = src
      coverImg = null
      coverLoaded = false
      palette = fallbackPalette
      if (!src) {
        lastSignature = ''
        return
      }
      const img = new Image()
      if (!src.startsWith('blob:') && !src.startsWith('data:')) {
        img.crossOrigin = 'anonymous'
      }
      img.onload = () => {
        if (coverSrc !== src) return
        coverImg = img
        coverLoaded = true
        palette = coverPalette(img)
        lastSignature = ''
      }
      img.onerror = () => {
        if (coverSrc !== src) return
        coverImg = null
        coverLoaded = false
        palette = fallbackPalette
        lastSignature = ''
      }
      img.src = src
    }

    function resolveLyrics(at) {
      const lines = lyricLines.value
      if (!lines.length) {
        const sub = player.song?.vocal === false ? '纯音乐 · 无歌词' : '当前曲目暂无同步歌词'
        return { activeLine: null, primary: sub, secondary: '', singing: false }
      }
      const idx = indexAt(lines, at + 0.001)
      if (idx < 0) {
        return {
          activeLine: null,
          primary: lines[0]?.text || '前奏',
          secondary: '即将进入人声',
          singing: false,
        }
      }
      const line = lines[idx]
      const release = line.end ?? line.words?.at(-1)?.end ?? lines[idx + 1]?.start ?? Infinity
      const nextText = line.captions?.[0] || lines[idx + 1]?.text || ''
      if (at > release + 0.8 && lines[idx + 1] && lines[idx + 1].start - at > 2.5) {
        return {
          activeLine: null,
          primary: lines[idx + 1].text,
          secondary: '间奏',
          singing: false,
        }
      }
      return {
        activeLine: line,
        primary: line.text,
        secondary: nextText,
        singing: true,
      }
    }

    function drawFrame(force = false) {
      const now = performance.now()
      const dt = Math.min(0.25, Math.max(0, (now - lastTick) / 1000))
      lastTick = now

      const song = player.song
      loadCover(song?.cover || '')

      const reduce = appearance.reduceMotion || Boolean(systemReducedMotion?.matches)
      if (player.playing && !reduce) {
        angle = (angle + dt * ((Math.PI * 2) / 20)) % (Math.PI * 2)
      }

      const at = Math.max(0, Number(player.mediaTime()) || 0)
      const total = duration.value
      const ratio = total > 0 ? Math.min(1, at / total) : 0
      const lyricInfo = resolveLyrics(at)

      const sig = `${song?.id}|${coverLoaded}|${player.playing}|${Math.floor(at * 10)}|${lyricInfo.primary}|${lyricInfo.secondary}|${total}`
      if (!force && !player.playing && sig === lastSignature) return
      lastSignature = sig

      // 1. Rich album-tinted Soundscape stage backdrop (no harsh glare, borderless look)
      ctx.fillStyle = '#14151a'
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

      const gradA = ctx.createRadialGradient(110, 120, 16, 140, 135, 420)
      gradA.addColorStop(0, palette[0])
      gradA.addColorStop(1, 'rgba(20, 21, 26, 0)')
      ctx.save()
      ctx.globalAlpha = 0.42
      ctx.fillStyle = gradA
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

      const gradB = ctx.createRadialGradient(610, 45, 20, 560, 90, 440)
      gradB.addColorStop(0, palette[1] || palette[0])
      gradB.addColorStop(1, 'rgba(20, 21, 26, 0)')
      ctx.globalAlpha = 0.3
      ctx.fillStyle = gradB
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
      ctx.restore()

      // 2. Signature white-rimmed spinning circular record on the left
      const cx = 110
      const cy = 135
      const r = 74

      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.46)'
      ctx.shadowBlur = 24
      ctx.shadowOffsetY = 8
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fillStyle = '#1f2128'
      ctx.fill()
      ctx.restore()

      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.closePath()
      ctx.clip()
      ctx.translate(cx, cy)
      ctx.rotate(angle)
      if (coverImg) {
        const scale = Math.max((r * 2) / coverImg.naturalWidth, (r * 2) / coverImg.naturalHeight)
        const dw = coverImg.naturalWidth * scale
        const dh = coverImg.naturalHeight * scale
        ctx.drawImage(coverImg, -dw / 2, -dh / 2, dw, dh)
      } else {
        const discGrad = ctx.createLinearGradient(-r, -r, r, r)
        discGrad.addColorStop(0, '#2f323d')
        discGrad.addColorStop(1, '#1b1d24')
        ctx.fillStyle = discGrad
        ctx.fillRect(-r, -r, r * 2, r * 2)
      }
      ctx.restore()

      // Subtle center spindle & outer white ring
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, 12, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(20, 21, 26, 0.72)'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2)
      ctx.fillStyle = '#fffaf3'
      ctx.fill()

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // 3. Typography & Synchronized Lyrics on the right
      const textX = 214
      const maxTextW = CANVAS_W - textX - 34
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'left'

      ctx.fillStyle = '#fffaf3'
      ctx.font = `700 27px ${FONT_STACK}`
      ctx.fillText(fitText(ctx, song?.title || '暂无曲目', maxTextW), textX, 66)

      ctx.fillStyle = 'rgba(255, 250, 243, 0.64)'
      ctx.font = `500 17px ${FONT_STACK}`
      ctx.fillText(fitText(ctx, song?.artist || '声境 · Soundscape', maxTextW), textX, 95)

      ctx.font = `${lyricInfo.singing ? 650 : 550} 22px ${FONT_STACK}`
      if (lyricInfo.singing && lyricInfo.activeLine) {
        drawKaraokeLine(ctx, lyricInfo.activeLine, at, textX, 146, maxTextW)
      } else {
        ctx.fillStyle = 'rgba(255, 250, 243, 0.78)'
        ctx.fillText(fitText(ctx, lyricInfo.primary, maxTextW), textX, 146)
      }

      if (lyricInfo.secondary) {
        ctx.fillStyle = 'rgba(255, 250, 243, 0.46)'
        ctx.font = `500 16px ${FONT_STACK}`
        ctx.fillText(fitText(ctx, lyricInfo.secondary, maxTextW), textX, 178)
      }

      // 4. Sleek Progress Rail & Timestamps
      const timeLabel = `${time(at)} / ${time(total)}`
      ctx.font = `500 14px ${FONT_STACK}`
      ctx.fillStyle = 'rgba(255, 250, 243, 0.58)'
      const timeW = ctx.measureText(timeLabel).width
      ctx.fillText(timeLabel, textX + maxTextW - timeW, 226)

      const barW = Math.max(80, maxTextW - timeW - 18)
      const barY = 218
      const barH = 5
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
      drawRoundedBar(ctx, textX, barY, barW, barH, 99)

      const fillW = barW * ratio
      if (fillW > 0) {
        ctx.fillStyle = '#fffaf3'
        drawRoundedBar(ctx, textX, barY, Math.max(barH, fillW), barH, 99)
      }

      ctx.beginPath()
      ctx.arc(textX + fillW, barY + barH / 2, 5.2, 0, Math.PI * 2)
      ctx.fillStyle = '#fffaf3'
      ctx.fill()
    }

    drawFrame(true)
    localTimer = setInterval(() => drawFrame(false), 50)
    localStream = canvas.captureStream(20)
    localVideo = document.createElement('video')
    localVideo.muted = true
    localVideo.playsInline = true
    localVideo.srcObject = localStream

    await localVideo.play()
    if (unmounted || token !== sessionToken) {
      clearInterval(localTimer)
      localStream.getTracks().forEach((track) => track.stop())
      localVideo.srcObject = null
      return
    }

    await localVideo.requestPictureInPicture()
    if (unmounted || token !== sessionToken) {
      clearInterval(localTimer)
      if (document.pictureInPictureElement === localVideo) {
        document.exitPictureInPicture().catch(() => {})
      }
      localStream.getTracks().forEach((track) => track.stop())
      localVideo.srcObject = null
      return
    }

    pipTimer = localTimer
    pipVideo = localVideo
    localVideo.addEventListener('leavepictureinpicture', cleanupPip, { once: true })
    fb.pipActive = true
    fb.confirmingPip = false
  } catch (err) {
    if (localTimer) clearInterval(localTimer)
    if (localStream) localStream.getTracks().forEach((track) => track.stop())
    if (localVideo) {
      if (typeof document !== 'undefined' && document.pictureInPictureElement === localVideo) {
        document.exitPictureInPicture().catch(() => {})
      }
      localVideo.srcObject = null
    }
    cleanupPip()
    fb.confirmingPip = false
    music.notify(
      err?.name === 'NotAllowedError'
        ? '浏览器未允许开启画中画，请检查网站权限'
        : '未能开启桌面置顶悬浮窗，请重试',
    )
  } finally {
    opening = false
  }
}

function onWindowResize() {
  viewport.value = { w: window.innerWidth, h: window.innerHeight }
}

function onDocumentPointerDown(event) {
  if (!fb.confirmingPip) return
  if (confirmCardRef.value?.contains(event.target)) return
  if (event.target?.closest?.('[data-pip-toggle]')) return
  fb.confirmingPip = false
}

function onDocumentKeydown(event) {
  if (event.key === 'Escape' && fb.confirmingPip) {
    fb.confirmingPip = false
  }
}

onMounted(() => {
  unmounted = false
  systemReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null
  fb.registerPipHandlers({ open: confirmOpenPip, close: cleanupPip })
  window.addEventListener('resize', onWindowResize)
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  unmounted = true
  cleanupPip()
  fb.registerPipHandlers({})
  window.removeEventListener('resize', onWindowResize)
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<template>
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
      确定后将弹出无边框旋转唱片画中画，切换到其他软件或最小化浏览器时仍会置顶显示。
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
</template>
