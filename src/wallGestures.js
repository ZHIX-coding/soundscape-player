import { ref, nextTick } from 'vue'

export function useWallGestures(viewport, grid) {
  const zoom = ref(1.18)
  const pointers = new Map()
  let dragged = false
  function measure() {
    const [a, b = a] = pointers.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  function down(e) {
    if (!pointers.size) dragged = false
    if (e.button !== 0 || e.target.closest('input, a, button:not(.wall-pick)')) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function scale(factor, x, y, dx = 0, dy = 0) {
    const box = viewport.value
    const wall = grid.value
    if (!box || !wall) return
    const next = Math.min(2.6, Math.max(1, zoom.value * factor))
    if (next === zoom.value) {
      box.scrollBy(-dx, -dy)
      return
    }
    // Preserve the fractional row and column under the pointer. Grid padding
    // and the gaps between covers don't scale like the artwork.
    const bounds = box.getBoundingClientRect()
    x -= bounds.left
    y -= bounds.top
    const css = getComputedStyle(wall)
    const step = () => parseFloat(css.gridAutoRows) + parseFloat(css.rowGap)
    const padding = () => parseFloat(css.paddingTop)
    const width = () => wall.getBoundingClientRect().width + parseFloat(css.columnGap)
    const column = (box.scrollLeft + x) / width()
    const row = (box.scrollTop + y - padding()) / step()
    zoom.value = next
    nextTick(() => {
      if (grid.value !== wall) return
      box.scrollTo(column * width() - x - dx, padding() + row * step() - y - dy)
    })
  }
  function move(e) {
    if (e.pointerType === 'mouse' && !e.buttons) return up(e)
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
    if (!grid.value || !e.deltaY || e.target.closest('input')) return
    e.preventDefault()
    scale(
      Math.exp(-Math.max(-160, Math.min(160, e.deltaY * (e.deltaMode ? 16 : 1))) * 0.0015),
      e.clientX,
      e.clientY,
    )
  }
  return { zoom, down, move, up, click, wheel }
}
