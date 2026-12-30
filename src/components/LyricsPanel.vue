<script setup>
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { LocateFixed } from 'lucide-vue-next'
import { useAppearance } from '../stores/appearance'
import { usePlayer } from '../stores/music'
import { time } from '../persistence'
import InterludeCue from './InterludeCue.vue'
import LyricWords from './LyricWords.vue'
import ArtLyric from './ArtLyric.vue'
import OrbitLyrics from './OrbitLyrics.vue'
import { useLyricClock } from '../useLyricClock'
import InstrumentalCue from './InstrumentalCue.vue'

const p = usePlayer()
const appearance = useAppearance()
const lines = ref(null)
const { lyrics, active, gap, upcoming, contextOnly, paintWord, motionAllowed } =
  useLyricClock(lines)
const props = defineProps({ immersive: Boolean, layout: { type: String, default: 'split' } })
const cinema = computed(() => props.immersive)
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
const artistic = computed(
  () => ['perspective', 'print', 'cut'].includes(props.layout) && !browsing.value,
)
const staticView = computed(() => props.layout === 'static' && !browsing.value)
const showList = computed(() => browsing.value || staticView.value)
const resting = computed(() => !!gap.value && !cinema.value && !showList.value)
const hasIntro = computed(() =>
  !showList.value && !cinema.value && active.value < 0 &&
  ['poster', 'single', 'depth'].includes(props.layout) && lyrics.value[0]?.start >= 3,
)
const opening = computed(() => hasIntro.value && upcoming.value === null)
const passage = computed(() => {
  if (opening.value) return { phase: 'intro', start: 0, at: lyrics.value[0].start }
  if (!resting.value) return null
  const { start, nextIndex } = gap.value
  const next = lyrics.value[nextIndex]
  return next ? { phase: 'break', start, at: next.start }
    : { phase: 'outro', start, at: p.duration }
})
const preview = computed(() => {
  if (showList.value) return null
  if (active.value < 0 && !cinema.value)
    return props.layout === 'poster' && !opening.value ? 0 : null
  return upcoming.value
})
const focusIndex = computed(() => preview.value ?? active.value)
const singing = computed(() =>
  gap.value || upcoming.value !== null || contextOnly.value ? -1 : active.value,
)
const orbit = computed(() => props.layout === 'poster' && !browsing.value)
const single = computed(() => props.layout === 'single' && !browsing.value)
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

const dragging = ref(false)
let drag,
  ignoreClick = false
