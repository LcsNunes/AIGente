import Fastify from "fastify";
import { z } from "zod";

import { loadConfig } from "./config/env.js";
import { createSha256Signature, constantTimeEqual } from "./utils/crypto.js";
import { parseJsonBody, rawJsonBody } from "./http/json-body.js";
import { RuntimeStorage } from "./services/storage/storage.js";
import { ProjectRegistry } from "./services/projects/project-registry.js";
import { ProjectResolver } from "./services/projects/project-resolver.js";
import { GitHubClient } from "./services/github/github-client.js";
import { RepositoryIndexer } from "./services/indexing/repository-indexer.js";
import { createLLMProvider } from "./services/llm/provider-factory.js";
import { Retriever } from "./services/qa/retriever.js";
import { AnswerService } from "./services/qa/answer-service.js";
import { TelegramClient } from "./services/telegram/telegram-client.js";
import { TelegramBotService } from "./services/telegram/telegram-bot-service.js";
import { UsageTracker } from "./services/usage/usage-tracker.js";
import { SlidingWindowRateLimiter } from "./services/security/rate-limiter.js";
import type { ProjectRepository, TelegramUpdate } from "./domain/types.js";

const projectSchema = z.object({
  key: z.string().trim().min(1),
  owner: z.string().trim().min(1),
  repo: z.string().trim().min(1),
  aliases: z.array(z.string().trim().min(1)).default([]),
  defaultBranch: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional()
});

