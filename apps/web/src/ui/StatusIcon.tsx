import { Check, Circle, Info, LoaderCircle, Minus, TriangleAlert, X } from "lucide-react";

export type StepState = "waiting" | "running" | "pass" | "fail" | "info" | "warn" | "skipped";

/** The word a screen reader hears for each state; the icon's shape and colour repeat it for the eye. */
export const STATE_WORD: Record<StepState, string> = {
  waiting: "Waiting",
  running: "Checking",
  pass: "Passed",
  fail: "Failed",
  info: "Note",
  warn: "Warning",
  skipped: "Not checked",
};

const FRAME: Record<StepState, string> = {
  waiting: "rounded-full border border-dashed border-ink bg-paper",
  running: "rounded-full border border-ink bg-pending",
  pass: "rounded-full border border-ink bg-ok",
  fail: "rounded-[6px] border border-ink bg-danger",
  info: "rounded-full border border-ink bg-paper",
  warn: "rounded-[6px] border border-ink bg-warn",
  skipped: "rounded-full border border-ink bg-mist",
};

function Glyph({ state, size }: { state: StepState; size: number }) {
  const props = { size, strokeWidth: 2.5, "aria-hidden": true } as const;
  switch (state) {
    case "pass":
      return <Check {...props} />;
    case "fail":
      return <X {...props} />;
    case "warn":
      return <TriangleAlert {...props} />;
    case "info":
      return <Info {...props} />;
    case "running":
      return <LoaderCircle {...props} className="motion-safe:animate-spin" />;
    case "skipped":
      return <Minus {...props} />;
    default:
      return <Circle {...props} className="opacity-0" />;
  }
}

/** A state shown three ways: the icon's shape, its fill colour and a word for assistive technology. */
export function StatusIcon({ state, size = "md" }: { state: StepState; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-6 w-6" : "h-8 w-8";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center text-ink ${box} ${FRAME[state]}`}>
      <Glyph state={state} size={size === "sm" ? 14 : 18} />
      <span className="sr-only">{STATE_WORD[state]}:</span>
    </span>
  );
}
