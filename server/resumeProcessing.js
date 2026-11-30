/**
 * ============================================================================
 * OCR-BASED RESUME TEXT EXTRACTION PIPELINE (MANUSCRIPT ALGORITHM - STEP 1)
 * ============================================================================
 * Step 1: Resume File Validation and Text Extraction
 *  - Validates file format & magic bytes (.pdf, .docx, .doc, .png, .jpg, .jpeg)
 *  - Checks for an embedded digital text layer:
 *      T = ExtractText(F)  if a digital text layer exists
 *      T = OCR(F')         otherwise (scanned or photographed image)
 *  - Image Preprocessing F' (Sporici et al., 2020):
 *      1. Grayscale conversion: G(x,y) = 0.299R + 0.587G + 0.114B
 *      2. Noise removal: normalization, median filtering, and sharpening
 *      3. Binarization: B(x,y) = 255 if G(x,y) > T else 0
 *      4. Deskewing: detects baseline tilt angle and rotates page upright
 *  - Tesseract OCR Engine (Smith, 2007): recognizes text lines & characters
 */
import { createCanvas, DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas'
import englishOcrData from '@tesseract.js-data/eng'
import mammoth from 'mammoth'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import sharp from 'sharp'
import { createWorker } from 'tesseract.js'

// ============================================================================
// 1. CONSTANTS & CUSTOM ERROR
// ============================================================================
export const MAX_RESUME_SIZE = 5 * 1024 * 1024
const MAX_IMAGE_PIXELS = 120_000_000
const MAX_PDF_PAGES = 20
const supportedExtensions = new Set(['.pdf', '.docx', '.doc', '.jpg', '.jpeg', '.png'])
const OCR_CACHE_PATH = path.join(os.tmpdir(), 'obrakonek-tesseract-cache')

export class ResumeProcessingError extends Error {
  constructor(message, statusCode = 422) {
    super(message)
    this.name = 'ResumeProcessingError'
    this.statusCode = statusCode
  }
}

// ============================================================================
// 2. FILE SIGNATURE & FORMAT VALIDATION
// ============================================================================
function isDocxArchive(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) return false
  const entries = new Set()
  const endOfDirectory = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (endOfDirectory < 0 || endOfDirectory + 22 > buffer.length) return false
  const entryCount = buffer.readUInt16LE(endOfDirectory + 10)
  let offset = buffer.readUInt32LE(endOfDirectory + 16)

  for (let index = 0; index < entryCount && offset + 46 <= buffer.length; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) return false
    const fileNameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const end = offset + 46 + fileNameLength
    if (end > buffer.length) return false

    entries.add(buffer.toString('utf8', offset + 46, end))
    offset += 46 + fileNameLength + extraLength + commentLength
  }

  return entries.has('[Content_Types].xml') && entries.has('word/document.xml')
}

export function validateResumeFile(filename, buffer) {
  const extension = path.extname(String(filename || '')).toLowerCase()
  if (!supportedExtensions.has(extension)) {
    throw new ResumeProcessingError('Upload a PDF, DOCX, DOC, JPG, or PNG resume.')
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ResumeProcessingError('The selected resume file is empty or unreadable.')
  }
  if (buffer.length > MAX_RESUME_SIZE) {
    throw new ResumeProcessingError('Resume files must be 5 MB or smaller.', 413)
  }

  const isValid = extension === '.pdf'
    ? buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'))
    : extension === '.docx'
      ? isDocxArchive(buffer)
      : extension === '.doc'
        ? buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
        : extension === '.png'
          ? buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
          : buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff

  if (!isValid) {
    throw new ResumeProcessingError(`The file contents do not match the .${extension.slice(1)} format.`)
  }

  return extension
}

// ============================================================================
// 3. IMAGE PREPROCESSING PIPELINE (GRAYSCALE, NORMALIZE, DESKEW)
// ============================================================================
function binarizeForDeskewOnly(grayscale, width, height) {
  const integralWidth = width + 1
  const integral = new Uint32Array(integralWidth * (height + 1))
  for (let y = 1; y <= height; y += 1) {
    let rowSum = 0
    for (let x = 1; x <= width; x += 1) {
      rowSum += grayscale[(y - 1) * width + x - 1]
      integral[y * integralWidth + x] = integral[(y - 1) * integralWidth + x] + rowSum
    }
  }

  const radius = 24
  const offset = 7
  const binary = Buffer.alloc(width * height)
  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - radius)
    const bottom = Math.min(height - 1, y + radius)
    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - radius)
      const right = Math.min(width - 1, x + radius)
      const area = (bottom - top + 1) * (right - left + 1)
      const sum =
        integral[(bottom + 1) * integralWidth + right + 1] -
        integral[top * integralWidth + right + 1] -
        integral[(bottom + 1) * integralWidth + left] +
        integral[top * integralWidth + left]
      const threshold = sum / area - offset
      binary[y * width + x] = grayscale[y * width + x] < threshold ? 0 : 255
    }
  }
  return binary
}

