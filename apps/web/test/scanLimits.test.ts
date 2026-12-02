import { describe, expect, it } from "vitest";
import { MAX_FINDINGS_PER_FILE } from "../src/features/scanner/rules/matchPatterns.js";
import { scanFileContent } from "../src/features/scanner/scan.worker.js";
import { buildReport, hashReport, MAX_REPORT_FINDINGS } from "../src/features/report/reportHash.js";
import type { Finding } from "../src/features/scanner/rules/ruleTypes.js";

describe("scanning a hostile file", () => {
  it("finishes a single 300,000-character line of repeated staticcall( in well under a second", () => {
    const line = "staticcall(".repeat(Math.ceil(300_000 / 11));
    const started = performance.now();
    scanFileContent("Pairing.sol", line);
    expect(performance.now() - started).toBeLessThan(1_000);
  }, 120_000);

  it("still finds the pairing precompile call it was written for", () => {
    const hits = scanFileContent("Pairing.sol", "(ok, ) = address(8).staticcall(input);\nstaticcall(gas(), 8, in, 0x20, out, 0x20)");
    expect(hits.map((h) => h.ruleId)).toContain("sol-eip197-pairing");
  });

  it("lists at most MAX_FINDINGS_PER_FILE findings for one file", () => {
    const source = "x = ecrecover(h, v, r, s);\n".repeat(5_000);
    const hits = scanFileContent("Many.sol", source);
    expect(hits.length).toBe(MAX_FINDINGS_PER_FILE);
    expect(hits[0].line).toBe(1);
  });
});

describe("report size", () => {
  const finding = (n: number): Finding => ({
    ruleId: "sol-ecrecover",
    algorithm: "ECDSA (secp256k1)",
    use: "signature",
    severity: "High",
    path: `contracts/File${String(n).padStart(5, "0")}.sol`,
    line: 1,
    excerpt: "ecrecover(h, v, r, s)",
  });

  it("keeps the first MAX_REPORT_FINDINGS in path order and says the list was cut", () => {
    const many = Array.from({ length: MAX_REPORT_FINDINGS + 500 }, (_, i) => finding(i));
    const report = buildReport("owner/repo", "a".repeat(40), many.reverse());
    expect(report.findings.length).toBe(MAX_REPORT_FINDINGS);
    expect(report.findings[0].path).toBe("contracts/File00000.sol");
    expect(report.findingsCapped).toBe(true);
  });

  it("gives the same hash whatever order the files finished in", () => {
    const many = Array.from({ length: MAX_REPORT_FINDINGS + 10 }, (_, i) => finding(i));
    const a = hashReport(buildReport("owner/repo", "a".repeat(40), many));
    const b = hashReport(buildReport("owner/repo", "a".repeat(40), [...many].reverse()));
    expect(a).toBe(b);
  });

  it("adds nothing to a report that fits, so earlier hashes stay valid", () => {
    const report = buildReport("owner/repo", "a".repeat(40), [finding(1)]);
    expect("findingsCapped" in report).toBe(false);
  });
});
