import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { RULES_V1, scanFileContent } from "../src/features/scanner/scan.worker.js";

const FIXTURES = resolve(import.meta.dirname, "fixtures");

function readFixture(rel: string): string {
  return readFileSync(resolve(FIXTURES, rel), "utf8");
}

describe("rules-v1", () => {
  it("has unique ids and a complete source citation on every rule", () => {
    const ids = new Set<string>();
    expect(RULES_V1.length).toBeGreaterThanOrEqual(40);
    for (const rule of RULES_V1) {
      expect(ids.has(rule.id)).toBe(false);
      ids.add(rule.id);
      expect(rule.source.repo.length).toBeGreaterThan(0);
      expect(rule.source.commit.length).toBeGreaterThan(0);
      expect(rule.source.file.length).toBeGreaterThan(0);
      expect(rule.source.lines.length).toBeGreaterThan(0);
    }
  });

  it("hits every rule in the hits fixture with valid line numbers and <=120-char excerpts", () => {
    const hitFindings = [
      ...scanFileContent("package.json", readFixture("hits/package.json")),
      ...scanFileContent("src/crypto.ts", readFixture("hits/crypto.ts")),
      ...scanFileContent("contracts/Contracts.sol", readFixture("hits/Contracts.sol")),
    ];

    const matchedIds = new Set(hitFindings.map((f) => f.ruleId));
    for (const rule of RULES_V1) {
      expect(matchedIds.has(rule.id), `Rule ${rule.id} did not match hits fixture`).toBe(true);
    }

    for (const f of hitFindings) {
      expect(f.line).toBeGreaterThanOrEqual(1);
      expect(f.excerpt.length).toBeGreaterThan(0);
      expect(f.excerpt.length).toBeLessThanOrEqual(120);
    }
  });

  it("produces zero findings on every near-miss fixture", () => {
    const nearMissFindings = [
      ...scanFileContent("package.json", readFixture("near-miss/package.json")),
      ...scanFileContent("src/crypto.ts", readFixture("near-miss/crypto.ts")),
      ...scanFileContent("contracts/Contracts.sol", readFixture("near-miss/Contracts.sol")),
    ];
    expect(nearMissFindings).toEqual([]);
  });

  it("produces zero findings on the clean fixture tree", () => {
    const cleanFindings = [
      ...scanFileContent("package.json", readFixture("clean/package.json")),
      ...scanFileContent("src/index.ts", readFixture("clean/index.ts")),
      ...scanFileContent("contracts/Greeter.sol", readFixture("clean/Greeter.sol")),
    ];
    expect(cleanFindings).toEqual([]);
  });
});
