export const EXPORT_TARGET_BYTES = Math.round(2.5 * 1024 * 1024)
export const EXPORT_LOSSLESS_MAX_BYTES = Math.round(3.5 * 1024 * 1024)
export const EXPORT_QUALITY_MAX = 0.98
export const EXPORT_QUALITY_MIN = 0.90
export const EXPORT_SEARCH_STEPS = 5

export function computePngKeepLimit(relitBytes: number): number {
  if (!Number.isFinite(relitBytes) || relitBytes <= 0) return EXPORT_TARGET_BYTES
  return Math.min(EXPORT_LOSSLESS_MAX_BYTES, Math.max(EXPORT_TARGET_BYTES, Math.round(relitBytes * 1.25)))
}

export function selectExportDimensions(
  baseWidth: number,
  baseHeight: number,
  relitWidth: number,
  relitHeight: number
) {
  const baseArea = Math.max(0, baseWidth) * Math.max(0, baseHeight)
  const relitArea = Math.max(0, relitWidth) * Math.max(0, relitHeight)
  if (baseArea >= relitArea && baseWidth > 0 && baseHeight > 0) {
    return { width: baseWidth, height: baseHeight }
  }
  return {
    width: relitWidth > 0 ? relitWidth : baseWidth,
    height: relitHeight > 0 ? relitHeight : baseHeight,
  }
}

export function chooseTargetMime(
  sourceMime: string,
  hasAlpha: boolean
): { mime: 'image/jpeg' | 'image/webp'; ext: 'jpg' | 'webp' } {
  if (sourceMime === 'image/webp' || hasAlpha) {
    return { mime: 'image/webp', ext: 'webp' }
  }
  return { mime: 'image/jpeg', ext: 'jpg' }
}

export async function encodeWithinBudget<T extends { size: number }>(
  encodeAtQuality: (quality: number) => Promise<T | null>,
  maxBytes: number
): Promise<{ blob: T; quality: number } | null> {
  if (maxBytes <= 0) {
    const blob = await encodeAtQuality(0.92)
    return blob ? { blob, quality: 0.92 } : null
  }

  const maxBlob = await encodeAtQuality(EXPORT_QUALITY_MAX)
  if (!maxBlob) return null
  if (maxBlob.size <= maxBytes) {
    return { blob: maxBlob, quality: EXPORT_QUALITY_MAX }
  }

  const minBlob = await encodeAtQuality(EXPORT_QUALITY_MIN)
  if (!minBlob) {
    return { blob: maxBlob, quality: EXPORT_QUALITY_MAX }
  }
  if (minBlob.size > maxBytes) {
    return { blob: minBlob, quality: EXPORT_QUALITY_MIN }
  }

  let low = EXPORT_QUALITY_MIN
  let high = EXPORT_QUALITY_MAX
  let best: { blob: T; quality: number } = { blob: minBlob, quality: EXPORT_QUALITY_MIN }

  for (let step = 0; step < EXPORT_SEARCH_STEPS; step++) {
    const mid = Math.round(((low + high) / 2) * 1000) / 1000
    const candidate = await encodeAtQuality(mid)
    if (!candidate) break
    if (candidate.size <= maxBytes) {
      best = { blob: candidate, quality: mid }
      low = mid
    } else {
      high = mid
    }
  }

  return best
}

const SAFE_PNG_CHUNKS = new Set([
  'IHDR',
  'PLTE',
  'tRNS',
  'IDAT',
  'IEND',
  'pHYs',
  'sRGB',
  'gAMA',
  'cHRM',
  'bKGD',
])
const UNWANTED_WEBP_CHUNKS = new Set(['EXIF', 'XMP ', 'C2PA', 'ICCP'])
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function concatByteChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0
  for (const chunk of chunks) total += chunk.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let s = ''
  for (let i = 0; i < length; i++) {
    s += String.fromCharCode(bytes[start + i])
  }
  return s
}

function stripPngBytes(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 24) return bytes
  for (let i = 0; i < PNG_MAGIC.length; i++) {
    if (bytes[i] !== PNG_MAGIC[i]) return bytes
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const kept: Uint8Array[] = [bytes.subarray(0, 8)]
  let offset = 8
  let sawIend = false
  let removed = false

  while (offset + 12 <= bytes.length) {
    const chunkLen = view.getUint32(offset, false)
    if (chunkLen > 0x7fffffff || offset + 12 + chunkLen > bytes.length) {
      return bytes
    }
    const chunkType = readAscii(bytes, offset + 4, 4)
    const totalChunkBytes = 12 + chunkLen
    if (SAFE_PNG_CHUNKS.has(chunkType)) {
      kept.push(bytes.subarray(offset, offset + totalChunkBytes))
    } else {
      removed = true
    }
    offset += totalChunkBytes
    if (chunkType === 'IEND') {
      sawIend = true
      if (offset < bytes.length) removed = true
      break
    }
  }

  if (!sawIend) return bytes
  return removed ? concatByteChunks(kept) : bytes
}

