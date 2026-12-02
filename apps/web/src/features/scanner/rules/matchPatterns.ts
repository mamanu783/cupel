import type { Finding, Rule, RuleLanguage } from "./ruleTypes.js";

const MAX_EXCERPT_LEN = 120;

/** A file listing more than this many matches is a wall of repeats; the rest add nothing the first ones do not say. */
export const MAX_FINDINGS_PER_FILE = 200;

export function detectLanguage(path: string): RuleLanguage | null {
  const lower = path.toLowerCase();
  if (lower === "package.json" || lower.endsWith("/package.json")) {
    return "json";
  }
  if (lower.endsWith(".sol")) {
    return "solidity";
  }
  if (
    lower.endsWith(".js") ||
    lower.endsWith(".mjs") ||
    lower.endsWith(".cjs") ||
    lower.endsWith(".jsx") ||
    lower.endsWith(".ts") ||
    lower.endsWith(".tsx")
  ) {
    return "js";
  }
  return null;
}

export interface CompiledPatternRule {
  rule: Rule;
  regex: RegExp;
}

export function compilePatternRules(rules: readonly Rule[]): CompiledPatternRule[] {
  const compiled: CompiledPatternRule[] = [];
  for (const rule of rules) {
    if (rule.kind !== "pattern") continue;
    compiled.push({
      rule,
      regex: new RegExp(rule.match),
    });
  }
  return compiled;
}

export function matchPatterns(
  path: string,
  content: string,
  compiledRules: readonly CompiledPatternRule[],
): Finding[] {
  const language = detectLanguage(path);
  if (!language || language === "json") {
    return [];
  }

  const applicable = compiledRules.filter((c) => c.rule.languages.includes(language));
  if (applicable.length === 0) {
    return [];
  }

  const lines = content.split(/\r?\n/);
  const findings: Finding[] = [];

  for (let i = 0; i < lines.length && findings.length < MAX_FINDINGS_PER_FILE; i++) {
    const lineText = lines[i];
    const trimmed = lineText.trim();
    if (!trimmed) continue;

    for (const { rule, regex } of applicable) {
      if (findings.length >= MAX_FINDINGS_PER_FILE) break;
      if (regex.test(lineText)) {
        findings.push({
          ruleId: rule.id,
          algorithm: rule.algorithm,
          use: rule.use,
          severity: rule.severity,
          path,
          line: i + 1,
          excerpt: trimmed.slice(0, MAX_EXCERPT_LEN),
        });
      }
    }
  }

  return findings;
}
