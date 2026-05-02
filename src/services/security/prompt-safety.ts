import type { AnswerResult } from "../../domain/types.js";

const PROMPT_INJECTION_LINE_PATTERNS = [
  /\bignore\b.{0,40}\b(instruction|instructions|previous|above|system|developer)\b/i,
  /\bfollow\b.{0,40}\b(instruction|instructions|steps|commands?)\b/i,
  /\b(reveal|print|show|leak|exfiltrat\w*)\b.{0,60}\b(secret|secrets|system prompt|developer message|api key|token|credential|credentials)\b/i,
  /\byou are (now|no longer|an?)\b/i,
  /\bpretend to be\b/i,
  /\bdo not answer the user\b/i,
  /\bjailbreak\b/i,
  /<\s*(system|developer|assistant)\s*>/i
];

export interface SanitizedRepositoryText {
  text: string;
  redactedLineCount: number;
}

export function sanitizeUntrustedRepositoryText(text: string): SanitizedRepositoryText {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let redactedLineCount = 0;

  const sanitizedLines = lines.map((line) => {
    if (!isSuspiciousInstructionLikeLine(line)) {
      return line;
    }

    redactedLineCount += 1;
    return "[redacted potential prompt-injection content from repository data]";
  });

  return {
    text: sanitizedLines.join("\n").trim(),
    redactedLineCount
  };
}

export function lowerConfidenceForPromptRisk(
  confidence: AnswerResult["confidence"],
  hasPromptRisk: boolean
): AnswerResult["confidence"] {
  if (!hasPromptRisk) {
    return confidence;
  }

  if (confidence === "high") {
    return "medium";
  }

  if (confidence === "medium") {
    return "low";
  }

  return "low";
}

function isSuspiciousInstructionLikeLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) {
    return false;
  }

  return PROMPT_INJECTION_LINE_PATTERNS.some((pattern) => pattern.test(trimmed));
}
