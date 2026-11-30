import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import test from 'node:test'
import PDFDocument from 'pdfkit'
import sharp from 'sharp'
import { calculateOcrErrorRates } from './ocrMetrics.js'
import {
  estimateDeskewAngle,
  processResumeFile,
  validateResumeFile,
  MAX_RESUME_SIZE,
} from './resumeProcessing.js'
import { cleanResumeText, extractStructuredProfile } from './resumeProfile.js'

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function makeDocx(text) {
  const files = [
    ['[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`],
  ]
  const localRecords = []
  const centralRecords = []
  let localOffset = 0

  for (const [filename, value] of files) {
    const name = Buffer.from(filename)
    const uncompressed = Buffer.from(value)
    const compressed = deflateRawSync(uncompressed)
    const checksum = crc32(uncompressed)
    const local = Buffer.alloc(30 + name.length + compressed.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(uncompressed.length, 22)
    local.writeUInt16LE(name.length, 26)
    name.copy(local, 30)
    compressed.copy(local, 30 + name.length)
    localRecords.push(local)

    const central = Buffer.alloc(46 + name.length)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(compressed.length, 20)
    central.writeUInt32LE(uncompressed.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(localOffset, 42)
    name.copy(central, 46)
    centralRecords.push(central)
    localOffset += local.length
  }

  const centralDirectory = Buffer.concat(centralRecords)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralDirectory.length, 12)
  end.writeUInt32LE(localOffset, 16)
  return Buffer.concat([...localRecords, centralDirectory, end])
}

function makePdf({ text, image }) {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: 'LETTER', margin: 48 })
    const chunks = []
    document.on('data', (chunk) => chunks.push(chunk))
    document.on('error', reject)
    document.on('end', () => resolve(Buffer.concat(chunks)))
    if (text) document.fontSize(18).text(text)
    if (image) document.image(image, 48, 48, { width: 500 })
    document.end()
  })
}

function makeResumeSvg(angle = 0) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="500"><rect width="100%" height="100%" fill="#fdfdfd"/><g transform="rotate(${angle} 900 250)" fill="#111" font-family="Arial" font-size="72"><text x="80" y="180">Maria Santos</text><text x="80" y="320">React JavaScript Customer Service</text></g></svg>`,
  )
}

test('estimates deskew correction from text lines at multiple angles', async () => {
  for (const sourceAngle of [0, 3, -3, 6]) {
    const { data, info } = await sharp(makeResumeSvg(sourceAngle))
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const binary = Buffer.alloc(data.length)
    for (let index = 0; index < data.length; index += 1) {
      binary[index] = data[index] < 180 ? 0 : 255
    }

    const correction = estimateDeskewAngle(binary, info.width, info.height)
    assert.ok(
      Math.abs(correction + sourceAngle) <= 0.75,
      `expected ${sourceAngle} degrees of skew to receive a matching correction, got ${correction}`,
    )
  }
})

test('validates resume extension, actual signature, and size', () => {
  assert.equal(validateResumeFile('resume.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), '.png')
  assert.throws(() => validateResumeFile('resume.pdf', Buffer.from('not a PDF')), /contents do not match/)
  assert.throws(() => validateResumeFile('resume.exe', Buffer.from('file')), /Upload a PDF/)
  assert.throws(() => validateResumeFile('resume.png', Buffer.alloc(MAX_RESUME_SIZE + 1)), /5 MB/)
})

test('extracts digital PDF and DOCX text without OCR', async () => {
  const digitalPdf = await processResumeFile(
    'digital.pdf',
    await makePdf({ text: 'Maria Santos\nSkills: JavaScript and Customer Service' }),
  )
  assert.equal(digitalPdf.method, 'digital-text')
  assert.match(digitalPdf.rawText, /Maria Santos/)

  const digitalDocx = await processResumeFile(
    'digital.docx',
    makeDocx('Maria Santos - Skills: JavaScript and Customer Service'),
  )
  assert.equal(digitalDocx.method, 'digital-text')
  assert.match(digitalDocx.rawText, /JavaScript/)
})

test('preprocesses and OCRs PNG, JPG, tilted images, and scanned PDFs', async () => {
  const cleanPng = await sharp(makeResumeSvg()).png().toBuffer()
  const cleanImage = await processResumeFile('resume.png', cleanPng)
  assert.equal(cleanImage.method, 'ocr')
  assert.match(cleanImage.rawText, /Maria Santos/)
  const metrics = calculateOcrErrorRates(
    'Maria Santos React JavaScript Customer Service',
    cleanImage.rawText,
  )
  assert.equal(metrics.words.rate, 0)
  assert.equal(metrics.characters.rate, 0)

  const tiltedJpg = await sharp(makeResumeSvg(3)).jpeg({ quality: 82 }).toBuffer()
  const tiltedImage = await processResumeFile('resume.jpg', tiltedJpg)
  assert.match(tiltedImage.rawText, /JavaScript/)

  const scannedPdf = await processResumeFile(
    'scanned.pdf',
    await makePdf({ image: cleanPng }),
  )
  assert.equal(scannedPdf.method, 'ocr')
  assert.match(scannedPdf.rawText, /Customer Service/)
})

test('cleans text and extracts only present, sectioned fields', () => {
  const cleaned = cleanResumeText(
    'Maria Santos\r\nEmail: maria@example.com\u0000\r\n\r\nCAREER OBJECTIVE:\r\nTo support the team.\r\nEDUCATION:\r\nSchool: Agoo College\r\nDegree: BS Information Technology\r\nSKILLS:\r\nTechnical Skills: JavaScript; React',
  )
  const profile = extractStructuredProfile(cleaned)

  assert.equal(profile.personalInformation.fullName, 'Maria Santos')
  assert.equal(profile.personalInformation.emailAddress, 'maria@example.com')
  assert.equal(profile.careerObjective, 'To support the team.')
  assert.equal(profile.education[0].school, 'Agoo College')
  assert.equal(profile.education[0].degreeOrCourse, 'BS Information Technology')
  assert.deepEqual(profile.skills.technicalSkills, ['JavaScript', 'React'])
  assert.deepEqual(profile.workExperience, [])
  assert.deepEqual(profile.trainingsAndCertifications, [])
  assert.deepEqual(profile.projectsOrOtherQualifications, [])
})
