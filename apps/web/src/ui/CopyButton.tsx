import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface CopyButtonProps {
  text: string;
  /** Visible label; without one the button shows only an icon and uses `ariaLabel`. */
  label?: string;
  ariaLabel?: string;
  className?: string;
}

/** Copies `text` and says "Copied" for two seconds, aloud as well as on screen. */
export function CopyButton({ text, label, ariaLabel, className = "" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const Icon = copied ? Check : Copy;
  if (!label) {
    return (
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Copied" : (ariaLabel ?? "Copy")}
        className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-ink bg-paper text-ink hover:bg-lime ${className}`}
      >
        <Icon size={16} aria-hidden />
      </button>
    );
  }
  return (
    <button type="button" onClick={handleCopy} className={`btn-secondary btn-small ${className}`}>
      <Icon size={16} aria-hidden />
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
