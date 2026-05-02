import path from "node:path";
import { z } from "zod";

import type { AppConfig } from "../domain/types.js";

process.loadEnvFile?.();

const envSchema = z
  .object({
    HOST: z.string().trim().min(1).default("0.0.0.0"),
    PORT: z.coerce.number().int().positive().default(3000),
    ADMIN_API_TOKEN: z.string().trim().min(1),
    ADMIN_ALLOWED_IPS: z.string().trim().default("127.0.0.1,::1,::ffff:127.0.0.1"),
    ADMIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    ADMIN_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(20),
    TELEGRAM_BOT_TOKEN: z.string().trim().min(1),
    TELEGRAM_ALLOWED_CHAT_IDS: z.string().trim().default(""),
    TELEGRAM_SECRET_TOKEN: z.string().trim().min(1),
    TELEGRAM_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    TELEGRAM_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(12),
    LLM_PROVIDER: z.enum(["openai", "ollama"]).default("openai"),
    OPENAI_API_KEY: z.string().trim().optional(),
    OPENAI_MODEL: z.string().trim().default("gpt-5-mini"),
    OPENAI_EMBEDDING_MODEL: z.string().trim().default("text-embedding-3-small"),
    OPENAI_REASONING_EFFORT: z.enum(["low", "medium", "high"]).default("low"),
    OPENAI_TEXT_VERBOSITY: z.enum(["low", "medium", "high"]).default("low"),
    OPENAI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(800),
    OLLAMA_BASE_URL: z.string().trim().default("http://127.0.0.1:11434"),
    OLLAMA_CHAT_MODEL: z.string().trim().default("qwen2.5:7b"),
    OLLAMA_EMBEDDING_MODEL: z.string().trim().default("embeddinggemma"),
    OLLAMA_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(180_000),
    OLLAMA_CONTEXT_LENGTH: z.coerce.number().int().positive().default(8_192),
    OLLAMA_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(1_200),
    GITHUB_TOKEN: z.string().trim().optional(),
    GITHUB_APP_ID: z.coerce.number().int().positive().optional(),
    GITHUB_APP_PRIVATE_KEY: z.string().trim().optional(),
    GITHUB_INSTALLATION_ID: z.coerce.number().int().positive().optional(),
    GITHUB_WEBHOOK_SECRET: z.string().trim().min(1),
    GITHUB_ALLOWED_OWNERS: z.string().trim().default(""),
    GITHUB_ALLOWED_REPOS: z.string().trim().default(""),
    INDEX_STORAGE_DIR: z.string().trim().default("./data/runtime"),
    STORAGE_ENCRYPTION_KEY: z.string().trim().optional(),
    INDEX_MAX_FILES: z.coerce.number().int().positive().default(120),
    INDEX_MAX_FILE_BYTES: z.coerce.number().int().positive().default(20_000),
    INDEX_COMMITS_LIMIT: z.coerce.number().int().positive().default(20),
    INDEX_PRS_LIMIT: z.coerce.number().int().positive().default(12),
    INDEX_FILE_CHUNK_CHARS: z.coerce.number().int().positive().default(1_200),
    ANSWER_TOP_K: z.coerce.number().int().positive().default(6),
    ANSWER_CONTEXT_CHARS_PER_CHUNK: z.coerce.number().int().positive().default(1_200),
    INDEX_STALE_HOURS: z.coerce.number().int().positive().default(12)
  })
  .superRefine((value, ctx) => {
    const hasToken = Boolean(value.GITHUB_TOKEN);
    const hasAppAuth =
      Boolean(value.GITHUB_APP_ID) &&
      Boolean(value.GITHUB_APP_PRIVATE_KEY) &&
      Boolean(value.GITHUB_INSTALLATION_ID);
    const usesOpenAI = value.LLM_PROVIDER === "openai";

    if (usesOpenAI && !value.OPENAI_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["OPENAI_API_KEY"],
        message: "Configure OPENAI_API_KEY when LLM_PROVIDER=openai."
      });
    }

    if (!hasToken && !hasAppAuth) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GITHUB_TOKEN"],
        message:
          "Configure GITHUB_TOKEN or the full GitHub App credentials (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, GITHUB_INSTALLATION_ID)."
      });
    }

    if (!parseChatIds(value.TELEGRAM_ALLOWED_CHAT_IDS).length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TELEGRAM_ALLOWED_CHAT_IDS"],
        message: "Configure at least one allowed Telegram chat id in TELEGRAM_ALLOWED_CHAT_IDS."
      });
    }
  });

