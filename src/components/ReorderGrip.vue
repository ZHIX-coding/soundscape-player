<script setup>
import { onBeforeUnmount } from 'vue'
import { GripVertical } from 'lucide-vue-next'

const emit = defineEmits(['move'])
let drag, frame
function start(event) {
  if (!event.isPrimary || event.button !== 0 || drag) return
  const handle = event.currentTarget
  const row = handle.parentElement
  const list = row.parentElement
  const rows = Array.from(list.children)
  if (rows.length < 2) return
  handle.setPointerCapture(event.pointerId)
  const from = rows.indexOf(row)
  const box = list.getBoundingClientRect()
  drag = {
    row,
    list,
    rows,
    from,
    to: from,
    id: event.pointerId,
    start: event.clientY,
    y: event.clientY,
    scroll: list.scrollTop,
    top: box.top,
    bottom: box.bottom,
    pitch: rows[1].offsetTop - rows[0].offsetTop,
  }
}
function move(event) {
  if (!drag || drag.id !== event.pointerId) return
  if (!drag.started && Math.abs(event.clientY - drag.start) < 4) return
  drag.started = true
  drag.row.classList.add('moving-track')
  drag.y = event.clientY
  if (!frame) frame = requestAnimationFrame(render)
}
function render() {
  frame = 0
  const d = drag
  if (!d || !d.pitch) return
  const edge = Math.min(36, (d.bottom - d.top) / 5)
  const speed = Math.min(0, d.y - d.top - edge) + Math.max(0, d.y - d.bottom + edge)
  const before = d.list.scrollTop
  if (speed) d.list.scrollTop += Math.sign(speed) * Math.min(9, Math.ceil(Math.abs(speed) / 5))
  const dy = d.y - d.start + d.list.scrollTop - d.scroll
  const next = Math.max(0, Math.min(d.rows.length - 1, d.from + Math.round(dy / d.pitch)))
  d.row.style.translate =
    '0 ' +
    (Math.min(d.bottom - d.start, Math.max(d.top - d.start, d.y - d.start)) +
      d.list.scrollTop -
      d.scroll) +
    'px'
  if (next !== d.to) {
    d.to = next
    d.rows.forEach((row, i) => {
      if (i === d.from) return
      const delta = i > d.from && i <= next ? -1 : i < d.from && i >= next ? 1 : 0
      row.style.translate = delta ? '0 ' + delta * d.pitch + 'px' : ''
    })
  }
  if (before !== d.list.scrollTop) frame = requestAnimationFrame(render)
}
function reset() {
  if (!drag) return
  cancelAnimationFrame(frame)
  frame = 0
  drag.row.classList.remove('moving-track')
  for (const row of drag.rows) row.style.removeProperty('translate')
  drag = null
}
function finish(event) {
  if (!drag || event.pointerId !== drag.id) return
  if (!drag.started) return reset()
  cancelAnimationFrame(frame)
  drag.y = event.clientY
  render()
  const delta = drag.to - drag.from
  reset()
  if (delta) emit('move', delta)
}
onBeforeUnmount(reset)
</script>
<template>
  <button
    type="button"
    tabindex="-1"
    class="sort-grip"
    aria-label="拖动排序"
    data-hint
    @pointerdown.prevent="start"
    @pointermove="move"
    @pointerup="finish"
    @lostpointercapture="reset"
    @pointercancel="reset"
  >
    <GripVertical :size="17" />
  </button>
</template>
<style>
.sort-grip {
  display: grid;
  place-items: center;
  flex: 0 0 24px;
  height: 40px;
  padding: 0;
  cursor: grab;
  touch-action: none;
  opacity: 0.48;
  color: inherit;
}
.sort-grip:hover,
.moving-track .sort-grip {
  opacity: 1;
}
.moving-track {
  position: relative;
  z-index: 2;
  isolation: isolate;
  user-select: none;
  box-shadow: 0 6px 18px #0002;
  border-radius: 10px;
  background: #26252a !important;
}
:root:has(.home-main) .moving-track {
  background: #fff !important;
}
.moving-track .sort-grip {
  cursor: grabbing;
}
</style>
