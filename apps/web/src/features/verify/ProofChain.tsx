import { ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { StatusIcon } from "../../ui/StatusIcon.js";
import type { ProofStep, ProofStepId } from "./proofSteps.js";

interface ProofChainProps {
  steps: ProofStep[];
  /** Evidence to show when a step is opened, by step. */
  evidence?: Partial<Record<ProofStepId, ReactNode>>;
  title?: string;
  /** Marks a static example, so it is never mistaken for a live result. */
  illustration?: boolean;
}

/**
 * The proof behind a badge as an ordered list: one row per real check, each with its state shown by
 * shape, colour and word, and its evidence one tap away. A failed step opens by itself.
 */
export function ProofChain({ steps, evidence = {}, title = "Proof chain", illustration = false }: ProofChainProps) {
  const failed = steps.find((s) => s.state === "fail")?.id ?? null;
  const [open, setOpen] = useState<Set<ProofStepId>>(new Set());

  useEffect(() => {
    if (failed) setOpen((prev) => new Set(prev).add(failed));
  }, [failed]);

  const toggle = (id: ProofStepId) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="eyebrow">{title}</h2>
        {illustration ? (
          <span className="rounded-tag border border-ink bg-paper px-2 py-0.5 text-xs font-medium">Illustration</span>
        ) : null}
      </div>
      <ol className="relative flex flex-col">
        {steps.map((s, i) => {
          const body = evidence[s.id];
          const isOpen = open.has(s.id);
          const last = i === steps.length - 1;
          const dim = s.state === "waiting" || s.state === "skipped";
          return (
            <li key={s.id} className="step-in relative flex gap-4 pb-5">
              {!last ? (
                <span
                  aria-hidden
                  className={`absolute top-7 -bottom-1 left-[15px] w-0 border-l-2 border-ink ${steps[i + 1]?.informational ? "border-dashed" : "border-solid"}`}
                />
              ) : null}
              <span className="relative z-10 bg-paper">
                <StatusIcon state={s.state} />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                {body ? (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`proof-${s.id}`}
                    onClick={() => toggle(s.id)}
                    className="flex w-full cursor-pointer items-start justify-between gap-3 rounded-tag text-left"
                  >
                    <StepText step={s} dim={dim} />
                    <ChevronDown size={18} aria-hidden className={`mt-1 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                ) : (
                  <StepText step={s} dim={dim} />
                )}
                {body ? (
                  <div
                    id={`proof-${s.id}`}
                    hidden={!isOpen}
                    className="mt-3 rounded-control border border-ink bg-mist p-4 text-sm [overflow-wrap:anywhere]"
                  >
                    {body}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StepText({ step, dim }: { step: ProofStep; dim: boolean }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:gap-4">
      <span className={`font-semibold sm:w-56 sm:shrink-0 ${dim ? "text-muted" : ""}`}>{step.label}</span>
      <span className={`min-w-0 [overflow-wrap:anywhere] ${dim ? "text-muted" : ""}`}>{step.text}</span>
    </span>
  );
}

/** An outbound evidence link with the icon and the screen-reader note every such link carries. */
export function EvidenceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 font-medium">
      {children}
      <ExternalLink size={14} aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
