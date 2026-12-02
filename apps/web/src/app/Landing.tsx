import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { SeverityTag } from "../ui/SeverityTag.js";
import { SEVERITY_ORDER, SEVERITY_REASON } from "../features/report/inventory.js";
import { ProofChain } from "../features/verify/ProofChain.js";
import type { ProofStep } from "../features/verify/proofSteps.js";

const STEPS = [
  {
    n: "01",
    title: "Scan",
    body: "Every RSA, ECDH, ECDSA, Ed25519 and other quantum-vulnerable use in JavaScript, TypeScript and Solidity, listed by file and line, ranked as NIST ranks the risk.",
    tone: "bg-mist",
  },
  {
    n: "02",
    title: "Sign & anchor",
    body: "The owner signs the report with ML-DSA-87 in QoreX. CupelRegistry checks the signature on QoreChain with pqcVerify before it records anything.",
    tone: "bg-lime",
  },
  {
    n: "03",
    title: "Verify",
    body: "The README badge links to a page that reads the owner's anchor, re-scans that commit in the browser and shows every check. No wallet needed.",
    tone: "bg-ink text-paper on-dark",
  },
] as const;

const DEADLINES = [
  { year: "2028", who: "UK NCSC", what: "Full discovery of cryptography finished" },
  { year: "2030", who: "NIST", what: "Quantum-vulnerable public-key algorithms deprecated" },
  { year: "2031", who: "UK NCSC", what: "Highest-priority migration finished" },
  { year: "2035", who: "NIST · UK NCSC", what: "Disallowed (NIST); migration complete (NCSC)" },
] as const;

/** A static example of the proof chain, labelled as one; real chains appear on verify pages. */
const ILLUSTRATION: ProofStep[] = [
  { id: "repository", label: "Repository", state: "pass", text: "github.com/owner/repo", informational: false },
  { id: "owner", label: "Owner named", state: "pass", text: ".cupel.json on the default branch names the owner's account", informational: false },
  { id: "anchored", label: "Anchored by that owner", state: "pass", text: "The owner's newest anchor, read from CupelRegistry", informational: false },
  { id: "commit", label: "Commit is part of the repository", state: "pass", text: "The anchored commit is on the default branch", informational: false },
  { id: "reproduced", label: "Report reproduced", state: "pass", text: "Re-scanned in your browser: same report hash and score", informational: false },
  { id: "signed", label: "Signed with ML-DSA-87", state: "pass", text: "Checked by CupelRegistry with pqcVerify when it recorded the anchor", informational: false },
  { id: "code", label: "Code today", state: "warn", text: "The code changed since this check.", informational: true },
];

function SectionTitle({ id, word, children }: { id: string; word: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-10">
      <h2 id={id} className="shrink-0 text-3xl font-bold sm:text-4xl">
        <span className="highlight">{word}</span>
      </h2>
      <p className="max-w-2xl text-lg">{children}</p>
    </div>
  );
}

