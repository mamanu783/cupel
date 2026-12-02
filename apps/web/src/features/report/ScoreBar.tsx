import type { Report } from "../scanner/rules/ruleTypes.js";
import { scoreBand, scoreReceipt } from "./scoreReceipt.js";

interface ScoreBarProps {
  score: number;
  breakdown?: Report["breakdown"];
  /** A smaller bar without the receipt, for summaries. */
  compact?: boolean;
  label?: string;
  /** Plays the one-time fill; off for places the bar is redrawn often. */
  animate?: boolean;
}

const BANDS = [
  { from: 0, to: 50, cls: "bg-band-poor", word: "At risk" },
  { from: 50, to: 80, cls: "bg-band-mid", word: "Needs work" },
  { from: 80, to: 100, cls: "bg-band-good", word: "Good" },
] as const;

/**
 * The score on a 0–100 bar banded like the badge (darker is worse), its band word, and the
 * arithmetic that produced it.
 */
export function ScoreBar({ score, breakdown, compact = false, label = "Quantum readiness", animate = true }: ScoreBarProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const band = scoreBand(clamped);
  const receipt = breakdown ? scoreReceipt(breakdown, clamped) : null;
  const ariaLabel = `${label} ${clamped} out of 100, band: ${band.toLowerCase()}.${receipt ? ` ${receipt}.` : ""}`;

  return (
    <figure className="m-0" role="img" aria-label={ariaLabel}>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <span className={`font-bold tabular-nums leading-none ${compact ? "text-4xl" : "text-6xl sm:text-7xl"}`}>
          {clamped}
          <span className={`font-medium text-muted ${compact ? "text-lg" : "text-2xl"}`}> / 100</span>
        </span>
        <span className="highlight mb-1 text-lg font-medium">{band}</span>
      </div>

      <div className={`relative mt-4 overflow-hidden rounded-full border border-ink ${compact ? "h-5" : "h-8"}`}>
        <div className="absolute inset-0 flex">
          {BANDS.map((b) => (
            <div key={b.word} className={b.cls} style={{ width: `${b.to - b.from}%` }} />
          ))}
        </div>
        <div
          className={`absolute inset-y-0 left-0 border-r border-ink bg-ink ${animate ? "grow-x" : ""}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {!compact ? (
        <div aria-hidden className="relative mt-1.5 h-5 text-xs text-muted tabular-nums">
          <span className="absolute left-0">0</span>
          <span className="absolute left-[25%] -translate-x-1/2 max-sm:hidden">At risk</span>
          <span className="absolute left-[50%] -translate-x-1/2">50</span>
          <span className="absolute left-[65%] -translate-x-1/2 max-sm:hidden">Needs work</span>
          <span className="absolute left-[80%] -translate-x-1/2">80</span>
          <span className="absolute left-[90%] -translate-x-1/2 max-sm:hidden">Good</span>
          <span className="absolute right-0">100</span>
        </div>
      ) : null}

      {breakdown && !compact ? (
        <figcaption className="mt-3 font-mono text-sm leading-relaxed">
          {receipt ?? "No deductions: no quantum-vulnerable public-key cryptography was found in the scanned files."}
        </figcaption>
      ) : null}
    </figure>
  );
}
