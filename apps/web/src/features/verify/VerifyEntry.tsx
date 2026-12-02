import { ArrowRight, X } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { parseRepoUrl } from "../repo-source/parseRepoUrl.js";

/** One field: paste a repository link, open its verify page. Uses the same parser as the scanner. */
export function VerifyForm() {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const id = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const parsed = parseRepoUrl(value);
      setError(null);
      navigate(`/verify/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Paste a public GitHub repository link.");
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label htmlFor={`${id}-input`} className="mb-2 block font-medium">
        Public GitHub repository URL
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={`${id}-input`}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="https://github.com/owner/repo…"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`field ${error ? "border-2 border-danger-text" : ""}`}
        />
        <button type="submit" className="btn-primary shrink-0">
          Verify
          <ArrowRight size={18} aria-hidden />
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-3 flex items-start gap-2 font-medium text-danger-text">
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

export function VerifyEntry() {
  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-8 sm:pt-12">
      <p className="eyebrow text-muted">Verify</p>
      <h1 className="mt-1 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
        Is this badge <span className="highlight">real</span>?
      </h1>
      <p className="mt-4 max-w-2xl text-lg">
        Paste the repository the badge belongs to. Cupel reads the owner's anchor from QoreChain testnet, re-scans
        the anchored commit in your browser and shows each check. No wallet needed.
      </p>
      <div className="card mt-8 p-6 sm:p-10">
        <VerifyForm />
      </div>
    </div>
  );
}
