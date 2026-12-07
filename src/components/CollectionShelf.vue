<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { ChevronLeft, ChevronRight, Disc3, Heart } from 'lucide-vue-next'
import { vHorizontalSwipe } from '../horizontalSwipe'
import PlaylistArtwork from './PlaylistArtwork.vue'

const props = defineProps({
  collections: { type: Array, required: true },
  activeId: { type: String, required: true },
})
const emit = defineEmits(['select'])
const shelf = useTemplateRef('shelf')
const count = computed(() => props.collections.length)
const activeIndex = computed(() =>
  props.collections.findIndex((item) => item.id === props.activeId),
)
const position = ref(activeIndex.value)
const wraps = computed(() => count.value > 2)
const canStep = (direction) =>
  wraps.value || (activeIndex.value + direction >= 0 && activeIndex.value + direction < count.value)
const indexAt = (slot) => ((slot % count.value) + count.value) % count.value

// Absolute slot keys let covers keep moving in the same direction across the ends of the shelf.
const entries = computed(() => {
  if (!wraps.value) {
    return props.collections.map((item, slot) => ({
      item,
      slot,
      offset: slot - position.value,
      visible: true,
    }))
  }

  const first = -Math.min(2, Math.floor((count.value - 1) / 2))
  const last = Math.min(2, Math.floor(count.value / 2))
  return Array.from({ length: last - first + 5 }, (_, index) => {
    const offset = first - 2 + index
    const slot = position.value + offset
    return {
      item: props.collections[indexAt(slot)],
      slot,
      offset,
      visible: offset >= first && offset <= last,
    }
  })
})

watch([activeIndex, count], ([index, length], [, previousLength]) => {
  if (length !== previousLength || indexAt(position.value) !== index) position.value = index
})

function select(offset) {
  if (!offset) return
  position.value += offset
  emit('select', props.collections[indexAt(position.value)].id)
}

function step(direction) {
  if (canStep(direction)) select(direction)
}

const swipe = { step, enabled: () => count.value > 1 }

async function handleKey(event) {
  if (
    !['ArrowLeft', 'ArrowRight'].includes(event.key) ||
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    document.querySelector('dialog[open]') ||
    event.target.closest?.('input, textarea, select, [contenteditable], [role="slider"]')
  )
    return

  const direction = event.key === 'ArrowLeft' ? -1 : 1
  if (!canStep(direction)) return
  event.preventDefault()
  const fromCover = event.target.closest?.('.collection-folder')
  step(direction)
  if (fromCover) {
    await nextTick()
    shelf.value?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true })
  }
}

onMounted(() => window.addEventListener('keydown', handleKey))
onUnmounted(() => window.removeEventListener('keydown', handleKey))
</script>

<template>
  <div class="collection-shelf">
    <ul
      ref="shelf"
      v-horizontal-swipe="swipe"
      class="collection-shelf-window"
      aria-label="收藏夹封面"
      role="list"
    >
      <li
        v-for="{ item, slot, offset, visible } in entries"
        :key="slot"
        class="collection-shelf-entry"
        :style="{ '--offset': offset, '--distance': Math.abs(offset) }"
        :data-distance="Math.min(3, Math.abs(offset))"
        :data-offset="offset"
        :aria-hidden="!visible || undefined"
        :inert="!visible"
      >
        <button
          type="button"
          class="collection-folder"
          :data-tone="item.id === 'favorites' ? 'liked' : indexAt(slot) % 3"
          :aria-pressed="offset === 0"
          :aria-label="item.name"
          :title="item.name"
          @click="select(offset)"
        >
          <span class="collection-folder-cover" aria-hidden="true">
            <PlaylistArtwork v-if="item.tracks.some((song) => song.cover)" :tracks="item.tracks" />
            <span v-else class="collection-folder-placeholder">
              <Heart v-if="item.id === 'favorites'" />
              <Disc3 v-else />
            </span>
          </span>
        </button>
      </li>
    </ul>
    <nav v-if="count > 1" class="collection-shelf-controls" aria-label="切换收藏夹">
      <button
        type="button"
        class="collection-icon"
        aria-label="上一个收藏夹"
        :disabled="!canStep(-1)"
        @click="step(-1)"
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <button
        type="button"
        class="collection-icon"
        aria-label="下一个收藏夹"
        :disabled="!canStep(1)"
        @click="step(1)"
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </nav>
  </div>
</template>
