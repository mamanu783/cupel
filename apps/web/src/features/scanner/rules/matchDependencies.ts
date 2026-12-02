import type { Finding, Rule } from "./ruleTypes.js";

const DEP_SECTIONS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

const MAX_EXCERPT_LEN = 120;

function findPackageLine(lines: readonly string[], pkgName: string): { line: number; excerpt: string } {
  const needle = `"${pkgName}"`;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith(`${needle}:`) || trimmed.startsWith(`${needle} :`)) {
      return {
        line: i + 1,
        excerpt: trimmed.slice(0, MAX_EXCERPT_LEN),
      };
    }
  }
  return { line: 1, excerpt: needle.slice(0, MAX_EXCERPT_LEN) };
}

export function matchDependencies(
  path: string,
  content: string,
  rules: readonly Rule[],
): Finding[] {
  let parsed: Record<string, unknown>;
  try {
    const raw = JSON.parse(content) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return [];
    }
    parsed = raw as Record<string, unknown>;
  } catch {
    return [];
  }

  const declared = new Set<string>();
  for (const section of DEP_SECTIONS) {
    const map = parsed[section];
    if (map && typeof map === "object" && !Array.isArray(map)) {
      for (const name of Object.keys(map as Record<string, unknown>)) {
        declared.add(name);
      }
    }
  }

  if (declared.size === 0) {
    return [];
  }

  const lines = content.split(/\r?\n/);
  const findings: Finding[] = [];

  for (const rule of rules) {
    if (rule.kind !== "dependency") continue;
    if (!declared.has(rule.match)) continue;

    const loc = findPackageLine(lines, rule.match);
    findings.push({
      ruleId: rule.id,
      algorithm: rule.algorithm,
      use: rule.use,
      severity: rule.severity,
      path,
      line: loc.line,
      excerpt: loc.excerpt,
    });
  }

  return findings;
}
