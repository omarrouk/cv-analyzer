export function cosineSimilarity(first: number[], second: number[]): number {
  if (first.length === 0 || first.length !== second.length) throw new Error('Invalid embedding dimensions.');

  let dot = 0;
  let firstSquared = 0;
  let secondSquared = 0;
  for (let i = 0; i < first.length; i += 1) {
    const a = Math.fround(first[i]);
    const b = Math.fround(second[i]);
    dot += a * b;
    firstSquared += a * a;
    secondSquared += b * b;
  }
  const similarity = dot / (Math.sqrt(firstSquared) * Math.sqrt(secondSquared));
  if (!Number.isFinite(similarity)) throw new Error('Could not calculate embedding similarity.');
  return Math.max(-1, Math.min(1, similarity));
}
