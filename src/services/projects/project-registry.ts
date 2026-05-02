import type { ProjectRepository } from "../../domain/types.js";
import { tokenize } from "../../utils/text.js";
import { RuntimeStorage } from "../storage/storage.js";
import {
  extractExplicitReferences,
  hasExplicitRepositoryHint,
  normalizeProjectReference
} from "./project-reference.js";

export class ProjectRegistry {
  constructor(private readonly storage: RuntimeStorage) {}

  async list(): Promise<ProjectRepository[]> {
    return this.storage.listProjects();
  }

  async upsert(project: ProjectRepository): Promise<ProjectRepository> {
    const projects = await this.storage.listProjects();
    const index = projects.findIndex((item) => item.key === project.key);

    if (index >= 0) {
      projects[index] = normalizeProject(project);
    } else {
      projects.push(normalizeProject(project));
    }

    await this.storage.saveProjects(projects);
    return normalizeProject(project);
  }

  async getByKey(key: string): Promise<ProjectRepository | null> {
    const projects = await this.storage.listProjects();
    return projects.find((item) => item.key === key) ?? null;
  }

  async getByFullName(fullName: string): Promise<ProjectRepository | null> {
    const projects = await this.storage.listProjects();
    return (
      projects.find(
        (item) => `${item.owner}/${item.repo}`.toLowerCase() === fullName.toLowerCase()
      ) ?? null
    );
  }

  async resolveFromQuestion(question: string): Promise<ProjectRepository | null> {
    const projects = await this.storage.listProjects();
    const normalizedQuestion = normalizeProjectReference(question);

    for (const explicitReference of extractExplicitReferences(question)) {
      const exact = findProjectByReference(projects, explicitReference);
      if (exact) {
        return exact;
      }
    }

    const tokens = tokenize(question);

    const scored = projects
      .map((project) => {
        const candidates = projectCandidates(project);
        const score = candidates.reduce(
          (highest, candidate) =>
            Math.max(highest, scoreCandidateReference(candidate, tokens, normalizedQuestion)),
          0
        );

        return { project, score };
      })
      .sort((left, right) => right.score - left.score);

    if ((scored[0]?.score ?? 0) > 0) {
      return scored[0]?.project ?? null;
    }

    if (projects.length === 1 && !hasExplicitRepositoryHint(question)) {
      return projects[0] ?? null;
    }

    return null;
  }
}

function normalizeProject(project: ProjectRepository): ProjectRepository {
  return {
    ...project,
    key: project.key.trim(),
    owner: project.owner.trim(),
    repo: project.repo.trim(),
    aliases: Array.from(
      new Set(
        project.aliases
          .map((item) => item.trim())
          .filter(Boolean)
      )
    )
  };
}

function findProjectByReference(
  projects: ProjectRepository[],
  reference: string
): ProjectRepository | null {
  const normalizedReference = normalizeProjectReference(reference);

  return (
    projects.find((project) =>
      projectCandidates(project).includes(normalizedReference)
    ) ?? null
  );
}

function projectCandidates(project: ProjectRepository): string[] {
  return [
    project.key,
    project.repo,
    `${project.owner}/${project.repo}`,
    ...project.aliases
  ].map((item) => normalizeProjectReference(item));
}

function scoreCandidateReference(
  candidate: string,
  questionTokens: string[],
  normalizedQuestion: string
): number {
  let score = 0;

  if (containsReference(normalizedQuestion, candidate)) {
    score += candidate.includes("/") ? 5 : 7;
  }

  const candidateTokens = tokenize(candidate);
  if (candidateTokens.length && candidateTokens.every((token) => questionTokens.includes(token))) {
    score += candidateTokens.length * 3;
  }

  if (questionTokens.includes(candidate)) {
    score += 3;
  }

  return score;
}

function containsReference(question: string, candidate: string): boolean {
  const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i").test(question);
}
