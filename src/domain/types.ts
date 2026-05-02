export type ChunkKind = "file" | "commit" | "pull_request" | "readme";

export interface ProjectRepository {
  key: string;
  owner: string;
  repo: string;
  aliases: string[];
  defaultBranch?: string | undefined;
  description?: string | undefined;
}

export interface GitHubRepoFile {
  path: string;
  sha: string;
  size: number;
  content: string;
}

export interface GitHubCommitSummary {
  sha: string;
  message: string;
  authorName: string;
  committedAt: string;
  url: string;
}

export interface GitHubPullRequestSummary {
  number: number;
  title: string;
  body: string;
  state: string;
  mergedAt?: string | undefined;
  updatedAt: string;
  url: string;
}

export interface RepositorySnapshot {
  project: ProjectRepository;
  defaultBranch: string;
  headSha: string;
  readme?: GitHubRepoFile | undefined;
  files: GitHubRepoFile[];
  commits: GitHubCommitSummary[];
  pullRequests: GitHubPullRequestSummary[];
}

export interface IndexedChunk {
  id: string;
  repoKey: string;
  kind: ChunkKind;
  title: string;
  sourceRef: string;
  content: string;
  updatedAt: string;
  path?: string | undefined;
  sha?: string | undefined;
  embedding?: number[] | undefined;
}

export interface ProjectIndex {
  repoKey: string;
  generatedAt: string;
  defaultBranch: string;
  headSha: string;
  fileCount: number;
  commitCount: number;
  pullRequestCount: number;
  chunks: IndexedChunk[];
}

export interface QueryChunkMatch {
  chunk: IndexedChunk;
  score: number;
  lexicalScore: number;
  embeddingScore: number;
}

export interface AnswerCitation {
  chunkId: string;
  reason: string;
}

export interface AnswerResult {
  answer: string;
  confidence: "low" | "medium" | "high";
  citations: AnswerCitation[];
  needsRefresh: boolean;
}

export type UsageOperation = "response_answer" | "embedding_index" | "embedding_query";
export type LLMProviderId = "openai" | "ollama";

export interface UsageEvent {
  id: string;
  timestamp: string;
  provider: LLMProviderId;
  endpoint: "responses" | "embeddings";
  operation: UsageOperation;
  model: string;
  repoKey?: string | undefined;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  pricingKnown: boolean;
}

export interface TelegramChat {
  id: number;
  type: string;
}

export interface TelegramUser {
  id: number;
  username?: string;
  first_name?: string;
}

export interface TelegramMessage {
  message_id: number;
  text?: string;
  chat: TelegramChat;
  from?: TelegramUser;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
}

export interface RawJsonBody<T = unknown> {
  rawBody: string;
  parsed: T;
}

export interface AppConfig {
  host: string;
  port: number;
  adminApiToken: string;
  adminAllowedIps: string[];
  adminRateLimitWindowMs: number;
  adminRateLimitMaxRequests: number;
  telegram: {
    botToken: string;
    allowedChatIds: number[];
    secretToken?: string | undefined;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
  };
  llm: {
    provider: LLMProviderId;
  };
  openai: {
    apiKey: string;
    model: string;
    embeddingModel: string;
    reasoningEffort: "low" | "medium" | "high";
    textVerbosity: "low" | "medium" | "high";
    maxOutputTokens: number;
  };
  ollama: {
    baseUrl: string;
    chatModel: string;
    embeddingModel: string;
    requestTimeoutMs: number;
    contextLength: number;
    maxOutputTokens: number;
  };
  github: {
    token?: string | undefined;
    appId?: number | undefined;
    appPrivateKey?: string | undefined;
    installationId?: number | undefined;
    webhookSecret?: string | undefined;
    allowedOwners: string[];
    allowedRepos: string[];
  };
  storage: {
    baseDir: string;
    projectsFile: string;
    indexesDir: string;
    encryptionSecret: string;
  };
  indexing: {
    maxFiles: number;
    maxFileBytes: number;
    commitsLimit: number;
    pullRequestsLimit: number;
    fileChunkChars: number;
    staleHours: number;
  };
  answering: {
    topK: number;
    maxContextCharsPerChunk: number;
  };
}
