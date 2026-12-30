export const isLyricCredit = (line) =>
  /^(作词|作曲|编曲|制作人|监制|录音(?:师|室|工程)?|混音(?:师|室)?|混缩|母带(?:制作|处理|工程师)?|和声(?:编写)?|吉他|贝斯|鼓|弦乐|键盘|小提琴|特别支持|钢琴|发行|出品(?:人)?|版权|演唱|原唱|词曲|词|曲|Lyrics by|Composed by)\s*[:：]/i.test(
    line.text,
  )

function seconds(minutes, seconds, fraction = '') {
  return Number(minutes) * 60 + Number(seconds) + Number('0.' + fraction)
}

// Enhanced LRC uses absolute <mm:ss.xx> timestamps before each word.
// A time tag without text at the end of a line marks the release of its last word.
function timedWords(content, shift, lineStart) {
  const markers = [...content.matchAll(/<(\d+):([0-5]\d)(?:[.:](\d{1,3}))?>/g)]
  if (!markers.length || content.slice(0, markers[0].index).trim()) return {}
  const words = []
  let previous = -Infinity
  let end
  for (const [i, marker] of markers.entries()) {
    const start = Math.max(0, seconds(marker[1], marker[2], marker[3]) + shift)
    if (start < lineStart || start <= previous) return {}
    previous = start
    const text = content.slice(marker.index + marker[0].length, markers[i + 1]?.index)
    if (words.length) words.at(-1).end = start
    if (text) words.push({ start, text })
    else if (i === markers.length - 1) end = start
    else return {}
  }
  return words.length ? { words, end } : {}
}

export function parseLrc(raw) {
  const stamp = /\[(\d+):([0-5]\d)(?:[.:](\d{1,3}))?\]/g
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0) / 1000
  const lyrics = []
  for (const row of raw.split(/\r?\n/)) {
    const stamps = [...row.matchAll(stamp)]
    if (!stamps.length) continue
    const content = row.replace(stamp, '').trim()
    const text = content.replace(/<\d+:[0-5]\d(?:[.:]\d{1,3})?>/g, '').trim()
    if (!text) {
      // An empty timed line releases the preceding vocal before an instrumental.
      const previous = lyrics.at(-1)
      const stop = seconds(...stamps[0].slice(1)) - offset
      if (
        previous &&
        previous.end == null &&
        stop > (previous.words?.at(-1)?.start ?? previous.start)
      )
        previous.end = stop
      continue
    }
    const base = seconds(...stamps[0].slice(1))
    for (const marker of stamps) {
      const at = seconds(...marker.slice(1))
      const start = Math.max(0, at - offset)
      lyrics.push({ text, start, ...timedWords(content, at - base - offset, start) })
    }
  }
  lyrics.sort((a, b) => a.start - b.start)
  return lyrics
}
function validCue(cue, index, list) {
  return (
    Number.isFinite(cue?.start) &&
    cue.start >= 0 &&
    (!index || cue.start >= list[index - 1].start) &&
    typeof cue.text === 'string' &&
    (cue.end == null || (Number.isFinite(cue.end) && cue.end >= cue.start))
  )
}

// The player uses binary search on both the line and word timelines.
export function validLyrics(lines) {
  return (
    Array.isArray(lines) &&
    lines.every(
      (line, i) =>
        validCue(line, i, lines) &&
        (line.words == null || (Array.isArray(line.words) && line.words.every(validCue))) &&
        (line.captions == null ||
          (Array.isArray(line.captions) &&
            line.captions.every((text) => typeof text === 'string'))),
    )
  )
}

export function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gb18030').decode(bytes)
  }
}

export async function readLyrics(file) {
  const text = decodeText(await file.arrayBuffer())
  const lyrics = parseLrc(text)
  if (!lyrics.length) throw new Error('歌词里没有找到时间标签，例如 [00:12.30]。')
  return lyrics
}

export function lyricAt(lyrics, at) {
  const line = lyrics?.findLast((line) => line.start <= at && !isLyricCredit(line))
  return line && at <= (line.end ?? line.words?.at(-1)?.end ?? line.start + 8) ? line.text : ''
}

function formatStamp(totalSeconds, bracket = '[') {
  const clamped = Math.max(0, Number(totalSeconds) || 0)
  const wholeMillis = Math.round(clamped * 1000)
  const minutes = String(Math.floor(wholeMillis / 60000)).padStart(2, '0')
  const secs = String(Math.floor((wholeMillis % 60000) / 1000)).padStart(2, '0')
  const millis = String(wholeMillis % 1000).padStart(3, '0')
  const close = bracket === '<' ? '>' : ']'
  return `${bracket}${minutes}:${secs}.${millis}${close}`
}

export function formatLrc(lyrics) {
  if (!Array.isArray(lyrics) || !lyrics.length) return ''
  const rows = []
  for (let i = 0; i < lyrics.length; i++) {
    const line = lyrics[i]
    if (!line?.text) continue
    const head = formatStamp(line.start, '[')
    if (Array.isArray(line.words) && line.words.length) {
      let body = ''
      let prevStart = line.start
      for (const word of line.words) {
        const ws = Math.max(prevStart, Number(word.start) || 0)
        body += formatStamp(ws, '<') + word.text
        prevStart = ws
      }
      const tailEnd = line.end ?? line.words.at(-1)?.end
      if (Number.isFinite(tailEnd) && tailEnd > prevStart) {
        body += formatStamp(tailEnd, '<')
      }
      rows.push(head + body)
    } else {
      rows.push(head + line.text)
      const nextStart = lyrics[i + 1]?.start ?? Infinity
      if (Number.isFinite(line.end) && line.end > line.start && line.end < nextStart) {
        rows.push(formatStamp(line.end, '['))
      }
    }
  }
  return rows.join('\n') + '\n'
}

// Keep original rows for export. Simultaneous captions share one display cue.
export function displayCues(lines) {
  const cues = []
  for (const line of lines) {
    if (isLyricCredit(line)) continue
    const last = cues.at(-1)
    if (!last || last.start !== line.start) {
      cues.push(line)
      continue
    }
    const primary = line.words?.length && !last.words?.length ? line : last
    const texts = new Set([last.text, ...(last.captions || []), line.text])
    texts.delete(primary.text)
    cues[cues.length - 1] = { ...primary, captions: [...texts] }
  }
  return cues
}
