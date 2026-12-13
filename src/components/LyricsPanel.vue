<script setup>
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { Play } from 'lucide-vue-next'
import { useAppearance } from '../stores/appearance'
import { usePlayer } from '../stores/music'
import LyricWords from './LyricWords.vue'
import OrbitLyrics from './OrbitLyrics.vue'
import { useLyricClock } from '../useLyricClock'

const props = defineProps({ daylight: Boolean })
const p = usePlayer()
const appearance = useAppearance()
const layout = computed(() => (props.daylight ? 'depth' : appearance.lyrics))
const lines = ref(null)
const { lyrics, active, wordIndex, resting, paintWord, motionAllowed } = useLyricClock(lines)
const lengths = computed(() =>
  lyrics.value.map((line) => {
    const width = [...line.text].reduce(
      (sum, char) => sum + (/[^\u0000-\u00ff]/.test(char) ? 1 : 0.53),
      0,
    )
    return width > 48 ? 'extended' : width > 32 ? 'long' : width > 20 ? 'medium' : 'short'
  }),
)
const browsing = ref(false)
const focusedIndex = ref(-1)
const staticView = computed(() => layout.value === 'static' && !browsing.value)
const showList = computed(() => browsing.value || staticView.value)
const orbit = computed(() => layout.value === 'poster' && !browsing.value)
const single = computed(() => layout.value === 'single' && !browsing.value)
const leaving = ref(-1)
const entering = ref(-1)
const phraseArrival = ref(-1)
let scrollFrame
let scrollTarget = 0
let scrollPosition = 0
let scrollVelocity = 0
let scrollTimestamp = 0
let scrollFrequency = 16
const lineMotion = ref(280)
let transitionTimer
let browseTimer

function clearTransition() {
  clearTimeout(transitionTimer)
  leaving.value = -1
  entering.value = -1
}
function stopScroll() {
  cancelAnimationFrame(scrollFrame)
  scrollFrame = undefined
  scrollVelocity = 0
}

function glide(now) {
  const box = lines.value
  if (!box || !p.playing || !motionAllowed()) {
    if (box) box.scrollTop = scrollTarget
    stopScroll()
    return
  }
  const dt = Math.min(0.035, Math.max(0, (now - scrollTimestamp) / 1000))
  scrollTimestamp = now
  // Critically damped motion, with position and velocity carried into a new target.
  const offset = scrollPosition - scrollTarget
  const impulse = scrollVelocity + scrollFrequency * offset
  const decay = Math.exp(-scrollFrequency * dt)
  scrollPosition = scrollTarget + (offset + impulse * dt) * decay
  scrollVelocity = (scrollVelocity - scrollFrequency * impulse * dt) * decay
  box.scrollTop = scrollPosition
  if (Math.abs(scrollPosition - scrollTarget) < 0.65 && Math.abs(scrollVelocity) < 11) {
    box.scrollTop = scrollTarget
    stopScroll()
    return
  }
  scrollFrame = requestAnimationFrame(glide)
}

function updateFocusedLine() {
  const box = lines.value
  if (!box || !browsing.value) return
  const center = box.scrollTop + box.clientHeight / 2
  const buttons = box.children
  let closest = -1
  let best = Infinity
  for (let i = 0; i < buttons.length; i++) {
    const el = buttons[i]
    const dist = Math.abs(el.offsetTop + el.offsetHeight / 2 - center)
    if (dist < best) {
      best = dist
      closest = i
    }
  }
  focusedIndex.value = closest
}

function scheduleResume() {
  clearTimeout(browseTimer)
  browseTimer = setTimeout(() => {
    if (browsing.value) resume()
  }, 4000)
}

function onScroll() {
  if (!browsing.value) return
  updateFocusedLine()
  scheduleResume()
}

function browse() {
  scheduleResume()
  if (browsing.value) {
    updateFocusedLine()
    return
  }
  stopScroll()
  clearTransition()
  browsing.value = true
  nextTick(updateFocusedLine)
}
function resume() {
  clearTimeout(browseTimer)
  browsing.value = false
  focusedIndex.value = -1
  nextTick(() => alignLine(true, true))
}
defineExpose({ toggleBrowse: () => (browsing.value ? resume() : browse()) })
function jump(start) {
  p.seek(start)
  resume()
}
function keyboardBrowse(event) {
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) browse()
}
let touchStart
function touchBrowse(event) {
  const touch = event.touches[0]
  if (!touchStart || event.touches.length !== 1) return
  const dx = Math.abs(touch.clientX - touchStart.clientX)
  const dy = Math.abs(touch.clientY - touchStart.clientY)
  if (dy > 6 && dy > dx) browse()
}

