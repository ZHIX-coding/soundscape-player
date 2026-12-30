<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import LyricWords from './LyricWords.vue'
const props = defineProps({
  line: { type: Object, default: null },
  mode: { type: String, required: true },
  index: { type: Number, required: true },
  wordIndex: { type: Number, default: undefined },
  singing: Boolean,
  interval: { type: Number, required: true },
})
const root = ref(null)
const direction = computed(() => (props.index % 2 ? -1 : 1))
const mark = computed(() => {
  const text = props.line?.text || ''
  return (
    text.match(/[\p{Script=Han}]/gu)?.at(-1) ||
    text.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ||
    ''
  )
})
const timing = computed(() => ({
  '--direction': direction.value,
  '--travel': Math.min(1, Math.max(0.18, (props.interval - 0.55) / 1.7)),
  '--arrival': Math.min(560, Math.max(150, props.interval * 180)) + 'ms',
}))
let observer, measured
function fit() {
  const el = root.value?.querySelector('.art-line:not(.lyric-shot-leave-active)')
  if (!el) {
    measured = null
    return
  }
  const w = root.value.clientWidth,
    h = root.value.clientHeight
  if (!w || !h) return
  // Mount and ResizeObserver can report the same line before the first paint.
  if (measured?.el === el && measured.line === props.line && measured.w === w && measured.h === h)
    return
  measured = { el, line: props.line, w, h }
  const portrait = w < h
  const text = el.querySelector('.lyric-text')
  const maxWidth =
    w * (props.mode === 'print' ? (portrait ? 0.83 : 0.63) : props.mode === 'cut' ? 0.86 : 0.94)
  const maxHeight = h * (portrait ? 0.71 : 0.76)
  const initial = Math.min(
    h * 0.36,
    w * (portrait ? 0.155 : props.mode === 'print' ? 0.093 : 0.124),
  )
  const cap =
    props.mode === 'perspective'
      ? Math.min(initial, w * (portrait ? 0.124 : 0.093), h * 0.25)
      : initial
  el.style.width = maxWidth + 'px'
  // Keep a phrase intact when a single line can still carry the composition.
  if (props.mode === 'perspective') {
    el.style.fontSize = cap + 'px'
    text.style.whiteSpace = 'pre'
    const single = cap * Math.min(1, maxWidth / text.scrollWidth)
    text.style.removeProperty('white-space')
    if (!props.line?.captions?.length && single >= cap * (portrait ? 0.82 : 0.54)) {
      el.style.fontSize = single * 0.97 + 'px'
      return
    }
    // Use the wrapped height as a first estimate. Only search for unusually long lines.
    const size = cap * Math.min(1, maxHeight / text.offsetHeight)
    el.style.fontSize = size + 'px'
    if (text.offsetHeight <= maxHeight && text.scrollWidth <= maxWidth + 1) return
  }
  el.style.fontSize = cap + 'px'
  if (text.scrollWidth <= maxWidth + 1 && text.offsetHeight <= maxHeight) return
  let lo = 10,
    hi = cap
  // Measure the real typeface, including CJK punctuation and wrapped Latin words.
  for (let i = 0; i < 8; i++) {
    const size = (lo + hi) / 2
    el.style.fontSize = size + 'px'
    if (text.scrollWidth <= maxWidth + 1 && text.offsetHeight <= maxHeight) lo = size
    else hi = size
  }
  el.style.fontSize = lo + 'px'
}
watch([() => props.line, () => props.mode], fit, { flush: 'post' })
onMounted(() => {
  observer = new ResizeObserver(fit)
  observer.observe(root.value)
  fit()
  if (document.fonts.status === 'loading') document.fonts.ready.then(() => {
    measured = null
    fit()
  })
})
onBeforeUnmount(() => observer?.disconnect())
</script>
<template>
  <div
    ref="root"
    class="art-frame"
    :class="{ compact: interval < 1.45, latin: /^[^\u3400-\u9fff]*[a-z]/i.test(line?.text || '') }"
    :style="timing"
  >
    <div v-if="mode === 'print'" :key="mark" class="type-mark" aria-hidden="true">{{ mark }}</div>
    <div v-if="mode === 'cut'" class="cut-disc" aria-hidden="true"></div>
    <Transition name="lyric-shot">
      <div
        v-if="line"
        :key="mode + index"
        class="art-line"
        :class="{ now: singing, 'art-context': !singing, 'line-timed': !line.words?.length }"
      >
        <div class="art-camera">
          <LyricWords :line="line" :word-index="wordIndex" :timed="singing" />
        </div>
      </div>
    </Transition>
  </div>
</template>
