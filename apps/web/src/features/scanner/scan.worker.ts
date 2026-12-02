import rulesData from "./rules/rules-v1.json";
import { matchDependencies } from "./rules/matchDependencies.js";
import {
  compilePatternRules,
  detectLanguage,
  matchPatterns,
} from "./rules/matchPatterns.js";
import type { Finding, Rule } from "./rules/ruleTypes.js";

export const RULES_V1: readonly Rule[] = rulesData as Rule[];
export const RULES_VERSION = "rules-v1";

const compiledPatterns = compilePatternRules(RULES_V1);

export function scanFileContent(
  path: string,
  content: string,
  rules: readonly Rule[] = RULES_V1,
): Finding[] {
  const language = detectLanguage(path);
  if (language === "json") {
    return matchDependencies(path, content, rules);
  }
  const compiled = rules === RULES_V1 ? compiledPatterns : compilePatternRules(rules);
  return matchPatterns(path, content, compiled);
}

export type WorkerRequest =
  | { type: "scanFile"; path: string; content: string }
  | { type: "finish" };

export type WorkerResponse =
  | { type: "fileDone"; path: string; count: number }
  | { type: "complete"; findings: Finding[] };

// The page imports this module for the rules, so listen only when it runs as a worker.
if (typeof window === "undefined" && typeof self !== "undefined" && typeof (self as unknown as { postMessage?: unknown }).postMessage === "function") {
  const collected: Finding[] = [];

  self.onmessage = (event: MessageEvent<WorkerRequest>) => {
    const msg = event.data;
    if (msg.type === "scanFile") {
      const hits = scanFileContent(msg.path, msg.content, RULES_V1);
      for (const hit of hits) {
        collected.push(hit);
      }
      const response: WorkerResponse = {
        type: "fileDone",
        path: msg.path,
        count: hits.length,
      };
      self.postMessage(response);
      return;
    }

    if (msg.type === "finish") {
      const response: WorkerResponse = {
        type: "complete",
        findings: collected,
      };
      self.postMessage(response);
    }
  };
}
