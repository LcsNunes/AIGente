import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ProjectIndex } from "../src/domain/types.js";
import { Retriever } from "../src/services/qa/retriever.js";

describe("Retriever", () => {
  it("prioritizes matching chunks using lexical score when embeddings are absent", () => {
    const index: ProjectIndex = {
      repoKey: "demo",
      generatedAt: new Date().toISOString(),
      defaultBranch: "main",
      headSha: "headsha",
      fileCount: 2,
      commitCount: 0,
      pullRequestCount: 0,
      chunks: [
        {
          id: "demo:file:auth",
          repoKey: "demo",
          kind: "file",
          title: "auth service",
          sourceRef: "src/auth.ts",
          content: "The authentication flow uses JWT access tokens and refresh tokens.",
          updatedAt: new Date().toISOString()
        },
        {
          id: "demo:file:ui",
          repoKey: "demo",
          kind: "file",
          title: "ui",
          sourceRef: "src/ui.tsx",
          content: "The dashboard renders charts and cards.",
          updatedAt: new Date().toISOString()
        }
      ]
    };

    const matches = new Retriever().search(index, "como funciona a autenticacao com jwt?", 5);
    assert.equal(matches[0]?.chunk.id, "demo:file:auth");
  });
});
