<script setup>
import { computed } from 'vue'
const props = defineProps({
  text: { type: String, required: true },
  query: { type: String, default: '' },
})
const parts = computed(() => {
  const term = props.query.trim()
  const index = term ? props.text.toLowerCase().indexOf(term.toLowerCase()) : -1
  if (index < 0) return [props.text]
  const end = index + term.length
  return [props.text.slice(0, index), props.text.slice(index, end), props.text.slice(end)]
})
</script>
<template>
  <template v-for="(part, index) in parts" :key="index">
    <mark v-if="index === 1">{{ part }}</mark>
    <template v-else>{{ part }}</template>
  </template>
</template>
<style scoped>
mark {
  color: #754420;
  background: #b883391a;
  border-radius: 3px;
}
</style>
