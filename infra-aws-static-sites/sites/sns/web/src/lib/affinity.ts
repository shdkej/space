import type { SnsItem } from "@/types";

const SIMILAR_FROM = 0.18;
const SIMILAR_FULL = 0.55;
const MAX_BONUS = 0.5;

function textFeatures(title: string, desc: string, author: string): Map<string, number> {
  const text = `${title} ${desc.slice(0, 220)}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const grams = new Map<string, number>();
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    if (word.length === 1) {
      grams.set(word, (grams.get(word) || 0) + 1);
      continue;
    }
    for (let i = 0; i < word.length - 1; i++) {
      const bg = word.slice(i, i + 2);
      grams.set(bg, (grams.get(bg) || 0) + 1);
    }
  }
  const cleanAuthor = author.trim().toLowerCase();
  if (cleanAuthor) {
    grams.set(`@author:${cleanAuthor}`, (grams.get(`@author:${cleanAuthor}`) || 0) + 2);
  }
  return grams;
}

function cosineSim(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a) {
    normA += v * v;
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  for (const v of b.values()) normB += v * v;
  const denom = Math.sqrt(normA * normB);
  return denom > 0 ? dot / denom : 0;
}

/** Port of Reelroom today_feedback.py: score each item against recent '채택' items. */
export function computeAffinityMap(items: SnsItem[]): Map<string, number> {
  const adopted = items.filter((x) => x.triage_status === "채택").slice(0, 15);
  const result = new Map<string, number>();
  if (adopted.length === 0) return result;

  const history = adopted.map((it) => ({
    id: it.id,
    feats: textFeatures(it.title || "", it.summary || it.content || "", it.author || ""),
  }));

  for (const it of items) {
    const others = history.filter((h) => h.id !== it.id);
    if (!others.length) continue;
    const mine = textFeatures(it.title || "", it.summary || it.content || "", it.author || "");
    let best = 0;
    for (const h of others) {
      const sim = cosineSim(mine, h.feats);
      if (sim > best) best = sim;
    }
    const scale = Math.min(1, Math.max(0, (best - SIMILAR_FROM) / (SIMILAR_FULL - SIMILAR_FROM)));
    if (scale > 0) {
      result.set(it.id, Number((MAX_BONUS * scale).toFixed(4)));
    }
  }
  return result;
}
