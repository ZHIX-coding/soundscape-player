<script setup>
import { computed, ref } from 'vue'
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
    :style="{ '--album-brightness': prefs.glow / 100 }"
  >
    <PlaybackBackdrop
      :mode="background"
      :cover="player.song.cover"
      :reduce-motion="prefs.reduceMotion"
    />
    <PointVeil v-if="layout === 'perspective'" />
    <img class="view-cover" :src="player.song.cover" alt="" />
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
        :key="offset"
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
  </div>
</template>
