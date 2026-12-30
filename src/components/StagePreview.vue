<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { usePlayer } from '../stores/music'
import { useAppearance } from '../stores/appearance'
import { useLyricClock } from '../useLyricClock'
import LyricWords from './LyricWords.vue'
import ArtLyric from './ArtLyric.vue'
import PointVeil from './PointVeil.vue'
import PlaybackBackdrop from './PlaybackBackdrop.vue'
const props = defineProps({
  layout: { type: String, required: true },
  background: { type: String, required: true },
})
const player = usePlayer(),
  prefs = useAppearance()
const surface = ref(null)
const accent = ref('#d5af89')
const { lyrics, active, wordIndex } = useLyricClock(surface)
const art = computed(() => ['perspective', 'print', 'cut'].includes(props.layout))
// Preview the vocal composition even during a long intro, without seeking the audio.
const lines = computed(() =>
  lyrics.value.length
    ? lyrics.value
    : (player.song?.plainLyrics || player.song?.title || '')
        .split('\n')
        .filter(Boolean)
        .map((text) => ({ text })),
)
const index = computed(() => Math.max(0, active.value))
const current = computed(() => lines.value[index.value])
const offsets = computed(() => (props.layout === 'single' ? [0] : [-2, -1, 0, 1, 2]))
// Follow the same line across reflow, including lines that wrap to two rows.
watch(index, async (next, old) => {
  const el = surface.value
  if (
    !el ||
    art.value ||
    prefs.reduceMotion ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  if (!el.querySelector('.lead')) return
  const anchor = Math.abs(next - old) === 1 ? el.querySelector('[data-line="' + next + '"]') : null
  const top = anchor?.getBoundingClientRect().top
  await nextTick()
  if (el !== surface.value || next !== index.value) return
  const current = el.querySelector('.lead')
  if (!current) return
  const dy = top == null ? 0 : top - current.getBoundingClientRect().top
  if (dy)
    el.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], {
      duration: 380,
      easing: 'cubic-bezier(.2,.7,.25,1)',
    })
  else current.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 220 })
})
</script>
<template>
  <div
    v-if="player.song"
    class="view-screen"
    role="img"
    :aria-label="'效果预览 · ' + player.song.title"
    :class="[
      'sample-' + layout,
      'scene-' + layout,
      {
        'stage-art': art,
        'stage-in-motion': player.playing,
        'reduce-motion': prefs.reduceMotion,
        'album-stage': background === 'album',
      },
    ]"
    :style="{ '--stage-accent': accent, '--album-brightness': prefs.glow / 100 }"
  >
    <Transition name="preview-wash">
      <PlaybackBackdrop
        :key="background === 'album' ? 'flow' : 'still'"
        :mode="background"
        :cover="player.song.cover"
        :reduce-motion="prefs.reduceMotion"
        @accent="accent = $event"
      />
    </Transition>
    <PointVeil v-if="layout === 'perspective' && background === 'color'" />
    <img class="view-cover" :src="player.song.cover" alt="" />
    <Transition name="preview-layer">
      <div v-if="art && current" ref="surface" class="art-surface">
        <ArtLyric
          :mode="layout"
          :index="index"
          :line="current"
          :word-index="active < 0 ? 0 : wordIndex"
          :interval="lines[index + 1]?.start - current.start || 4"
          singing
        />
      </div>
      <div v-else ref="surface" class="view-lines">
        <span
          v-for="offset in offsets"
          :key="index + offset"
          :data-line="index + offset"
          :class="{ lead: offset === 0, now: offset === 0 }"
        >
          <LyricWords
            v-if="!offset && current"
            :line="current"
            :word-index="active < 0 ? 0 : wordIndex"
            timed
          />
          <template v-else>{{ lines[index + offset]?.text }}</template>
        </span>
      </div>
    </Transition>
  </div>
</template>
