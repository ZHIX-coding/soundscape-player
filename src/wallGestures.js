export function useWallGestures(viewport) {
  let drag = null
  let dragged = false
  function down(e) {
    if (!e.isPrimary || e.button !== 0) return
    dragged = false
    if (e.target.closest('input,a,button:not(.wall-pick)')) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return
    if (!e.buttons) return up(e)
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!dragged && Math.hypot(dx, dy) < 5) return
    const box = viewport.value
    if (!dragged) box.setPointerCapture(e.pointerId)
    dragged = true
    box.scrollBy(0, -dy)
    drag.x = e.clientX
    drag.y = e.clientY
  }
  function up(e) {
    if (drag?.id === e.pointerId) drag = null
  }
  function click(e) {
    if (dragged && e.detail) {
      e.stopPropagation()
      e.preventDefault()
    }
    dragged = false
  }
  return { down, move, up, click }
}
