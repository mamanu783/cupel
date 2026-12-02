import { describe, expect, it } from "vitest";
import { buildReport, canonicalJson, hashReport } from "../src/features/report/reportHash.js";
import type { Finding } from "../src/features/scanner/rules/ruleTypes.js";

const COMMIT = "ca43a4649897a01499311448e33d6c129718ee51";

const SAMPLE_FINDINGS: Finding[] = [
  {
    ruleId: "js-node-sha256",
    algorithm: "SHA-256",
    use: "SHA-256 hashing",
    severity: "Low",
    path: "src/b.ts",
    line: 12,
    excerpt: 'createHash("sha256")',
  },
  {
    ruleId: "dep-ethers",
    algorithm: "ECDSA (secp256k1)",
    use: "Classical wallet library",
    severity: "High",
    path: "package.json",
    line: 4,
    excerpt: '"ethers": "6.17.0"',
  },
];

describe("reportHash", () => {
  it("produces the exact same hash across runs regardless of input finding order", () => {
    const r1 = buildReport("Owner/Repo", COMMIT, SAMPLE_FINDINGS);
    const r2 = buildReport("owner/repo", COMMIT.toUpperCase(), [...SAMPLE_FINDINGS].reverse());
    expect(hashReport(r1)).toBe(hashReport(r2));
    expect(r1.rulesVersion).toBe("rules-v1");
  });

  it("canonicalJson sorts keys recursively without whitespace", () => {
    const a = canonicalJson({ b: 2, a: { z: 1, y: 0 } });
    const b = canonicalJson({ a: { y: 0, z: 1 }, b: 2 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"y":0,"z":1},"b":2}');
  });

  it("changes the hash when a single finding changes", () => {
    const base = buildReport("owner/repo", COMMIT, SAMPLE_FINDINGS);
    const mutatedFindings = SAMPLE_FINDINGS.map((f, i) =>
      i === 0 ? { ...f, line: f.line + 1 } : f,
    );
    const mutated = buildReport("owner/repo", COMMIT, mutatedFindings);
    expect(hashReport(base)).not.toBe(hashReport(mutated));
  });
});
