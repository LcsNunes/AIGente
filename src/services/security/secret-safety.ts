const PRIVATE_KEY_BLOCK_PATTERN =
  /-----BEGIN [A-Z0-9 _-]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 _-]*PRIVATE KEY-----/gi;

const ASSIGNMENT_PATTERNS = [
  /(\b(?:api[_-]?key|token|secret|password|passwd|client[_-]?secret|access[_-]?key|private[_-]?key)\b\s*[:=]\s*)(["']?)[^\s"',`]+(\2)/gi,
  /("?(?:api[_-]?key|token|secret|password|passwd|client[_-]?secret|access[_-]?key|private[_-]?key)"?\s*:\s*)(")[^"]*(")/gi
];

const HIGH_CONFIDENCE_TOKEN_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g
];

export function sanitizeSensitiveRepositoryText(input: string): string {
  let sanitized = input.replace(PRIVATE_KEY_BLOCK_PATTERN, "[redacted private key block]");

  for (const pattern of ASSIGNMENT_PATTERNS) {
    sanitized = sanitized.replace(pattern, (_match, prefix: string, quote = "", suffix = "") => {
      const closing = suffix || quote;
      return `${prefix}${quote}[redacted]${closing}`;
    });
  }

  for (const pattern of HIGH_CONFIDENCE_TOKEN_PATTERNS) {
    sanitized = sanitized.replace(pattern, "[redacted secret]");
  }

  return sanitized;
}
