import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildFileChunks } from "../src/services/indexing/chunker.js";

describe("buildFileChunks", () => {
  it("splits long files into stable line-based chunks", () => {
    const file = {
      path: "src/app.ts",
      sha: "abc123",
      size: 200,
      content: ["line 1", "line 2", "line 3", "line 4", "line 5", "line 6"].join("\n")
    };

    const chunks = buildFileChunks(
      {
        key: "demo",
        owner: "acme",
        repo: "demo-repo",
        aliases: []
      },
      file,
      20
    );

    assert.equal(chunks.length, 3);
    assert.match(chunks[0]?.sourceRef ?? "", /#L1-L2/);
    assert.match(chunks[1]?.sourceRef ?? "", /#L3-L4/);
    assert.match(chunks[2]?.sourceRef ?? "", /#L5-L6/);
  });
});
