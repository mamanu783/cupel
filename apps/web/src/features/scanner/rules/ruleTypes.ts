export type Severity = "Critical" | "High" | "Low" | "Info";

export type RuleKind = "dependency" | "pattern";

export type RuleLanguage = "js" | "solidity" | "json";

export interface RuleSource {
  repo: string;
  commit: string;
  file: string;
  lines: string;
}

export interface Rule {
  id: string;
  languages: RuleLanguage[];
  kind: RuleKind;
  match: string;
  algorithm: string;
  use: string;
  severity: Severity;
  fix: string;
  quantumLevel: number | null;
  source: RuleSource;
}

export interface Finding {
  ruleId: string;
  algorithm: string;
  use: string;
  severity: Severity;
  path: string;
  line: number;
  excerpt: string;
}

export interface RepoRef {
  owner: string;
  repo: string;
  commit: string;
  treeSha: string;
}

export interface SeverityCounts {
  Critical: number;
  High: number;
  Low: number;
  Info: number;
}

export interface ScoreBreakdownItem {
  severity: "Critical" | "High" | "Low";
  distinctPairs: number;
  weight: number;
  pointsDeducted: number;
}

export interface Report {
  repo: string;
  commit: string;
  rulesVersion: string;
  findings: Finding[];
  counts: SeverityCounts;
  score: number;
  breakdown: ScoreBreakdownItem[];
  /** Present only when the list was cut at the report's size limit. */
  findingsCapped?: true;
}
