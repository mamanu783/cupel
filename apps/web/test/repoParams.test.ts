import { describe, expect, it } from "vitest";
import { parseRepoSegments, parseRepoUrl } from "../src/features/repo-source/parseRepoUrl.js";

describe("the owner and repository in a verify link", () => {
  it("accepts what GitHub allows and keeps the spelling", () => {
    expect(parseRepoSegments("Octocat", "Hello-World")).toMatchObject({
      owner: "Octocat",
      repo: "Hello-World",
      fullNameLower: "octocat/hello-world",
    });
  });

  it.each([
    ["..", "repo"],
    ["owner", ".."],
    [".", "repo"],
    ["a/b", "repo"],
    ["owner", "re po"],
    ["owner", "repo)[x](javascript:alert(1)"],
    ["", "repo"],
    ["owner", ""],
    ["owner", "r".repeat(101)],
    ["o".repeat(40), "repo"],
  ])("refuses %j / %j", (owner, repo) => {
    expect(() => parseRepoSegments(owner, repo)).toThrow("Paste a public GitHub repository link.");
  });

  it("applies the same rules to a pasted link", () => {
    expect(() => parseRepoUrl("https://github.com/../repo")).toThrow();
  });
});

describe("the branch in a pasted link", () => {
  it.each([
    "https://github.com/o/r/tree/%2E%2E/x",
    "https://github.com/o/r/tree/%E0%A4%A",
    "https://github.com/o/r/tree/a%00b",
  ])("refuses %s", (link) => {
    expect(() => parseRepoUrl(link)).toThrow("Paste a public GitHub repository link.");
  });

  it("still accepts a branch with a slash", () => {
    expect(parseRepoUrl("https://github.com/o/r/tree/feature/x").ref).toBe("feature/x");
  });
});
