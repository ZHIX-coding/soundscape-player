const mod = (n, size) => ((n % size) + size) % size

// Each band has one large cover and two independently divided side columns.
// Balance the last band instead of leaving a partial row at the loop boundary.
export function wallLayout(width, height, controls, count) {
  if (!count) return null
  const gap = Math.max(4, Math.min(7, Math.round(width / 240)))
  const hero = Math.min(
    width,
    Math.max(
      160,
      Math.round(
        Math.min(height * 0.76, height - controls - 18, width * 0.82, Math.max(530, width * 0.48)),
      ),
    ),
  )
  const unit = Math.max(
    1,
    Math.round(Math.min(hero * 0.83, width < 620 ? width * 0.47 : width * 0.315)),
  )
  const extra = hero - unit
  const rows = count === 2 ? 2 : Math.max(1, Math.round(count / (width < 620 ? 3.4 : 5.7)))
  const period = rows * unit + extra
  const cy = (height - controls) / 2
  const offset = Math.floor(count / rows / 2)
  const start = (row) => Math.floor((row * count) / rows)
  function nearest(index, camera) {
    const order = mod(index + offset, count)
    const row = Math.ceil(((order + 1) * rows) / count) - 1
    const center = row * unit + hero / 2
    const cycle = Math.round((camera - center) / period)
    return { row, index, y: center + cycle * period }
  }
  function visible(camera, weights, target) {
    const tiles = []
    const firstCycle = Math.floor((camera - cy - unit) / period)
    const lastCycle = Math.floor((camera + height - cy + unit) / period)
    function add(index, key, x, y, w, h, active = false) {
      const left = Math.round(x),
        top = Math.round(y)
      tiles.push({
        key,
        index: mod(index - offset, count),
        active,
        compact: w < 95 || h < 70,
        style: {
          transform: 'translate3d(' + left + 'px,' + top + 'px,0)',
          width: Math.round(x + w) - left - gap + 'px',
          height: Math.round(y + h) - top - gap + 'px',
          margin: gap / 2 + 'px',
        },
      })
    }
    for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {
      const origin = cy + cycle * period - camera
      const from = Math.max(0, Math.floor((-origin - extra) / unit) - 1)
      const to = Math.min(rows - 1, Math.ceil((height - origin) / unit) + 1)
      for (let row = from; row <= to; row++) {
        let y = origin + row * unit,
          blend = 0
        for (const [focus, weight] of weights) {
          if (row > focus.row) y += weight * extra
          if (row === focus.row) blend += weight
        }
        const h = unit + extra * blend
        const key = cycle + ':' + row + ':'
        const n = start(row + 1) - start(row)
        const ids = Array.from({ length: n }, (_, i) => start(row) + i)
        const middle = Math.floor(n / 2)
        const featured = row === target.row
        const selected = featured ? mod(target.index + offset, count) : ids[middle]
        ids.splice(ids.indexOf(selected), 1)
        const main = featured && cycle === Math.round((camera - row * unit - hero / 2) / period)
        const normal = n === 1 ? unit : width * (row % 2 ? 0.32 : 0.355)
        const centerWidth = normal + (hero - normal) * blend
        const side = (width - centerWidth) / 2
        const bias = n === 1 ? 0 : n % 2 === 0 && n > 2 ? 0.16 : row % 2 ? -0.045 : 0.045
        const left = side * (1 + bias * (1 - blend))
        add(selected, key + 'center', left, y, centerWidth, h, main)
        if (!ids.length) continue
        function stack(items, x, w, flip) {
          const slot = key + (flip ? 'r' : 'l')
          const aspect = w / h
          // On broad sides use one portrait and a pair of near-square covers.
          if (items.length === 3 && aspect >= 0.88) {
            const pair = Math.min(w * 0.48, h * 0.55)
            const outer = flip ? x + pair : x
            const inner = flip ? x : x + w - pair
            add(items[flip ? 2 : 0], slot + 'portrait', outer, y, w - pair, h)
            add(items[flip ? 0 : 1], slot + 'top', inner, y, pair, h / 2)
            add(items[flip ? 1 : 2], slot + 'bottom', inner, y + h / 2, pair, h / 2)
            return
          }
          if (items.length === 3 && aspect > 0.55) {
            const large = h * 0.56
            const small = h - large
            const split = flip ? y : y + large
            add(items[flip ? 2 : 0], slot + 'large', x, flip ? y + small : y, w, large)
            add(items[flip ? 0 : 1], slot + 'first', x, split, w / 2, small)
            add(items[flip ? 1 : 2], slot + 'second', x + w / 2, split, w / 2, small)
            return
          }
          if (items.length === 4 || (items.length === 2 && aspect > 1.15)) {
            const cell = h / (items.length / 2)
            items.forEach((id, i) =>
              add(id, slot + i, x + ((i % 2) * w) / 2, y + Math.floor(i / 2) * cell, w / 2, cell),
            )
            return
          }
          items.forEach((id, i) =>
            add(id, slot + i, x, y + (i * h) / items.length, w, h / items.length),
          )
        }
        stack(ids.slice(0, middle), 0, left, false)
        stack(ids.slice(middle), left + centerWidth, width - left - centerWidth, true)
      }
    }
    return tiles
  }
  return { visible, nearest, unit, period }
}
