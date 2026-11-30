/**
 * ============================================================================
 * TEXT CLEANING, SEGMENTATION & PROFILE STRUCTURING (MANUSCRIPT STEPS 2 & 3)
 * ============================================================================
 * Step 2: Text Cleaning and Resume Section Segmentation
 *  - Cleans stray characters & normalizes whitespace: Tc = Normalize(Clean(T))
 *  - Segments cleaned text by prescribed headings:  Si = Segment(Tc, Hi)
 *    (Education, Work Experience, Skills, Trainings & Certifications, Projects)
 *
 * Step 3: Structured Applicant Profile Extraction
 *  - Extracts structured fields into P = { E, W, S, C, J }:
 *      E = Educational qualifications
 *      W = Work experience
 *      S = Skills and competencies
 *      C = Trainings and certifications
 *      J = Projects / other qualifications
 */
// ============================================================================
// 1. SECTION DEFINITIONS & REGEX PATTERNS
// ============================================================================
const sectionDefinitions = [
  {
    key: 'personalInformation',
    labels: ['personal information', 'personal details', 'contact information', 'contact details'],
  },
  { key: 'careerObjective', labels: ['career objective', 'objective', 'career goal', 'summary'] },
  { key: 'education', labels: ['education', 'educational background', 'academic background'] },
  { key: 'workExperience', labels: ['work experience', 'employment history', 'work history', 'experience'] },
  {
    key: 'skills',
    labels: ['skills', 'technical skills', 'core competencies'],
  },
  {
    key: 'trainingsAndCertifications',
    labels: ['trainings and certifications', 'training and certifications', 'trainings', 'certifications', 'training'],
  },
  {
    key: 'projectsOrOtherQualifications',
    labels: [
      'projects or other qualifications',
      'projects and other qualifications',
      'projects',
      'other qualifications',
      'qualifications',
    ],
  },
]

const DATE_RANGE_REGEX =
  /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4})\s*(?:[-–—to]+\s*(?:present|current|ongoing|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4}))?$/i

// Splits merged two-column OCR lines like "2020 - 2024 Bachelor of Science..." into [date, title]
const LEADING_DATE_SPLIT_REGEX =
  /^((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4})\s*(?:[-–—to]+\s*(?:present|current|ongoing|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4}))?)\s+(.+)$/i

const DEGREE_HINT_REGEX =
  /\b(?:bachelor|master|doctor|bs|ba|bscs|bsit|bsba|bsed|beed|bshm|bstm|associate|diploma|strand|stem|abm|humss|tvl|gas|senior high|junior high|high school|elementary|secondary|tertiary|vocational|tesda|nc\s*[i1-4]+|college)\b/i

function emptySections() {
  return Object.fromEntries(sectionDefinitions.map(({ key }) => [key, '']))
}

function normalizeHeading(value) {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function headingFromLine(line) {
  const cleanLine = line.trim().replace(/^(?:\d+\s*[.)]\s*|[-*•]\s*)/, '')
  const separator = cleanLine.search(/[:|–—]/)
  const heading = (separator < 0 ? cleanLine : cleanLine.slice(0, separator)).trim()
  const remainder = separator < 0 ? '' : cleanLine.slice(separator + 1).trim()
  const normalized = normalizeHeading(heading)
  const definition = sectionDefinitions.find(({ labels }) =>
    labels.some((label) => normalizeHeading(label) === normalized),
  )

  return definition ? { key: definition.key, remainder } : null
}

function isBannerNoise(line) {
  return /^(?:public employment service office|prescribed applicant resume format|municipality of agoo|obrakonek)/i.test(
    line.trim(),
  )
}

function isPlaceholderValue(value) {
  return /^\[.*\]$/.test(String(value || '').trim())
}

// ============================================================================
// 2. TEXT CLEANING & SECTION SEGMENTATION
// ============================================================================
export function cleanResumeText(value = '') {
  return String(value)
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, ' ')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function segmentResumeSections(cleanedText = '') {
  const sections = emptySections()
  let currentKey = 'personalInformation'

  for (const rawLine of String(cleanedText).split('\n')) {
    const line = rawLine.trim()
    if (!line || isBannerNoise(line)) continue

    if (
      currentKey === 'skills' &&
      /^\s*(?:technical\s+skills|other\s+(?:relevant\s+)?skills|relevant\s+skills|soft\s+skills|core\s+competencies)\s*:?/i.test(
        line,
      )
    ) {
      sections[currentKey] += `${sections[currentKey] ? '\n' : ''}${line}`
      continue
    }

    const heading = headingFromLine(line)
    if (heading) {
      currentKey = heading.key
      if (heading.remainder) sections[currentKey] += `${sections[currentKey] ? '\n' : ''}${heading.remainder}`
      continue
    }

    sections[currentKey] += `${sections[currentKey] ? '\n' : ''}${line}`
  }

  return sections
}

