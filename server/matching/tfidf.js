export function createTermDocumentMap(documents) {
  const vocabulary = new Set()
  documents.forEach((document) => {
    Object.keys(document.termWeights).forEach((term) => vocabulary.add(term))
  })

  const idfMap = {}
  const totalDocuments = documents.length || 1
  for (const term of vocabulary) {
    let documentFrequency = 0
    documents.forEach((document) => {
      if (Object.prototype.hasOwnProperty.call(document.termWeights, term)) {
        documentFrequency += 1
      }
    })
    idfMap[term] = Math.log((totalDocuments + 1) / (documentFrequency + 1)) + 1
  }

  return { vocabulary: [...vocabulary], idfMap }
}

export function buildDocumentVector(document, vocabulary, idfMap) {
  const vector = []
  const totalWeight = Object.values(document.termWeights).reduce((sum, weight) => sum + weight, 0) || 1

  for (const term of vocabulary) {
    const tf = (document.termWeights[term] || 0) / totalWeight
    const value = tf * (idfMap[term] || 1)
    vector.push(value)
  }

  return vector
}

export function flattenApplicantFields(applicant) {
  return {
    title: applicant.title || '',
    description: applicant.description || '',
    skills: applicant.skills || [],
    education: applicant.education || applicant.degree || '',
    experience: applicant.experience || applicant.work_experience || '',
    certifications: applicant.certifications || applicant.certification || [],
    projects: applicant.projects || [],
    qualifications: applicant.qualifications || applicant.other_qualifications || [],
  }
}

export function flattenJobFields(job) {
  return {
    title: job.title || '',
    description: job.description || '',
    skills: job.skills || job.required_skills || [],
    education: job.education || job.required_education || '',
    experience: job.experience || job.experience_requirements || '',
    certifications: job.certifications || job.certification || [],
    projects: job.projects || [],
    qualifications: job.qualifications || job.other_qualifications || [],
  }
}