export function estimateDeskewAngle(binary, width, height) {
  if (width < 80 || height < 40) return 0

  const rowInk = new Uint32Array(height)
  let maxRowInk = 0
  for (let y = 0; y < height; y += 1) {
    let count = 0
    for (let x = 0; x < width; x += 1) {
      if (binary[y * width + x] === 0) count += 1
    }
    rowInk[y] = count
    maxRowInk = Math.max(maxRowInk, count)
  }

  const minimumInk = Math.max(2, Math.floor(maxRowInk * 0.015))
  const lineBands = []
  let bandStart = -1
  let lastInkRow = -1
  for (let y = 0; y < height; y += 1) {
    if (rowInk[y] >= minimumInk) {
      if (bandStart < 0) bandStart = y
      lastInkRow = y
    } else if (bandStart >= 0 && y - lastInkRow > 10) {
      lineBands.push([bandStart, lastInkRow])
      bandStart = -1
    }
  }
  if (bandStart >= 0) lineBands.push([bandStart, lastInkRow])

  const lineAngles = []
  for (const [top, bottom] of lineBands) {
    if (bottom - top < 5) continue
    const points = []
    for (let left = 0; left < width; left += 12) {
      let sumY = 0
      let pixelCount = 0
      for (let x = left; x < Math.min(width, left + 12); x += 1) {
        for (let y = top; y <= bottom; y += 1) {
          if (binary[y * width + x] === 0) {
            sumY += y
            pixelCount += 1
          }
        }
      }
      if (pixelCount >= 3) points.push([left + 6, sumY / pixelCount])
    }

    if (points.length < 8) continue
    const meanX = points.reduce((sum, [x]) => sum + x, 0) / points.length
    const meanY = points.reduce((sum, [, y]) => sum + y, 0) / points.length
    let covariance = 0
    let varianceX = 0
    for (const [x, y] of points) {
      covariance += (x - meanX) * (y - meanY)
      varianceX += (x - meanX) ** 2
    }
    if (!varianceX) continue

    const angle = Math.atan(covariance / varianceX) * (180 / Math.PI)
    if (Math.abs(angle) <= 8) lineAngles.push(angle)
  }

  if (!lineAngles.length) return 0
  lineAngles.sort((left, right) => left - right)
  const middle = Math.floor(lineAngles.length / 2)
  const detectedAngle = lineAngles.length % 2
    ? lineAngles[middle]
    : (lineAngles[middle - 1] + lineAngles[middle]) / 2

  return Math.abs(detectedAngle) < 0.6 ? 0 : -detectedAngle
}

