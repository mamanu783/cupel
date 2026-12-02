import { describe, expect, it } from "vitest";
import { MAX_TOTAL_BYTES, selectFiles } from "../src/features/repo-source/selectFiles.js";
import type { GitTreeItem } from "../src/features/repo-source/githubApi.js";

const blob = (path: string, size = 100, mode = "100644"): GitTreeItem => ({
  path,
  type: "blob",
  sha: "0".repeat(40),
  size,
  mode,
});

describe("selecting files from an untrusted tree", () => {
  it("skips symbolic links, whose raw content is only the link's target", () => {
    const { files } = selectFiles([blob("link.js", 12, "120000"), blob("real.js", 100, "100755"), blob("also.js")]);
    expect(files.map((f) => f.path)).toEqual(["also.js", "real.js"]);
  });

  it("skips paths that could point outside the commit or are not plain names", () => {
    const bad = [
      "../secret.js",
      "a/../../b.js",
      "a/./b.js",
      "./a.js",
      "a//b.js",
      "/abs.js",
      "back\\slash.js",
      "tab\there.js",
      "new\nline.js",
      "nul\u0000.js",
      `${"a/".repeat(600)}deep.js`,
    ];
    const { files } = selectFiles([...bad.map((p) => blob(p)), blob("src/ok.ts")]);
    expect(files.map((f) => f.path)).toEqual(["src/ok.ts"]);
  });

  it("stops at the total size budget, in path order, and says the selection is partial", () => {
    const each = 1_000_000;
    const count = Math.floor(MAX_TOTAL_BYTES / each) + 20;
    const entries = Array.from({ length: count }, (_, i) => blob(`src/f${String(i).padStart(4, "0")}.js`, each));
    const result = selectFiles(entries);
    expect(result.capped).toBe(true);
    expect(result.files.reduce((sum, f) => sum + f.size, 0)).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
    expect(result.files[0].path).toBe("src/f0000.js");
    expect(result.files.length).toBe(Math.floor(MAX_TOTAL_BYTES / each));
  });

  it("does not trust a missing size", () => {
    const { files } = selectFiles([{ path: "a.js", type: "blob", sha: "0".repeat(40) } as GitTreeItem]);
    expect(files.length).toBe(1);
  });
});
