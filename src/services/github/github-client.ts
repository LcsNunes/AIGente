import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";

import type {
  AppConfig,
  GitHubCommitSummary,
  GitHubPullRequestSummary,
  GitHubRepoFile,
  ProjectRepository,
  RepositorySnapshot
} from "../../domain/types.js";
import { normalizeWhitespace, safeExcerpt, tokenize } from "../../utils/text.js";
import { sanitizeSensitiveRepositoryText } from "../security/secret-safety.js";
import {
  extractExplicitReferences,
  extractRepositoryFullNames,
  normalizeProjectReference
} from "../projects/project-reference.js";

type RepoApiDescriptor = {
  name: string;
  full_name: string;
  private?: boolean | null;
  default_branch?: string | null;
  description?: string | null;
  owner?: { login?: string | null } | null;
};

export function isDynamicRepositoryAllowed(
  repo: RepoApiDescriptor,
  access: Pick<AppConfig["github"], "allowedOwners" | "allowedRepos">
): boolean {
  if (repo.private !== true) {
    return true;
  }

  const owner = repo.owner?.login ?? repo.full_name.split("/", 2)[0] ?? "";
  return isRepoDescriptorAllowedWithLists(owner, repo.name, access.allowedOwners, access.allowedRepos);
}

const TEXT_FILE_EXTENSIONS = new Set([
  ".c",
  ".cc",
  ".cpp",
  ".cs",
  ".css",
  ".example",
  ".go",
  ".graphql",
  ".h",
  ".hpp",
  ".html",
  ".java",
  ".js",
  ".json",
  ".jsx",
  ".kt",
  ".md",
  ".mjs",
  ".php",
  ".py",
  ".rb",
  ".rs",
  ".sh",
  ".sql",
  ".swift",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".xml",
  ".yaml",
  ".yml"
]);

const FILE_NAME_ALLOWLIST = new Set([
  "dockerfile",
  "makefile",
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "readme",
  "readme.md",
  "requirements.txt",
  "pyproject.toml",
  "composer.json",
  "go.mod",
  "go.sum",
  "cargo.toml"
]);

const SENSITIVE_FILE_NAME_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /^id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
  /^\.netrc$/i,
  /^credentials(?:\..+)?$/i,
  /^secrets?(?:\..+)?$/i
];

const SENSITIVE_EXTENSION_PATTERNS = new Set([
  ".pem",
  ".key",
  ".p12",
  ".pfx",
  ".crt",
  ".cer",
  ".der",
  ".jks",
  ".keystore"
]);

export class GitHubClient {
  private readonly octokit: Octokit;
  private readonly allowedOwners: Set<string>;
  private readonly allowedRepos: Set<string>;
  private authenticatedOwnerLoginPromise: Promise<string | null> | undefined;
  private ownedProjectsPromise: Promise<ProjectRepository[]> | undefined;

  constructor(private readonly config: AppConfig["github"]) {
    this.allowedOwners = new Set(config.allowedOwners.map((item) => item.toLowerCase()));
    this.allowedRepos = new Set(config.allowedRepos.map((item) => item.toLowerCase()));

    if (config.appId && config.appPrivateKey && config.installationId) {
      this.octokit = new Octokit({
        authStrategy: createAppAuth,
        auth: {
          appId: config.appId,
          privateKey: config.appPrivateKey,
          installationId: config.installationId
        }
      });
      return;
    }

    this.octokit = new Octokit({
      auth: config.token
    });
  }

  async fetchRepositorySnapshot(
    project: ProjectRepository,
    options: AppConfig["indexing"]
  ): Promise<RepositorySnapshot> {
    const { owner, repo } = project;
    const repoResponse = await this.octokit.repos.get({ owner, repo });
    const defaultBranch = project.defaultBranch ?? repoResponse.data.default_branch;
    const refResponse = await this.octokit.git.getRef({
      owner,
      repo,
      ref: `heads/${defaultBranch}`
    });

    const headSha = refResponse.data.object.sha;
    const [readme, files, commits, pullRequests] = await Promise.all([
      this.fetchReadme(project),
      this.fetchFiles(project, defaultBranch, headSha, options),
      this.fetchCommits(project, defaultBranch, options.commitsLimit),
      this.fetchPullRequests(project, options.pullRequestsLimit)
    ]);

    return {
      project,
      defaultBranch,
      headSha,
      readme: readme ?? undefined,
      files,
      commits,
      pullRequests
    };
  }