function stripJpegBytes(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes
  const kept: Uint8Array[] = [bytes.subarray(0, 2)]
  let offset = 2
  let removed = false

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return bytes
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1
    }
    if (offset >= bytes.length) break
    const marker = bytes[offset++]

    if (marker === 0xd9) {
      kept.push(Uint8Array.of(0xff, 0xd9))
      if (offset < bytes.length) removed = true
      return removed ? concatByteChunks(kept) : bytes
    }

    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(Uint8Array.of(0xff, marker))
      continue
    }

    if (offset + 2 > bytes.length) return bytes
    const segLength = (bytes[offset] << 8) | bytes[offset + 1]
    if (segLength < 2 || offset + segLength > bytes.length) return bytes

    if (marker === 0xda) {
      const scanStart = offset + segLength
      kept.push(Uint8Array.of(0xff, 0xda), bytes.subarray(offset, scanStart))
      let p = scanStart
      let switchedToMarker = false
      while (p < bytes.length) {
        const ff = bytes.indexOf(0xff, p)
        if (ff === -1 || ff + 1 >= bytes.length) {
          kept.push(bytes.subarray(scanStart))
          return removed ? concatByteChunks(kept) : bytes
        }
        const nextByte = bytes[ff + 1]
        if (nextByte === 0x00 || (nextByte >= 0xd0 && nextByte <= 0xd7)) {
          p = ff + 2
          continue
        }
        if (nextByte === 0xff) {
          p = ff + 1
          continue
        }
        if (nextByte === 0xd9) {
          kept.push(bytes.subarray(scanStart, ff + 2))
          if (ff + 2 < bytes.length) removed = true
          return removed ? concatByteChunks(kept) : bytes
        }
        kept.push(bytes.subarray(scanStart, ff))
        offset = ff
        switchedToMarker = true
        break
      }
      if (!switchedToMarker) {
        kept.push(bytes.subarray(scanStart))
        return removed ? concatByteChunks(kept) : bytes
      }
      continue
    }

    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
      removed = true
      offset += segLength
      continue
    }

    kept.push(Uint8Array.of(0xff, marker), bytes.subarray(offset, offset + segLength))
    offset += segLength
  }

  return removed ? concatByteChunks(kept) : bytes
}

function stripWebpBytes(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 12 || readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 4) !== 'WEBP') {
    return bytes
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const header = new Uint8Array(bytes.subarray(0, 12))
  const kept: Uint8Array[] = [header]
  let offset = 12
  let removed = false

  while (offset + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, offset, 4)
    const chunkSize = view.getUint32(offset + 4, true)
    if (offset + 8 + chunkSize > bytes.length) return bytes
    const nextOffset = Math.min(bytes.length, offset + 8 + chunkSize + (chunkSize % 2))
    if (UNWANTED_WEBP_CHUNKS.has(chunkId)) {
      removed = true
    } else if (chunkId === 'VP8X' && chunkSize >= 1) {
      const copy = new Uint8Array(bytes.subarray(offset, nextOffset))
      const cleared = copy[8] & ~(0x20 | 0x08 | 0x04)
      if (cleared !== copy[8]) {
        copy[8] = cleared
        removed = true
      }
      kept.push(copy)
    } else {
      kept.push(bytes.subarray(offset, nextOffset))
    }
    offset = nextOffset
  }

  if (!removed) return bytes
  const out = concatByteChunks(kept)
  new DataView(out.buffer, out.byteOffset, out.byteLength).setUint32(4, out.length - 8, true)
  return out
}

export function stripImageMetadataBytes(bytes: Uint8Array, mimeType?: string): Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return bytes
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return stripJpegBytes(bytes)
  if (PNG_MAGIC.every((b, idx) => bytes[idx] === b)) return stripPngBytes(bytes)
  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    return stripWebpBytes(bytes)
  }
  const lower = String(mimeType || '').toLowerCase()
  if (lower.includes('jpeg') || lower.includes('jpg')) return stripJpegBytes(bytes)
  if (lower.includes('png')) return stripPngBytes(bytes)
  if (lower.includes('webp')) return stripWebpBytes(bytes)
  return bytes
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/)
  if (!match) return null
  try {
    const binary = atob(match[2])
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    const cleanBytes = stripImageMetadataBytes(bytes, match[1])
    return new Blob([Uint8Array.from(cleanBytes)], { type: match[1] })
  } catch {
    return null
  }
}

