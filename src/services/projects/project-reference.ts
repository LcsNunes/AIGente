import { stripDiacritics } from "../../utils/text.js";

const REFERENCE_KEYWORDS = ["repo", "repositorio", "repository", "projeto", "project"];
const EXPLICIT_REFERENCE_PATTERNS = [
  new RegExp(`\\b(?:${REFERENCE_KEYWORDS.join("|")})\\s*[:=]\\s*([a-z0-9._/-]+)`, "gi"),
  new RegExp(`\\b(?:${REFERENCE_KEYWORDS.join("|")})\\s+([a-z0-9._/-]+)`, "gi")
];
const FULL_NAME_PATTERN = /\b([a-z0-9_.-]+\/[a-z0-9_.-]+)\b/gi;
const GITHUB_URL_PATTERN =
  /https?:\/\/(?:www\.)?github\.com\/([a-z0-9-]+)\/([a-z0-9_.-]+)(?:[/?#\s.,;:]|$)/gi;
const NOISE_REFERENCES = new Set([
  "com",
  "como",
  "da",
  "das",
  "de",
  "desse",
  "dessa",
  "deste",
  "desta",
  "do",
  "dos",
  "ele",
  "ela",
  "esse",
  "essa",
  "este",
  "esta",
  "github",
  "github.com",
  "http",
  "https",
  "isso",
  "isto",
  "nome",
  "qual",
  "quais",
  "sobre",
  "usa",
  "usar",
  "utiliza",
  "utilizado",
  "utilizadas",
  "www"
]);

export function normalizeProjectReference(value: string): string {
  return stripDiacritics(value).toLowerCase().trim();
}

export function extractExplicitReferences(question: string): string[] {
  const normalizedQuestion = normalizeProjectReference(question);
  const matches = new Set<string>();

  for (const pattern of EXPLICIT_REFERENCE_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of normalizedQuestion.matchAll(pattern)) {
      const reference = match[1]?.trim();
      if (!reference || NOISE_REFERENCES.has(reference)) {
        continue;
      }

      matches.add(stripGitSuffix(reference));
    }
  }

  return Array.from(matches);
}

export function extractRepositoryFullNames(question: string): string[] {
  const normalizedQuestion = normalizeProjectReference(question);
  const matches = new Set<string>();

  GITHUB_URL_PATTERN.lastIndex = 0;
  for (const match of normalizedQuestion.matchAll(GITHUB_URL_PATTERN)) {
    const owner = match[1]?.trim();
    const repo = stripGitSuffix(match[2]?.trim() ?? "");

    if (owner && repo) {
      matches.add(`${owner}/${repo}`);
    }
  }

  FULL_NAME_PATTERN.lastIndex = 0;
  for (const match of normalizedQuestion.matchAll(FULL_NAME_PATTERN)) {
    const fullName = match[1]?.trim();
    if (!fullName) {
      continue;
    }

    const [owner, repoPart] = fullName.split("/", 2);
    const repo = stripGitSuffix(repoPart ?? "");
    if (!owner || !repo || owner.includes(".") || NOISE_REFERENCES.has(owner)) {
      continue;
    }

    matches.add(`${owner}/${repo}`);
  }

  return Array.from(matches);
}

export function hasExplicitRepositoryHint(question: string): boolean {
  return (
    extractExplicitReferences(question).length > 0 || extractRepositoryFullNames(question).length > 0
  );
}

function stripGitSuffix(value: string): string {
  return value.replace(/\.git$/i, "").trim();
}
