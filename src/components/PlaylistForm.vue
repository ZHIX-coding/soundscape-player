<script setup>
import { ref, useId } from 'vue'
import PlaylistArtwork from './PlaylistArtwork.vue'
import Modal from './Modal.vue'
import { useMusic } from '../stores/music'
const props = defineProps({ list: { type: Object, default: null }, gallery: Boolean })
const emit = defineEmits(['close', 'saved'])
const m = useMusic(),
  name = ref(props.list?.name || ''),
  desc = ref(props.list?.description || ''),
  error = ref('')
const theme = ref(props.list?.theme || '')
const options = { '': '自动拼图', pine: '松林', night: '月夜', dune: '沙丘', rose: '晚霞' }
const uploading = ref(false)
const filePicker = ref(null)
async function upload(event) {
  const file = event.target.files[0]
  if (!file) return
  event.target.value = ''
  uploading.value = true
  error.value = ''
  try {
    const image = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 420
    const size = Math.min(image.width, image.height)
    canvas
      .getContext('2d')
      .drawImage(
        image,
        (image.width - size) / 2,
        (image.height - size) / 2,
        size,
        size,
        0,
        0,
        420,
        420,
      )
    image.close()
    theme.value = canvas.toDataURL('image/jpeg', 0.82)
  } catch {
    error.value = '无法读取封面，请选择 JPG、PNG 或 WebP 图片'
  } finally {
    uploading.value = false
  }
}
const errorId = useId()
function submit() {
  if (uploading.value) return
  error.value = m.putList(props.list?.id, name.value, desc.value, theme.value)
  if (!error.value) {
    emit('saved', props.list?.id || m.lists.at(-1).id)
    emit('close')
  }
}
</script>
<template>
  <Modal
    :title="list ? '编辑歌单' : '新建歌单'"
    :panel-class="gallery ? 'collection-dialog' : ''"
    @close="emit('close')"
  >
    <form novalidate @submit.prevent="submit">
      <label>
        歌单名称
        <input
          v-model="name"
          autofocus
          required
          :aria-invalid="!!error"
          :aria-describedby="error ? errorId : undefined"
          @input="error = ''"
        />
      </label>
      <p v-if="error" :id="errorId" role="alert" class="error">{{ error }}</p>
      <label>
        简介
        <textarea v-model="desc" maxlength="200"></textarea>
      </label>
      <div class="print-options" role="group" aria-label="歌单封面">
        <button
          v-for="(label, key) in options"
          :key="key"
          type="button"
          :aria-pressed="theme === key"
          @click="theme = key"
        >
          <PlaylistArtwork v-if="key" :item="{ theme: key }" />
          <span v-else class="auto-print">◫</span>
          {{ label }}
        </button>
        <input
          ref="filePicker"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          @change="upload"
        />
        <button
          type="button"
          :disabled="uploading"
          :aria-pressed="theme.startsWith('data:image/')"
          @click="filePicker.click()"
        >
          <PlaylistArtwork v-if="theme.startsWith('data:image/')" :item="{ theme }" />
          <span v-else class="auto-print">+</span>
          上传
        </button>
      </div>
      <button :disabled="uploading" :class="gallery ? 'collection-submit' : 'solid'">
        {{ list ? '保存更改' : '创建歌单' }}
      </button>
    </form>
  </Modal>
</template>
<style scoped>
.print-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin: 14px 0;
}
.print-options button {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 6px 0;
  border-radius: 10px;
  font-size: 12px;
  color: inherit;
}
.print-options button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 1.5px currentColor;
}
.playlist-art,
.auto-print {
  width: min(10vw, 48px);
}
.auto-print {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  background: #8882;
  border-radius: 8px;
  font-size: 24px;
}
</style>
