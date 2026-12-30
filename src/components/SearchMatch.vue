<script setup>
import { computed } from 'vue'
const props = defineProps({
  text: { type: String, required: true },
  query: { type: String, default: '' },
})
const parts = computed(() => {
  const terms = [...new Set(props.query.toLowerCase().split(/\s+/).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  )
  if (!terms.length) return [props.text]
  const source = props.text.toLowerCase(),
    result = []
  let start = 0
  for (let i = 0; i < source.length;) {
    const term = terms.find((item) => source.startsWith(item, i))
    if (!term) {
      i++
      continue
    }
    result.push(props.text.slice(start, i), props.text.slice(i, i + term.length))
    i += term.length
    start = i
  }
  result.push(props.text.slice(start))
  return result
})
</script>
<template>
  <template v-for="(part, index) in parts" :key="index">
    <mark v-if="index % 2 === 1">{{ part }}</mark>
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
