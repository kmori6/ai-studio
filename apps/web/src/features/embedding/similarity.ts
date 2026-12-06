export function cosineSimilarity(a: readonly number[], b: readonly number[]) {
  if (!a.length || a.length !== b.length) return undefined;

  let dot = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;
  for (const [index, value] of a.entries()) {
    const other = b[index];
    dot += value * other;
    magnitudeA += value * value;
    magnitudeB += other * other;
  }

  const score = dot / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
  return Number.isFinite(score) ? Math.min(1, Math.max(-1, score)) : undefined;
}
