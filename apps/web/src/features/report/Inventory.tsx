import { ChevronRight, ExternalLink } from "lucide-react";
import { useState } from "react";
import { SeverityTag } from "../../ui/SeverityTag.js";
import { Notice } from "../../ui/Notice.js";
import { RULES_V1 } from "../scanner/scan.worker.js";
import type { Report } from "../scanner/rules/ruleTypes.js";
import { githubLineUrl, groupInventory, SEVERITY_REASON, type AlgorithmRow } from "./inventory.js";

const FIX_BY_RULE_ID = new Map(RULES_V1.map((rule) => [rule.id, rule.fix]));
const FIRST_SHOWN = 20;

/** The report's findings as an inventory: severity, then algorithm, then each place it was found. */
export function Inventory({ report }: { report: Report }) {
  if (report.findings.length === 0) {
    return <Notice tone="success">No cryptographic findings matched {report.rulesVersion}.</Notice>;
  }
  const groups = groupInventory(report.findings);
  return (
    <div className="flex flex-col gap-6">
      {report.findingsCapped ? (
        <Notice tone="warning">
          This repository has more findings than one report can list, so the list stops at {report.findings.length}.
        </Notice>
      ) : null}
      {groups.map((group) => (
        <section key={group.severity} aria-label={`${group.severity} findings`} className="card overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-ink bg-mist px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <h3 className="flex items-center gap-3 text-lg font-semibold">
              <SeverityTag severity={group.severity} />
              <span className="tabular-nums">
                {group.count} {group.count === 1 ? "finding" : "findings"}
              </span>
            </h3>
            <p className="text-sm text-muted sm:max-w-[60%] sm:text-right">{SEVERITY_REASON[group.severity]}</p>
          </div>
          <ul className="divide-y divide-line">
            {group.rows.map((row) => (
              <li key={row.algorithm}>
                <AlgorithmDetails report={report} row={row} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AlgorithmDetails({ report, row }: { report: Report; row: AlgorithmRow }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? row.findings : row.findings.slice(0, FIRST_SHOWN);
  const fixes = [...new Set(row.ruleIds.map((id) => FIX_BY_RULE_ID.get(id)).filter(Boolean))];
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-start gap-3 px-5 py-4 hover:bg-mist sm:px-7 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={20} aria-hidden className="mt-0.5 shrink-0 transition-transform group-open:rotate-90" />
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <span className="min-w-0">
            <span className="block font-semibold [overflow-wrap:anywhere]">{row.algorithm}</span>
            <span className="block text-sm text-muted [overflow-wrap:anywhere]">{row.use}</span>
          </span>
          <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
            {row.files} {row.files === 1 ? "file" : "files"} · {row.findings.length}{" "}
            {row.findings.length === 1 ? "place" : "places"}
          </span>
        </span>
      </summary>
      <div className="flex flex-col gap-3 px-5 pb-5 sm:px-7 sm:pl-14">
        <ul className="flex flex-col gap-2">
          {shown.map((f) => (
            <li key={`${f.path}:${f.line}:${f.ruleId}`} className="min-w-0 rounded-control border border-line bg-mist p-3">
              <a
                href={githubLineUrl(report, f.path, f.line)}
                target="_blank"
                rel="noreferrer"
                className="link inline-flex max-w-full items-center gap-1 font-mono text-[13px] [overflow-wrap:anywhere]"
              >
                <span className="min-w-0">
                  {f.path}:{f.line}
                </span>
                <ExternalLink size={13} aria-hidden className="shrink-0" />
                <span className="sr-only">(opens GitHub)</span>
              </a>
              <pre className="mt-2 overflow-x-auto rounded-[8px] bg-paper p-2 text-[13px] leading-5">
                <code>{f.excerpt}</code>
              </pre>
            </li>
          ))}
        </ul>
        {row.findings.length > FIRST_SHOWN && !showAll ? (
          <button type="button" className="btn-secondary btn-small self-start" onClick={() => setShowAll(true)}>
            Show all {row.findings.length}
          </button>
        ) : null}
        {fixes.map((fix) => (
          <p key={fix} className="text-sm">
            <strong className="font-semibold">Suggested fix:</strong> {fix}
          </p>
        ))}
        <p className="font-mono text-xs text-muted">
          {row.ruleIds.length === 1 ? "rule" : "rules"} {row.ruleIds.join(", ")}
        </p>
      </div>
    </details>
  );
}
