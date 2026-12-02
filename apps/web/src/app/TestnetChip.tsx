import { useEffect, useId, useRef, useState } from "react";

export const TESTNET_NOTE =
  "Cupel runs on QoreChain testnet (qorechain-diana, chain id 9800). No wallet is needed to scan a public repository.";

/** A small "Testnet" chip whose note opens on hover, focus or tap, and closes with Escape. */
export function TestnetChip() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-ink bg-paper px-3 text-sm font-medium"
      >
        <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-ink bg-lime" />
        Testnet
      </button>
      <span
        id={id}
        role="tooltip"
        className={`absolute top-full right-0 z-50 mt-2 w-72 rounded-control border border-ink bg-ink p-3 text-sm leading-snug text-paper shadow-hard-sm ${open ? "block" : "hidden"}`}
      >
        {TESTNET_NOTE}
      </span>
    </span>
  );
}