// ============================================================================
// 3. LABELED FIELD & OCR TWO-COLUMN LINE EXTRACTION HELPERS
// ============================================================================
function getLabeledValue(text, labels) {
  const lines = String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const labelPattern = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  // Matches both "Complete Address: Brgy..." AND space-separated OCR "Complete Address Brgy..."
  const sameLineRegex = new RegExp(`^(?:${labelPattern})(?:\\s*[:\\-–—]\\s*|\\s+)(.+)$`, 'i')
  const exactLabelRegex = new RegExp(`^(?:${labelPattern})\\s*:?$`, 'i')

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const sameLineMatch = line.match(sameLineRegex)
    if (sameLineMatch?.[1]) {
      const val = sameLineMatch[1].trim()
      if (!isPlaceholderValue(val)) return val
    }

    // Handle DOCX 2-column table extraction where label is on line i and value is on line i + 1
    if (exactLabelRegex.test(line) && i + 1 < lines.length) {
      const nextLine = lines[i + 1].trim()
      if (nextLine && !isPlaceholderValue(nextLine)) return nextLine
    }
  }

  return ''
}

function splitList(value) {
  return String(value || '')
    .split(/[,;|•\n]+/)
    .map((item) => item.replace(/^\s*[-*]\s*/, '').trim())
    .filter((item) => item && !isPlaceholderValue(item))
}

function expandMergedOcrLines(lines) {
  const expanded = []
  for (const line of lines) {
    const dateMatch = line.match(LEADING_DATE_SPLIT_REGEX)
    if (dateMatch) {
      expanded.push(dateMatch[1].trim(), dateMatch[2].trim())
      continue
    }
    const projectLabelMatch = line.match(/^(Capstone\s*\/\s*Project|Additional\s*Info)\s+(.+)$/i)
    if (projectLabelMatch) {
      expanded.push(projectLabelMatch[1].trim(), projectLabelMatch[2].trim())
      continue
    }
    expanded.push(line)
  }
  return expanded
}

// ============================================================================
// 4. RECORD BLOCK GROUPING & SECTION PARSERS
// ============================================================================
function emptyEducation() {
  return { school: '', degreeOrCourse: '', educationalLevel: '', yearOrDate: '', details: '' }
}

function emptyWorkExperience() {
  return { company: '', position: '', duration: '', jobDescription: '' }
}

function emptyTraining() {
  return { trainingName: '', certification: '', issuingOrganization: '', date: '', details: '' }
}

function emptyProject() {
  return { projectName: '', projectDescription: '', relevantQualifications: '' }
}

function groupBlocks(sectionText) {
  const rawLines = String(sectionText || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !isPlaceholderValue(line))

  const lines = expandMergedOcrLines(rawLines)
  if (!lines.length) return []

  // Group into logical entries whenever a new date range or primary label appears
  const blocks = []
  let current = []

  for (const line of lines) {
    const isNewEntryTrigger =
      DATE_RANGE_REGEX.test(line) ||
      /^(?:school|university|college|company|employer|training\s*name|project\s*name|capstone\s*\/\s*project|additional\s*info)\s*:?$/i.test(
        line,
      )

    if (isNewEntryTrigger && current.length > 0) {
      blocks.push(current)
      current = [line]
    } else {
      current.push(line)
    }
  }

  if (current.length) blocks.push(current)
  return blocks
}

function parseEducationRecords(sectionText) {
  const blocks = groupBlocks(sectionText)
  if (!blocks.length) return [emptyEducation()]

  return blocks.map((lines) => {
    const record = emptyEducation()
    const remaining = []

    for (const rawLine of lines) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, '').trim()
      if (/^(?:school|university|college|institution)\s*:/i.test(line)) {
        record.school = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:degree|course|program|degree or course|strand)\s*:/i.test(line)) {
        record.degreeOrCourse = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:year|date|graduation year|period)\s*:/i.test(line)) {
        record.yearOrDate = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (DATE_RANGE_REGEX.test(line) && !record.yearOrDate) {
        record.yearOrDate = line
      } else {
        remaining.push(line)
      }
    }

    for (const line of remaining) {
      if (!record.degreeOrCourse && DEGREE_HINT_REGEX.test(line)) {
        record.degreeOrCourse = line
      } else if (!record.school) {
        record.school = line
      } else if (!record.degreeOrCourse) {
        record.degreeOrCourse = line
      } else if (!record.yearOrDate && /\b(?:19|20)\d{2}\b/.test(line)) {
        record.yearOrDate = line
      } else {
        record.details = record.details ? `${record.details}\n${line}` : line
      }
    }

    return record
  })
}

