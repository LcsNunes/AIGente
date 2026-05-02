import { UserFacingError } from "../../errors.js";
import type { AppConfig } from "../../domain/types.js";
import { OllamaClient } from "../ollama/ollama-client.js";
import { OpenAIClient } from "../openai/openai-client.js";
import { UsageTracker } from "../usage/usage-tracker.js";
import type { LLMProvider } from "./llm-provider.js";

export function createLLMProvider(
  config: AppConfig,
  usageTracker: UsageTracker
): LLMProvider {
  if (config.llm.provider === "ollama") {
    return new OllamaClient(config.ollama, usageTracker);
  }

  if (!config.openai.apiKey) {
    throw new UserFacingError("OPENAI_API_KEY nao foi configurada para o provider OpenAI.");
  }

  return new OpenAIClient(config.openai, usageTracker);
}
