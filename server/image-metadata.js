import sharp from 'sharp'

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

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function formatToMime(format) {
  const f = String(format || '').toLowerCase()
  if (f === 'jpeg' || f === 'jpg') return 'image/jpeg'
  if (f === 'webp') return 'image/webp'
  return 'image/png'
}

export function hasUnwantedImageMetadata(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false

  // PNG: detect ancillary/text/EXIF/C2PA/ICC chunks
  if (buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    let offset = 8
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset)
      if (length > 0x7fffffff || offset + 12 + length > buffer.length) {
        return true
      }
      const chunkType = buffer.toString('ascii', offset + 4, offset + 8)
      if (!SAFE_PNG_CHUNKS.has(chunkType)) {
        return true
      }
      offset += 12 + length
      if (chunkType === 'IEND') break
    }
    return false
  }

  // JPEG: detect APP1..APP15 (EXIF, XMP, IPTC, C2PA, ICC, etc.) and COM markers
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2
    while (offset + 2 <= buffer.length) {
      if (buffer[offset] !== 0xff) break
      while (offset < buffer.length && buffer[offset] === 0xff) {
        offset += 1
      }
      if (offset >= buffer.length) break
      const marker = buffer[offset]
      offset += 1
      if (marker === 0xd9 || marker === 0xda) break // EOI or SOS
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue
      }
      if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
        return true
      }
      if (offset + 2 > buffer.length) break
      const segLength = buffer.readUInt16BE(offset)
      if (segLength < 2 || offset + segLength > buffer.length) break
      offset += segLength
    }
    return false
  }

  // WebP (RIFF container): detect EXIF / XMP / C2PA / ICCP chunks
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    let offset = 12
    while (offset + 8 <= buffer.length) {
      const chunkId = buffer.toString('ascii', offset, offset + 4)
      const chunkSize = buffer.readUInt32LE(offset + 4)
      if (UNWANTED_WEBP_CHUNKS.has(chunkId)) {
        return true
      }
      const paddedSize = chunkSize + (chunkSize % 2)
      if (offset + 8 + paddedSize > buffer.length) break
      offset += 8 + paddedSize
    }
    return false
  }

  return false
}

export async function stripImageMetadataBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('Buffer gambar kosong.')
  }
  const sourceMeta = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata()
  const rawFormat = String(sourceMeta.format || 'png').toLowerCase()
  const pipeline = sharp(buffer, { limitInputPixels: 40_000_000 }).rotate()

  let formatted
  let format
  if (rawFormat === 'jpeg' || rawFormat === 'jpg') {
    format = 'jpeg'
    formatted = pipeline.jpeg({ quality: 95 })
  } else if (rawFormat === 'webp') {
    format = 'webp'
    formatted = pipeline.webp({ quality: 95 })
  } else {
    format = 'png'
    formatted = pipeline.png({ compressionLevel: 6 })
  }

  const { data, info } = await formatted.toBuffer({ resolveWithObject: true })
  return {
    buffer: data,
    format,
    mimeType: formatToMime(format),
    width: info.width ?? sourceMeta.width ?? null,
    height: info.height ?? sourceMeta.height ?? null,
  }
}

export async function stripImageMetadataDataUrl(
  imageStr,
  { onlyIfMetadataPresent = false, allowRemoteFetch = false } = {}
) {
  if (typeof imageStr !== 'string' || !imageStr) return null

  let buffer
  if (/^data:image\//i.test(imageStr)) {
    const commaIdx = imageStr.indexOf(',')
    if (commaIdx < 0) return null
    buffer = Buffer.from(imageStr.slice(commaIdx + 1), 'base64')
  } else if (allowRemoteFetch && /^https?:\/\//i.test(imageStr)) {
    const res = await fetch(imageStr, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) return null
    buffer = Buffer.from(await res.arrayBuffer())
  } else {
    return null
  }

  if (!buffer.length) return null
  if (onlyIfMetadataPresent && !hasUnwantedImageMetadata(buffer)) {
    return null
  }

  const cleaned = await stripImageMetadataBuffer(buffer)
  return {
    ...cleaned,
    image: `data:${cleaned.mimeType};base64,${cleaned.buffer.toString('base64')}`,
  }
}
