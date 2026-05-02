import type { ProjectRepository } from "../../domain/types.js";
import { GitHubClient } from "../github/github-client.js";
import { ProjectRegistry } from "./project-registry.js";

export class ProjectResolver {
  constructor(
    private readonly registry: ProjectRegistry,
    private readonly githubClient: Pick<GitHubClient, "resolveProjectFromQuestion">
  ) {}

  async resolveFromQuestion(question: string): Promise<ProjectRepository | null> {
    const localProject = await this.registry.resolveFromQuestion(question);
    if (localProject) {
      return localProject;
    }

    const dynamicProject = await this.githubClient.resolveProjectFromQuestion(question);
    if (!dynamicProject) {
      return null;
    }

    return this.registry.upsert(dynamicProject);
  }
}
