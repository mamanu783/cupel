import { describe, expect, it } from "vitest";
import { computeScore } from "../src/features/report/score.js";
import type { Finding } from "../src/features/scanner/rules/ruleTypes.js";

function makeFinding(overrides: Partial<Finding>): Finding {
  return {
    ruleId: "r1",
    algorithm: "ECDSA (secp256k1)",
    use: "test",
    severity: "High",
    path: "src/a.ts",
    line: 1,
    excerpt: "x",
    ...overrides,
  };
}

describe("computeScore", () => {
  it("returns 100 for empty or Info-only findings", () => {
    expect(computeScore([]).score).toBe(100);
    const infoOnly = computeScore([
      makeFinding({ severity: "Info", algorithm: "ML-DSA-87" }),
    ]);
    expect(infoOnly.score).toBe(100);
    expect(infoOnly.counts.Info).toBe(1);
  });

  it("deducts 12 per Critical, 6 per High, 1 per Low distinct (algorithm, file) pair", () => {
    const findings: Finding[] = [
      makeFinding({ severity: "Critical", algorithm: "X25519", path: "a.ts", line: 1 }),
      makeFinding({ severity: "Critical", algorithm: "X25519", path: "a.ts", line: 9 }),
      makeFinding({ severity: "High", algorithm: "ECDSA", path: "a.ts", line: 2 }),
      makeFinding({ severity: "High", algorithm: "ECDSA", path: "b.ts", line: 2 }),
      makeFinding({ severity: "Low", algorithm: "SHA-256", path: "a.ts", line: 3 }),
      makeFinding({ severity: "Info", algorithm: "AES-256", path: "a.ts", line: 4 }),
    ];

    const res = computeScore(findings);
    expect(res.counts).toEqual({ Critical: 2, High: 2, Low: 1, Info: 1 });
    expect(res.breakdown).toEqual([
      { severity: "Critical", distinctPairs: 1, weight: 12, pointsDeducted: 12 },
      { severity: "High", distinctPairs: 2, weight: 6, pointsDeducted: 12 },
      { severity: "Low", distinctPairs: 1, weight: 1, pointsDeducted: 1 },
    ]);
    expect(res.score).toBe(75);
  });

  it("floors the score at 0", () => {
    const manyCritical = Array.from({ length: 10 }, (_, i) =>
      makeFinding({ severity: "Critical", algorithm: "RSA", path: `file-${i}.ts` }),
    );
    expect(computeScore(manyCritical).score).toBe(0);
  });
});
