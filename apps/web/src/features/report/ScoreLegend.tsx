import { ChevronRight } from "lucide-react";
import { SeverityTag } from "../../ui/SeverityTag.js";
import { SEVERITY_ORDER, SEVERITY_REASON } from "./inventory.js";

/** "How the score works": the four severities in NIST's order and the formula, on demand. */
export function ScoreLegend() {
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={16} aria-hidden className="transition-transform group-open:rotate-90" />
        How the score works
      </summary>
      <div className="mt-3 rounded-control border border-ink bg-mist p-4 text-sm">
        <p>
          Start at 100 and take off points for each distinct algorithm in each file: 12 for Critical, 6 for High
          and 1 for Low. Info takes nothing. The score stops at 0.
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {SEVERITY_ORDER.map((s) => (
            <li key={s} className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
              <span className="sm:w-28 sm:shrink-0">
                <SeverityTag severity={s} />
              </span>
              <span>{SEVERITY_REASON[s]}</span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
