<script setup>
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { useAppearance } from '../stores/appearance'
import { Play } from 'lucide-vue-next'

const props = defineProps({
  tracks: { type: Array, required: true },
  currentId: { type: String, default: '' },
  playing: Boolean,
  paused: Boolean,
})
const emit = defineEmits(['play', 'more'])

const appearance = useAppearance()
// Each moving strip clips its children. Preload just beyond both ends of its visible area.
const loaders = new Map()
function loadCover(img) {
  img.src = img.dataset.cover
  delete img.dataset.cover
}
const vCover = {
  mounted(img, { value }) {
    img.dataset.cover = value
    if (!window.IntersectionObserver) return loadCover(img)
    const row = img.closest('.home-marquee-row')
    if (!loaders.has(row)) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting, boundingClientRect } of entries) {
            if (!isIntersecting || !target.dataset.cover) continue
            if (boundingClientRect.right < 0 || boundingClientRect.left > window.innerWidth)
              target.fetchPriority = 'low'
            observer.unobserve(target)
            loadCover(target)
          }
        },
        { root: row, rootMargin: '0px 480px' },
      )
      loaders.set(row, observer)
    }
    loaders.get(row).observe(img)
  },
  updated(img, { value, oldValue }) {
    if (value === oldValue) return
    if (img.hasAttribute('data-cover')) img.dataset.cover = value
    else img.src = value
  },
  beforeUnmount(img) {
    loaders.get(img.closest('.home-marquee-row'))?.unobserve(img)
  },
}
onBeforeUnmount(() => loaders.forEach((observer) => observer.disconnect()))

const rowPacing = [
  { secondsPerCover: 10.2, start: 0.08 },
  { secondsPerCover: 12.4, start: 0.41 },
  { secondsPerCover: 9.5, start: 0.75 },
]
const rows = shallowRef([])
// Keep the shuffled slots stable when several tracks share an album cover.
const visibleRows = computed(() => {
  const current = props.tracks.find((song) => song.id === props.currentId)
  if (!current) return rows.value
  return rows.value.map((row) => ({
    ...row,
    cycle: row.cycle.map((song) => (song.cover === current.cover ? current : song)),
  }))
})

function arrangeRows(tracks) {
  const artwork = new Map()
  for (const song of tracks) {
    if (!artwork.has(song.cover)) artwork.set(song.cover, song)
  }
  const unique = [...artwork.values()]
  if (!unique.length) return []

  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const song = unique[i]
    unique[i] = unique[j]
    unique[j] = song
  }

  const groups = rowPacing.map(() => [])
  unique.forEach((song, index) => groups[index % groups.length].push(song))
  return groups.map((group, index) => {
    const pattern = group.length > 1 ? group : [unique[index % unique.length]]
    if (pattern.length === 1 && unique.length > 1) {
      pattern.push(unique[(index + 1) % unique.length])
    }
    // Repeat whole patterns so short rows span the viewport with an even seam.
    const length = Math.ceil(12 / pattern.length) * pattern.length
    const { secondsPerCover, start } = rowPacing[index]
    return {
      originals: Math.max(1, group.length),
      cycle: Array.from({ length }, (_, i) => pattern[i % pattern.length]),
      style: {
        '--period': `${length * secondsPerCover}s`,
        '--row-phase': -start,
      },
    }
  })
}

watch(
  () => props.tracks,
  (tracks) => {
    rows.value = arrangeRows(tracks)
  },
  { immediate: true },
)

