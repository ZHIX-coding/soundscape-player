import { ref, nextTick } from 'vue'

export function useWallGestures(viewport) {
  const zoom = ref(1.18)
  const pointers = new Map()
  let dragged = false
  function measure() {
    const [a, b = a] = pointers.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  function down(e) {
    if (e.button !== 0 || e.target.closest('input, a, button:not(.wall-pick)')) return
    if (!pointers.size) dragged = false
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function scale(factor, x, y, dx = 0, dy = 0) {
    const box = viewport.value
    const before = zoom.value
    zoom.value = Math.min(2.6, Math.max(1, before * factor))
    const ratio = zoom.value / before
    const left = (box.scrollLeft + x) * ratio - x - dx
    const top = (box.scrollTop + y) * ratio - y - dy
    if (ratio === 1) box.scrollTo(left, top)
    else nextTick(() => box.scrollTo(left, top))
  }
  function move(e) {
    const point = pointers.get(e.pointerId)
    if (!point) return
    if (!dragged && pointers.size === 1 && Math.hypot(point.x - e.clientX, point.y - e.clientY) < 5)
      return
    const box = viewport.value
    dragged = true
    box.setPointerCapture(e.pointerId)
    const old = measure()
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = measure()
    scale(
      old.distance ? now.distance / old.distance : 1,
      old.x,
      old.y,
      now.x - old.x,
      now.y - old.y,
    )
  }
  function up(e) {
    pointers.delete(e.pointerId)
  }
  function click(e) {
    if (dragged && e.detail) {
      e.stopPropagation()
      e.preventDefault()
    }
    dragged = false
  }
  function wheel(e) {
    if (!e.deltaY || e.target.closest('input')) return
    e.preventDefault()
    scale(
      Math.exp(-Math.max(-160, Math.min(160, e.deltaY * (e.deltaMode ? 16 : 1))) * 0.0015),
      e.clientX,
      e.clientY,
    )
  }
  return { zoom, down, move, up, click, wheel }
}
