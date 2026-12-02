import { describe, expect, it } from "vitest";
import { parseRepoUrl, RepoUrlError } from "../src/features/repo-source/parseRepoUrl.js";

describe("parseRepoUrl", () => {
  it("accepts standard public GitHub URLs and preserves case while lowercasing ids", () => {
    const parsed = parseRepoUrl("https://github.com/QoreChain/QoreChain-SDK");
    expect(parsed).toEqual({
      owner: "QoreChain",
      repo: "QoreChain-SDK",
      ownerLower: "qorechain",
      repoLower: "qorechain-sdk",
      fullNameLower: "qorechain/qorechain-sdk",
      ref: undefined,
    });
  });

  it("accepts trailing slashes, .git suffix, and /tree/<ref> branches with slashes", () => {
    expect(parseRepoUrl("https://github.com/octocat/Hello-World.git/").repo).toBe("Hello-World");
    const withBranch = parseRepoUrl("https://github.com/octocat/Hello-World/tree/feat/pqc-v1");
    expect(withBranch.ref).toBe("feat/pqc-v1");
  });

  it("refuses non-GitHub, non-HTTPS, missing-repo, and non-/tree/ paths in plain English", () => {
    const badInputs = [
      "",
      "not a url",
      "http://github.com/octocat/Hello-World",
      "https://gitlab.com/octocat/Hello-World",
      "https://github.com/octocat",
      "https://github.com/octocat/Hello-World/blob/main/README.md",
      "https://github.com/octocat/Hello-World/tree/",
    ];
    for (const input of badInputs) {
      expect(() => parseRepoUrl(input)).toThrow(RepoUrlError);
      expect(() => parseRepoUrl(input)).toThrow("Paste a public GitHub repository link.");
    }
  });
});
