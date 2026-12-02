import { keccak256, stringToBytes } from "viem";
import type { Finding, Report } from "../scanner/rules/ruleTypes.js";
import { RULES_VERSION } from "../scanner/scan.worker.js";
import { computeScore } from "./score.js";

/** The most findings a report lists; a repository with more is not a readable report. */
export const MAX_REPORT_FINDINGS = 5_000;

export function sortFindings(findings: readonly Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    if (a.path !== b.path) return a.path < b.path ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    if (a.ruleId !== b.ruleId) return a.ruleId < b.ruleId ? -1 : 1;
    return 0;
  });
}

export function buildReport(
  repo: string,
  commit: string,
  findings: readonly Finding[],
  rulesVersion = RULES_VERSION,
): Report {
  const all = sortFindings(findings);
  // Cut after sorting, so the same files give the same report whatever order they finished in.
  const capped = all.length > MAX_REPORT_FINDINGS;
  const sorted = capped ? all.slice(0, MAX_REPORT_FINDINGS) : all;
  const { counts, score, breakdown } = computeScore(sorted);
  return {
    repo: repo.toLowerCase(),
    commit: commit.toLowerCase(),
    rulesVersion,
    findings: sorted,
    counts,
    score,
    breakdown,
    ...(capped ? { findingsCapped: true as const } : {}),
  };
}

export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isInteger(value)) {
      throw new Error("Canonical JSON accepts integer numbers only.");
    }
    return String(value);
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const pairs: string[] = [];
    for (const key of keys) {
      const val = obj[key];
      if (val === undefined) continue;
      pairs.push(`${JSON.stringify(key)}:${canonicalJson(val)}`);
    }
    return `{${pairs.join(",")}}`;
  }
  throw new Error(`Unsupported value in canonical JSON: ${typeof value}`);
}

export function hashReport(report: Report): `0x${string}` {
  const json = canonicalJson(report);
  return keccak256(stringToBytes(json));
}
