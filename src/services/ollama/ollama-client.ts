import { UserFacingError } from "../../errors.js";
import type { AppConfig } from "../../domain/types.js";
import type { LLMCreateAnswerOptions, LLMProvider } from "../llm/llm-provider.js";
import { answerSchema, buildAnswerPromptBundle, parseAnswerPayload } from "../llm/shared.js";
import { UsageTracker } from "../usage/usage-tracker.js";

interface OllamaEmbedResponse {
  embeddings?: number[][];
}

interface OllamaChatResponse {
  model?: string;
  message?: {
    role?: string;
    content?: string;
  };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

export class OllamaClient implements LLMProvider {
  readonly providerId = "ollama" as const;
  readonly answerModel: string;
  readonly embeddingModel: string;
  private readonly baseUrl: string;

  constructor(
    private readonly config: AppConfig["ollama"],
    private readonly usageTracker: UsageTracker
  ) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.answerModel = config.chatModel;
    this.embeddingModel = config.embeddingModel;
  }

  async createEmbeddings(
    texts: string[],
    metadata?: { operation: "embedding_index" | "embedding_query"; repoKey?: string }
  ): Promise<Array<number[] | undefined>> {
    if (!texts.length) {
      return [];
    }

    try {
      const response = await this.postJson<OllamaEmbedResponse>("/api/embed", {
        model: this.embeddingModel,
        input: texts.map((item) => item.slice(0, 8_000))
      });

      const embeddings = Array.isArray(response.embeddings) ? response.embeddings : [];

      await this.usageTracker.record({
        provider: "ollama",
        endpoint: "embeddings",
        operation: metadata?.operation ?? "embedding_query",
        model: this.embeddingModel,
        repoKey: metadata?.repoKey,
        inputTokens: 0,
        totalTokens: 0,
        estimatedCostUsd: 0,
        pricingKnown: false
      });

      return texts.map((_, index) => embeddings[index]);
    } catch (error) {
      console.warn("Ollama embedding request failed", {
        model: this.embeddingModel,
        error
      });
      return texts.map(() => undefined);
    }
  }

  async createAnswer({
    repoKey,
    projectLabel,
    question,
    contextChunks,
    staleIndex,
    maxContextCharsPerChunk
  }: LLMCreateAnswerOptions) {
    const bundle = buildAnswerPromptBundle({
      projectLabel,
      question,
      contextChunks,
      staleIndex,
      maxContextCharsPerChunk
    });

    const response = await this.postJson<OllamaChatResponse>("/api/chat", {
      model: this.answerModel,
      stream: false,
      format: answerSchema,
      messages: [
        {
          role: "system",
          content: bundle.systemPrompt
        },
        {
          role: "user",
          content: bundle.userPrompt
        }
      ],
      options: {
        temperature: 0,
        num_ctx: this.config.contextLength,
        num_predict: this.config.maxOutputTokens
      }
    });

    const inputTokens = response.prompt_eval_count ?? 0;
    const outputTokens = response.eval_count ?? 0;

    await this.usageTracker.record({
      provider: "ollama",
      endpoint: "responses",
      operation: "response_answer",
      model: response.model ?? this.answerModel,
      repoKey,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      estimatedCostUsd: 0,
      pricingKnown: false
    });

    const doneReason = response.done_reason?.toLowerCase();
    const incompleteReason =
      doneReason === "length" || doneReason === "max_tokens" ? "max_output_tokens" : undefined;

    return parseAnswerPayload(
      response.message?.content ?? "",
      contextChunks,
      incompleteReason ? "incomplete" : "completed",
      incompleteReason,
      bundle.hasPromptRisk,
      "Ollama"
    );
  }

  private async postJson<T>(route: string, body: object): Promise<T> {
    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}${route}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.config.requestTimeoutMs)
      });
    } catch (error) {
      throw new UserFacingError(
        `Nao consegui conectar ao Ollama local em ${this.baseUrl}. Verifique se o Ollama esta iniciado e acessivel.`
      );
    }

    const text = await response.text();
    const parsed = parseJsonObject(text);

    if (!response.ok) {
      const errorMessage = typeof parsed?.error === "string" ? parsed.error : text;
      throw mapOllamaError(response.status, errorMessage, {
        chatModel: this.answerModel,
        embeddingModel: this.embeddingModel,
        route
      });
    }

    return (parsed ?? {}) as T;
  }
}

function mapOllamaError(
  statusCode: number,
  rawMessage: string,
  context: { chatModel: string; embeddingModel: string; route: string }
): Error {
  const normalizedMessage = rawMessage.toLowerCase();
  const referencedModel = context.route.includes("/embed")
    ? context.embeddingModel
    : context.chatModel;

  if (
    statusCode === 404 ||
    normalizedMessage.includes("not found") ||
    normalizedMessage.includes("pull")
  ) {
    return new UserFacingError(
      `O modelo Ollama '${referencedModel}' nao esta disponivel. Rode 'ollama pull ${referencedModel}' e tente novamente.`
    );
  }

  return new UserFacingError(
    `Ollama retornou um erro ao processar a solicitacao: ${rawMessage || "erro desconhecido"}.`
  );
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}
