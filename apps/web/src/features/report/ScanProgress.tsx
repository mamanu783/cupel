import { StatusIcon, type StepState } from "../../ui/StatusIcon.js";
import { readScanStatus } from "./scanProgress.js";

interface ScanProgressProps {
  repoLabel: string;
  status: string | null;
  onCancel: () => void;
}

/** Named stages with real counts, and a bar that fills by files scanned rather than by guesswork. */
export function ScanProgress({ repoLabel, status, onCancel }: ScanProgressProps) {
  const view = readScanStatus(status);
  const order = ["resolving", "listing", "scanning"] as const;
  const current = view ? order.indexOf(view.stage) : 0;
  const state = (i: number): StepState => (i < current ? "pass" : i === current ? "running" : "waiting");
  const total = view?.total ?? null;
  const scanned = view?.scanned ?? 0;
  const pct = total ? Math.round((scanned / Math.max(total, 1)) * 100) : 0;

  const steps = [
    "Found the commit",
    "Listed the files",
    total !== null ? `Scanning ${scanned} of ${total} files` : "Scanning files",
  ];

  return (
    <section aria-labelledby="scan-progress-title" className="card mt-8 p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="scan-progress-title" className="text-xl font-semibold [overflow-wrap:anywhere]">
          Scanning {repoLabel}
        </h2>
        <button type="button" onClick={onCancel} className="btn-secondary btn-small">
          Cancel
        </button>
      </div>
      <ol className="mt-5 flex flex-col gap-3 sm:flex-row sm:gap-6">
        {steps.map((label, i) => (
          <li key={i} className="flex items-center gap-2">
            <StatusIcon state={state(i)} size="sm" />
            <span className={i <= current ? "font-medium" : "text-muted"}>{label}</span>
          </li>
        ))}
      </ol>
      <div
        className="mt-5 h-4 overflow-hidden rounded-full border border-ink bg-line"
        role="progressbar"
        aria-label="Files scanned"
        aria-valuemin={0}
        aria-valuemax={total ?? 100}
        aria-valuenow={total ? scanned : undefined}
        aria-valuetext={total ? `${scanned} of ${total} files` : "Preparing"}
      >
        <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-3 text-sm text-muted" aria-live="polite">
        {(status ?? "Preparing…").replace(/\.\.\.$/, "…")} The scan runs in your browser and stops after 3 minutes.
      </p>
    </section>
  );
}
