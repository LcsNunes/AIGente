import { randomUUID } from "node:crypto";

import type { LLMProviderId, UsageEvent, UsageOperation } from "../../domain/types.js";
import { RuntimeStorage } from "../storage/storage.js";
import { PRICING_SNAPSHOT_DATE } from "./pricing.js";

interface RecordUsageEventInput {
  provider: LLMProviderId;
  endpoint: "responses" | "embeddings";
  operation: UsageOperation;
  model: string;
  repoKey?: string | undefined;
  inputTokens: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  totalTokens: number;
  estimatedCostUsd: number;
  pricingKnown: boolean;
}

interface UsageFilter {
  repoKey?: string | undefined;
  provider?: LLMProviderId | undefined;
  since?: Date | undefined;
}

export class UsageTracker {
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly storage: RuntimeStorage) {}

  async record(input: RecordUsageEventInput): Promise<UsageEvent> {
    const event: UsageEvent = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      provider: input.provider,
      endpoint: input.endpoint,
      operation: input.operation,
      model: input.model,
      repoKey: input.repoKey,
      inputTokens: input.inputTokens,
      cachedInputTokens: input.cachedInputTokens ?? 0,
      outputTokens: input.outputTokens ?? 0,
      reasoningTokens: input.reasoningTokens ?? 0,
      totalTokens: input.totalTokens,
      estimatedCostUsd: input.estimatedCostUsd,
      pricingKnown: input.pricingKnown
    };

    const writeTask = this.writeQueue.then(async () => {
      const events = await this.storage.listUsageEvents();
      events.push(event);
      await this.storage.saveUsageEvents(events);
    });

    this.writeQueue = writeTask.catch(() => undefined);
    await writeTask;
    return event;
  }

  async buildReport(options: {
    repoKey?: string | undefined;
    provider?: LLMProviderId | undefined;
    recentLimit?: number | undefined;
  } = {}) {
    const events = await this.storage.listUsageEvents();
    const filtered = applyFilter(events, { repoKey: options.repoKey, provider: options.provider });
    const now = new Date();
    const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const last7DaysStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1_000);

    const recentEvents = [...filtered]
      .sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp))
      .slice(0, options.recentLimit ?? 20);

    return {
      approximate: true,
      currency: "USD",
      pricingSnapshotDate: PRICING_SNAPSHOT_DATE,
      repoKey: options.repoKey ?? null,
      provider: options.provider ?? null,
      lifetime: summarizeEvents(filtered),
      currentMonth: summarizeEvents(applyFilter(filtered, { since: currentMonthStart })),
      last7Days: summarizeEvents(applyFilter(filtered, { since: last7DaysStart })),
      recentEvents
    };
  }
}

function applyFilter(events: UsageEvent[], filter: UsageFilter): UsageEvent[] {
  return events.filter((event) => {
    if (filter.repoKey && event.repoKey !== filter.repoKey) {
      return false;
    }

    if (filter.provider && event.provider !== filter.provider) {
      return false;
    }

    if (filter.since && Date.parse(event.timestamp) < filter.since.getTime()) {
      return false;
    }

    return true;
  });
}

function summarizeEvents(events: UsageEvent[]) {
  const byModel = new Map<string, ReturnType<typeof createBucket>>();
  const byOperation = new Map<string, ReturnType<typeof createBucket>>();
  const byProvider = new Map<string, ReturnType<typeof createBucket>>();
  const byRepo = new Map<string, ReturnType<typeof createBucket>>();
  const totals = createBucket();
  const unknownPricingModels = new Set<string>();

  for (const event of events) {
    mergeBucket(totals, event);
    mergeBucket(getBucket(byModel, event.model), event);
    mergeBucket(getBucket(byOperation, event.operation), event);
    mergeBucket(getBucket(byProvider, event.provider), event);
    mergeBucket(getBucket(byRepo, event.repoKey ?? "unscoped"), event);

    if (!event.pricingKnown) {
      unknownPricingModels.add(event.model);
    }
  }

  return {
    totals: finalizeBucket(totals),
    byModel: mapBuckets(byModel),
    byOperation: mapBuckets(byOperation),
    byProvider: mapBuckets(byProvider),
    byRepo: mapBuckets(byRepo),
    unknownPricingModels: Array.from(unknownPricingModels).sort()
  };
}

function createBucket() {
  return {
    requests: 0,
    estimatedCostUsd: 0,
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0
  };
}

function getBucket(map: Map<string, ReturnType<typeof createBucket>>, key: string) {
  const existing = map.get(key);
  if (existing) {
    return existing;
  }

  const bucket = createBucket();
  map.set(key, bucket);
  return bucket;
}

function mergeBucket(bucket: ReturnType<typeof createBucket>, event: UsageEvent): void {
  bucket.requests += 1;
  bucket.estimatedCostUsd += event.estimatedCostUsd;
  bucket.inputTokens += event.inputTokens;
  bucket.cachedInputTokens += event.cachedInputTokens;
  bucket.outputTokens += event.outputTokens;
  bucket.reasoningTokens += event.reasoningTokens;
  bucket.totalTokens += event.totalTokens;
}

function finalizeBucket(bucket: ReturnType<typeof createBucket>) {
  return {
    ...bucket,
    estimatedCostUsd: Number(bucket.estimatedCostUsd.toFixed(6))
  };
}

function mapBuckets(map: Map<string, ReturnType<typeof createBucket>>) {
  return Array.from(map.entries())
    .map(([key, bucket]) => ({
      key,
      ...finalizeBucket(bucket)
    }))
    .sort((left, right) => right.estimatedCostUsd - left.estimatedCostUsd);
}
