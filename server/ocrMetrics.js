function align(reference, hypothesis) {
  const rows = reference.length + 1
  const columns = hypothesis.length + 1
  const costs = Array.from({ length: rows }, () => new Uint32Array(columns))
  const operations = Array.from({ length: rows }, () => new Array(columns))

  for (let row = 1; row < rows; row += 1) {
    costs[row][0] = row
    operations[row][0] = 'deletion'
  }
  for (let column = 1; column < columns; column += 1) {
    costs[0][column] = column
    operations[0][column] = 'insertion'
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const same = reference[row - 1] === hypothesis[column - 1]
      const diagonal = costs[row - 1][column - 1] + (same ? 0 : 1)
      const deletion = costs[row - 1][column] + 1
      const insertion = costs[row][column - 1] + 1
      const minimum = Math.min(diagonal, deletion, insertion)
      costs[row][column] = minimum
      operations[row][column] = diagonal === minimum
        ? same ? 'match' : 'substitution'
        : deletion === minimum
          ? 'deletion'
          : 'insertion'
    }
  }

  const edits = { substitutions: 0, deletions: 0, insertions: 0 }
  let row = reference.length
  let column = hypothesis.length
  while (row > 0 || column > 0) {
    const operation = operations[row][column]
    if (operation === 'match' || operation === 'substitution') {
      if (operation === 'substitution') edits.substitutions += 1
      row -= 1
      column -= 1
    } else if (operation === 'deletion') {
      edits.deletions += 1
      row -= 1
    } else {
      edits.insertions += 1
      column -= 1
    }
  }

  return edits
}

function calculateRate(reference, edits) {
  const total = reference.length
  const errors = edits.substitutions + edits.deletions + edits.insertions
  return {
    ...edits,
    referenceCount: total,
    rate: total === 0 ? (errors === 0 ? 0 : null) : errors / total,
  }
}

export function calculateOcrErrorRates(groundTruth, recognizedText) {
  const normalize = (value) => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim()
  const referenceText = normalize(groundTruth)
  const recognized = normalize(recognizedText)
  const referenceWords = referenceText ? referenceText.split(' ') : []
  const recognizedWords = recognized ? recognized.split(' ') : []
  const referenceCharacters = [...referenceText]
  const recognizedCharacters = [...recognized]

  return {
    words: calculateRate(referenceWords, align(referenceWords, recognizedWords)),
    characters: calculateRate(referenceCharacters, align(referenceCharacters, recognizedCharacters)),
  }
}
