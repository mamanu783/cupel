import type { ScoreBreakdownItem } from "../scanner/rules/ruleTypes.js";

export type ScoreBand = "At risk" | "Needs work" | "Good";

/** The same three ranges as the badge's colours, so the page and the badge always agree. */
export function scoreBand(score: number): ScoreBand {
  if (score >= 80) return "Good";
  if (score >= 50) return "Needs work";
  return "At risk";
}

/**
 * The arithmetic behind a score, one term per severity that took points off, for example
 * `100 − 12 × 2 Critical = 76`. Severities that took nothing are left out.
 */
export function scoreReceipt(breakdown: readonly ScoreBreakdownItem[], score: number): string | null {
  const terms = breakdown
    .filter((item) => item.distinctPairs > 0)
    .map((item) => `${item.weight} × ${item.distinctPairs} ${item.severity}`);
  if (terms.length === 0) return null;
  const deducted = breakdown.reduce((sum, item) => sum + item.pointsDeducted, 0);
  const floor = 100 - deducted < 0 ? " (the score stops at 0)" : "";
  return `100 − ${terms.join(" − ")} = ${score}${floor}`;
}
