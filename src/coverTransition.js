import { nextTick } from 'vue'
import { useAppearance } from './stores/appearance'

const gallery = '.home-cover:hover img, .home-cover:focus img'
const sleeve = '.cinema-sleeve img, .now-album img'
const dock = '.home-dock-track img'
const timing = { duration: 560, easing: 'cubic-bezier(.34,.08,.16,1)' }

function visibleImage(selector, src) {
  return [...document.querySelectorAll(selector)].find((image) => {
    const box = image.getBoundingClientRect()
    return (
      (!src || image.src === src) &&
      box.width &&
      box.left >= 0 &&
      box.right <= innerWidth &&
      box.top >= 0 &&
      box.bottom <= innerHeight
    )
  })
}

export function installCoverTransition(router) {
  let cancel
  router.afterEach(async (to, from, failure) => {
    if (failure || from.path === to.path) return
    cancel?.()
    const entering = to.path === '/player'
    if (
      !from.matched.length ||
      (!entering && from.path !== '/player') ||
      useAppearance().reduceMotion ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !Element.prototype.animate
    )
      return
    // The outgoing view is still mounted until Vue flushes this navigation.
    const origins = (entering ? [gallery, dock] : [sleeve])
      .map((key) => visibleImage(key))
      .filter(Boolean)
      .map((image) => ({ src: image.src, rect: image.getBoundingClientRect() }))
    await nextTick()
    if (router.currentRoute.value !== to) return
    document
      .querySelector(entering ? '.now-playing' : '.home-stage')
      ?.animate([{ opacity: 0.32 }, { opacity: 1 }], { ...timing, duration: 380 })
    for (const { src, rect } of origins) {
      const target = entering
        ? visibleImage(sleeve, src)
        : visibleImage(gallery, src) || visibleImage(dock, src)
      if (!target) continue
      const end = target.getBoundingClientRect()
      const copy = target.cloneNode(false)
      copy.alt = ''
      Object.assign(copy.style, {
        position: 'fixed',
        zIndex: 9999,
        pointerEvents: 'none',
        objectFit: 'cover',
        borderRadius: '4%',
        transformOrigin: 'top left',
        left: end.left + 'px',
        top: end.top + 'px',
        width: end.width + 'px',
        height: end.height + 'px',
      })
      document.body.append(copy)
      const hide = target.animate(
        [{ opacity: 0 }, { opacity: 0, offset: 0.77 }, { opacity: 1 }],
        timing,
      )
      const move = copy.animate(
        [
          {
            transform:
              'translate(' +
              (rect.left - end.left) +
              'px,' +
              (rect.top - end.top) +
              'px) scale(' +
              rect.width / end.width +
              ')',
          },
          { opacity: 1, offset: 0.76 },
          { transform: 'none', opacity: 0 },
        ],
        timing,
      )
      // Let the first stage layout paint before starting the shared cover clock.
      hide.pause()
      move.pause()
      let elapsed = 0
      let previous
      function advance(now) {
        elapsed += Math.min(32, now - (previous ?? now))
        previous = now
        hide.currentTime = elapsed
        move.currentTime = elapsed
        if (elapsed >= timing.duration) cleanup()
        else start = requestAnimationFrame(advance)
      }
      let start = requestAnimationFrame(advance)
      const cleanup = () => {
        cancelAnimationFrame(start)
        move.cancel()
        copy.remove()
        hide.cancel()
        if (cancel === cleanup) cancel = null
      }
      cancel = cleanup
      break
    }
  })
}