function parseChatIds(value: string): number[] {
  if (!value.trim()) {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
}

function parseStringList(value: string): string[] {
  if (!value.trim()) {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const baseDir = path.resolve(process.cwd(), parsed.INDEX_STORAGE_DIR);
  const indexNamespace = buildIndexNamespace(parsed);
  const allowedChatIds = parseChatIds(parsed.TELEGRAM_ALLOWED_CHAT_IDS);

  return {
    host: parsed.HOST,
    port: parsed.PORT,
    adminApiToken: parsed.ADMIN_API_TOKEN,
    adminAllowedIps: parseStringList(parsed.ADMIN_ALLOWED_IPS),
    adminRateLimitWindowMs: parsed.ADMIN_RATE_LIMIT_WINDOW_MS,
    adminRateLimitMaxRequests: parsed.ADMIN_RATE_LIMIT_MAX_REQUESTS,
    telegram: {
      botToken: parsed.TELEGRAM_BOT_TOKEN,
      allowedChatIds,
      secretToken: parsed.TELEGRAM_SECRET_TOKEN,
      rateLimitWindowMs: parsed.TELEGRAM_RATE_LIMIT_WINDOW_MS,
      rateLimitMaxRequests: parsed.TELEGRAM_RATE_LIMIT_MAX_REQUESTS
    },
    llm: {
      provider: parsed.LLM_PROVIDER
    },
    openai: {
      apiKey: parsed.OPENAI_API_KEY ?? "",
      model: parsed.OPENAI_MODEL,
      embeddingModel: parsed.OPENAI_EMBEDDING_MODEL,
      reasoningEffort: parsed.OPENAI_REASONING_EFFORT,
      textVerbosity: parsed.OPENAI_TEXT_VERBOSITY,
      maxOutputTokens: parsed.OPENAI_MAX_OUTPUT_TOKENS
    },
    ollama: {
      baseUrl: parsed.OLLAMA_BASE_URL,
      chatModel: parsed.OLLAMA_CHAT_MODEL,
      embeddingModel: parsed.OLLAMA_EMBEDDING_MODEL,
      requestTimeoutMs: parsed.OLLAMA_REQUEST_TIMEOUT_MS,
      contextLength: parsed.OLLAMA_CONTEXT_LENGTH,
      maxOutputTokens: parsed.OLLAMA_MAX_OUTPUT_TOKENS
    },
    github: {
      token: parsed.GITHUB_TOKEN || undefined,
      appId: parsed.GITHUB_APP_ID,
      appPrivateKey: parsed.GITHUB_APP_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      installationId: parsed.GITHUB_INSTALLATION_ID,
      webhookSecret: parsed.GITHUB_WEBHOOK_SECRET,
      allowedOwners: parseStringList(parsed.GITHUB_ALLOWED_OWNERS).map((item) => item.toLowerCase()),
      allowedRepos: parseStringList(parsed.GITHUB_ALLOWED_REPOS).map((item) => item.toLowerCase())
    },
    storage: {
      baseDir,
      projectsFile: path.join(baseDir, "projects.json"),
      indexesDir: path.join(baseDir, "indexes", indexNamespace),
      encryptionSecret: parsed.STORAGE_ENCRYPTION_KEY || parsed.ADMIN_API_TOKEN
    },
    indexing: {
      maxFiles: parsed.INDEX_MAX_FILES,
      maxFileBytes: parsed.INDEX_MAX_FILE_BYTES,
      commitsLimit: parsed.INDEX_COMMITS_LIMIT,
      pullRequestsLimit: parsed.INDEX_PRS_LIMIT,
      fileChunkChars: parsed.INDEX_FILE_CHUNK_CHARS,
      staleHours: parsed.INDEX_STALE_HOURS
    },
    answering: {
      topK: parsed.ANSWER_TOP_K,
      maxContextCharsPerChunk: parsed.ANSWER_CONTEXT_CHARS_PER_CHUNK
    }
  };
}

function buildIndexNamespace(parsed: z.infer<typeof envSchema>): string {
  const model =
    parsed.LLM_PROVIDER === "ollama" ? parsed.OLLAMA_EMBEDDING_MODEL : parsed.OPENAI_EMBEDDING_MODEL;

  return `${parsed.LLM_PROVIDER}-${toSafePathPart(model)}`;
}

function toSafePathPart(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}
