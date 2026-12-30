<script setup>
import { computed, ref } from 'vue'
import { usePassageProgress } from '../usePassageProgress'
import { Music2, SkipForward } from 'lucide-vue-next'
import { usePlayer } from '../stores/music'
import { time } from '../persistence'

const props = defineProps({
  phase: { type: String, required: true },
  start: { type: Number, required: true },
  at: { type: Number, required: true },
  compact: Boolean,
})
defineEmits(['skip'])
const player = usePlayer()
const outro = computed(() => props.phase === 'outro')
const label = computed(() => ({ intro: '跳过前奏', break: '跳过间奏', outro: '尾奏' })[props.phase])
const remaining = computed(() => Math.ceil(Math.max(0, props.at - player.position)))
const meter = ref(null)
usePassageProgress(
  meter,
  () => props.start,
  () => props.at,
)
</script>

<template>
  <div :class="compact ? 'compact-cue' : 'intro-sleeve'" :data-passage="phase">
    <div v-if="!compact" class="intro-record" aria-hidden="true">
      <img :src="player.song?.cover" alt="" draggable="false" />
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="49" stroke-opacity=".2" />
        <circle ref="meter" cx="50" cy="50" r="49" pathLength="1" stroke-dasharray="1" />
      </svg>
    </div>
    <component
      :is="outro ? 'span' : 'button'"
      :class="compact ? 'voice-cue' : 'record-caption-cue'"
      :type="outro ? undefined : 'button'"
      :aria-label="outro ? undefined : label"
      @click="!outro && $emit('skip', at)"
    >
      <svg v-if="compact" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="14" />
        <circle ref="meter" cx="16" cy="16" r="14" pathLength="1" stroke-dasharray="1" />
      </svg>
      <component :is="outro ? Music2 : SkipForward" v-if="compact" :size="13" />
      <span :class="{ 'outro-label': outro }">{{ label }}</span>
      <small v-if="at > start">{{ time(remaining) }}</small>
      <SkipForward v-if="!compact && !outro" :size="15" />
    </component>
  </div>
</template>

<style scoped>
.intro-sleeve {
  position: absolute;
  inset: 0;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: clamp(10px, 4cqh, 28px);
  pointer-events: none;
  color: #fffaf3;
}
.intro-record {
  width: min(64cqw, 62cqh, 42vh, 400px);
  aspect-ratio: 1;
  position: relative;
}
.intro-record img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
  box-shadow: 0 18px 48px #0004;
}
.intro-record svg {
  position: absolute;
  inset: -4%;
  width: 108%;
  height: 108%;
  transform: rotate(-90deg);
  fill: none;
  stroke: currentColor;
  stroke-width: 0.55;
}
.record-caption-cue {
  display: inline-flex;
  gap: 10px;
  align-items: center;
  min-height: 44px;
  padding: 0 16px;
  font-size: 14px;
  color: inherit;
  text-shadow: 0 1px 8px #0009;
  border-radius: 24px;
}
.intro-sleeve button {
  pointer-events: auto;
}
.intro-sleeve button:is(:hover, :focus-visible) {
  background: #ffffff18;
}
.intro-sleeve small {
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}
.lyrics-panel > .compact-cue {
  position: absolute;
  top: 45%;
  left: 6px;
  translate: 0 -50%;
}
.lyrics-panel .compact-cue .voice-cue {
  display: inline-flex;
  margin: 0;
  color: #fff;
}
span.voice-cue {
  pointer-events: none;
}
.cinema-titles .outro-label {
  display: none;
}
:global(.lyrics-panel.has-opening > .lyrics) {
  opacity: 0;
  pointer-events: none;
}
.opening-leave-active button {
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  :global(.now-playing:not(.reduce-motion) .intro-arrival > :is(.lyrics, .orbit-lyrics)) {
    animation: first-phrase 480ms ease-out;
  }
  :global(.now-playing:not(.reduce-motion) .opening-enter-active),
  :global(.now-playing:not(.reduce-motion) .opening-leave-active) {
    transition:
      opacity 300ms ease,
      scale 380ms ease;
  }
  .opening-enter-from,
  .opening-leave-to {
    opacity: 0;
    scale: 0.94;
  }
}
@keyframes first-phrase {
  from {
    opacity: 0;
  }
}
</style>