export async function buildApp() {
  const config = loadConfig();
  const app = Fastify({
    logger: true
  });

  app.addContentTypeParser("application/json", { parseAs: "string" }, (request, body, done) => {
    try {
      const rawBody = typeof body === "string" ? body : body.toString();
      done(null, {
        rawBody,
        parsed: rawBody ? JSON.parse(rawBody) : {}
      });
    } catch (error) {
      done(error as Error);
    }
  });

  const storage = new RuntimeStorage(
    config.storage.projectsFile,
    config.storage.indexesDir,
    config.storage.encryptionSecret
  );
  await storage.initialize();

  const registry = new ProjectRegistry(storage);
  const githubClient = new GitHubClient(config.github);
  const projectResolver = new ProjectResolver(registry, githubClient);
  const usageTracker = new UsageTracker(storage);
  const llmProvider = createLLMProvider(config, usageTracker);
  const indexer = new RepositoryIndexer(storage, githubClient, llmProvider, config.indexing);
  const retriever = new Retriever();
  const answerService = new AnswerService(
    projectResolver,
    indexer,
    retriever,
    llmProvider,
    config.answering
  );
  const telegramClient = new TelegramClient(config.telegram);
  const telegramBotService = new TelegramBotService(
    config.telegram,
    answerService,
    telegramClient
  );
  const adminRateLimiter = new SlidingWindowRateLimiter(
    config.adminRateLimitWindowMs,
    config.adminRateLimitMaxRequests
  );

  function assertAdmin(request: { headers: Record<string, unknown>; ip: string }): void {
    assertAdminIp(request.ip);
    assertAdminRateLimit(request.ip);

    const tokenHeader = request.headers["authorization"] ?? request.headers["x-admin-token"];
    const token = typeof tokenHeader === "string" ? tokenHeader.replace(/^Bearer\s+/i, "") : "";

    if (!constantTimeEqual(token, config.adminApiToken)) {
      throw httpError(401, "Invalid admin token.");
    }
  }

  function assertAdminIp(ip: string): void {
    const candidates = normalizeIpCandidates(ip);
    const allowed = config.adminAllowedIps.some((allowedIp) => candidates.includes(allowedIp));
    if (!allowed) {
      throw httpError(403, "Admin access is not allowed from this IP.");
    }
  }

  function assertAdminRateLimit(ip: string): void {
    const decision = adminRateLimiter.consume(`admin:${ip}`);
    if (!decision.allowed) {
      throw httpError(429, "Admin rate limit exceeded. Try again shortly.");
    }
  }

  app.get("/health", async () => {
    return {
      ok: true
    };
  });

  app.get("/admin/projects", async (request) => {
    assertAdmin(request);
    const projects = await registry.list();

    return { projects };
  });

  app.get("/admin/usage", async (request) => {
    assertAdmin(request);
    const query = z
      .object({
        repoKey: z.string().trim().min(1).optional(),
        provider: z.enum(["openai", "ollama"]).optional(),
        recentLimit: z.coerce.number().int().positive().max(100).optional()
      })
      .parse(request.query);

    return usageTracker.buildReport({
      repoKey: query.repoKey,
      provider: query.provider,
      recentLimit: query.recentLimit ?? 20
    });
  });

  app.post("/admin/projects", async (request, reply) => {
    assertAdmin(request);
    const project = projectSchema.parse(parseJsonBody<ProjectRepository>(request.body));
    const saved = await registry.upsert(project);
    reply.code(201);
    return {
      project: saved
    };
  });

  app.post("/admin/projects/:key/sync", async (request) => {
    assertAdmin(request);
    const key = z.string().trim().min(1).parse((request.params as { key?: string }).key);
    const project = await registry.getByKey(key);
    if (!project) {
      throw httpError(404, "Project not found.");
    }

    const index = await indexer.syncProject(project);
    return {
      repoKey: project.key,
      generatedAt: index.generatedAt,
      chunks: index.chunks.length,
      headSha: index.headSha
    };
  });

  app.post("/webhooks/telegram", async (request) => {
    const header = request.headers["x-telegram-bot-api-secret-token"];
    if (typeof header !== "string" || !constantTimeEqual(header, config.telegram.secretToken ?? "")) {
      throw httpError(401, "Invalid Telegram secret token.");
    }

    const update = parseJsonBody<TelegramUpdate>(request.body);
    void telegramBotService.handleUpdate(update);

    return { ok: true };
  });

  app.post("/webhooks/github", async (request) => {
    const event = request.headers["x-github-event"];
    if (typeof event !== "string") {
      throw httpError(400, "Missing GitHub event header.");
    }

    const signature = request.headers["x-hub-signature-256"];
    if (typeof signature !== "string") {
      throw httpError(401, "Missing GitHub signature.");
    }

    const expectedSignature = createSha256Signature(config.github.webhookSecret ?? "", rawJsonBody(request.body));
    if (!constantTimeEqual(signature, expectedSignature)) {
      throw httpError(401, "Invalid GitHub signature.");
    }

    const payload = parseJsonBody<{ repository?: { full_name?: string } }>(request.body);
    const fullName = payload.repository?.full_name;

    if (fullName && ["push", "pull_request"].includes(event)) {
      const project = await registry.getByFullName(fullName);
      if (project) {
        indexer.triggerSync(project);
      }
    }

    return { ok: true };
  });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error({
      statusCode: (error as { statusCode?: number }).statusCode ?? 500,
      message: error instanceof Error ? error.message : "Unexpected error",
      name: error instanceof Error ? error.name : "Error"
    });
    if (reply.sent) {
      return;
    }

    const statusCode = (error as { statusCode?: number }).statusCode ?? 500;
    reply.status(statusCode).send({
      error: error instanceof Error ? error.message : "Unexpected error"
    });
  });

  return {
    app,
    config
  };
}

function httpError(statusCode: number, message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode });
}

function normalizeIpCandidates(ip: string): string[] {
  const normalized = ip.trim();
  if (!normalized) {
    return [];
  }

  const candidates = new Set([normalized]);
  if (normalized.startsWith("::ffff:")) {
    candidates.add(normalized.slice("::ffff:".length));
  } else if (/^\d+\.\d+\.\d+\.\d+$/.test(normalized)) {
    candidates.add(`::ffff:${normalized}`);
  }

  return Array.from(candidates);
}