  async resolveProjectFromQuestion(question: string): Promise<ProjectRepository | null> {
    const explicitFullNames = extractRepositoryFullNames(question);

    for (const fullName of explicitFullNames) {
      const project = await this.fetchProjectByFullName(fullName);
      if (project) {
        return project;
      }
    }

    const explicitBareReferences = extractExplicitBareReferences(question);
    const ownedProjects = await this.getOwnedProjects();

    for (const reference of explicitBareReferences) {
      const ownedMatch = findOwnedProjectByReference(ownedProjects, reference);
      if (ownedMatch) {
        return ownedMatch;
      }
    }

    const tokenCandidates = tokenize(question)
      .filter((token) => !STOPWORDS.has(token))
      .sort((left, right) => right.length - left.length);

    for (const reference of tokenCandidates) {
      const ownedMatch = findOwnedProjectByReference(ownedProjects, reference);
      if (ownedMatch) {
        return ownedMatch;
      }
    }

    for (const reference of explicitBareReferences) {
      const publicMatch = await this.searchUniquePublicProjectByName(reference);
      if (publicMatch) {
        return publicMatch;
      }
    }

    return null;
  }

  private async fetchReadme(project: ProjectRepository): Promise<GitHubRepoFile | null> {
    try {
      const response = await this.octokit.repos.getReadme({
        owner: project.owner,
        repo: project.repo
      });

      if (!("content" in response.data) || !response.data.content) {
        return null;
      }

      return {
        path: response.data.path,
        sha: response.data.sha,
        size: response.data.size,
        content: sanitizeSensitiveRepositoryText(decodeBase64Content(response.data.content))
      };
    } catch (error) {
      if ((error as { status?: number }).status === 404) {
        return null;
      }

      throw error;
    }
  }

  private async fetchFiles(
    project: ProjectRepository,
    branch: string,
    headSha: string,
    options: AppConfig["indexing"]
  ): Promise<GitHubRepoFile[]> {
    const treeResponse = await this.octokit.git.getTree({
      owner: project.owner,
      repo: project.repo,
      tree_sha: headSha,
      recursive: "true"
    });

    const candidates = treeResponse.data.tree
      .filter((item) => item.type === "blob" && item.path && typeof item.size === "number")
      .filter((item) => item.size! <= options.maxFileBytes)
      .filter((item) => shouldIndexPath(item.path!))
      .sort((left, right) => scorePath(right.path!) - scorePath(left.path!))
      .slice(0, options.maxFiles);

    const files = await Promise.all(
      candidates.map(async (item) => {
        try {
          const response = await this.octokit.repos.getContent({
            owner: project.owner,
            repo: project.repo,
            path: item.path!,
            ref: branch
          });

          if (Array.isArray(response.data) || !("content" in response.data)) {
            return null;
          }

          return {
            path: item.path!,
            sha: response.data.sha,
            size: item.size ?? 0,
            content: sanitizeSensitiveRepositoryText(decodeBase64Content(response.data.content))
          } satisfies GitHubRepoFile;
        } catch {
          return null;
        }
      })
    );

    return files.filter((item): item is GitHubRepoFile => item !== null);
  }

  private async fetchCommits(
    project: ProjectRepository,
    branch: string,
    limit: number
  ): Promise<GitHubCommitSummary[]> {
    const response = await this.octokit.repos.listCommits({
      owner: project.owner,
      repo: project.repo,
      sha: branch,
      per_page: limit
    });

    return response.data.map((commit) => ({
      sha: commit.sha,
      message: safeExcerpt(sanitizeSensitiveRepositoryText(normalizeWhitespace(commit.commit.message)), 1_000),
      authorName: commit.commit.author?.name ?? "unknown",
      committedAt: commit.commit.author?.date ?? new Date().toISOString(),
      url: commit.html_url
    }));
  }

