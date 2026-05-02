import path from "node:path";

import type { ProjectIndex, ProjectRepository, UsageEvent } from "../../domain/types.js";
import { ensureDir, readJsonFile, writeJsonFile } from "../../utils/fs.js";

export class RuntimeStorage {
  private readonly usageFile: string;

  constructor(
    private readonly projectsFile: string,
    private readonly indexesDir: string,
    private readonly encryptionSecret?: string,
    usageFile?: string
  ) {
    this.usageFile = usageFile ?? path.join(path.dirname(projectsFile), "usage-events.json");
  }

  async initialize(): Promise<void> {
    await ensureDir(path.dirname(this.projectsFile));
    await ensureDir(this.indexesDir);
    await ensureDir(path.dirname(this.usageFile));
  }

  async listProjects(): Promise<ProjectRepository[]> {
    return readJsonFile<ProjectRepository[]>(this.projectsFile, [], this.fileOptions());
  }

  async saveProjects(projects: ProjectRepository[]): Promise<void> {
    await writeJsonFile(this.projectsFile, projects, this.fileOptions());
  }

  async getProjectIndex(repoKey: string): Promise<ProjectIndex | null> {
    const result = await readJsonFile<ProjectIndex | null>(this.indexPath(repoKey), null, this.fileOptions());
    return result;
  }

  async saveProjectIndex(index: ProjectIndex): Promise<void> {
    await writeJsonFile(this.indexPath(index.repoKey), index, this.fileOptions());
  }

  async listUsageEvents(): Promise<UsageEvent[]> {
    return readJsonFile<UsageEvent[]>(this.usageFile, [], this.fileOptions());
  }

  async saveUsageEvents(events: UsageEvent[]): Promise<void> {
    await writeJsonFile(this.usageFile, events, this.fileOptions());
  }

  private indexPath(repoKey: string): string {
    return path.join(this.indexesDir, `${repoKey}.json`);
  }

  private fileOptions(): { encryptionSecret?: string } {
    return this.encryptionSecret ? { encryptionSecret: this.encryptionSecret } : {};
  }
}
