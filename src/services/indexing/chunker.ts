import type {
  ChunkKind,
  GitHubCommitSummary,
  GitHubPullRequestSummary,
  GitHubRepoFile,
  IndexedChunk,
  ProjectRepository
} from "../../domain/types.js";
import { normalizeWhitespace, safeExcerpt } from "../../utils/text.js";

export function buildFileChunks(
  project: ProjectRepository,
  file: GitHubRepoFile,
  chunkChars: number,
  kind: ChunkKind = "file"
): IndexedChunk[] {
  const lines = normalizeWhitespace(file.content).split("\n");
  const chunks: IndexedChunk[] = [];

  let startLine = 1;
  let bucket: string[] = [];
  let bucketChars = 0;

  const flush = (endLine: number): void => {
    if (!bucket.length) {
      return;
    }

    const chunkBody = bucket.join("\n");
    const title =
      kind === "readme"
        ? `${file.path} lines ${startLine}-${endLine}`
        : `${file.path} lines ${startLine}-${endLine}`;

    chunks.push({
      id: `${project.key}:${kind}:${file.path}:${startLine}-${endLine}`,
      repoKey: project.key,
      kind,
      title,
      sourceRef: `${file.path}#L${startLine}-L${endLine}`,
      content: [`Path: ${file.path}`, `Lines: ${startLine}-${endLine}`, "", chunkBody].join("\n"),
      updatedAt: new Date().toISOString(),
      path: file.path,
      sha: file.sha
    });

    startLine = endLine + 1;
    bucket = [];
    bucketChars = 0;
  };

  lines.forEach((line, index) => {
    const candidate = line || " ";
    if (bucketChars + candidate.length > chunkChars && bucket.length) {
      flush(index);
    }

    bucket.push(line);
    bucketChars += candidate.length;
  });

  flush(lines.length || 1);

  return chunks;
}

export function buildCommitChunk(
  project: ProjectRepository,
  commit: GitHubCommitSummary
): IndexedChunk {
  return {
    id: `${project.key}:commit:${commit.sha}`,
    repoKey: project.key,
    kind: "commit",
    title: `Commit ${commit.sha.slice(0, 7)} by ${commit.authorName}`,
    sourceRef: commit.url,
    content: [
      `Commit: ${commit.sha}`,
      `Author: ${commit.authorName}`,
      `Date: ${commit.committedAt}`,
      "",
      safeExcerpt(commit.message, 2_000)
    ].join("\n"),
    updatedAt: commit.committedAt,
    sha: commit.sha
  };
}

export function buildPullRequestChunk(
  project: ProjectRepository,
  pullRequest: GitHubPullRequestSummary
): IndexedChunk {
  return {
    id: `${project.key}:pull_request:${pullRequest.number}`,
    repoKey: project.key,
    kind: "pull_request",
    title: `PR #${pullRequest.number}: ${pullRequest.title}`,
    sourceRef: pullRequest.url,
    content: [
      `Pull Request: #${pullRequest.number}`,
      `State: ${pullRequest.state}`,
      `Updated At: ${pullRequest.updatedAt}`,
      pullRequest.mergedAt ? `Merged At: ${pullRequest.mergedAt}` : undefined,
      "",
      pullRequest.title,
      "",
      safeExcerpt(pullRequest.body, 4_000)
    ]
      .filter(Boolean)
      .join("\n"),
    updatedAt: pullRequest.updatedAt
  };
}