function parseWorkRecords(sectionText) {
  const blocks = groupBlocks(sectionText)
  if (!blocks.length) return [emptyWorkExperience()]

  return blocks.map((lines) => {
    const record = emptyWorkExperience()
    const descriptions = []
    const nonBullets = []

    for (const rawLine of lines) {
      const isBullet = /^\s*[-*•]\s*/.test(rawLine)
      const line = rawLine.replace(/^\s*[-*•]\s*/, '').trim()

      if (/^(?:company|employer|organization)\s*:/i.test(line)) {
        record.company = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:position|job title|role)\s*:/i.test(line)) {
        record.position = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:duration|employment duration|period)\s*:/i.test(line)) {
        record.duration = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:job description|description|responsibilities)\s*:/i.test(line)) {
        descriptions.push(line.replace(/^[^:]+:\s*/, '').trim())
      } else if (DATE_RANGE_REGEX.test(line) && !record.duration) {
        record.duration = line
      } else if (isBullet) {
        descriptions.push(`• ${line}`)
      } else {
        nonBullets.push(line)
      }
    }

    for (const line of nonBullets) {
      if (!record.position) {
        record.position = line
      } else if (!record.company) {
        record.company = line
      } else if (!record.duration && /\b(?:19|20)\d{2}\b/.test(line)) {
        record.duration = line
      } else {
        descriptions.push(line)
      }
    }

    record.jobDescription = descriptions.join('\n')
    return record
  })
}

function parseTrainingRecords(sectionText) {
  const blocks = groupBlocks(sectionText)
  if (!blocks.length) return [emptyTraining()]

  return blocks.map((lines) => {
    const record = emptyTraining()
    const remaining = []

    for (const rawLine of lines) {
      const line = rawLine.replace(/^\s*[-*•]\s*/, '').trim()
      if (/^(?:training name|training|course|certification|certificate)\s*:/i.test(line)) {
        record.trainingName = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:issuing organization|organization|provider|institution)\s*:/i.test(line)) {
        record.issuingOrganization = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (/^(?:date|year)\s*:/i.test(line)) {
        record.date = line.replace(/^[^:]+:\s*/, '').trim()
      } else if (DATE_RANGE_REGEX.test(line) && !record.date) {
        record.date = line
      } else {
        remaining.push(line)
      }
    }

    for (const line of remaining) {
      if (!record.trainingName) {
        record.trainingName = line
      } else if (!record.issuingOrganization) {
        record.issuingOrganization = line
      } else if (!record.date && /\b(?:19|20)\d{2}\b/.test(line)) {
        record.date = line
      } else {
        record.details = record.details ? `${record.details}\n${line}` : line
      }
    }

    return record
  })
}

function parseProjectRecords(sectionText) {
  const rawLines = String(sectionText || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !isPlaceholderValue(line))

  const lines = expandMergedOcrLines(rawLines)
  if (!lines.length) return [emptyProject()]

  const records = []
  let current = emptyProject()

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].replace(/^\s*[-*•]\s*/, '').trim()

    if (/^(?:capstone\s*\/\s*project|project\s*name|project|additional\s*info|other\s*qualifications)\s*:?$/i.test(line)) {
      if (current.projectName || current.projectDescription) {
        records.push(current)
        current = emptyProject()
      }
      current.projectName = line.replace(/:$/, '')
      if (i + 1 < lines.length && !isPlaceholderValue(lines[i + 1])) {
        current.projectDescription = lines[i + 1].trim()
        i += 1
      }
      continue
    }

    if (/^(?:project name|project)\s*:/i.test(line)) {
      if (current.projectName || current.projectDescription) {
        records.push(current)
        current = emptyProject()
      }
      current.projectName = line.replace(/^[^:]+:\s*/, '').trim()
    } else if (/^(?:project description|description|relevant qualifications|qualifications)\s*:/i.test(line)) {
      const val = line.replace(/^[^:]+:\s*/, '').trim()
      current.projectDescription = current.projectDescription ? `${current.projectDescription}\n${val}` : val
    } else if (!current.projectName) {
      current.projectName = line
    } else {
      current.projectDescription = current.projectDescription ? `${current.projectDescription}\n${line}` : line
    }
  }

  if (current.projectName || current.projectDescription) {
    records.push(current)
  }

  return records.length ? records : [emptyProject()]
}

