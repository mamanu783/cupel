import { ArrowRight, X } from "lucide-react";
import { useId, type FormEvent, type RefObject } from "react";

interface ScanFormProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  scanning: boolean;
  error: string | null;
  inputRef?: RefObject<HTMLInputElement>;
  size?: "hero" | "compact";
}

/** The repository field and the Scan button; a refusal appears right under the field it is about. */
export function ScanForm({ value, onChange, onSubmit, scanning, error, inputRef, size = "hero" }: ScanFormProps) {
  const errorId = useId();
  const hero = size === "hero";
  return (
    <form onSubmit={onSubmit} noValidate className="w-full">
      <label htmlFor={`${errorId}-input`} className={hero ? "sr-only" : "mb-2 block text-sm font-medium"}>
        Public GitHub repository URL
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={`${errorId}-input`}
          ref={inputRef}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://github.com/owner/repo…"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`field ${hero ? "min-h-14 text-lg" : ""} ${error ? "border-2 border-danger-text" : ""}`}
        />
        <button
          type="submit"
          disabled={scanning}
          className={`btn-primary shrink-0 ${hero ? "min-h-14 px-8 text-lg" : ""}`}
        >
          {scanning ? "Scanning…" : "Scan"}
          {!scanning ? <ArrowRight size={18} aria-hidden /> : null}
        </button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-3 flex items-start gap-2 font-medium text-danger-text">
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-ink bg-danger text-ink">
            <X size={13} strokeWidth={3} aria-hidden />
          </span>
          <span>
            <span className="sr-only">Problem: </span>
            {error}
          </span>
        </p>
      ) : null}
    </form>
  );
}
