import OpenAI from "openai";

import type { AppConfig } from "../../domain/types.js";
import type { LLMCreateAnswerOptions, LLMProvider } from "../llm/llm-provider.js";
import { answerSchema, buildAnswerPromptBundle, parseAnswerPayload } from "../llm/shared.js";
import { estimateEmbeddingCostUsd, estimateTextUsageCostUsd } from "../usage/pricing.js";
import { UsageTracker } from "../usage/usage-tracker.js";

interface CreateModelResponseOptions {
  repoKey: string;
  systemPrompt: string;
  userPrompt: string;
}

export { parseAnswerPayload } from "../llm/shared.js";

export class OpenAIClient implements LLMProvider {
  readonly providerId = "openai" as const;
  readonly answerModel: string;
  readonly embeddingModel: string;
  private readonly client: OpenAI;

  constructor(
    private readonly config: AppConfig["openai"],
    private readonly usageTracker: UsageTracker
  ) {
    this.answerModel = config.model;
    this.embeddingModel = config.embeddingModel;
    this.client = new OpenAI({
      apiKey: config.apiKey
    });
  }

  async createEmbeddings(
    texts: string[],
    metadata?: { operation: "embedding_index" | "embedding_query"; repoKey?: string }
  ): Promise<Array<number[] | undefined>> {
    if (!texts.length) {
      return [];
    }

    try {
      const response = await this.client.embeddings.create({
        model: this.embeddingModel,
        input: texts.map((item) => item.slice(0, 8_000))
      });

      const cost = estimateEmbeddingCostUsd({
        model: response.model,
        inputTokens: response.usage.prompt_tokens
      });

      await this.usageTracker.record({
        provider: "openai",
        endpoint: "embeddings",
        operation: metadata?.operation ?? "embedding_query",
        model: response.model,
        repoKey: metadata?.repoKey,
        inputTokens: response.usage.prompt_tokens,
        totalTokens: response.usage.total_tokens,
        estimatedCostUsd: cost.estimatedCostUsd,
        pricingKnown: cost.pricingKnown
      });

      return response.data.map((item) => item.embedding);
    } catch {
      return texts.map(() => undefined);
    }
  }

  private async requestStructuredAnswer({
    repoKey,
    systemPrompt,
    userPrompt
  }: CreateModelResponseOptions) {
    const response = await this.client.responses.create({
      model: this.answerModel,
      max_output_tokens: this.config.maxOutputTokens,
      reasoning: {
        effort: this.config.reasoningEffort
      },
      input: [
        {
          role: "system",
          content: [{ type: "input_text", text: systemPrompt }]
        },
        {
          role: "user",
          content: [{ type: "input_text", text: userPrompt }]
        }
      ],
      text: {
        verbosity: this.config.textVerbosity,
        format: {
          type: "json_schema",
          name: "project_answer",
          strict: true,
          schema: answerSchema
        }
      }
    } as never);

    if (response.usage) {
      const cost = estimateTextUsageCostUsd({
        model: response.model,
        inputTokens: response.usage.input_tokens,
        cachedInputTokens: response.usage.input_tokens_details.cached_tokens,
        outputTokens: response.usage.output_tokens
      });

      await this.usageTracker.record({
        provider: "openai",
        endpoint: "responses",
        operation: "response_answer",
        model: response.model,
        repoKey,
        inputTokens: response.usage.input_tokens,
        cachedInputTokens: response.usage.input_tokens_details.cached_tokens,
        outputTokens: response.usage.output_tokens,
        reasoningTokens: response.usage.output_tokens_details.reasoning_tokens,
        totalTokens: response.usage.total_tokens,
        estimatedCostUsd: cost.estimatedCostUsd,
        pricingKnown: cost.pricingKnown
      });
    }

    return response;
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

    let response = await this.requestStructuredAnswer({
      repoKey,
      systemPrompt: bundle.systemPrompt,
      userPrompt: bundle.userPrompt
    });

    if (
      response.status === "incomplete" &&
      response.incomplete_details?.reason === "max_output_tokens"
    ) {
      response = await this.requestStructuredAnswer({
        repoKey,
        systemPrompt: [
          bundle.systemPrompt,
          "The previous attempt hit the output token limit.",
          "Retry with at most 4 short bullet-like lines.",
          "Keep the answer under 700 characters.",
          "Use at most 2 citations and keep each citation reason under 8 words."
        ].join(" "),
        userPrompt: bundle.userPrompt
      });
    }

    return parseAnswerPayload(
      response.output_text,
      contextChunks,
      response.status,
      response.incomplete_details?.reason,
      bundle.hasPromptRisk,
      "OpenAI"
    );
  }
}
