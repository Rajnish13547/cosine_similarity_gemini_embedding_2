/** Cosine similarity: (a · b) / (|a| |b|). Returns a value in [-1, 1]. */
export function cosineSimilarity(a, b) {
  if (a.length !== b.length) throw new Error("Vectors must have the same dimension.");
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Every unordered pair (i < j), sorted from most to least similar. */
export function pairwiseSimilarities(items) {
  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      pairs.push({
        a: items[i].id,
        b: items[j].id,
        score: cosineSimilarity(items[i].vector, items[j].vector),
      });
    }
  }
  return pairs.sort((x, y) => y.score - x.score);
}