export function drawContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number
) {
  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight)
    return
  }
  const scale = Math.min(targetWidth / img.naturalWidth, targetHeight / img.naturalHeight)
  const drawWidth = img.naturalWidth * scale
  const drawHeight = img.naturalHeight * scale
  ctx.drawImage(
    img,
    (targetWidth - drawWidth) / 2,
    (targetHeight - drawHeight) / 2,
    drawWidth,
    drawHeight
  )
}

function loadHtmlImage(src: string, crossOrigin?: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    if (crossOrigin && src.startsWith('http')) img.crossOrigin = crossOrigin
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk ekspor.'))
    img.src = src
  })
}

function canvasHasTransparency(sourceCanvas: HTMLCanvasElement): boolean {
  const probe = document.createElement('canvas')
  probe.width = 64
  probe.height = 64
  const pCtx = probe.getContext('2d')
  if (!pCtx) return false
  pCtx.drawImage(sourceCanvas, 0, 0, 64, 64)
  const { data } = pCtx.getImageData(0, 0, 64, 64)
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) return true
  }
  return false
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

function extFromMimeOrUrl(mime: string, fallbackExt?: string): string {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/png') return 'png'
  const clean = fallbackExt?.replace(/^\./, '').toLowerCase()
  if (clean === 'jpeg') return 'jpg'
  return clean || 'png'
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

export function canShareFile(file: File): boolean {
  if (typeof navigator === 'undefined') return false
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false
  try {
    return navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export function prepareSyncRelightExport({
  sourceDataUrl,
  resultImageUrl,
  strength,
  resultFormat,
}: {
  sourceDataUrl: string
  resultImageUrl: string
  strength: number
  resultFormat?: string
}): { blob: Blob; ext: string; width: number; height: number } | null {
  if (strength <= 0) {
    const sourceBlob = dataUrlToBlob(sourceDataUrl)
    if (!sourceBlob) return null
    return {
      blob: sourceBlob,
      ext: extFromMimeOrUrl(sourceBlob.type),
      width: 0,
      height: 0,
    }
  }

  if (strength >= 100 && resultImageUrl.startsWith('data:image/')) {
    const rawBlob = dataUrlToBlob(resultImageUrl)
    if (rawBlob && rawBlob.size <= EXPORT_LOSSLESS_MAX_BYTES) {
      return {
        blob: rawBlob,
        ext: extFromMimeOrUrl(rawBlob.type, resultFormat),
        width: 0,
        height: 0,
      }
    }
  }

  return null
}

async function stripBlobMetadata(blob: Blob, preferredFormat?: string): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const mime = blob.type || (preferredFormat ? `image/${preferredFormat}` : '')
  const cleanBytes = stripImageMetadataBytes(bytes, mime)
  return new Blob([Uint8Array.from(cleanBytes)], { type: blob.type || mime || 'image/png' })
}

export async function sanitizeImageBlobForDownload(
  blob: Blob,
  preferredFormat?: string
): Promise<{ blob: Blob; ext: string }> {
  const cleanRawBlob = await stripBlobMetadata(blob, preferredFormat)
  const fallbackExt = extFromMimeOrUrl(cleanRawBlob.type, preferredFormat)

  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Image === 'undefined') {
    return { blob: cleanRawBlob, ext: fallbackExt }
  }

  const tempUrl = URL.createObjectURL(cleanRawBlob)
  try {
    const img = await loadHtmlImage(tempUrl)
    const width = img.naturalWidth
    const height = img.naturalHeight
    if (width <= 0 || height <= 0) {
      return { blob: cleanRawBlob, ext: fallbackExt }
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return { blob: cleanRawBlob, ext: fallbackExt }
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, width, height)

    const isPngOrWebp =
      cleanRawBlob.type === 'image/png' ||
      cleanRawBlob.type === 'image/webp' ||
      preferredFormat === 'png' ||
      preferredFormat === 'webp'
    const hasAlpha = isPngOrWebp && canvasHasTransparency(canvas)

    if (hasAlpha) {
      const targetMime = cleanRawBlob.type === 'image/webp' ? 'image/webp' : 'image/png'
      const reencoded = await canvasToBlob(canvas, targetMime, targetMime === 'image/webp' ? 0.95 : undefined)
      if (reencoded) {
        const cleanReencoded = await stripBlobMetadata(reencoded, targetMime.slice(6))
        return {
          blob: cleanReencoded,
          ext: targetMime === 'image/webp' ? 'webp' : 'png',
        }
      }
      return { blob: cleanRawBlob, ext: fallbackExt }
    }

    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.95)
    if (jpegBlob) {
      const cleanJpeg = await stripBlobMetadata(jpegBlob, 'jpeg')
      return { blob: cleanJpeg, ext: 'jpg' }
    }
    return { blob: cleanRawBlob, ext: fallbackExt }
  } catch {
    return { blob: cleanRawBlob, ext: fallbackExt }
  } finally {
    URL.revokeObjectURL(tempUrl)
  }
}

