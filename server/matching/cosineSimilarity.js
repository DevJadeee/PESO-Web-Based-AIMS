export function computeCosineSimilarity(vectorA, vectorB) {
  if (!Array.isArray(vectorA) || !Array.isArray(vectorB) || vectorA.length === 0 || vectorB.length === 0) {
    return 0
  }

  let dotProduct = 0
  let magnitudeA = 0
  let magnitudeB = 0

  for (let index = 0; index < Math.max(vectorA.length, vectorB.length); index += 1) {
    const a = vectorA[index] || 0
    const b = vectorB[index] || 0
    dotProduct += a * b
    magnitudeA += a * a
    magnitudeB += b * b
  }

  if (magnitudeA === 0 || magnitudeB === 0) return 0

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB))
}