function alignLine(smooth = false, recenter = false) {
  const box = lines.value
  if (!box || orbit.value || (browsing.value && !recenter)) return
  if (single.value) {
    stopScroll()
    box.scrollTop = 0
    return
  }
  const line = box.querySelector('.now') ?? box.firstElementChild
  if (!line) return

  const start = box.scrollTop
  const height = box.clientHeight
  const center = line.offsetTop + line.offsetHeight / 2
  const anchor = Number(getComputedStyle(box).getPropertyValue('--lyric-anchor')) / 100
  if (staticView.value && !recenter) {
    const top = line.offsetTop - start
    if (top >= 28 && top + line.offsetHeight <= height - 34) return
  }
  const target = Math.min(box.scrollHeight - height, Math.max(0, center - height * anchor))
  if (!smooth || !motionAllowed() || Math.abs(target - start) < 2) {
    stopScroll()
    box.scrollTop = target
    return
  }

  scrollTarget = target
  scrollFrequency = layout.value === 'depth' ? 15 : 18
  const next = lyrics.value[active.value + 1]
  const current = lyrics.value[active.value]
  if (next && current && next.start - current.start < 2.15) scrollFrequency += 6
  if (scrollFrame !== undefined) return
  scrollPosition = start
  scrollTimestamp = performance.now()
  scrollFrame = requestAnimationFrame(glide)
}
watch(
  [active, () => p.seekVersion, layout, () => appearance.reduceMotion],
  ([index, seek, mode, reduced], previous) => {
    const recenter = previous?.[1] !== seek || previous?.[2] !== mode || previous?.[3] !== reduced
    const natural = !recenter && index === previous[0] + 1 && p.playing
    clearTransition()
    phraseArrival.value = natural && motionAllowed() ? index : -1
    if (single.value && natural && motionAllowed()) {
      const now = lyrics.value[index]
      const next = lyrics.value[index + 1]
      lineMotion.value = next && next.start - now.start < 2.3 ? 190 : 295
      leaving.value = previous[0]
      entering.value = index
      transitionTimer = setTimeout(clearTransition, lineMotion.value)
    }
    nextTick(() => {
      alignLine(natural && !staticView.value, recenter && !browsing.value)
      paintWord()
    })
  },
  { immediate: true },
)
let resize
onMounted(() => {
  resize = new ResizeObserver(() => alignLine())
  if (lines.value) resize.observe(lines.value)
})
watch(lines, (box, old) => {
  if (old) resize?.unobserve(old)
  if (box) resize?.observe(box)
  nextTick(paintWord)
})
onUnmounted(() => {
  clearTimeout(browseTimer)
  clearTransition()
  stopScroll()
  resize?.disconnect()
})
</script>

<template>
  <div
    class="lyrics-panel"
    :style="{ '--line-motion': lineMotion + 'ms' }"
    :class="{
      'is-browsing': browsing,
      'lyric-list': showList,
      'single-line': single,
      'lyrics-resting': resting && !showList && !orbit,
    }"
  >
    <OrbitLyrics
      v-if="orbit"
      :lyrics="lyrics"
      :active="active"
      :word-index="wordIndex"
      :seek-version="p.seekVersion"
      :playing="p.playing"
      :resting="resting"
      :reduce-motion="appearance.reduceMotion"
      @surface="lines = $event"
      @browse="browse"
      @jump="jump"
    />
    <div
      v-else
      ref="lines"
      class="lyrics"
      aria-label="同步歌词"
      role="region"
      tabindex="0"
      @wheel.passive="
        (e) => {
          if (!e.shiftKey && !e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) browse()
        }
      "
      @scroll.passive="onScroll"
      @touchstart.passive="touchStart = $event.touches[0]"
      @touchmove.passive="touchBrowse"
      @keydown="keyboardBrowse"
    >
      <button
        v-for="(line, i) in lyrics"
        :key="i"
        type="button"
        :class="{
          now: i === active,
          'is-focused': browsing && i === focusedIndex,
          'phrase-arrival': i === phraseArrival && !line.words,
          'line-leaving': i === leaving,
          'line-entering': i === entering,
          'line-intro': single && active < 0 && i === 0,
        }"
        :data-offset="Math.max(-3, Math.min(3, i - Math.max(0, active)))"
        :data-distance="Math.min(3, Math.abs(i - Math.max(0, active)))"
        :data-length="lengths[i]"
        :tabindex="
          showList ||
          (!resting && (single ? i === Math.max(0, active) : Math.abs(i - Math.max(0, active)) < 3))
            ? undefined
            : -1
        "
        :aria-hidden="(resting && !showList) || undefined"
        :aria-current="i === active ? 'true' : undefined"
        :aria-label="line.text"
        @click="jump(line.start)"
      >
        <LyricWords :line="line" :word-index="wordIndex" :timed="i === active" />
        <span v-if="browsing && i === focusedIndex" class="lyric-jump-play" aria-hidden="true">
          <Play />
        </span>
      </button>
    </div>
  </div>
</template>
