<script setup>
import { computed, inject } from 'vue'
import { lyricWordKey } from '../useLyricClock'
const props = defineProps({
  line: { type: Object, required: true },
  wordIndex: { type: Number, default: undefined },
  timed: Boolean,
})
const cursor = inject(lyricWordKey, null)
const current = computed(() => props.wordIndex ?? cursor?.value ?? -1)
</script>

<template>
  <span class="lyric-text">
    <template v-if="line.words">
      <span
        v-for="(word, index) in line.words"
        :key="index"
        :class="{
          'word-sung': timed && index < current,
          'word-pending': timed && index > current,
          'word-current': timed && index === current,
        }"
      >
        {{ word.text }}
      </span>
    </template>
    <span v-else class="phrase-ink">{{ line.text }}</span>
    <small v-for="caption in line.captions" :key="caption" class="lyric-caption">
      {{ caption }}
    </small>
  </span>
</template>
<style scoped>
.lyric-caption {
  display: block;
  margin-top: 0.36em;
  font-size: 0.61em;
  line-height: 1.4;
  font-weight: 500;
  letter-spacing: normal;
  opacity: 0.77;
  overflow-wrap: anywhere;
  color: inherit;
  -webkit-text-fill-color: currentColor;
}
</style>
