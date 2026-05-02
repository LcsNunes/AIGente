export const PRICING_SNAPSHOT_DATE = "2026-04-29";

interface TextModelPricing {
  inputPerMillion: number;
  cachedInputPerMillion: number;
  outputPerMillion: number;
}

interface EmbeddingModelPricing {
  inputPerMillion: number;
}

const TEXT_MODEL_PRICING: Record<string, TextModelPricing> = {
  "gpt-5.5": { inputPerMillion: 5, cachedInputPerMillion: 0.5, outputPerMillion: 30 },
  "gpt-5.4": { inputPerMillion: 2.5, cachedInputPerMillion: 0.25, outputPerMillion: 15 },
  "gpt-5.4-mini": { inputPerMillion: 0.75, cachedInputPerMillion: 0.075, outputPerMillion: 4.5 },
  "gpt-5.2": { inputPerMillion: 1.25, cachedInputPerMillion: 0.125, outputPerMillion: 10 },
  "gpt-5.2-codex": { inputPerMillion: 1.75, cachedInputPerMillion: 0.175, outputPerMillion: 14 },
  "gpt-5.1-codex": { inputPerMillion: 1.25, cachedInputPerMillion: 0.125, outputPerMillion: 10 },
  "gpt-5.1-codex-mini": { inputPerMillion: 0.25, cachedInputPerMillion: 0.025, outputPerMillion: 2 },
  "gpt-5": { inputPerMillion: 1.25, cachedInputPerMillion: 0.125, outputPerMillion: 10 },
  "gpt-5-mini": { inputPerMillion: 0.25, cachedInputPerMillion: 0.025, outputPerMillion: 2 },
  "gpt-5-nano": { inputPerMillion: 0.05, cachedInputPerMillion: 0.005, outputPerMillion: 0.4 }
};

const EMBEDDING_MODEL_PRICING: Record<string, EmbeddingModelPricing> = {
  "text-embedding-3-small": { inputPerMillion: 0.02 },
  "text-embedding-3-large": { inputPerMillion: 0.13 }
};

export function estimateTextUsageCostUsd(args: {
  model: string;
  inputTokens: number;
  cachedInputTokens?: number;
  outputTokens: number;
}): { estimatedCostUsd: number; pricingKnown: boolean } {
  const pricing = resolveTextModelPricing(args.model);
  if (!pricing) {
    return { estimatedCostUsd: 0, pricingKnown: false };
  }

  const cachedInputTokens = Math.max(0, args.cachedInputTokens ?? 0);
  const nonCachedInputTokens = Math.max(0, args.inputTokens - cachedInputTokens);

  const inputCost = (nonCachedInputTokens / 1_000_000) * pricing.inputPerMillion;
  const cachedInputCost = (cachedInputTokens / 1_000_000) * pricing.cachedInputPerMillion;
  const outputCost = (args.outputTokens / 1_000_000) * pricing.outputPerMillion;

  return {
    estimatedCostUsd: roundUsd(inputCost + cachedInputCost + outputCost),
    pricingKnown: true
  };
}

export function estimateEmbeddingCostUsd(args: {
  model: string;
  inputTokens: number;
}): { estimatedCostUsd: number; pricingKnown: boolean } {
  const pricing = resolveEmbeddingModelPricing(args.model);
  if (!pricing) {
    return { estimatedCostUsd: 0, pricingKnown: false };
  }

  return {
    estimatedCostUsd: roundUsd((args.inputTokens / 1_000_000) * pricing.inputPerMillion),
    pricingKnown: true
  };
}

function resolveTextModelPricing(model: string): TextModelPricing | null {
  const exact = TEXT_MODEL_PRICING[model];
  if (exact) {
    return exact;
  }

  const prefix = Object.entries(TEXT_MODEL_PRICING).find(([key]) => model.startsWith(`${key}-`));
  return prefix?.[1] ?? null;
}

function resolveEmbeddingModelPricing(model: string): EmbeddingModelPricing | null {
  const exact = EMBEDDING_MODEL_PRICING[model];
  if (exact) {
    return exact;
  }

  const prefix = Object.entries(EMBEDDING_MODEL_PRICING).find(([key]) =>
    model.startsWith(`${key}-`)
  );
  return prefix?.[1] ?? null;
}

function roundUsd(value: number): number {
  return Number(value.toFixed(6));
}
