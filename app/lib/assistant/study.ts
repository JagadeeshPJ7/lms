// Extractive TextRank. Keep the original wording and sentence numbers so users
// can check each key point against the notes they provided.
const common = new Set(("a an the of for and you your we to its it this that those these or in on by with " +
  "from are is was were be being been can do does when how into at as which has have had " +
  "will could would should also about their our they there such more than then only not " +
  "use used using through during where while other some often over each").split(" "));

function terms(text: string) {
  return (text.toLowerCase().match(/[\p{L}][\p{L}\p{M}\d-]*/gu) ?? [])
    .filter(t => t.length >= 2 && !common.has(t));
}

export const maxNotes = 6000;
export type Point = { sentence: string; source: number; question: string; answer: string };

export function studyNotes(text: string): Point[] {
  const sentences = text.slice(0, maxNotes).trim().split(/(?<=[.!?。！？।])\s+|\n+/u)
    .map((s, i) => ({ sentence: s.trim(), source: i + 1, words: new Set(terms(s)) }))
    .filter(row => row.words.size >= 2 && row.sentence.length <= 600)
    .filter((row, i, rows) => rows.findIndex(r => r.sentence === row.sentence) === i)
    .slice(0, 80);
  if (!sentences.length) return [];

  const frequency = new Map<string, number>();
  for (const row of sentences) {
    for (const word of row.words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const edges = sentences.map((row, i) => sentences.map((other, j) => {
    if (i === j) return 0;
    let shared = 0;
    for (const word of row.words) if (other.words.has(word)) shared++;
    return shared / Math.sqrt(row.words.size * other.words.size);
  }));
  const totals = edges.map(row => row.reduce((sum, value) => sum + value, 0));
  let rank = sentences.map(() => 1);
  for (let pass = 0; pass < 16; pass++) {
    rank = edges.map(row => 0.15 + 0.85 * row.reduce((sum, weight, j) =>
      sum + weight * rank[j] / (totals[j] || 1), 0));
  }

  const picked = new Set<string>();
  return sentences.map((row, i) => ({ ...row, rank: rank[i] }))
    .sort((a, b) => b.rank - a.rank).slice(0, 5)
    .sort((a, b) => a.source - b.source)
    .map(({ sentence, source, words }) => {
      const candidates = [...words].sort((a, b) =>
        frequency.get(b)! - frequency.get(a)! || b.length - a.length);
      const target = candidates.find(w => !picked.has(w)) ?? candidates[0];
      picked.add(target);
      let answer = target;
      const question = sentence.replace(/[\p{L}][\p{L}\p{M}\d-]*/gu, word => {
        if (word.toLowerCase() !== target) return word;
        answer = word;
        return "_____";
      });
      return { sentence, source, question, answer };
    });
}
