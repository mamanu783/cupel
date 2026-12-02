import { describe, expect, it } from "vitest";
import { ownershipChecklist, signingStage } from "../src/features/anchoring/anchorSteps.js";
import { githubLineUrl, groupInventory } from "../src/features/report/inventory.js";
import { readScanStatus } from "../src/features/report/scanProgress.js";
import { scoreBand, scoreReceipt } from "../src/features/report/scoreReceipt.js";
import { computeScore } from "../src/features/report/score.js";
import {
  NO_OWNERSHIP_FILE_MSG,
  NOT_ON_DEFAULT_BRANCH_MSG,
  OWNER_MISMATCH_MSG,
  OWNERSHIP_UNREADABLE_MSG,
} from "../src/features/ownership/cupelFile.js";
import type { Finding } from "../src/features/scanner/rules/ruleTypes.js";
import { groupHex, shortHash } from "../src/ui/Hash.js";

function finding(over: Partial<Finding>): Finding {
  return {
    ruleId: "dep-tweetnacl",
    algorithm: "X25519",
    use: "key agreement",
    severity: "Critical",
    path: "package.json",
    line: 1,
    excerpt: "x",
    ...over,
  };
}

describe("score band and receipt", () => {
  it("uses the badge's three ranges", () => {
    expect([0, 49, 50, 79, 80, 100].map(scoreBand)).toEqual([
      "At risk",
      "At risk",
      "Needs work",
      "Needs work",
      "Good",
      "Good",
    ]);
  });

  it("prints only the severities that took points off", () => {
    const { breakdown, score } = computeScore([
      finding({ path: "a.ts" }),
      finding({ path: "b.ts" }),
      finding({ severity: "Info", algorithm: "ML-KEM" }),
    ]);
    expect(scoreReceipt(breakdown, score)).toBe("100 − 12 × 2 Critical = 76");
  });

  it("says when the score stopped at zero, and gives nothing for a clean report", () => {
    const many = Array.from({ length: 9 }, (_, i) => finding({ path: `f${i}.ts` }));
    const { breakdown, score } = computeScore(many);
    expect(scoreReceipt(breakdown, score)).toBe("100 − 12 × 9 Critical = 0 (the score stops at 0)");
    expect(scoreReceipt(computeScore([]).breakdown, 100)).toBeNull();
  });
});

describe("inventory", () => {
  it("groups by severity, worst first, then by algorithm with file and place counts", () => {
    const groups = groupInventory([
      finding({ severity: "High", algorithm: "ECDSA", path: "a.sol", line: 3 }),
      finding({ path: "package.json", line: 53 }),
      finding({ path: "src/box.ts", line: 9 }),
      finding({ path: "src/box.ts", line: 12 }),
    ]);
    expect(groups.map((g) => g.severity)).toEqual(["Critical", "High"]);
    expect(groups[0]!.count).toBe(3);
    expect(groups[0]!.rows[0]).toMatchObject({ algorithm: "X25519", files: 2 });
    expect(groups[0]!.rows[0]!.findings).toHaveLength(3);
  });

  it("links a line on GitHub at the scanned commit with every path segment encoded", () => {
    const report = { repo: "owner/repo", commit: "a".repeat(40) };
    expect(githubLineUrl(report, "src/my file.ts", 7)).toBe(
      `https://github.com/owner/repo/blob/${"a".repeat(40)}/src/my%20file.ts#L7`,
    );
    const hostile = githubLineUrl(report, `x/"><script>alert(1)</script>`, 1);
    expect(hostile.startsWith("https://github.com/owner/repo/blob/")).toBe(true);
    expect(hostile).not.toMatch(/[<>"]/);
  });
});

describe("scan progress", () => {
  it("reads the scanner's own status lines", () => {
    expect(readScanStatus("Resolving owner/repo...")).toEqual({ stage: "resolving", scanned: null, total: null });
    expect(readScanStatus("Listing repository files...")).toEqual({ stage: "listing", scanned: null, total: null });
    expect(readScanStatus("Scanning 12 / 17 files...")).toEqual({ stage: "scanning", scanned: 12, total: 17 });
    expect(readScanStatus(null)).toBeNull();
  });
});

describe("anchoring steps", () => {
  const states = (r: { ok: boolean; message: string | null } | null, running = false) =>
    ownershipChecklist(r, running).map((i) => i.state);

  it("shows which ownership check stopped the anchor", () => {
    expect(states(null, true)).toEqual(["running", "waiting", "waiting"]);
    expect(states({ ok: true, message: null })).toEqual(["pass", "pass", "pass"]);
    expect(states({ ok: false, message: NO_OWNERSHIP_FILE_MSG })).toEqual(["fail", "skipped", "skipped"]);
    expect(states({ ok: false, message: OWNER_MISMATCH_MSG })).toEqual(["pass", "fail", "skipped"]);
    expect(states({ ok: false, message: NOT_ON_DEFAULT_BRANCH_MSG })).toEqual(["pass", "pass", "fail"]);
    expect(states({ ok: false, message: OWNERSHIP_UNREADABLE_MSG })).toEqual(["skipped", "skipped", "skipped"]);
  });

  it("follows the three QoreX approvals from the anchoring messages", () => {
    expect(signingStage("Step 1/3: Approve the ML-DSA-87 approval text in QoreX...")).toBe(0);
    expect(signingStage("Checking the signed approval against CupelRegistry...")).toBe(1);
    expect(signingStage("Waiting for testnet confirmation...")).toBe(1);
    expect(signingStage("Step 3/3: Approve the hybrid-signed memo transaction in QoreX...")).toBe(2);
    expect(signingStage(null)).toBeNull();
  });
});

describe("hash display", () => {
  it("shortens and groups without changing the value", () => {
    const hash = "0xcf7272c307eb9b69d3e98b44525834d8142176bd62b56f9a10bbb26872f73b40";
    expect(shortHash(hash)).toBe("0xcf72…3b40");
    expect(groupHex(hash).join("")).toBe(hash);
    expect(groupHex(hash)[0]).toBe("0xcf7272c3");
    expect(groupHex(hash).slice(1).every((g) => g.length === 8)).toBe(true);
  });
});
