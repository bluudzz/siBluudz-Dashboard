import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { hasUnwantedImageMetadata, stripImageMetadataBuffer } from '../server/image-metadata.js'
import { prepareSyncRelightExport, stripImageMetadataBytes } from '../src/features/ai-generator/relight-export.ts'
import { restoreHistoryEditorState } from '../src/features/relight-app/relight-session-stability.ts'

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function injectPngChunksBeforeIend(png: Buffer, chunks: Buffer[]): Buffer {
  const iendOffset = png.lastIndexOf(Buffer.from('IEND', 'ascii')) - 4
  assert.ok(iendOffset > 8, 'Valid PNG must contain IEND chunk')
  return Buffer.concat([png.subarray(0, iendOffset), ...chunks, png.subarray(iendOffset)])
}

function makeJpegSegment(markerByte: number, payload: Buffer): Buffer {
  const header = Buffer.alloc(4)
  header[0] = 0xff
  header[1] = markerByte
  header.writeUInt16BE(payload.length + 2, 2)
  return Buffer.concat([header, payload])
}

function injectJpegSegmentsAfterSoi(jpeg: Buffer, segments: Buffer[]): Buffer {
  assert.equal(jpeg[0], 0xff)
  assert.equal(jpeg[1], 0xd8)
  return Buffer.concat([jpeg.subarray(0, 2), ...segments, jpeg.subarray(2)])
}

function makeWebpChunk(id: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.write(id, 0, 4, 'ascii')
  header.writeUInt32LE(payload.length, 4)
  const pad = payload.length % 2 === 1 ? Buffer.from([0]) : Buffer.alloc(0)
  return Buffer.concat([header, payload, pad])
}

test('restoreHistoryEditorState restores exact generate settings, resolution, and long instructions', () => {
  const longInstructions = 'Fokuskan rim light hangat di sisi kanan rambut. '.repeat(40).trim()
  const restored = restoreHistoryEditorState(
    {
      preset: 'slow_shutter',
      settings: {
        preset: 'slow_shutter',
        intensity: 'strong',
        temperature: 'warm',
        shadows: 'hard',
        pattern: 'blinds',
        direction: 'right',
      },
      resolution: '4K',
      instructions: longInstructions,
    },
    true
  )

  assert.deepEqual(restored.settings, {
    preset: 'slow_shutter',
    intensity: 'strong',
    temperature: 'warm',
    shadows: 'hard',
    pattern: 'blinds',
    direction: 'right',
  })
  assert.equal(restored.resolution, '4K')
  assert.equal(restored.instructions, longInstructions)

  const clamped = restoreHistoryEditorState(
    {
      preset: 'softbox',
      settings: {
        intensity: 'subtle' as 'medium',
        temperature: 'cool',
        direction: 'left',
      },
      resolution: '4K',
      instructions: '',
    },
    false
  )
  assert.equal(clamped.settings.preset, 'softbox')
  assert.equal(clamped.settings.intensity, 'medium')
  assert.equal(clamped.settings.temperature, 'cool')
  assert.equal(clamped.settings.direction, 'left')
  assert.equal(clamped.settings.shadows, 'normal')
  assert.equal(clamped.settings.pattern, 'none')
  assert.equal(clamped.resolution, '2K')
})

test('stripImageMetadataBytes strips PNG AI/C2PA/EXIF/iCCP/text chunks while keeping valid PNG', async () => {
  const basePng = await sharp({
    create: { width: 32, height: 24, channels: 4, background: { r: 120, g: 80, b: 200, alpha: 0.9 } },
  })
    .png()
    .toBuffer()

  const dirtyPng = injectPngChunksBeforeIend(basePng, [
    makePngChunk('tEXt', Buffer.from('Software\0Google AI Studio', 'utf8')),
    makePngChunk('iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0Made with Google AI', 'utf8')),
    makePngChunk('caBX', Buffer.from('c2pa.trainedAlgorithmicMedia', 'utf8')),
    makePngChunk('eXIf', Buffer.from('Exif\0\0MM\0*', 'binary')),
    makePngChunk('iCCP', Buffer.from('sRGB\0\0test-icc-profile', 'binary')),
  ])

  assert.equal(hasUnwantedImageMetadata(dirtyPng), true)

  const stripped = Buffer.from(stripImageMetadataBytes(new Uint8Array(dirtyPng), 'image/png'))
  assert.equal(hasUnwantedImageMetadata(stripped), false)
  assert.equal(stripped.includes(Buffer.from('Google AI')), false)
  assert.equal(stripped.includes(Buffer.from('c2pa')), false)

  const decoded = await sharp(stripped).metadata()
  assert.equal(decoded.format, 'png')
  assert.equal(decoded.width, 32)
  assert.equal(decoded.height, 24)
})

