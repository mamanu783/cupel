import type { Severity } from "../features/scanner/rules/ruleTypes.js";

const STYLE: Record<Severity, { fill: string; shape: string }> = {
  Critical: { fill: "bg-sev-critical", shape: "▲" },
  High: { fill: "bg-sev-high", shape: "◆" },
  Low: { fill: "bg-sev-low", shape: "●" },
  Info: { fill: "bg-sev-info", shape: "○" },
};

/** A severity as a word, a shape and a colour, so it never depends on colour alone. */
export function SeverityTag({ severity, count }: { severity: Severity; count?: number }) {
  const style = STYLE[severity];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-tag border border-ink px-2 py-0.5 text-sm font-medium whitespace-nowrap text-ink ${style.fill}`}
    >
      <span aria-hidden>{style.shape}</span>
      {severity}
      {count !== undefined ? <span className="tabular-nums">{count}</span> : null}
    </span>
  );
}
