import type {
  Finding,
  ScoreBreakdownItem,
  SeverityCounts,
} from "../scanner/rules/ruleTypes.js";

export const SEVERITY_WEIGHTS = {
  Critical: 12,
  High: 6,
  Low: 1,
} as const;

export interface ScoreResult {
  counts: SeverityCounts;
  score: number;
  breakdown: ScoreBreakdownItem[];
}

export function computeScore(findings: readonly Finding[]): ScoreResult {
  const counts: SeverityCounts = {
    Critical: 0,
    High: 0,
    Low: 0,
    Info: 0,
  };

  const distinct = {
    Critical: new Set<string>(),
    High: new Set<string>(),
    Low: new Set<string>(),
  };

  for (const f of findings) {
    counts[f.severity]++;
    if (f.severity === "Critical" || f.severity === "High" || f.severity === "Low") {
      distinct[f.severity].add(`${f.algorithm}\0${f.path}`);
    }
  }

  const breakdown: ScoreBreakdownItem[] = (["Critical", "High", "Low"] as const).map(
    (severity) => {
      const distinctPairs = distinct[severity].size;
      const weight = SEVERITY_WEIGHTS[severity];
      return {
        severity,
        distinctPairs,
        weight,
        pointsDeducted: distinctPairs * weight,
      };
    },
  );

  const totalDeducted = breakdown.reduce((sum, item) => sum + item.pointsDeducted, 0);
  const score = Math.max(0, 100 - totalDeducted);

  return { counts, score, breakdown };
}