function extractSkills(sectionText) {
  const skills = { technicalSkills: [], otherRelevantSkills: [], listedSkills: [] }
  let currentList = 'technicalSkills'

  for (const rawLine of String(sectionText || '').split('\n')) {
    const line = rawLine.trim()
    if (!line || isPlaceholderValue(line)) continue

    const subsection = line.match(
      /^(technical\s+skills|other\s+(?:relevant\s+)?skills|relevant\s+skills|soft\s+skills|core\s+competencies)\s*:?\s*(.*)$/i,
    )
    if (subsection) {
      currentList = /^technical/i.test(subsection[1]) ? 'technicalSkills' : 'otherRelevantSkills'
      skills[currentList].push(...splitList(subsection[2]))
    } else {
      skills[currentList].push(...splitList(line))
    }
  }

  for (const key of Object.keys(skills)) {
    skills[key] = [...new Set(skills[key])]
  }
  return skills
}

// ============================================================================
// 5. PERSONAL INFORMATION INFERENCE & MAIN PROFILE EXPORTS
// ============================================================================
function inferNameFromPersonalSection(text) {
  const skipLabels =
    /^(?:complete address|address|contact number|phone|telephone|mobile|e-?mail address|e-?mail|desired position|target role|personal information)/i

  const lines = String(text || '')
    .split('\n')
    .map((line) => line.replace(/[|_~`]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  for (const line of lines) {
    if (skipLabels.test(line) || isBannerNoise(line) || isPlaceholderValue(line)) continue

    // Strip stray leading/trailing non-letter OCR artifacts
    const cleaned = line.replace(/^[^A-Za-z\u00C0-\u024F]+|[^A-Za-z\u00C0-\u024F.]+$/g, '').trim()
    if (!cleaned || cleaned.length < 3 || cleaned.length > 60) continue
    if (/\d|@|resume|curriculum|vitae|objective|desired position|target role|agoo|la union/i.test(cleaned)) continue

    // Require at least 2 words (e.g., "JUAN DELA CRUZ" or "Juan M. Dela Cruz") so single stray OCR tokens are skipped
    const words = cleaned.split(/\s+/).filter(Boolean)
    if (words.length >= 2 && /^[\p{L}][\p{L} .'-]*$/u.test(cleaned)) {
      return cleaned
    }
  }
  return ''
}

function extractPhone(text) {
  const labeled = getLabeledValue(text, ['contact number', 'phone', 'telephone', 'mobile'])
  if (labeled) return labeled

  const candidate = String(text || '')
    .match(/\+?\d[\d\s().-]{6,}\d/g)
    ?.find((value) => {
      const digits = value.replace(/\D/g, '')
      return digits.length >= 10 && digits.length <= 13
    })
  return candidate?.trim() || ''
}

export function extractStructuredProfile(cleanedText = '') {
  const sections = segmentResumeSections(cleanedText)
  const personal = sections.personalInformation
  const objectiveText = sections.careerObjective.trim()

  return {
    personalInformation: {
      fullName: getLabeledValue(personal, ['full name', 'name']) || inferNameFromPersonalSection(personal),
      emailAddress:
        getLabeledValue(personal, ['e-mail address', 'email address', 'e-mail', 'email']) ||
        String(cleanedText).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ||
        '',
      contactNumber: extractPhone(personal),
      address: getLabeledValue(personal, ['complete address', 'address', 'home address', 'present address']),
    },
    careerObjective: isPlaceholderValue(objectiveText) ? '' : objectiveText,
    education: parseEducationRecords(sections.education),
    workExperience: parseWorkRecords(sections.workExperience),
    skills: extractSkills(sections.skills),
    trainingsAndCertifications: parseTrainingRecords(sections.trainingsAndCertifications),
    projectsOrOtherQualifications: parseProjectRecords(sections.projectsOrOtherQualifications),
    sections,
  }
}

export function normalizeConfirmedProfile(profile = {}) {
  const personal = profile.personalInformation || {}
  const asString = (value, limit = 2000) => String(value ?? '').trim().slice(0, limit)
  const asRecords = (value, fields) =>
    (Array.isArray(value) ? value.slice(0, 50) : []).map((record) =>
      Object.fromEntries(fields.map((field) => [field, asString(record?.[field])])),
    )
  const asSkillList = (value) =>
    [
      ...new Set(
        (Array.isArray(value) ? value : [])
          .map((skill) => asString(skill, 100))
          .filter(Boolean),
      ),
    ].slice(0, 100)

  return {
    personalInformation: {
      fullName: asString(personal.fullName, 200),
      emailAddress: asString(personal.emailAddress, 254),
      contactNumber: asString(personal.contactNumber, 60),
      address: asString(personal.address, 500),
    },
    careerObjective: asString(profile.careerObjective),
    education: asRecords(profile.education, ['school', 'degreeOrCourse', 'educationalLevel', 'yearOrDate', 'details']),
    workExperience: asRecords(profile.workExperience, ['company', 'position', 'duration', 'jobDescription']),
    skills: {
      technicalSkills: asSkillList(profile.skills?.technicalSkills),
      otherRelevantSkills: asSkillList(profile.skills?.otherRelevantSkills),
      listedSkills: asSkillList(profile.skills?.listedSkills),
    },
    trainingsAndCertifications: asRecords(profile.trainingsAndCertifications, [
      'trainingName',
      'certification',
      'issuingOrganization',
      'date',
      'details',
    ]),
    projectsOrOtherQualifications: asRecords(profile.projectsOrOtherQualifications, [
      'projectName',
      'projectDescription',
      'relevantQualifications',
    ]),
    sections: Object.fromEntries(
      Object.keys(emptySections()).map((key) => [key, asString(profile.sections?.[key], 12000)]),
    ),
  }
}

export function getProfileSkills(profile) {
  const skills = profile?.skills || {}
  return [
    ...new Set(
      [
        ...(skills.technicalSkills || []),
        ...(skills.otherRelevantSkills || []),
        ...(skills.listedSkills || []),
      ]
        .map((skill) => String(skill).trim())
        .filter(Boolean),
    ),
  ]
}

export function validatePrescribedResumeFormat(cleanedText = '') {
  const requiredHeadings = [
    {
      key: 'personalInformation',
      label: 'PERSONAL INFORMATION',
      aliases: ['personal information', 'personal details', 'contact information'],
    },
    { key: 'careerObjective', label: 'CAREER OBJECTIVE', aliases: ['career objective', 'objective'] },
    { key: 'education', label: 'EDUCATION', aliases: ['education', 'educational background'] },
    {
      key: 'workExperience',
      label: 'WORK EXPERIENCE',
      aliases: ['work experience', 'employment history', 'work history', 'experience'],
    },
    { key: 'skills', label: 'SKILLS', aliases: ['skills', 'technical skills', 'core competencies'] },
    {
      key: 'trainingsAndCertifications',
      label: 'TRAININGS AND CERTIFICATIONS',
      aliases: ['trainings and certifications', 'training and certifications', 'trainings', 'certifications'],
    },
    {
      key: 'projectsOrOtherQualifications',
      label: 'PROJECTS OR OTHER QUALIFICATIONS',
      aliases: [
        'projects or other qualifications',
        'projects and other qualifications',
        'projects',
        'other qualifications',
      ],
    },
  ]

  const lines = String(cleanedText || '')
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/^(?:\d+\s*[.)]\s*|[-*•]\s*)/, '')
        .split(/[:|–—]/)[0],
    )
    .map((line) => line.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim())
    .filter(Boolean)

  const lineSet = new Set(lines)
  const missingSections = requiredHeadings
    .filter((section) => !section.aliases.some((alias) => lineSet.has(alias)))
    .map((section) => section.label)

  const coreMissing = missingSections.filter((label) => ['EDUCATION', 'WORK EXPERIENCE', 'SKILLS'].includes(label))

  const isPrescribedFormat = missingSections.length <= 1 && coreMissing.length === 0

  return {
    isPrescribedFormat,
    missingSections,
    warningMessage: isPrescribedFormat
      ? ''
      : `Warning: Your uploaded resume does not follow the PESO Prescribed Resume Format (missing headings: ${missingSections.join(', ')}). Some sections may not be extracted accurately. Please review and complete your fields below, or download the prescribed template.`,
  }
}