function revealCover(event) {
  if (event.target.matches(':focus-visible')) {
    event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

function restoreMarquee(event) {
  if (
    !event.currentTarget.contains(event.relatedTarget) &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    event.currentTarget.scrollLeft = 0
}
const paceFrames = new Map()
function changePace(event, target) {
  if (event.pointerType !== 'mouse') return
  const row = event.currentTarget
  cancelAnimationFrame(paceFrames.get(row))
  const motion = row.firstElementChild.getAnimations()[0]
  if (!motion) return
  // Keep the compositor timeline intact, including when the row is paused.
  const from = motion.playbackRate
  const start = performance.now()
  function advance(now) {
    if (motion.playState === 'idle') return paceFrames.delete(row)
    const t = Math.max(0, Math.min(1, (now - start) / 180))
    motion.updatePlaybackRate(from + (target - from) * t * t * (3 - 2 * t))
    if (t < 1) paceFrames.set(row, requestAnimationFrame(advance))
    else paceFrames.delete(row)
  }
  paceFrames.set(row, requestAnimationFrame(advance))
}
onBeforeUnmount(() => paceFrames.forEach((timer) => cancelAnimationFrame(timer)))

let glidingRow
let glideFrame
function cancelGlide() {
  cancelAnimationFrame(glideFrame)
  glidingRow?.classList.remove('dragging')
  glidingRow = null
}
onBeforeUnmount(cancelGlide)
watch(() => [props.paused, appearance.reduceMotion, props.tracks], cancelGlide)

function seekRow(motion, time) {
  const period = motion.effect.getTiming().duration
  motion.currentTime = ((time % period) + period) % period
}

let drag,
  moved = false
function startDrag(e) {
  if (e.button !== 0 || !e.isPrimary) return
  cancelGlide()
  moved = false
  const track = e.currentTarget.firstElementChild
  const motion = track.getAnimations()[0]
  if (!motion) return
  drag = {
    row: e.currentTarget,
    y: e.clientY,
    x: e.clientX,
    previousX: e.clientX,
    stamp: e.timeStamp,
    velocity: 0,
    id: e.pointerId,
    motion,
    time: motion.currentTime,
    rate:
      (motion.effect.getTiming().duration / (track.offsetWidth / 2)) *
      (motion.effect.getTiming().direction === 'reverse' ? 1 : -1),
  }
}
function moveDrag(e) {
  if (!drag || drag.id !== e.pointerId || drag.row !== e.currentTarget || !(e.buttons & 1)) return
  const dx = e.clientX - drag.x
  if (!moved) {
    const threshold = e.pointerType === 'touch' ? 9 : 6
    if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.classList.add('dragging')
    moved = true
  }
  const elapsed = Math.max(8, e.timeStamp - drag.stamp)
  drag.velocity = 0.35 * drag.velocity + (0.65 * (e.clientX - drag.previousX)) / elapsed
  drag.previousX = e.clientX
  drag.stamp = e.timeStamp
  seekRow(drag.motion, drag.time + dx * drag.rate)
}
function stopDrag(e) {
  if (!drag || drag.id !== e.pointerId) return
  const { motion, stamp, rate, velocity } = drag
  drag = null
  glidingRow = e.currentTarget
  if (
    !moved ||
    e.type !== 'pointerup' ||
    e.timeStamp - stamp > 80 ||
    appearance.reduceMotion ||
    props.paused ||
    Math.abs(velocity) < 0.08
  )
    return cancelGlide()
  const start = performance.now()
  const distance = Math.max(-1.8, Math.min(velocity, 1.8)) * 115 * rate
  const origin = motion.currentTime
  function coast(now) {
    if (motion.playState === 'idle') return cancelGlide()
    const t = Math.min(1, Math.max(0, now - start) / 345)
    const progress = 1 - (1 - t) ** 3
    seekRow(motion, origin + distance * progress)
    if (t < 1) glideFrame = requestAnimationFrame(coast)
    else cancelGlide()
  }
  glideFrame = requestAnimationFrame(coast)
}
function preventDragClick(e) {
  if (moved && e.detail) {
    e.preventDefault()
    e.stopPropagation()
  }
  moved = false
}
</script>

<template>
  <div
    class="marquee-wall"
    :class="{ paused: paused || appearance.reduceMotion, reduced: appearance.reduceMotion }"
  >
    <div
      v-for="(row, index) in visibleRows"
      :key="index"
      class="home-marquee-row"
      :style="row.style"
      role="group"
      :aria-label="'第 ' + (index + 1) + ' 行封面'"
      @pointerenter="changePace($event, 0.7)"
      @pointerleave="changePace($event, 1)"
      @pointerdown="startDrag"
      @pointermove="moveDrag"
      @pointercancel="stopDrag"
      @lostpointercapture="stopDrag"
      @pointerup="stopDrag"
      @click.capture="preventDragClick"
      @focusin="revealCover"
      @focusout="restoreMarquee"
    >
      <div class="home-marquee-track">
        <div
          v-for="copy in 2"
          :key="copy"
          class="home-marquee-set"
          :aria-hidden="copy === 2 ? 'true' : undefined"
        >
          <button
            v-for="(song, slot) in row.cycle"
            :key="slot"
            class="home-cover"
            :aria-current="song.id === currentId ? 'true' : undefined"
            :class="{ 'home-cover-repeat': slot >= row.originals }"
            type="button"
            :tabindex="copy === 2 || slot >= row.originals ? -1 : undefined"
            :aria-hidden="slot >= row.originals ? 'true' : undefined"
            :aria-label="'播放 ' + song.artist + ' — ' + song.title"
            @click="emit('play', song)"
            @contextmenu.prevent="emit('more', song)"
          >
            <img v-cover="song.cover" alt="" decoding="async" draggable="false" />
            <span
              v-if="song.id === currentId"
              class="home-equalizer"
              :class="{ playing }"
              aria-hidden="true"
            >
              <i />
              <i />
              <i />
            </span>
            <span class="home-cover-label">
              <strong>{{ song.title }}</strong>
              <small>{{ song.artist }}</small>
            </span>
            <span class="home-cover-play" aria-hidden="true"><Play /></span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.marquee-wall {
  --home-gap: 11px;
  --home-blue: #2563eb;
  --home-tile: min(
    calc((100dvh - var(--home-header) - var(--home-clearance) - 2 * var(--home-gap) - 6px) / 3),
    30vw
  );
  -webkit-mask-image: linear-gradient(to right, transparent, #000 3%, #000 97%, transparent);
  mask-image: linear-gradient(to right, transparent, #000 3%, #000 97%, transparent);
  display: grid;
  min-width: 0;
  gap: var(--home-gap);
}

.home-marquee-row {
  --row-offset: calc((var(--home-tile) + var(--home-gap)) * var(--row-phase));
  --row-direction: reverse;
  min-width: 0;
  overflow: clip;
  padding-block: 6px;
  margin-block: -6px;
}

.home-marquee-row:nth-child(2) {
  --row-direction: normal;
}

.home-marquee-track,
.home-marquee-set {
  display: flex;
  width: max-content;
}

.home-marquee-set {
  gap: var(--home-gap);
  padding-inline-end: var(--home-gap);
}

.home-marquee-track {
  will-change: transform;
  animation: home-cover-loop var(--period) linear infinite var(--row-direction);
}

@keyframes home-cover-loop {
  from {
    transform: translateX(var(--row-offset));
  }

  to {
    transform: translateX(calc(-50% + var(--row-offset)));
  }
}

.home-marquee-row:has(:focus-visible) {
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.home-marquee-row:has(:focus-visible) .home-marquee-track {
  animation: none;
}

.home-marquee-row:has(:focus-visible)
  :is(.home-marquee-set + .home-marquee-set, .home-cover-repeat) {
  display: none;
}

.home-cover {
  position: relative;
  display: block;
  width: var(--home-tile);
  aspect-ratio: 1;
  overflow: hidden;
  padding: 0;
  border-radius: 6px;
  background: #e8e7e2;
  box-shadow: 0 1px 2px #211e1712;
  transition:
    transform 180ms ease,
    box-shadow 180ms ease;
}

.home-cover img,
.home-result img,
.home-dock-track img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.home-cover img {
  filter: saturate(0.84) contrast(0.97);
  transition: filter 140ms ease;
}
.home-cover:is(:hover, :focus-visible, [aria-current]) img {
  filter: none;
}
.home-cover[aria-current] img,
.home-result[aria-current] img {
  outline: 2px solid #fffffff2;
  outline-offset: -4px;
  border-radius: inherit;
}
.home-equalizer {
  position: absolute;
  top: 9px;
  left: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #171510d9;
}
.home-equalizer i {
  background: white;
  width: 2px;
  height: 11px;
  border-radius: 2px;
  transform: scaleY(0.45);
}
.home-equalizer i:nth-child(2) {
  transform: scaleY(1);
}
@media (prefers-reduced-motion: no-preference) {
  .marquee-wall:not(.reduced) .home-equalizer.playing i {
    animation: home-beat 0.55s ease-in-out infinite alternate;
  }
  .marquee-wall:not(.reduced) .home-equalizer.playing i:nth-child(2) {
    animation-delay: -0.4s;
  }
  .marquee-wall:not(.reduced) .home-equalizer.playing i:nth-child(3) {
    animation-delay: -0.8s;
  }
}
@keyframes home-beat {
  from {
    transform: scaleY(0.3);
  }
  to {
    transform: scaleY(1.15);
  }
}
.home-cover:is(:hover, :focus-visible) {
  z-index: 1;

  box-shadow: 0 7px 15px #1f1f193e;
}

.home-cover:focus-visible {
  outline-color: #fff;
  outline-offset: -4px;
}

.home-cover-label,
.home-cover-play {
  position: absolute;
  opacity: 0;
  transition:
    opacity 180ms ease,
    transform 180ms ease;
  pointer-events: none;
}

.home-cover-label {
  inset: auto 0 0;
  padding: 19% 21% 7% 7%;
  color: white;
  text-align: left;
  background: linear-gradient(transparent, #09090a80 50%, #08080bc9);
  text-shadow: 0 1px 6px #0005;
}
.home-cover-label strong,
.home-cover-label small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.home-cover-label strong {
  font-size: clamp(14px, calc(var(--home-tile) * 0.068), 22px);
  font-weight: 650;
}
.home-cover-label small {
  font-size: clamp(11px, calc(var(--home-tile) * 0.05), 16px);
  margin-top: 3px;
  color: #fffd;
}
.home-cover-play {
  right: 6%;
  bottom: 10%;
  color: white;
  display: grid;
  place-items: center;
}
.home-cover-play svg {
  width: clamp(14px, calc(var(--home-tile) * 0.068), 21px);
  height: auto;
  fill: currentColor;
  stroke: none;
}
.home-cover:is(:hover, :focus-visible) :is(.home-cover-label, .home-cover-play) {
  opacity: 1;
}
.home-marquee-row {
  touch-action: pan-y pinch-zoom;
  user-select: none;
}
.home-marquee-row.dragging .home-cover {
  cursor: grabbing;
  transform: none;
  box-shadow: none;
}
.home-marquee-row.dragging
  .home-cover:is(:hover, :focus-visible)
  :is(.home-cover-label, .home-cover-play) {
  opacity: 0;
}
.marquee-wall.reduced .home-marquee-row {
  touch-action: auto;
  overflow-x: auto;
  scrollbar-width: none;
}
.marquee-wall.reduced .home-marquee-track {
  animation: none;
}
.marquee-wall.reduced :is(.home-marquee-set + .home-marquee-set, .home-cover-repeat) {
  display: none;
}
.home-marquee-row.dragging .home-marquee-track,
.paused .home-marquee-track {
  animation-play-state: paused;
}
@media (max-width: 767px) {
  .marquee-wall {
    --home-gap: 8px;
    --home-tile: min(
      calc((100dvh - var(--home-header) - var(--home-clearance) - 2 * var(--home-gap) - 48px) / 3),
      50vw
    );
  }
}
@media (max-height: 510px) and (orientation: landscape) {
  .marquee-wall {
    --home-gap: 5px;
    --home-tile: max(30px, calc((100dvh - var(--home-header) - var(--home-clearance) - 24px) / 3));
  }
}
@media (prefers-reduced-motion: reduce) {
  .home-marquee-row {
    touch-action: auto;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }

  .home-marquee-track,
  #main-content.home-main > :is(.home-gallery, .collection-gallery),
  #main-content.home-route-enter {
    animation: none;
  }

  .home-marquee-set + .home-marquee-set,
  .home-cover-repeat {
    display: none;
  }

  .home-gallery
    :is(.home-cover, .home-cover-label, .home-cover-play, .home-cover img, .home-result img),
  .home-surface-enter-active,
  .home-surface-leave-active {
    transition: none;
  }

  .home-cover:is(:hover, :focus-visible) {
    transform: none;
  }
}
@media (hover: none) {
  .home-cover:hover:not(:focus-visible) :is(.home-cover-label, .home-cover-play) {
    opacity: 0;
  }
  .home-cover:active {
    opacity: 0.85;
  }
  .home-marquee-row.dragging .home-cover {
    opacity: 1;
  }
}
</style>