  private async fetchPullRequests(
    project: ProjectRepository,
    limit: number
  ): Promise<GitHubPullRequestSummary[]> {
    const response = await this.octokit.pulls.list({
      owner: project.owner,
      repo: project.repo,
      state: "all",
      sort: "updated",
      direction: "desc",
      per_page: limit
    });

    return response.data.map((pullRequest) => ({
      number: pullRequest.number,
      title: safeExcerpt(sanitizeSensitiveRepositoryText(normalizeWhitespace(pullRequest.title)), 300),
      body: safeExcerpt(sanitizeSensitiveRepositoryText(normalizeWhitespace(pullRequest.body ?? "")), 2_000),
      state: pullRequest.state,
      mergedAt: pullRequest.merged_at ?? undefined,
      updatedAt: pullRequest.updated_at,
      url: pullRequest.html_url
    }));
  }

  private async fetchProjectByFullName(fullName: string): Promise<ProjectRepository | null> {
    const [owner, repo] = fullName.split("/", 2);
    if (!owner || !repo) {
      return null;
    }

    try {
      const response = await this.octokit.repos.get({ owner, repo });
      if (!this.isRepoApiDescriptorAllowed(response.data)) {
        return null;
      }

      return toProjectRepository(response.data);
    } catch (error) {
      if ((error as { status?: number }).status === 404) {
        return null;
      }

      throw error;
    }
  }

  private async getOwnedProjects(): Promise<ProjectRepository[]> {
    if (!this.ownedProjectsPromise) {
      this.ownedProjectsPromise = this.loadOwnedProjects().catch((error) => {
        this.ownedProjectsPromise = undefined;
        throw error;
      });
    }

    return this.ownedProjectsPromise;
  }

  private async loadOwnedProjects(): Promise<ProjectRepository[]> {
    const ownerLogin = await this.getAuthenticatedOwnerLogin();
    if (!ownerLogin) {
      return [];
    }

    const projects: ProjectRepository[] = [];

    for (let page = 1; page <= 5; page += 1) {
      const response = await this.octokit.repos.listForAuthenticatedUser({
        affiliation: "owner",
        sort: "updated",
        per_page: 100,
        page
      });

      for (const repo of response.data) {
        if (this.isRepoApiDescriptorAllowed(repo)) {
          projects.push(toProjectRepository(repo));
        }
      }

      if (response.data.length < 100) {
        break;
      }
    }

    return projects;
  }

  private async getAuthenticatedOwnerLogin(): Promise<string | null> {
    if (!this.authenticatedOwnerLoginPromise) {
      this.authenticatedOwnerLoginPromise = this.octokit.users
        .getAuthenticated()
        .then((response) => response.data.login)
        .catch((error) => {
          if ((error as { status?: number }).status === 401 || (error as { status?: number }).status === 403) {
            return null;
          }

          throw error;
        });
    }

    return this.authenticatedOwnerLoginPromise;
  }

  private async searchUniquePublicProjectByName(reference: string): Promise<ProjectRepository | null> {
    const query = `${reference} in:name is:public fork:true archived:false`;

    try {
      const response = await this.octokit.search.repos({
        q: query,
        per_page: 10
      });

      const exactMatches = response.data.items.filter(
        (item) =>
          item.private !== true &&
          this.isRepoApiDescriptorAllowed(item) &&
          normalizeProjectReference(item.name) === normalizeProjectReference(reference)
      );

      if (exactMatches.length !== 1) {
        return null;
      }

      const [firstExactMatch] = exactMatches;
      return firstExactMatch ? toProjectRepository(firstExactMatch) : null;
    } catch (error) {
      if ((error as { status?: number }).status === 422) {
        return null;
      }

      throw error;
    }
  }

  private isProjectAllowed(project: ProjectRepository): boolean {
    return this.isRepoDescriptorAllowed(project.owner, project.repo);
  }

  private isRepoApiDescriptorAllowed(repo: RepoApiDescriptor): boolean {
    return isDynamicRepositoryAllowed(repo, {
      allowedOwners: Array.from(this.allowedOwners),
      allowedRepos: Array.from(this.allowedRepos)
    });
  }

  private isRepoDescriptorAllowed(owner: string, repo: string): boolean {
    return isRepoDescriptorAllowedWithLists(owner, repo, this.allowedOwners, this.allowedRepos);
  }
}

