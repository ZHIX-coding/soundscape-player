<script setup>
import { usePlayer } from '../stores/music'
import { computed, ref, onBeforeUnmount } from 'vue'
import { Check } from 'lucide-vue-next'
import Modal from './Modal.vue'
import StagePreview from './StagePreview.vue'
import { backgroundStyles, lyricLayouts, useAppearance } from '../stores/appearance'
const appearance = useAppearance()
const player = usePlayer()
const globalSync = ref(false)
const songOffset = computed(() => appearance.trackOffsets[player.id] ?? 0)
const offset = computed({
  get: () => (globalSync.value ? appearance.lyricOffset : songOffset.value),
  set: (ms) => {
    if (globalSync.value) appearance.lyricOffset = ms
    else appearance.adjustTrack(player.id, ms)
  },
})
const hover = ref(null)
const groups = [
  { title: '歌词', key: 'lyrics', items: lyricLayouts },
  { title: '背景', key: 'background', items: backgroundStyles },
]
const preview = (key) => (hover.value?.key === key ? hover.value.id : appearance[key])
let hoverTimer
function clearHover() {
  clearTimeout(hoverTimer)
  hover.value = null
}
onBeforeUnmount(clearHover)
function leave() {
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(clearHover, 150)
}
function choose(key, id) {
  clearHover()
  appearance[key] = id
}
function peek(event, key, id) {
  if (event.pointerType !== 'mouse') return
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => {
    hover.value = { key, id }
  }, 110)
}
const emit = defineEmits(['close'])
</script>
<template>
  <Modal title="显示" panel-class="display-panel" @close="emit('close')">
    <div class="view-editor">
      <StagePreview :layout="preview('lyrics')" :background="preview('background')" />
      <div class="view-options">
        <fieldset v-for="group in groups" :key="group.key">
          <legend>{{ group.title }}</legend>
          <div class="view-grid">
            <button
              v-for="{ id, label } in group.items"
              :key="id"
              :aria-pressed="appearance[group.key] === id"
              @pointerenter="peek($event, group.key, id)"
              @pointerleave="leave"
              @keydown="clearHover"
              @click="choose(group.key, id)"
            >
              <Check v-if="appearance[group.key] === id" :size="12" />
              {{ label }}
            </button>
          </div>
        </fieldset>
        <label v-if="appearance.background === 'album'" class="view-light">
          亮度
          <input
            v-model.number="appearance.glow"
            type="range"
            min="0"
            max="100"
            aria-label="背景亮度"
          />
          <output>{{ appearance.glow }}%</output>
        </label>
        <div class="sync-scope" role="group" aria-label="歌词同步范围">
          <button :aria-pressed="!globalSync" @click="globalSync = false">仅此曲</button>
          <button :aria-pressed="globalSync" @click="globalSync = true">全局</button>
          <small v-if="appearance.lyricOffset || songOffset">
            合计 {{ ((appearance.lyricOffset + songOffset) / 1000).toFixed(2) }} 秒
          </small>
        </div>
        <div
          class="sync-adjust"
          role="group"
          :aria-label="globalSync ? '全局歌词同步' : '当前歌曲歌词同步'"
        >
          <span>歌词同步</span>
          <button :disabled="offset <= -3000" @click="offset = Math.max(-3000, offset - 50)">
            提前
          </button>
          <button aria-label="重置歌词同步" title="重置歌词同步" @click="offset = 0">
            {{ offset > 0 ? '+' : '' }}{{ (offset / 1000).toFixed(2) }} 秒
          </button>
          <button :disabled="offset >= 3000" @click="offset = Math.min(3000, offset + 50)">
            延后
          </button>
        </div>
        <label class="view-motion">
          减少动效
          <input v-model="appearance.reduceMotion" type="checkbox" role="switch" />
        </label>
      </div>
    </div>
  </Modal>
</template>
<style src="./stageSettings.css"></style>