function startDrag(e) {
  ignoreClick = false
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  drag = { id: e.pointerId, y: e.clientY, x: e.clientX, top: lines.value.scrollTop }
}
async function moveDrag(e) {
  if (e.pointerId !== drag?.id) return
  if (!(e.buttons & 1)) return stopDrag(e)
  const dy = e.clientY - drag.y
  if (!dragging.value) {
    if (Math.abs(dy) < 7 || Math.abs(dy) <= Math.abs(e.clientX - drag.x)) return
    dragging.value = ignoreClick = true
    lines.value.setPointerCapture(e.pointerId)
    if (!browsing.value) {
      openBrowse()
      await nextTick()
      if (!drag || !lines.value) return
      drag.top = lines.value.scrollTop
    }
  }
  lines.value.scrollTop = drag.top - dy
}
function stopDrag(e) {
  if (e.pointerId !== drag?.id) return
  drag = null
  dragging.value = false
}
function preventDragClick(e) {
  if (ignoreClick && e.detail) {
    e.stopPropagation()
    e.preventDefault()
  }
  ignoreClick = false
}
function scrollLyrics(delta, mode = 0) {
  if (!lyrics.value.length) return
  const apply = () => {
    const box = lines.value
    if (!box || !browsing.value) return
    box.scrollTop += delta * (mode === 1 ? 16 : mode === 2 ? box.clientHeight : 1)
  }
  if (browsing.value) return apply()
  openBrowse()
  // The first gesture must land after the new list has centered the active cue.
  nextTick(apply)
}
function openBrowse() {
  if (browsing.value || !lyrics.value.length) return
  stopScroll()
  clearTransition()
  browsing.value = true
  const index = Math.min(
    lyrics.value.length - 1,
    gap.value?.nextIndex ?? upcoming.value ?? Math.max(0, active.value),
  )

  nextTick(() => {
    alignLine(false, true, index)
  })
}
function resume() {
  drag = null
  dragging.value = false
  browsing.value = false
  nextTick(() => {
    alignLine(true, true)
    paintWord()
  })
}
defineExpose({
  browsing,
  scrollLyrics,
  openBrowse,
  resume,
  toggleBrowse: () => (browsing.value ? resume() : openBrowse()),
})
function jump(start) {
  p.seek(start)
  resume()
}
function keyboardBrowse(event) {
  if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) return
  const box = lines.value
  const focused = Array.from(box.children).indexOf(event.target)
  const start = focused === -1 ? Math.max(0, active.value) : focused
  const offset = {
    ArrowDown: 1,
    ArrowUp: -1,
    PageDown: 5,
    PageUp: -5,
    Home: -Infinity,
    End: Infinity,
  }[event.key]
  const index = Math.min(lyrics.value.length - 1, Math.max(0, start + offset))
  event.preventDefault()
  openBrowse()
  nextTick(() => {
    box.children[index]?.focus({ preventScroll: true })
    alignLine(false, true, index)
  })
}
function alignLine(smooth = false, recenter = false, index) {
  const box = lines.value
  if (!box || orbit.value || (browsing.value && !recenter)) return
  if (single.value || artistic.value) {
    stopScroll()
    box.scrollTop = 0
    return
  }
  const line =
    (index === undefined
      ? box.querySelector('.lyric-preview, .now, .lyric-context')
      : box.children[index]) ?? box.firstElementChild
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

  // Let upcoming lines settle in sequence without changing measured scroll offsets.
  if ((cinema.value || props.layout === 'cinema') && !browsing.value && target > start) {
    const shift = Math.min(cinema.value ? 20 : 12, (target - start) * 0.16)
    for (const row of box.querySelectorAll(
      '[data-offset="-1"],[data-offset="1"],[data-offset="2"]',
    )) {
      const depth = Number(row.dataset.offset)
      row.animate(
        [
          { translate: '0 0' },
          { translate: '0 ' + shift * depth + 'px', offset: 0.28 },
          { translate: '0 0' },
        ],
        {
          duration:
            Math.max(
              120,
              Math.min(
                520,
                ((lyrics.value[active.value + 1]?.start ?? Infinity) - p.position) * 650,
              ),
            ) *
            (0.95 + 0.12 * depth),
          easing: 'ease-out',
        },
      )
    }
  }
  scrollTarget = target
  scrollFrequency = cinema.value ? 11 : ['depth', 'cinema'].includes(props.layout) ? 14 : 18
  const next = lyrics.value[active.value + 1]
  const current = lyrics.value[active.value]
  if (next && current && next.start - current.start < 2.15) scrollFrequency += 6
  if (scrollFrame !== undefined) return
  scrollPosition = start
  scrollTimestamp = performance.now()
  scrollFrame = requestAnimationFrame(glide)
}
watch(
  [focusIndex, () => p.seekVersion, () => props.layout, () => appearance.reduceMotion],
  ([index, seek, mode, reduced], previous) => {
    const recenter = previous?.[1] !== seek || previous?.[2] !== mode || previous?.[3] !== reduced
    const natural = !recenter && preview.value === null && index === previous[0] + 1 && p.playing
    clearTransition()
    phraseArrival.value = natural && motionAllowed() ? index : -1
    if (single.value && natural && motionAllowed()) {
      const now = lyrics.value[index]
      const next = lyrics.value[index + 1]
      lineMotion.value = next
        ? Math.round(Math.max(95, Math.min(295, (next.start - now.start) * 105)))
        : 295
      leaving.value = previous[0]
      entering.value = index
      transitionTimer = setTimeout(clearTransition, lineMotion.value)
    }
    nextTick(() => {
      alignLine(natural && !staticView.value, recenter && !browsing.value)
    })
  },
  { immediate: true },
)
watch(
  () => p.id,
  () => {
    if (browsing.value) resume()
  },
)
let resize
onMounted(() => {
  resize = new ResizeObserver(() => alignLine())
  if (lines.value) resize.observe(lines.value)
})
watch(lines, (box, old) => {
  if (old) resize?.unobserve(old)
  if (box) resize?.observe(box)
})
onUnmounted(() => {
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
      'has-opening': opening,
      'intro-arrival': (hasIntro && !opening) || (!showList && !cinema && active >= 0 && upcoming !== null),
      'lyrics-resting': resting && !orbit,
      'interlude-reading': showList,
    }"
  >
    <OrbitLyrics
      v-if="orbit"
      :lyrics="lyrics"
      :active="focusIndex"
      :singing="singing"
      :preview="preview"
      :seek-version="p.seekVersion"
      :playing="p.playing"
      :resting="resting"
      :inert="resting"
      :reduce-motion="appearance.reduceMotion"
      @surface="lines = $event"
      @browse="openBrowse"
      @jump="jump"
    />
    <div
      v-else
      ref="lines"
      :inert="!!passage"
      class="lyrics"
      aria-label="同步歌词"
      role="region"
      tabindex="0"
      :class="{ dragging, 'art-surface': artistic }"
      @keydown="keyboardBrowse"
      @pointerdown="startDrag"
      @pointermove="moveDrag"
      @pointerup="stopDrag"
      @pointercancel="stopDrag"
      @lostpointercapture.self="stopDrag"
      @click.capture="preventDragClick"
    >
      <ArtLyric
        v-if="artistic"
        :line="lyrics[focusIndex]"
        :mode="layout"
        :index="focusIndex"
        :singing="singing === focusIndex && singing >= 0"
        :interval="(lyrics[focusIndex + 1]?.start ?? p.duration) - (lyrics[focusIndex]?.start ?? 0)"
      />
      <template v-else>
        <button
          v-for="(line, i) in lyrics"
          :key="i"
          type="button"
          :class="{
            now: i === singing,

            'line-timed': !line.words?.length,
            'lyric-preview': i === preview,
            'lyric-context': i === focusIndex && i !== singing && i !== preview,
            'phrase-arrival': i === phraseArrival && !line.words,
            'line-leaving': i === leaving,
            'line-entering': i === entering,
            'line-intro': single && active < 0 && preview === null && i === 0,
          }"
          :data-offset="Math.max(-3, Math.min(3, i - Math.max(0, focusIndex)))"
          :data-distance="Math.min(3, Math.abs(i - Math.max(0, focusIndex)))"
          :data-length="lengths[i]"
          :tabindex="
            showList ||
            (!resting &&
              (single ? i === Math.max(0, focusIndex) : Math.abs(i - Math.max(0, focusIndex)) < 3))
              ? undefined
              : -1
          "
          :aria-hidden="(resting && !showList) || undefined"
          :aria-current="i === singing ? 'true' : undefined"
          :aria-label="
            (browsing ? time(line.start) + ' ' : '') +
            [line.text, ...(line.captions || [])].join(' ')
          "
          @click="jump(line.start)"
        >
          <time v-if="browsing" class="lyric-time">{{ time(line.start).padStart(5, '0') }}</time>
          <LyricWords
            :line="line"
            :timed="!browsing && i === singing"
          />
        </button>
      </template>
    </div>
    <Transition name="opening">
      <InstrumentalCue
        v-if="passage"
        :key="passage.phase"
        v-bind="passage"
        :compact="layout === 'split'"
        @skip="jump"
      />
    </Transition>
    <InterludeCue
      v-if="!cinema && showList"
      :remaining="gap"
      :visible="!!gap"
      :outro="gap?.end === Infinity"
      announce
    />
    <button v-if="browsing" class="resume-lyrics" data-compact-action @click="resume">
      <LocateFixed />
      <span class="action-label">回到当前句</span>
    </button>
  </div>
</template>