export async function preprocessImage(imageBuffer) {
  // Upscale low-resolution PNG/JPG screenshots to at least 2400px wide
  const meta = await sharp(imageBuffer, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata()
  const sourceWidth = meta.width || 1600
  const targetWidth = sourceWidth < 2400 ? 2400 : Math.min(sourceWidth, 3000)

  // Keep anti-aliased normalized grayscale so thick bold dark-navy headers (Full Name)
  // do not hollow out during adaptive thresholding
  const normalizedGray = await sharp(imageBuffer, { limitInputPixels: MAX_IMAGE_PIXELS })
    .rotate()
    .resize({ width: targetWidth, kernel: sharp.kernel.lanczos3, withoutEnlargement: false })
    .grayscale()
    .normalise()
    .median(3)
    .sharpen({ sigma: 0.8 })
    .raw()
    .toBuffer({ resolveWithObject: true })

  // Use temporary binarized buffer only to measure page skew angle
  const binaryForDeskew = binarizeForDeskewOnly(
    normalizedGray.data,
    normalizedGray.info.width,
    normalizedGray.info.height,
  )
  const angle = estimateDeskewAngle(
    binaryForDeskew,
    normalizedGray.info.width,
    normalizedGray.info.height,
  )

  return sharp(normalizedGray.data, {
    raw: {
      width: normalizedGray.info.width,
      height: normalizedGray.info.height,
      channels: 1,
    },
  })
    .rotate(angle, { background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .png()
    .toBuffer()
}

// ============================================================================
// 4. PDF TEXT & PAGE RENDERING HELPERS
// ============================================================================
function extractTextFromPdfPage(page) {
  return page.getTextContent().then(({ items }) => {
    const positionedItems = items
      .filter((item) => typeof item.str === 'string' && item.str.trim())
      .map((item) => ({
        text: item.str.trim(),
        x: item.transform?.[4] || 0,
        y: item.transform?.[5] || 0,
      }))
      .sort((left, right) => right.y - left.y || left.x - right.x)

    const lines = []
    for (const item of positionedItems) {
      let line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= 3)
      if (!line) {
        line = { y: item.y, items: [] }
        lines.push(line)
      }
      line.items.push(item)
    }

    return lines
      .sort((left, right) => right.y - left.y)
      .map((line) => line.items.sort((left, right) => left.x - right.x).map((item) => item.text).join(' '))
      .join('\n')
  })
}

async function renderPdfPage(page) {
  if (!globalThis.DOMMatrix) globalThis.DOMMatrix = DOMMatrix
  if (!globalThis.ImageData) globalThis.ImageData = ImageData
  if (!globalThis.Path2D) globalThis.Path2D = Path2D

  const viewport = page.getViewport({ scale: 300 / 72 })
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
  await page.render({ canvasContext: canvas.getContext('2d'), canvas, viewport }).promise
  return canvas.toBuffer('image/png')
}

// ============================================================================
// 5. TESSERACT OCR WORKER & PDF/IMAGE/DOCX EXTRACTION ENTRYPOINT
// ============================================================================
async function createOcrWorker() {
  await fs.mkdir(OCR_CACHE_PATH, { recursive: true })
  const worker = await createWorker('eng', undefined, {
    langPath: englishOcrData.langPath,
    cachePath: OCR_CACHE_PATH,
  })
  // PSM 6 treats the resume as a single uniform text block and preserves column spaces
  await worker.setParameters({
    user_defined_dpi: '300',
    tessedit_pageseg_mode: '6',
    preserve_interword_spaces: '1',
  })
  return worker
}

function hasDigitalText(text) {
  return String(text).replace(/[^a-z0-9]/gi, '').length >= 10
}

async function extractPdfText(buffer, getWorker) {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) })
  const document = await loadingTask.promise
  if (document.numPages > MAX_PDF_PAGES) {
    await loadingTask.destroy()
    throw new ResumeProcessingError(`Resumes may contain no more than ${MAX_PDF_PAGES} PDF pages.`)
  }

  const pages = []
  let usedOcr = false
  let usedDigitalText = false
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const digitalText = await extractTextFromPdfPage(page)
      if (hasDigitalText(digitalText)) {
        usedDigitalText = true
        pages.push(digitalText)
        continue
      }

      usedOcr = true
      const image = await renderPdfPage(page)
      const preprocessedImage = await preprocessImage(image)
      const worker = await getWorker()
      const result = await worker.recognize(preprocessedImage)
      pages.push(result.data.text)
    }
  } finally {
    await loadingTask.destroy()
  }

  return {
    rawText: pages.join('\n\n'),
    method: usedOcr
      ? usedDigitalText ? 'digital-text-and-ocr' : 'ocr'
      : 'digital-text',
  }
}

export async function processResumeFile(filename, buffer) {
  const extension = validateResumeFile(filename, buffer)
  let worker = null
  const getWorker = async () => {
    if (!worker) worker = await createOcrWorker()
    return worker
  }

  try {
    if (extension === '.pdf') {
      return await extractPdfText(buffer, getWorker)
    }

    if (extension === '.docx') {
      const result = await mammoth.extractRawText({ buffer })
      if (!result.value.trim()) {
        throw new ResumeProcessingError('No digital text was found in the DOCX resume.')
      }
      return { rawText: result.value, method: 'digital-text' }
    }

    if (extension === '.doc') {
      const text = buffer.toString('latin1').replace(/[\u0000-\u001F\u007F]+/g, ' ')
      if (!text.trim()) throw new ResumeProcessingError('No readable text was found in the DOC resume.')
      return { rawText: text, method: 'digital-text' }
    }

    // PNG / JPG / JPEG image OCR pipeline
    const preprocessedImage = await preprocessImage(buffer)
    const workerInstance = await getWorker()

    // Pass 1: Full-page scan (PSM 6) for structured two-column body sections
    const fullResult = await workerInstance.recognize(preprocessedImage)

    // Pass 2: Top-header crop scan (PSM 11 sparse text) to capture large 17pt bold Full Name
    let headerText = ''
    try {
      const meta = await sharp(preprocessedImage).metadata()
      if (meta.width && meta.height) {
        const headerCrop = await sharp(preprocessedImage)
          .extract({
            left: 0,
            top: 0,
            width: meta.width,
            height: Math.max(120, Math.round(meta.height * 0.28)),
          })
          .toBuffer()

        await workerInstance.setParameters({ tessedit_pageseg_mode: '11' })
        const headerResult = await workerInstance.recognize(headerCrop)
        headerText = headerResult.data.text || ''
      }
    } catch {
      // Fallback gracefully to full-page OCR text if crop fails
    }

    return {
      rawText: headerText ? `${headerText}\n${fullResult.data.text}` : fullResult.data.text,
      method: 'ocr',
    }
  } finally {
    if (worker) await worker.terminate()
  }
}