<script setup>
import { ref, useId } from 'vue'
import Modal from './Modal.vue'
import { useMusic } from '../stores/music'
const props = defineProps({ list: { type: Object, default: null }, gallery: Boolean })
const emit = defineEmits(['close', 'saved'])
const m = useMusic(),
  name = ref(props.list?.name || ''),
  desc = ref(props.list?.description || ''),
  error = ref('')
const hintId = useId()
const errorId = useId()
function submit() {
  error.value = m.putList(props.list?.id, name.value, desc.value)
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
        <small v-if="gallery" :id="hintId">最多 24 个字符</small>
        <input
          v-model="name"
          autofocus
          placeholder="给歌单取个名字"
          required
          :aria-invalid="!!error"
          :aria-describedby="error ? errorId : gallery ? hintId : undefined"
          @input="error = ''"
        />
      </label>
      <p v-if="error" :id="errorId" role="alert" class="error">{{ error }}</p>
      <label>
        简介
        <small>选填</small>
        <textarea v-model="desc" maxlength="200" placeholder="记录这份歌单的心情"></textarea>
      </label>
      <button :class="gallery ? 'collection-pill collection-primary' : 'solid'">
        {{ list ? '保存更改' : '创建歌单' }}
      </button>
    </form>
  </Modal>
</template>
