import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { ProjectRegistry } from "../src/services/projects/project-registry.js";
import { RuntimeStorage } from "../src/services/storage/storage.js";

describe("ProjectRegistry", () => {
  let tempDir = "";
  let storage: RuntimeStorage;
  let registry: ProjectRegistry;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), "project-registry-"));
    storage = new RuntimeStorage(path.join(tempDir, "projects.json"), path.join(tempDir, "indexes"));
    await storage.initialize();
    registry = new ProjectRegistry(storage);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("resolves explicit repo aliases from a question", async () => {
    await registry.upsert({
      key: "billing-api",
      owner: "acme",
      repo: "billing-api",
      aliases: ["billing", "financeiro"]
    });

    const project = await registry.resolveFromQuestion("repo: billing como esta a autenticacao?");
    assert.equal(project?.key, "billing-api");
  });

  it("returns the only project when the registry has a single entry", async () => {
    await registry.upsert({
      key: "portal",
      owner: "acme",
      repo: "portal-web",
      aliases: []
    });

    const project = await registry.resolveFromQuestion("quais ferramentas esse projeto usa?");
    assert.equal(project?.key, "portal");
  });
});
