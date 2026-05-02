import type { AppConfig, IndexedChunk, ProjectIndex, ProjectRepository } from "../../domain/types.js";
import { buildCommitChunk, buildFileChunks, buildPullRequestChunk } from "./chunker.js";
import { GitHubClient } from "../github/github-client.js";
import type { LLMProvider } from "../llm/llm-provider.js";
import { RuntimeStorage } from "../storage/storage.js";

export class RepositoryIndexer {
  private readonly inFlight = new Map<string, Promise<ProjectIndex>>();

  constructor(
    private readonly storage: RuntimeStorage,
    private readonly githubClient: GitHubClient,
    private readonly llmProvider: LLMProvider,
    private readonly config: AppConfig["indexing"]
  ) {}

  async getIndex(repoKey: string): Promise<ProjectIndex | null> {
    return this.storage.getProjectIndex(repoKey);
  }

  async syncProject(project: ProjectRepository): Promise<ProjectIndex> {
    const existing = this.inFlight.get(project.key);
    if (existing) {
      return existing;
    }

    const syncPromise = this.syncProjectInternal(project).finally(() => {
      this.inFlight.delete(project.key);
    });

    this.inFlight.set(project.key, syncPromise);
    return syncPromise;
  }

  triggerSync(project: ProjectRepository): void {
    void this.syncProject(project);
  }

  isStale(index: ProjectIndex): boolean {
    const ageMs = Date.now() - Date.parse(index.generatedAt);
    return ageMs > this.config.staleHours * 60 * 60 * 1_000;
  }

  private async syncProjectInternal(project: ProjectRepository): Promise<ProjectIndex> {
    const snapshot = await this.githubClient.fetchRepositorySnapshot(project, this.config);

    const chunks: IndexedChunk[] = [];
    const indexedPaths = new Set<string>();

    if (snapshot.readme) {
      indexedPaths.add(snapshot.readme.path);
      chunks.push(
        ...buildFileChunks(project, snapshot.readme, this.config.fileChunkChars, "readme")
      );
    }

    for (const file of snapshot.files) {
      if (indexedPaths.has(file.path)) {
        continue;
      }

      indexedPaths.add(file.path);
      chunks.push(...buildFileChunks(project, file, this.config.fileChunkChars));
    }

    for (const commit of snapshot.commits) {
      chunks.push(buildCommitChunk(project, commit));
    }

    for (const pullRequest of snapshot.pullRequests) {
      chunks.push(buildPullRequestChunk(project, pullRequest));
    }

    const embeddings = await this.llmProvider.createEmbeddings(chunks.map((item) => item.content), {
      operation: "embedding_index",
      repoKey: project.key
    });
    chunks.forEach((chunk, index) => {
      const embedding = embeddings[index];
      if (embedding) {
        chunk.embedding = embedding;
      }
    });

    const projectIndex: ProjectIndex = {
      repoKey: project.key,
      generatedAt: new Date().toISOString(),
      defaultBranch: snapshot.defaultBranch,
      headSha: snapshot.headSha,
      fileCount: snapshot.files.length + (snapshot.readme ? 1 : 0),
      commitCount: snapshot.commits.length,
      pullRequestCount: snapshot.pullRequests.length,
      chunks
    };

    await this.storage.saveProjectIndex(projectIndex);
    return projectIndex;
  }
}