test('stripImageMetadataBytes strips JPEG EXIF/XMP/C2PA/COM segments while keeping valid JPEG', async () => {
  const baseJpeg = await sharp({
    create: { width: 40, height: 30, channels: 3, background: { r: 210, g: 160, b: 90 } },
  })
    .jpeg({ quality: 92 })
    .toBuffer()

  const dirtyJpeg = injectJpegSegmentsAfterSoi(baseJpeg, [
    makeJpegSegment(0xe1, Buffer.from('Exif\0\0Made with Google AI', 'utf8')),
    makeJpegSegment(0xeb, Buffer.from('JP\0\0c2pa.manifest.trainedAlgorithmicMedia', 'utf8')),
    makeJpegSegment(0xfe, Buffer.from('AI generated comment', 'utf8')),
  ])

  assert.equal(hasUnwantedImageMetadata(dirtyJpeg), true)

  const stripped = Buffer.from(stripImageMetadataBytes(new Uint8Array(dirtyJpeg), 'image/jpeg'))
  assert.equal(hasUnwantedImageMetadata(stripped), false)
  assert.equal(stripped.includes(Buffer.from('Google AI')), false)
  assert.equal(stripped.includes(Buffer.from('c2pa')), false)

  const decoded = await sharp(stripped).metadata()
  assert.equal(decoded.format, 'jpeg')
  assert.equal(decoded.width, 40)
  assert.equal(decoded.height, 30)
})

test('stripImageMetadataBytes strips WebP EXIF/XMP/C2PA chunks and clears VP8X flags while keeping valid WebP', async () => {
  const baseWebp = await sharp({
    create: { width: 28, height: 22, channels: 4, background: { r: 60, g: 180, b: 140, alpha: 1 } },
  })
    .webp({ quality: 90 })
    .toBuffer()

  const exifChunk = makeWebpChunk('EXIF', Buffer.from('Exif\0\0AI Tool', 'utf8'))
  const xmpChunk = makeWebpChunk('XMP ', Buffer.from('<x:xmpmeta>DigitalSourceType</x:xmpmeta>', 'utf8'))
  const c2paChunk = makeWebpChunk('C2PA', Buffer.from('c2pa.trainedAlgorithmicMedia', 'utf8'))
  const dirtyWebp = Buffer.concat([baseWebp, exifChunk, xmpChunk, c2paChunk])
  dirtyWebp.writeUInt32LE(dirtyWebp.length - 8, 4)

  assert.equal(hasUnwantedImageMetadata(dirtyWebp), true)

  const stripped = Buffer.from(stripImageMetadataBytes(new Uint8Array(dirtyWebp), 'image/webp'))
  assert.equal(hasUnwantedImageMetadata(stripped), false)
  assert.equal(stripped.includes(Buffer.from('DigitalSourceType')), false)
  assert.equal(stripped.includes(Buffer.from('c2pa')), false)

  const decoded = await sharp(stripped).metadata()
  assert.equal(decoded.format, 'webp')
  assert.equal(decoded.width, 28)
  assert.equal(decoded.height, 22)
})

test('prepareSyncRelightExport strips metadata synchronously at both 100% and 0% strength', async () => {
  const basePng = await sharp({
    create: { width: 24, height: 24, channels: 3, background: { r: 20, g: 40, b: 80 } },
  })
    .png()
    .toBuffer()
  const dirtyPng = injectPngChunksBeforeIend(basePng, [
    makePngChunk('tEXt', Buffer.from('Author\0AI Generator', 'utf8')),
  ])
  const dirtyDataUrl = `data:image/png;base64,${dirtyPng.toString('base64')}`

  const export100 = prepareSyncRelightExport({
    sourceDataUrl: dirtyDataUrl,
    resultImageUrl: dirtyDataUrl,
    strength: 100,
    resultFormat: 'png',
  })
  assert.ok(export100)
  const buf100 = Buffer.from(await export100.blob.arrayBuffer())
  assert.equal(hasUnwantedImageMetadata(buf100), false)

  const export0 = prepareSyncRelightExport({
    sourceDataUrl: dirtyDataUrl,
    resultImageUrl: dirtyDataUrl,
    strength: 0,
    resultFormat: 'png',
  })
  assert.ok(export0)
  const buf0 = Buffer.from(await export0.blob.arrayBuffer())
  assert.equal(hasUnwantedImageMetadata(buf0), false)
})

test('server stripImageMetadataBuffer removes EXIF/XMP/C2PA from JPEG and PNG cleanly', async () => {
  const baseJpeg = await sharp({
    create: { width: 20, height: 20, channels: 3, background: { r: 40, g: 90, b: 140 } },
  })
    .jpeg({ quality: 90 })
    .toBuffer()
  const dirtyJpeg = injectJpegSegmentsAfterSoi(baseJpeg, [
    makeJpegSegment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>DigitalSourceType</x:xmpmeta>', 'utf8')),
    makeJpegSegment(0xeb, Buffer.from('c2pa-content-credentials', 'utf8')),
  ])
  const cleaned = await stripImageMetadataBuffer(dirtyJpeg)
  assert.equal(hasUnwantedImageMetadata(cleaned.buffer), false)
  assert.equal(cleaned.buffer.includes(Buffer.from('DigitalSourceType')), false)
  assert.equal(cleaned.buffer.includes(Buffer.from('c2pa')), false)
})
