<script setup>
import { ref, watchPostEffect, computed } from 'vue'
import { Disc3, Heart, Plus } from 'lucide-vue-next'
import { vHorizontalSwipe } from '../horizontalSwipe'
const props = defineProps({
  collections: { type: Array, required: true },
  activeId: { type: String, required: true },
})
const emit = defineEmits(['select', 'create'])
const rail = ref(null)
const index = computed(() => props.collections.findIndex((c) => c.id === props.activeId))
const cards = computed(() =>
  props.collections.map((item) => {
    const art = [...new Set(item.tracks.map((t) => t.cover).filter(Boolean))]
    return { ...item, art: art.slice(0, art.length >= 4 ? 4 : 1) }
  }),
)
watchPostEffect(() => {
  const box = rail.value
  const button = box?.children[index.value]
  if (button) box.scrollLeft = button.offsetLeft - (box.clientWidth - button.offsetWidth) / 2
})
function step(delta) {
  const item = props.collections[index.value + delta]
  if (item) emit('select', item.id)
}
</script>
<template>
  <div class="shelf-heading">
    <h2>我的歌单</h2>
    <button class="collection-button" @click="emit('create')">
      <Plus />
      新建歌单
    </button>
  </div>
  <nav
    ref="rail"
    v-horizontal-swipe="{ step, enabled: () => cards.length > 1 }"
    class="playlist-rail"
    aria-label="我的歌单"
    @keydown.left.prevent="step(-1)"
    @keydown.right.prevent="step(1)"
  >
    <button
      v-for="item in cards"
      :key="item.id"
      :aria-pressed="activeId === item.id"
      @click="emit('select', item.id)"
    >
      <span
        class="playlist-art"
        :class="{ mosaic: item.art.length === 4, liked: item.id === 'favorites' }"
      >
        <Heart v-if="item.id === 'favorites'" fill="currentColor" />
        <template v-else-if="item.art.length">
          <img v-for="cover in item.art" :key="cover" :src="cover" alt="" draggable="false" />
        </template>
        <Disc3 v-else />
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
  border-radius: 30px;
}
.playlist-rail {
  position: relative;
  gap: 14px;
  overflow: auto;
  scrollbar-width: thin;
  touch-action: pan-y pinch-zoom;
  padding: 4px 1px 16px;
  margin-bottom: 18px;
  scroll-behavior: smooth;
}
.playlist-rail button {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px;
  width: 248px;
  text-align: left;
  border-radius: 16px;
  border: 1px solid #17171414;
  transition: background 0.2s;
  transform: translateX(var(--swipe-x, 0px));
}
.playlist-rail button:hover {
  background: #ecece9;
}
.playlist-rail button[aria-pressed='true'] {
  background: #252524;
  color: white;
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
  display: grid;
  place-items: center;
  flex: none;
  width: 84px;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 9px;
  background: linear-gradient(135deg, #d3dbcb, #758a84);
  color: white;
}
.playlist-art svg {
  color: white;
  width: 40%;
  height: 40%;
}
.playlist-art.liked svg {
  fill: white;
}
.playlist-art.liked {
  background: linear-gradient(140deg, #f5a49e, #c74f61);
}
.playlist-art.mosaic {
  grid-template-columns: 1fr 1fr;
}
.playlist-art img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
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
    width: 174px;
    gap: 9px;
    padding: 7px;
  }
  .playlist-art {
    width: 54px;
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
