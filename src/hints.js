export function installHints() {
  const tip = document.createElement('div')
  tip.className = 'instant-hint'
  tip.setAttribute('aria-hidden', 'true')
  let active
  function hide() {
    active = null
    tip.remove()
  }
  function show(event) {
    if (event.pointerType === 'touch') return
    if (active && !active.isConnected) hide()
    const target = event.target?.closest?.('[data-hint]')
    if (!target || active === target) return
    if (event.type === 'focusin' && !target.matches(':focus-visible')) return
    const label = target.getAttribute('aria-label')
    if (!label) return
    active = target
    tip.textContent = label
    const host = target.closest('dialog') || document.fullscreenElement || document.body
    host.append(tip)
    const rect = target.getBoundingClientRect()
    const x = rect.left + (rect.width - tip.offsetWidth) / 2
    const y = rect.top - tip.offsetHeight - 7
    tip.style.left = Math.max(6, Math.min(x, innerWidth - tip.offsetWidth - 6)) + 'px'
    tip.style.top = (y < 6 ? rect.bottom + 7 : y) + 'px'
  }
  document.addEventListener('pointerover', show)
  document.addEventListener('focusin', show)
  document.addEventListener('pointerout', (event) => {
    if (active && (!active.isConnected || !active.contains(event.relatedTarget))) hide()
  })
  document.addEventListener('focusout', hide)
  document.addEventListener('pointerdown', hide)
  document.addEventListener('keydown', hide)
  window.addEventListener('scroll', hide, true)
  window.addEventListener('blur', hide)
  window.addEventListener('resize', hide)
}
