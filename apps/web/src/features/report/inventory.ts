import type { Finding, Report, Severity } from "../scanner/rules/ruleTypes.js";

export const SEVERITY_ORDER: readonly Severity[] = ["Critical", "High", "Low", "Info"];

/** Why each severity sits where it does, in the order NIST gives for post-quantum migration. */
export const SEVERITY_REASON: Record<Severity, string> = {
  Critical: "Key establishment and encryption: data recorded today can be decrypted later (harvest now, decrypt later).",
  High: "Signatures such as ECDSA, Ed25519, RSA, BLS and Groth16: forgeable once a large quantum computer exists.",
  Low: "Symmetric and hash algorithms at NIST post-quantum categories 1–2, such as AES-128 and SHA-256.",
  Info: "Categories 3–5 and post-quantum algorithms such as ML-KEM, ML-DSA and SLH-DSA. No points are taken off.",
};

export interface AlgorithmRow {
  algorithm: string;
  use: string;
  ruleIds: string[];
  files: number;
  findings: Finding[];
}

export interface SeverityGroupRows {
  severity: Severity;
  count: number;
  rows: AlgorithmRow[];
}

/** Findings as an inventory: severity groups, worst first, each with one row per algorithm. */
export function groupInventory(findings: readonly Finding[]): SeverityGroupRows[] {
  return SEVERITY_ORDER.map((severity) => {
    const byAlgorithm = new Map<string, Finding[]>();
    for (const f of findings) {
      if (f.severity !== severity) continue;
      const list = byAlgorithm.get(f.algorithm) ?? [];
      list.push(f);
      byAlgorithm.set(f.algorithm, list);
    }
    const rows: AlgorithmRow[] = [...byAlgorithm.entries()].map(([algorithm, list]) => ({
      algorithm,
      use: list[0]?.use ?? "",
      ruleIds: [...new Set(list.map((f) => f.ruleId))],
      files: new Set(list.map((f) => f.path)).size,
      findings: list,
    }));
    rows.sort((a, b) => b.findings.length - a.findings.length || a.algorithm.localeCompare(b.algorithm));
    return { severity, count: rows.reduce((n, r) => n + r.findings.length, 0), rows };
  }).filter((group) => group.count > 0);
}

/**
 * The line on GitHub at the scanned commit. Each path segment is encoded, and the scheme and host
 * are fixed, so a file name from the repository can never turn the link into something else.
 */
export function githubLineUrl(report: Pick<Report, "repo" | "commit">, path: string, line: number): string {
  const [owner = "", repo = ""] = report.repo.split("/");
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/blob/${encodeURIComponent(report.commit)}/${encodedPath}#L${line}`;
}
