/**
 * ============================================================================
 * SEMANTIC JOB MATCHING INTEGRATION (MANUSCRIPT ALGORITHM - STEP 4)
 * ============================================================================
 * Step 4: Applicant Confirmation and Integration with Semantic Job Matching
 *  - Prepares applicant-confirmed profile: A = PrepareProfile(P)
 *  - Computes TF-IDF vectors, domain-specific feature weights, and cosine
 *    similarity against active job postings for percentage ranking.
 */
export {
  DEFAULT_MATCHING_THRESHOLD,
  FEATURE_WEIGHTS,
  MATCHING_CONFIG,
} from './matching/featureWeights.js'
export { tokenizeText, preprocessText } from './matching/preprocessing.js'
export { computeCosineSimilarity } from './matching/cosineSimilarity.js'
export { rankJobsForApplicant } from './matching/ranking.js'
