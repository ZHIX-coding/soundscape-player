<script setup>
import { ref, watchPostEffect, computed, onUnmounted } from 'vue'
import PlaylistArtwork from './PlaylistArtwork.vue'
import { Plus } from 'lucide-vue-next'
import { vHorizontalSwipe } from '../horizontalSwipe'
const props = defineProps({
  collections: { type: Array, required: true },
  activeId: { type: String, required: true },
})
const emit = defineEmits(['select', 'create'])
const rail = ref(null)
const index = computed(() => props.collections.findIndex((c) => c.id === props.activeId))
function center(box) {
  const button = box?.children[index.value]
  if (button) box.scrollLeft = button.offsetLeft - (box.clientWidth - button.offsetWidth) / 2
}
const observer = new ResizeObserver(() => center(rail.value))
onUnmounted(() => observer.disconnect())
watchPostEffect(() => {
  observer.disconnect()
  if (rail.value) observer.observe(rail.value)
  center(rail.value)
})
function step(delta) {
  const item = props.collections[index.value + delta]
  if (item) emit('select', item.id)
}
</script>
<template>
  <div class="shelf-heading">
    <h2>我的歌单</h2>
    <button
      aria-label="新建歌单"
      title="新建歌单"
      class="collection-button"
      @click="emit('create')"
    >
      <Plus />
    </button>
  </div>
  <nav
    ref="rail"
    v-horizontal-swipe="{ step, enabled: () => collections.length > 1 }"
    class="playlist-rail"
    aria-label="我的歌单"
    @keydown.left.prevent="step(-1)"
    @keydown.right.prevent="step(1)"
  >
    <button
      v-for="item in collections"
      :key="item.id"
      :aria-pressed="activeId === item.id"
      @click="emit('select', item.id)"
    >
      <span class="vinyl-stack">
        <i />
        <i />
        <i />
        <PlaylistArtwork :item="item" />
      </span>
      <span>
        <b>{{ item.name }}</b>
        <small>{{ item.tracks.length }} 首</small>
      </span>
    </button>
  </nav>
</template>
<style scoped>
.shelf-heading,
.playlist-rail {
  width: min(1160px, calc(100% - 64px));
  margin: auto;
  display: flex;
  align-items: center;
}
.shelf-heading {
  justify-content: space-between;
  padding: 26px 0 16px;
}
.shelf-heading h2 {
  font-size: 22px;
}
.shelf-heading button {
  border-radius: 50%;
  width: 42px;
  padding: 0;
  background: white;
}
.playlist-rail {
  position: relative;
  gap: 14px;
  overflow: auto;
  scrollbar-width: thin;
  touch-action: pan-y pinch-zoom;
  padding: 4px 1px 16px;
  margin-bottom: 4px;
  scroll-behavior: smooth;
}
.playlist-rail button {
  flex: none;
  width: clamp(154px, 17vw, 225px);
  padding: 8px 4px;
  text-align: left;
  transform: translateX(var(--swipe-x, 0px));
}
.vinyl-stack {
  display: block;
  position: relative;
  width: 78%;
  aspect-ratio: 1;
  margin: 0 0 18px;
  isolation: isolate;
}
.vinyl-stack i {
  position: absolute;
  inset: 2%;
  border-radius: 50%;
  background:
    repeating-radial-gradient(circle, #0004 0 1px, transparent 1px 3px),
    conic-gradient(#111, #555 14%, #111 30%, #232323 55%, #737373 69%, #171717 80%, #111);
  box-shadow:
    1px 3px 5px #0006,
    inset -1px 0 #fff5;
  transition: transform 0.46s ease;
}
.vinyl-stack i:nth-child(1) {
  transform: translate(31%, -4%);
}
.vinyl-stack i:nth-child(2) {
  transform: translate(21%, -1%);
}
.vinyl-stack i:nth-child(3) {
  transform: translate(11%, 2%);
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .playlist-rail button:hover i:first-child {
    transform: translate(36%, -4%) rotate(21deg);
  }
  .playlist-rail button:hover i:nth-child(2) {
    transform: translate(24%, -2%) rotate(13deg);
  }
}
.playlist-rail button[aria-pressed='true'] b::before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  margin: 0 7px 2px 0;
}
.playlist-rail b {
  font-size: 16px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.playlist-rail small {
  color: inherit;
  display: block;
  opacity: 0.7;
  margin-top: 6px;
}
.playlist-art {
  width: 100%;
  border-radius: 5%;
  box-shadow: 0 8px 17px -7px #26191055;
}
@media (max-width: 767px) {
  .shelf-heading,
  .playlist-rail {
    width: calc(100% - 32px);
  }
  .shelf-heading {
    padding: 12px 0;
  }
  .playlist-rail {
    gap: 9px;
    margin-bottom: 6px;
  }
  .playlist-rail button {
    width: 145px;
    gap: 9px;
    padding: 7px;
  }

  .playlist-rail b {
    font-size: 14px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .playlist-rail {
    scroll-behavior: auto;
  }
}
</style>