function isRepoDescriptorAllowedWithLists(
  owner: string,
  repo: string,
  allowedOwners: Iterable<string>,
  allowedRepos: Iterable<string>
): boolean {
  const ownerSet = allowedOwners instanceof Set ? allowedOwners : new Set(allowedOwners);
  const repoSet = allowedRepos instanceof Set ? allowedRepos : new Set(allowedRepos);
  const normalizedOwner = normalizeProjectReference(owner);
  const normalizedFullName = `${normalizedOwner}/${normalizeProjectReference(repo)}`;

  return repoSet.has(normalizedFullName) || ownerSet.has(normalizedOwner);
}

function decodeBase64Content(content: string): string {
  return Buffer.from(content.replace(/\n/g, ""), "base64").toString("utf8");
}

function shouldIndexPath(filePath: string): boolean {
  const normalized = filePath.toLowerCase();

  if (
    normalized.includes("node_modules/") ||
    normalized.includes("dist/") ||
    normalized.includes("build/") ||
    normalized.includes(".next/") ||
    normalized.includes(".git/") ||
    normalized.includes("coverage/") ||
    normalized.includes("vendor/")
  ) {
    return false;
  }

  const segments = normalized.split("/");
  const fileName = segments.at(-1) ?? normalized;
  if (
    SENSITIVE_FILE_NAME_PATTERNS.some((pattern) => pattern.test(fileName)) ||
    (fileName.includes(".") && SENSITIVE_EXTENSION_PATTERNS.has(fileName.slice(fileName.lastIndexOf("."))))
  ) {
    return false;
  }

  if (FILE_NAME_ALLOWLIST.has(fileName)) {
    return true;
  }

  const extension = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".")) : "";
  return TEXT_FILE_EXTENSIONS.has(extension);
}

function scorePath(filePath: string): number {
  const normalized = filePath.toLowerCase();
  let score = 0;

  if (normalized.startsWith("readme")) {
    score += 100;
  }
  if (!normalized.includes("/")) {
    score += 70;
  }
  if (normalized.startsWith("docs/")) {
    score += 50;
  }
  if (normalized.startsWith("src/")) {
    score += 35;
  }
  if (normalized.includes("package.json") || normalized.includes("dockerfile")) {
    score += 60;
  }
  if (normalized.endsWith(".md")) {
    score += 30;
  }

  return score - normalized.length * 0.01;
}

const STOPWORDS = new Set([
  "como",
  "com",
  "das",
  "dos",
  "essa",
  "esse",
  "esta",
  "este",
  "fala",
  "foram",
  "linguagens",
  "mais",
  "nome",
  "onde",
  "para",
  "pelo",
  "pelos",
  "pela",
  "pelas",
  "preciso",
  "projeto",
  "qual",
  "quais",
  "recentemente",
  "repositorio",
  "repositório",
  "sobre",
  "tecnologias",
  "tem",
  "utilizadas",
  "utilizado",
  "usa",
  "usado"
]);

function extractExplicitBareReferences(question: string): string[] {
  return extractExplicitReferences(question).filter((reference) => !reference.includes("/"));
}

function findOwnedProjectByReference(
  projects: ProjectRepository[],
  reference: string
): ProjectRepository | null {
  const normalizedReference = normalizeProjectReference(reference);

  return (
    projects.find((project) => {
      const aliases = [
        project.key,
        project.repo,
        `${project.owner}/${project.repo}`,
        ...project.aliases
      ].map((item) => normalizeProjectReference(item));

      return aliases.includes(normalizedReference);
    }) ?? null
  );
}

function toProjectRepository(repo: {
  name: string;
  full_name: string;
  default_branch?: string | null;
  description?: string | null;
  owner?: { login?: string | null } | null;
}): ProjectRepository {
  const [ownerFromFullName, repoFromFullName] = repo.full_name.split("/", 2);
  const owner = repo.owner?.login ?? ownerFromFullName ?? "unknown";
  const repositoryName = repo.name || repoFromFullName || "repo";
  const normalizedOwner = normalizeProjectReference(owner);
  const normalizedRepo = normalizeProjectReference(repositoryName);

  return {
    key: `${normalizedOwner}--${normalizedRepo}`.replace(/[^a-z0-9-]/g, "-"),
    owner,
    repo: repositoryName,
    aliases: Array.from(
      new Set([
        repositoryName,
        normalizedRepo,
        `${owner}/${repositoryName}`,
        `${normalizedOwner}/${normalizedRepo}`
      ])
    ),
    defaultBranch: repo.default_branch ?? undefined,
    description: repo.description ?? undefined
  };
}
