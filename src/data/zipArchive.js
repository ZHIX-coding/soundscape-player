const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8')

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()))
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f)
  const dosDate =
    (((year - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f)
  return { dosTime, dosDate }
}

async function toBytesAndBlob(data) {
  if (typeof data === 'string') {
    const bytes = encoder.encode(data)
    return { bytes, blob: new Blob([bytes]), size: bytes.byteLength }
  }
  if (data instanceof Uint8Array) {
    return { bytes: data, blob: new Blob([data]), size: data.byteLength }
  }
  if (data instanceof Blob) {
    const bytes = new Uint8Array(await data.arrayBuffer())
    return { bytes, blob: data, size: bytes.byteLength }
  }
  throw new Error('不支持的打包数据类型')
}

export async function createZipBlob(entries, onProgress) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('没有可打包的内容')
  if (entries.length > 65534) throw new Error('单次打包文件数量超出 ZIP 上限')

  const parts = []
  const centralParts = []
  let offset = 0
  const now = dosDateTime()

  for (let i = 0; i < entries.length; i++) {
    const { path, data } = entries[i]
    const cleanPath = String(path || '')
      .replace(/^\/+/, '')
      .replace(/\\/g, '/')
    if (!cleanPath) continue
    const nameBytes = encoder.encode(cleanPath)
    const { bytes, blob, size } = await toBytesAndBlob(data)
    if (nameBytes.length > 65535 || offset + 30 + nameBytes.length + size > 0xffffffff) {
      throw new Error('打包总大小超过 4GB，请分批导出')
    }
    const checksum = crc32(bytes)

    const localHeader = new Uint8Array(30 + nameBytes.byteLength)
    const lv = new DataView(localHeader.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true) // UTF-8 filename flag
    lv.setUint16(8, 0, true) // STORE (uncompressed)
    lv.setUint16(10, now.dosTime, true)
    lv.setUint16(12, now.dosDate, true)
    lv.setUint32(14, checksum, true)
    lv.setUint32(18, size, true)
    lv.setUint32(22, size, true)
    lv.setUint16(26, nameBytes.byteLength, true)
    lv.setUint16(28, 0, true)
    localHeader.set(nameBytes, 30)

    const centralHeader = new Uint8Array(46 + nameBytes.byteLength)
    const cv = new DataView(centralHeader.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, now.dosTime, true)
    cv.setUint16(14, now.dosDate, true)
    cv.setUint32(16, checksum, true)
    cv.setUint32(20, size, true)
    cv.setUint32(24, size, true)
    cv.setUint16(28, nameBytes.byteLength, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    centralHeader.set(nameBytes, 46)

    parts.push(localHeader, blob)
    centralParts.push(centralHeader)
    offset += localHeader.byteLength + size
    onProgress?.(i + 1, entries.length)
  }

  const centralSize = centralParts.reduce((sum, item) => sum + item.byteLength, 0)
  if (centralParts.length >= 65535 || offset + centralSize + 22 > 0xffffffff)
    throw new Error('文件过多或过大，请分批导出')
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, centralParts.length, true)
  ev.setUint16(10, centralParts.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)
  ev.setUint16(20, 0, true)

  return new Blob([...parts, ...centralParts, eocd], { type: 'application/zip' })
}

async function inflateRaw(compressed, limit) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持解压压缩格式的 ZIP，请使用新版 Edge 或 Chrome')
  }
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  let size = 0
  const bounded = stream.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        size += chunk.byteLength
        if (size > limit) throw new Error('ZIP 解压大小异常')
        controller.enqueue(chunk)
      },
    }),
  )
  return new Uint8Array(await new Response(bounded).arrayBuffer())
}

export async function readZipEntries(file) {
  if (!(file instanceof Blob) || file.size < 22) {
    throw new Error('文件为空或不是有效的 ZIP 压缩包')
  }
  if (file.size > 0xffffffff) throw new Error('请分批导入小于 4GB 的 ZIP')
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  let eocdOffset = -1
  const minOffset = Math.max(0, bytes.byteLength - 65557)
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error('无法识别该文件，请选择有效的 .zip 迁移包')
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const centralOffset = view.getUint32(eocdOffset + 16, true)
  const entries = new Map()

  let totalSize = 0
  let ptr = centralOffset
  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > bytes.byteLength || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('ZIP 目录结构已损坏，请重新导出迁移包')
    }
    const flags = view.getUint16(ptr + 8, true)
    const method = view.getUint16(ptr + 10, true)
    const checksum = view.getUint32(ptr + 16, true)
    if (flags & 1) throw new Error('请先解除 ZIP 密码保护')
    if (method !== 0 && method !== 8) throw new Error('不支持此 ZIP 压缩方式')
    const compressedSize = view.getUint32(ptr + 20, true)
    const uncompressedSize = view.getUint32(ptr + 24, true)
    const nameLen = view.getUint16(ptr + 28, true)
    const extraLen = view.getUint16(ptr + 30, true)
    const commentLen = view.getUint16(ptr + 32, true)
    const localOffset = view.getUint32(ptr + 42, true)

    const nameSlice = bytes.subarray(ptr + 46, ptr + 46 + nameLen)
    const rawName =
      flags & 0x0800
        ? decoder.decode(nameSlice)
        : new TextDecoder('gb18030', { fatal: false }).decode(nameSlice)
    const normalizedName = rawName.replace(/\\/g, '/').replace(/^\/+/, '')
    ptr += 46 + nameLen + extraLen + commentLen

    if (!normalizedName || normalizedName.endsWith('/')) continue
    totalSize += uncompressedSize
    if (totalSize > 0xffffffff || ptr > eocdOffset) throw new Error('ZIP 过大或目录异常')
    if (entries.has(normalizedName) || normalizedName.split('/').includes('..'))
      throw new Error('ZIP 文件路径重复或无效')
    if (localOffset + 30 > bytes.byteLength || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('ZIP 文件头损坏，无法读取内部曲目')
    }
    const localNameLen = view.getUint16(localOffset + 26, true)
    const localExtraLen = view.getUint16(localOffset + 28, true)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compressedSize
    if (dataEnd > centralOffset) {
      throw new Error('ZIP 文件不完整或下载未完成')
    }

    async function extractBytes() {
      const slice = bytes.subarray(dataStart, dataEnd)
      const result = method === 0 ? slice : await inflateRaw(slice, uncompressedSize)
      if (result.length !== uncompressedSize || crc32(result) !== checksum)
        throw new Error('压缩包内文件损坏：' + normalizedName)
      return result
    }

    entries.set(normalizedName, {
      path: normalizedName,
      size: uncompressedSize,
      method,
      extractBytes,
      async extractText() {
        const out = await extractBytes()
        try {
          return new TextDecoder('utf-8', { fatal: true }).decode(out)
        } catch {
          return new TextDecoder('gb18030').decode(out)
        }
      },
      async extractBlob(type = '') {
        const out = await extractBytes()
        return new Blob([out], type ? { type } : undefined)
      },
    })
  }

  return entries
}
