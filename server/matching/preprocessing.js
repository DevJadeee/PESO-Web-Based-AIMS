import { FEATURE_WEIGHTS } from './featureWeights.js'

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'as',
  'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'can',
  'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for', 'from', 'further',
  'had', 'has', 'have', 'having', 'he', 'her', 'bere', 'hers', 'herself', 'mim', 'himself', 'lis',
  'how', 'i', 'if', 'mn', 'into', 'is', 'its', 'mtself', 'just', 'me', 'more', 'most', 'my',
  'myself', 'no', 'nor', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours',
  'ourselves', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that',
  'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this', 'those',
  'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
  'which', 'while', 'who', 'whom', 'why', 'with', 'you', 'your', 'yours', 'yourself', 'yourselves',
  'will', 'work', 'works', 'year', 'years', 'role', 'roles', 'job', 'jobs', 'application', 'applicant', 'others', 'na',
])

const DOMAIN_SYNONYMS = {
  designer: 'design',
  designing: 'design',
  designed: 'design',
  artist: 'design',
  graphic: 'design',
  dev: 'develop',
  developer: 'develop',
  developing: 'develop',
  developed: 'develop',
  development: 'develop',
  programming: 'develop',
  programmer: 'develop',
  program: 'develop',
  ms: 'microsoft',
  office: 'microsoft',
  excel: 'microsoft',
  word: 'microsoft',
  powerpoint: 'microsoft',
  ict: 'it',
  computer: 'it',
  science: 'it',
  technology: 'it',
  technical: 'it',
  troubleshooting: 'support',
  troubleshoot: 'support',
  helpdesk: 'support',
  admin: 'administrative',
  administrator: 'administrative',
  accounting: 'bookkeeping',
  accountant: 'bookkeeping',
}

export function safeString(value) {
  if (Array.isArray(value)) return value.join(' ')
  if (value === null || value === undefined) return ''
  return String(value)
}

function simpleStem(token) {
  if (!token || token.length <= 2) return token
  if (DOMAIN_SYNONYMS[token]) return DOMAIN_SYNONYMS[token]
  let stemmed = token
  if (stemmed.endsWith('ies') && stemmed.length > 4) stemmed = `${stemmed.slice(0, -3)}y`
  else if (stemmed.endsWith('sses')) stemmed = stemmed.slice(0, -2)
  else if (stemmed.endsWith('ing') && stemmed.length > 5) stemmed = stemmed.slice(0, -3)
  else if (stemmed.endsWith('ed') && stemmed.length > 4) stemmed = stemmed.slice(0, -2)
  else if (stemmed.endsWith('ly') && stemmed.length > 4) stemmed = stemmed.slice(0, -2)
  else if (stemmed.endsWith('es') && stemmed.length > 4 && !['ss', 'us', 'is'].includes(stemmed.slice(-2))) {
    stemmed = stemmed.slice(0, -2)
  } else if (stemmed.endsWith('s') && stemmed.length > 3 && !['ss', 'us', 'is'].includes(stemmed.slice(-2))) {
    stemmed = stemmed.slice(0, -1)
  }
  return DOMAIN_SYNONYMS[stemmed] || stemmed
}

export function normalizeCanonicalOcrToken(token) {
  return token.replace(/0(?=[a-z]{2,})/g, 'o').replace(/(?<=[a-z]{2,})0/g, 'o').replace(/1(?=[a-z]{2,})/g, 'l').replace(/\|/g, 'l')
}
export function tokenizeText(value) {
  if (value === null || value === undefined) return []
  const cleaned = String(value).toLowerCase().replace(/([a-z])-\s+([a-z])/g, '$1$2').replace(/&/g, ' and ').replace(/[^a-z0-9\s#+.-]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!cleaned) return []
  return cleaned.split(/\s+/).map((token) => normalizeCanonicalOcrToken(token.trim())).filter(Boolean).filter((token) => token.length > 1 || /\d/.test(token)).map((token) => simpleStem(token)).filter((token) => !STOP_WORDS.has(token))
}
export function preprocessText(value) { return tokenizeText(value).join(' ') }
export function normalizeSkillSet(source) { return (Array.isArray(source) ? source : [source]).flatMap((entry) => safeString(entry).split(/[,;/]/)).flatMap((entry) => tokenizeText(entry)).filter(Boolean) }
export function buildDocumentTokens(record) {
  const fieldDefinitions = [{ key: 'title', weight: FEATURE_WEIGHTS.title },{ key: 'description', weight: FEATURE_WEIGHTS.description },{ key: 'skills', weight: FEATURE_WEIGHTS.skills },{ key: 'education', weight: FEATURE_WEIGHTS.education },{ key: 'experience', weight: FEATURE_WEIGHTS.experience },{ key: 'certifications', weight: FEATURE_WEIGHTS.certifications },{ key: 'projects', weight: FEATURE_WEIGHTS.projects },{ key: 'qualifications', weight: FEATURE_WEIGHTS.qualifications },{ key: 'required_skills', weight: FEATURE_WEIGHTS.skills },{ key: 'required_education', weight: FEATURE_WEIGHTS.education },{ key: 'certification', weight: FEATURE_WEIGHTS.certifications },{ key: 'degree', weight: FEATURE_WEIGHTS.education },{ key: 'other_qualifications', weight: FEATURE_WEIGHTS.qualifications }]
  const tokenMap = new Map()
  for (const field of fieldDefinitions) {
    const value = record[field.key]
    if (value === null || value === undefined || value === '') continue
    const uniqueFieldTokens = new Set(tokenizeText(safeString(value)))
    const weight = field.weight || FEATURE_WEIGHTS.default
    for (const token of uniqueFieldTokens) { tokenMap.set(token, Math.max(tokenMap.get(token) || 0, weight)) }
  }
  return { tokens: [...tokenMap.keys()], termWeights: Object.fromEntries([...tokenMap.entries()].map(([token, value]) => [token, value])) }
}