/** What a first-time visitor reads below the scanner: the steps, why now, the proof, the scale, the limits. */
export function Landing() {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-24 px-4 pt-20 sm:px-8">
      <section aria-labelledby="how-it-works" className="scroll-mt-28 flex flex-col gap-10">
        <SectionTitle id="how-it-works" word="How it works">
          Three steps from a repository link to a badge that anyone can check. Only the owner's step needs a wallet.
        </SectionTitle>
        <ol className="grid gap-6 lg:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className={`card flex flex-col gap-4 p-8 ${s.tone}`}>
              <span className="text-5xl font-bold tabular-nums">{s.n}</span>
              <h3 className="text-2xl font-semibold">{s.title}</h3>
              <p className="leading-relaxed">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="why-now" className="flex flex-col gap-10">
        <SectionTitle id="why-now" word="Why now">
          The deadlines are published. Teams can't migrate what they haven't found, so discovery comes first.
        </SectionTitle>
        <div className="card p-6 sm:p-10">
          <ol className="relative grid gap-8 sm:grid-cols-4 sm:gap-6">
            <span aria-hidden className="absolute top-[22px] right-0 left-0 hidden h-0.5 bg-ink sm:block" />
            {DEADLINES.map((d) => (
              <li key={d.year} className="relative flex gap-4 sm:flex-col sm:gap-3">
                <span className="relative z-10 inline-flex h-11 shrink-0 items-center self-start rounded-tag border border-ink bg-lime px-3 text-xl font-bold tabular-nums">
                  {d.year}
                </span>
                <span>
                  <span className="block text-sm font-medium text-muted">{d.who}</span>
                  <span className="block font-medium">{d.what}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-sm text-muted">
            Sources: NIST IR 8547 (final, 27 October 2026); UK NCSC, Timelines for migration to post-quantum
            cryptography.
          </p>
        </div>
      </section>

      <section aria-labelledby="proved" className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
        <div className="flex flex-col gap-6">
          <h2 id="proved" className="text-3xl font-bold sm:text-4xl">
            <span className="highlight">How the badge</span> is proved
          </h2>
          <p className="text-lg">A badge picture can be edited by anyone. The link behind it can't:</p>
          <ul className="flex flex-col gap-3 text-lg">
            {[
              "the owner names their account in a .cupel.json file on the default branch",
              "signs the report hash with ML-DSA-87, a post-quantum signature, in QoreX",
              "CupelRegistry checks that signature on chain with pqcVerify, QoreChain's built-in check",
              "anyone can open the link, re-scan the commit and compare",
            ].map((line) => (
              <li key={line} className="flex gap-3">
                <span aria-hidden className="mt-2 h-3 w-3 shrink-0 rounded-full border border-ink bg-lime" />
                {line}
              </li>
            ))}
          </ul>
          <div>
            <Link to="/verify" className="btn-secondary">
              Verify a badge
              <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
        </div>
        <div className="card p-6 sm:p-8">
          <ProofChain steps={ILLUSTRATION} title="Proof chain" illustration />
        </div>
      </section>

      <section aria-labelledby="severity" className="flex flex-col gap-10">
        <SectionTitle id="severity" word="Severity">
          Ordered as NIST orders the risk: what can be recorded today and decrypted later comes first.
        </SectionTitle>
        <div className="card overflow-hidden">
          <ul className="divide-y divide-ink">
            {SEVERITY_ORDER.map((s) => (
              <li key={s} className="flex flex-col gap-2 px-6 py-5 sm:flex-row sm:items-center sm:gap-6 sm:px-10">
                <span className="sm:w-32 sm:shrink-0">
                  <SeverityTag severity={s} />
                </span>
                <span>{SEVERITY_REASON[s]}</span>
              </li>
            ))}
          </ul>
          <p className="border-t border-ink bg-mist px-6 py-5 font-mono text-sm sm:px-10">
            score = 100 − 12 per Critical − 6 per High − 1 per Low, counting each algorithm once per file; it stops at 0
          </p>
        </div>
      </section>

      <section aria-labelledby="limits" className="rounded-card border border-ink bg-mist p-8 sm:p-12">
        <h2 id="limits" className="text-2xl font-bold">
          What Cupel doesn't do
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {[
            "Read other languages: only .js, .mjs, .cjs, .jsx, .ts, .tsx, .sol and package.json",
            "Look inside node_modules, dist, build, lib or vendor folders, or files over 1 MB",
            "Scan private repositories: GitHub's public API is read without a token",
            "Cover very large repositories in full: those scans are marked partial",
          ].map((line) => (
            <li key={line} className="flex gap-3">
              <span aria-hidden className="font-bold">—</span>
              {line}
            </li>
          ))}
        </ul>
        <p className="mt-6 font-medium">A high score means the scanned files are clean, not the whole repository.</p>
      </section>
    </div>
  );
}
