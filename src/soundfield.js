export const fallbackPalette = ['#847363', '#76828a', '#b49778']

// Group nearby tones, then choose three populated, visually distinct regions.
export function coverPalette(image) {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 48
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, 48, 48)
    const pixels = ctx.getImageData(0, 0, 48, 48).data
    const groups = new Map()
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue
      const rgb = pixels.slice(i, i + 3)
      const key = rgb.map((v) => v >> 5).join()
      const group = groups.get(key) ?? { count: 0, rgb: [0, 0, 0] }
      group.count++
      rgb.forEach((v, j) => (group.rgb[j] += v))
      groups.set(key, group)
    }
    const candidates = [...groups.values()].map(({ count, rgb }) => {
      const color = rgb.map((v) => Math.round(v / count))
      const hi = Math.max(...color),
        lo = Math.min(...color)
      const weight = Math.sqrt(count) * (32 + hi - lo) * (lo > 222 || hi < 34 ? 0.12 : 1)
      return { color, weight }
    })
    if (!candidates.length) return fallbackPalette
    const chosen = []
    while (chosen.length < 3) {
      let best = -1,
        pick
      for (const { color, weight } of candidates) {
        const distance = Math.min(
          150,
          ...chosen.map((other) => Math.hypot(...color.map((v, j) => v - other[j]))),
        )
        if (weight * distance > best) {
          best = weight * distance
          pick = color
        }
      }
      chosen.push(pick)
    }
    return chosen.map((rgb) => 'rgb(' + rgb.join(',') + ')')
  } catch {
    return fallbackPalette
  }
}

// Analyse a disposable copy. Never reroute the player's output through a context.
export function openSpectrum(audio) {
  // A track change may update the store before the new stream has an audio track.
  if (audio.readyState < 2) {
    let reader
    let disposed = false
    const connect = () => {
      if (!disposed) reader = openSpectrum(audio)
    }
    audio.addEventListener('playing', connect, { once: true })
    return {
      read: () => reader?.read(),
      dispose() {
        disposed = true
        audio.removeEventListener('playing', connect)
        reader?.dispose()
      },
    }
  }
  let context, stream
  function dispose() {
    stream?.getTracks().forEach((track) => track.stop())
    context?.close().catch(() => {})
  }
  try {
    if (!audio.captureStream || !window.AudioContext) return null
    stream = audio.captureStream()
    context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.34
    analyser.maxDecibels = -15
    analyser.minDecibels = -90
    context.createMediaStreamSource(stream).connect(analyser)
    const bins = new Uint8Array(analyser.frequencyBinCount)
    const bin = (hz) =>
      Math.min(bins.length, Math.round((hz * analyser.fftSize) / context.sampleRate))
    function band(from, to) {
      let sum = 0
      for (let i = from; i < to; i++) sum += bins[i]
      return sum / (255 * Math.max(1, to - from))
    }
    const low = bin(180),
      high = bin(2400)
    return {
      dispose,
      read() {
        analyser.getByteFrequencyData(bins)
        return { bass: band(1, low), mid: band(low, high), treble: band(high, bin(12000)), bins }
      },
    }
  } catch {
    dispose()
    return null
  }
}
