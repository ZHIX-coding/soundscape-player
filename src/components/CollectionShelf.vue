<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { ChevronLeft, ChevronRight, Disc3, Heart } from 'lucide-vue-next'
import { vHorizontalSwipe } from '../horizontalSwipe'

const props = defineProps({
  collections: { type: Array, required: true },
  activeId: { type: String, required: true },
  playing: Boolean,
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
const firstCover = (item) => item.tracks.find((song) => song.cover)?.cover || ''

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

  const side = count.value >= 5 ? 2 : 1
  const first = -side
  const last = side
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
      :class="{ 'can-drag': count > 1 }"
      aria-label="歌单唱片"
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
          <span class="collection-vinyl" aria-hidden="true">
            <span
              class="collection-disc"
              :class="{ 'is-spinning': playing && offset === 0 }"
            ></span>
          </span>
          <span class="collection-folder-cover" aria-hidden="true">
            <img
              v-if="firstCover(item)"
              class="collection-single-cover"
              :src="firstCover(item)"
              alt=""
              draggable="false"
            />
            <span v-else class="collection-folder-placeholder">
              <Heart v-if="item.id === 'favorites'" />
              <Disc3 v-else />
            </span>
          </span>
        </button>
      </li>
    </ul>
    <button
      v-if="count > 1"
      type="button"
      class="collection-shelf-hint is-prev"
      aria-label="上一个歌单"
      :disabled="!canStep(-1)"
      @click="step(-1)"
    >
      <ChevronLeft aria-hidden="true" />
    </button>
    <button
      v-if="count > 1"
      type="button"
      class="collection-shelf-hint is-next"
      aria-label="下一个歌单"
      :disabled="!canStep(1)"
      @click="step(1)"
    >
      <ChevronRight aria-hidden="true" />
    </button>
  </div>
</template>
