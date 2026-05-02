import type { RawJsonBody } from "../domain/types.js";

export function parseJsonBody<T>(body: unknown): T {
  if (!body || typeof body !== "object" || !("parsed" in body)) {
    throw new Error("Expected parsed JSON body.");
  }

  return (body as RawJsonBody<T>).parsed;
}

export function rawJsonBody(body: unknown): string {
  if (!body || typeof body !== "object" || !("rawBody" in body)) {
    throw new Error("Expected raw JSON body.");
  }

  return (body as RawJsonBody).rawBody;
}
