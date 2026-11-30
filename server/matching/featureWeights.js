export const DEFAULT_MATCHING_THRESHOLD = 0.05

export const FEATURE_WEIGHTS = {
  title: 1.5,
  description: 1.1,
  skills: 3.5,
  education: 2.6,
  experience: 2.3,
  certifications: 2.8,
  projects: 2.2,
  qualifications: 2.1,
  default: 1,
}

export const MATCHING_CONFIG = {
  threshold: DEFAULT_MATCHING_THRESHOLD,
  featureWeights: FEATURE_WEIGHTS,
}