export async function exportRelightImage({
  sourceDataUrl,
  resultImageUrl,
  strength,
  resultFormat,
}: {
  sourceDataUrl: string
  resultImageUrl: string
  strength: number
  resultFormat?: string
}): Promise<{ blob: Blob; ext: string; width: number; height: number } | null> {
  const sourceBlob = dataUrlToBlob(sourceDataUrl)
  const sourceMime = sourceBlob?.type || 'image/png'

  if (strength <= 0 && sourceBlob) {
    return {
      blob: sourceBlob,
      ext: extFromMimeOrUrl(sourceMime),
      width: 0,
      height: 0,
    }
  }

  if (strength >= 100) {
    let rawBlob: Blob | null = null
    if (resultImageUrl.startsWith('data:image/')) {
      rawBlob = dataUrlToBlob(resultImageUrl)
    } else if (resultImageUrl.startsWith('http')) {
      try {
        const response = await fetch(resultImageUrl)
        if (response.ok) rawBlob = await response.blob()
      } catch {
        return null
      }
    }
    if (!rawBlob) return null
    rawBlob = await stripBlobMetadata(rawBlob, resultFormat)

    const rawExt = extFromMimeOrUrl(rawBlob.type, resultFormat)
    if (resultImageUrl.startsWith('data:image/') && rawBlob.size <= EXPORT_LOSSLESS_MAX_BYTES) {
      return { blob: rawBlob, ext: rawExt, width: 0, height: 0 }
    }

    const tempUrl = URL.createObjectURL(rawBlob)
    try {
      const relitImg = await loadHtmlImage(tempUrl)
      const width = relitImg.naturalWidth
      const height = relitImg.naturalHeight
      if (width <= 0 || height <= 0) {
        return { blob: rawBlob, ext: rawExt, width: 0, height: 0 }
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return { blob: rawBlob, ext: rawExt, width, height }
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(relitImg, 0, 0, width, height)

      const hasAlpha = sourceMime === 'image/png' && canvasHasTransparency(canvas)
      const { mime, ext } = chooseTargetMime(sourceMime, hasAlpha)
      const encoded = await encodeWithinBudget((q) => canvasToBlob(canvas, mime, q), EXPORT_TARGET_BYTES)
      if (encoded && encoded.blob.size < rawBlob.size) {
        return { blob: await stripBlobMetadata(encoded.blob, ext), ext, width, height }
      }
      return { blob: rawBlob, ext: rawExt, width, height }
    } finally {
      URL.revokeObjectURL(tempUrl)
    }
  }

  const relitBytes = resultImageUrl.startsWith('data:image/')
    ? (dataUrlToBlob(resultImageUrl)?.size ?? 0)
    : 0
  const pngKeepLimit = computePngKeepLimit(relitBytes)

  const [baseImg, relitImg] = await Promise.all([
    loadHtmlImage(sourceDataUrl),
    loadHtmlImage(resultImageUrl, 'anonymous'),
  ])
  const { width, height } = selectExportDimensions(
    baseImg.naturalWidth,
    baseImg.naturalHeight,
    relitImg.naturalWidth,
    relitImg.naturalHeight
  )
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Kanvas browser tidak tersedia untuk menggabungkan hasil.')

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.globalAlpha = 1
  drawContain(ctx, baseImg, width, height)
  ctx.globalAlpha = strength / 100
  drawContain(ctx, relitImg, width, height)

  const pngBlob = await canvasToBlob(canvas, 'image/png')
  if (pngBlob && pngBlob.size <= pngKeepLimit) {
    return { blob: await stripBlobMetadata(pngBlob, 'png'), ext: 'png', width, height }
  }

  const hasAlpha = sourceMime === 'image/png' && canvasHasTransparency(canvas)
  const { mime, ext } = chooseTargetMime(sourceMime, hasAlpha)
  const encoded = await encodeWithinBudget((q) => canvasToBlob(canvas, mime, q), EXPORT_TARGET_BYTES)
  if (encoded && (!pngBlob || encoded.blob.size < pngBlob.size)) {
    return { blob: await stripBlobMetadata(encoded.blob, ext), ext, width, height }
  }
  if (pngBlob) {
    return { blob: await stripBlobMetadata(pngBlob, 'png'), ext: 'png', width, height }
  }
  throw new Error('Gagal merender file gambar komposit.')
}
