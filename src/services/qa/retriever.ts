import type { IndexedChunk, ProjectIndex, QueryChunkMatch } from "../../domain/types.js";
import { tokenize } from "../../utils/text.js";

export class Retriever {
  search(index: ProjectIndex, question: string, topK: number, queryEmbedding?: number[]): QueryChunkMatch[] {
    const questionTokens = tokenize(question);

    return index.chunks
      .map((chunk) => {
        const lexicalScore = computeLexicalScore(questionTokens, chunk.content);
        const embeddingScore =
          queryEmbedding && chunk.embedding ? cosineSimilarity(queryEmbedding, chunk.embedding) : 0;
        const recencyBoost = ["commit", "pull_request"].includes(chunk.kind)
          ? computeRecencyBoost(chunk.updatedAt)
          : 0;
        const score = lexicalScore * 0.45 + embeddingScore * 0.5 + recencyBoost * 0.05;

        return {
          chunk,
          score,
          lexicalScore,
          embeddingScore
        };
      })
      .filter((match) => match.score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, topK);
  }
}

function computeLexicalScore(tokens: string[], content: string): number {
  if (!tokens.length) {
    return 0;
  }

  const haystack = tokenize(content);
  const hits = tokens.filter((token) => haystack.includes(token)).length;
  return hits / tokens.length;
}

function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length !== right.length || left.length === 0) {
    return 0;
  }

  let dotProduct = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < left.length; index += 1) {
    const leftValue = left[index] ?? 0;
    const rightValue = right[index] ?? 0;
    dotProduct += leftValue * rightValue;
    leftNorm += leftValue * leftValue;
    rightNorm += rightValue * rightValue;
  }

  if (leftNorm === 0 || rightNorm === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

function computeRecencyBoost(updatedAt: string): number {
  const ageMs = Date.now() - Date.parse(updatedAt);
  const ageDays = ageMs / (24 * 60 * 60 * 1_000);
  return Math.max(0, 1 - ageDays / 90);
}
