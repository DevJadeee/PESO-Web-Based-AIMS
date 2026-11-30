import { DEFAULT_MATCHING_THRESHOLD } from './featureWeights.js'
import { buildDocumentTokens, tokenizeText } from './preprocessing.js'
import { buildDocumentVector, createTermDocumentMap, flattenApplicantFields, flattenJobFields } from './tfidf.js'
import { computeCosineSimilarity } from './cosineSimilarity.js'

export function rankJobsForApplicant(applicant, jobs, options = {}) {
  if (!applicant || !Array.isArray(jobs) || jobs.length === 0) return []

  const tStart = performance.now()
  const threshold = options.threshold ?? DEFAULT_MATCHING_THRESHOLD
  const normalizedApplicant = flattenApplicantFields(applicant)
  const applicantDocument = buildDocumentTokens(normalizedApplicant, 'applicant')

  const jobDocuments = jobs.map((job) => {
    const normalizedJob = flattenJobFields(job)
    return {
      job,
      normalized: normalizedJob,
      document: buildDocumentTokens(normalizedJob, 'job'),
    }
  })

  const documents = [applicantDocument, ...jobDocuments.map((entry) => entry.document)]
  const { vocabulary, idfMap } = createTermDocumentMap(documents)

  const applicantVector = buildDocumentVector(applicantDocument, vocabulary, idfMap)
  const ranked = []

  for (const entry of jobDocuments) {
    const jobVector = buildDocumentVector(entry.document, vocabulary, idfMap)
    const similarity = computeCosineSimilarity(applicantVector, jobVector)
    const matchedTerms = Array.from(new Set([...Object.keys(applicantDocument.termWeights), ...Object.keys(entry.document.termWeights)]))
      .filter((term) => Object.prototype.hasOwnProperty.call(applicantDocument.termWeights, term) && Object.prototype.hasOwnProperty.call(entry.document.termWeights, term))
      .slice(0, 20)

    const jobSkillTokens = Array.from(new Set(tokenizeText(entry.normalized.skills)))
    const matchedSkillCount = jobSkillTokens.filter((token) =>
      Object.prototype.hasOwnProperty.call(applicantDocument.termWeights, token)
    ).length
    const skillCoverage = jobSkillTokens.length ? matchedSkillCount / jobSkillTokens.length : 0

    const calibratedSimilarity = Math.min(1, similarity * 1.6 + skillCoverage * 0.35)
    const relevanceScore = Number.isFinite(calibratedSimilarity) ? calibratedSimilarity * 100 : 0
    const score = Math.max(0, Math.min(100, Math.round(relevanceScore)))

    if (calibratedSimilarity < threshold) continue

    ranked.push({
      jobId: Number(entry.job.id),
      title: entry.job.title || 'Position',
      employer: entry.job.employer || entry.job.company || 'Employer',
      location: entry.job.location || '',
      type: entry.job.type || '',
      salary: entry.job.salary || '',
      description: entry.job.description || '',
      skills: Array.isArray(entry.job.skills) ? entry.job.skills : [],
      matchedTerms,
      similarity: Number(similarity.toFixed(6)),
      relevanceScore: Number(relevanceScore.toFixed(2)),
      score,
      matched: true,
    })
  }

  ranked.sort((left, right) => right.score - left.score || right.relevanceScore - left.relevanceScore || right.similarity - left.similarity)

  const tEnd = performance.now()
  const rankingSpeedMs = Number((tEnd - tStart).toFixed(3))

  return ranked.map((item, index) => ({
    ...item,
    rank: index + 1,
    score: Number.isFinite(item.score) ? item.score : 0,
    rankingSpeedMs,
  }))
}
