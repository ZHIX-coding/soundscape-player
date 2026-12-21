<script setup>
import { ref } from 'vue'
import { Check } from 'lucide-vue-next'
import Modal from './Modal.vue'
import StagePreview from './StagePreview.vue'
import { backgroundStyles, lyricLayouts, useAppearance } from '../stores/appearance'
const appearance = useAppearance()
const hover = ref(null)
const groups = [
  { title: '歌词', key: 'lyrics', items: lyricLayouts },
  { title: '背景', key: 'background', items: backgroundStyles },
]
const preview = (key) => (hover.value?.key === key ? hover.value.id : appearance[key])
function choose(key, id) {
  hover.value = null
  appearance[key] = id
}
function peek(event, key, id) {
  if (event.pointerType === 'mouse') hover.value = { key, id }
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
              @pointerleave="hover = null"
              @keydown="hover = null"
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
        <div class="sync-adjust" role="group" aria-label="全局歌词同步">
          <span>全局歌词同步</span>
          <button
            :disabled="appearance.lyricOffset <= -3000"
            @click="appearance.lyricOffset = Math.max(-3000, appearance.lyricOffset - 50)"
          >
            提前
          </button>
          <button
            aria-label="重置歌词同步"
            title="重置歌词同步"
            @click="appearance.lyricOffset = 0"
          >
            {{ appearance.lyricOffset > 0 ? '+' : ''
            }}{{ (appearance.lyricOffset / 1000).toFixed(2) }} 秒
          </button>
          <button
            :disabled="appearance.lyricOffset >= 3000"
            @click="appearance.lyricOffset = Math.min(3000, appearance.lyricOffset + 50)"
          >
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
