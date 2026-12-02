import { describe, expect, it } from "vitest";
import type { GitTreeItem } from "../src/features/repo-source/githubApi.js";
import { MAX_FILE_BYTES, selectFiles } from "../src/features/repo-source/selectFiles.js";

describe("selectFiles", () => {
  it("keeps supported JS/TS/Solidity extensions and package.json, skipping trees and vendored dirs", () => {
    const entries: GitTreeItem[] = [
      { path: "src", type: "tree", sha: "0" },
      { path: "src/b.ts", type: "blob", sha: "1", size: 100 },
      { path: "src/a.sol", type: "blob", sha: "2", size: 200 },
      { path: "package.json", type: "blob", sha: "3", size: 50 },
      { path: "apps/web/package.json", type: "blob", sha: "4", size: 50 },
      { path: "scripts/run.mjs", type: "blob", sha: "5", size: 50 },
      { path: "README.md", type: "blob", sha: "6", size: 50 },
      { path: "node_modules/ethers/index.js", type: "blob", sha: "7", size: 50 },
      { path: "dist/bundle.js", type: "blob", sha: "8", size: 50 },
      { path: "build/out.js", type: "blob", sha: "9", size: 50 },
      { path: "lib/forge-std/Test.sol", type: "blob", sha: "10", size: 50 },
      { path: "vendor/pkg/a.js", type: "blob", sha: "11", size: 50 },
      { path: ".git/hooks/pre.js", type: "blob", sha: "12", size: 50 },
    ];

    const res = selectFiles(entries);
    expect(res.capped).toBe(false);
    expect(res.files.map((f) => f.path)).toEqual([
      "apps/web/package.json",
      "package.json",
      "scripts/run.mjs",
      "src/a.sol",
      "src/b.ts",
    ]);
  });

  it("skips files larger than 1 MB", () => {
    const entries: GitTreeItem[] = [
      { path: "src/ok.ts", type: "blob", sha: "1", size: MAX_FILE_BYTES },
      { path: "src/too-big.ts", type: "blob", sha: "2", size: MAX_FILE_BYTES + 1 },
    ];
    const res = selectFiles(entries);
    expect(res.files.map((f) => f.path)).toEqual(["src/ok.ts"]);
  });

  it("sorts deterministically and caps at maxFiles with capped=true", () => {
    const entries: GitTreeItem[] = [
      { path: "src/c.ts", type: "blob", sha: "3", size: 10 },
      { path: "src/a.ts", type: "blob", sha: "1", size: 10 },
      { path: "src/b.ts", type: "blob", sha: "2", size: 10 },
    ];
    const res = selectFiles(entries, 2);
    expect(res.capped).toBe(true);
    expect(res.totalMatching).toBe(3);
    expect(res.files.map((f) => f.path)).toEqual(["src/a.ts", "src/b.ts"]);
  });
});
