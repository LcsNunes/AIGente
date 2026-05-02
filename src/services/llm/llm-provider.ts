import type { AnswerResult, IndexedChunk, UsageEvent } from "../../domain/types.js";

export interface LLMCreateAnswerOptions {
  repoKey: string;
  projectLabel: string;
  question: string;
  contextChunks: IndexedChunk[];
  staleIndex: boolean;
  maxContextCharsPerChunk: number;
}

export interface EmbeddingRequestMetadata {
  operation: UsageEvent["operation"];
  repoKey?: string | undefined;
}

export interface LLMProvider {
  readonly providerId: UsageEvent["provider"];
  readonly answerModel: string;
  readonly embeddingModel: string;

  createEmbeddings(
    texts: string[],
    metadata?: EmbeddingRequestMetadata
  ): Promise<Array<number[] | undefined>>;

  createAnswer(options: LLMCreateAnswerOptions): Promise<AnswerResult>;
}
