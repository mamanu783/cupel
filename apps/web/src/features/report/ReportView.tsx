import { ExternalLink, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { CopyButton } from "../../ui/CopyButton.js";
import { Hash } from "../../ui/Hash.js";
import { Notice } from "../../ui/Notice.js";
import { SeverityTag } from "../../ui/SeverityTag.js";
import { AnchorPanel } from "../anchoring/AnchorPanel.js";
import type { Report } from "../scanner/rules/ruleTypes.js";
import { Inventory } from "./Inventory.js";
import { SEVERITY_ORDER } from "./inventory.js";
import { ScoreBar } from "./ScoreBar.js";
import { ScoreLegend } from "./ScoreLegend.js";

export interface ScanResultState {
  owner: string;
  repo: string;
  displayRepo: string;
  report: Report;
  reportHash: `0x${string}`;
  partial: boolean;
  scannedFiles: number;
  failedFiles: number;
  scannedAt: Date;
}

/** Which files a score covers, said on every report so a high score is never read as more than it is. */
export function CoverageLine({ files, commit, rulesVersion }: { files?: number; commit: string; rulesVersion: string }) {
  return (
    <p className="text-sm text-muted">
      {files !== undefined ? <>Scored over {files}&nbsp;{files === 1 ? "file" : "files"} </> : <>Scored </>}
      (JavaScript, TypeScript, Solidity and package.json) at <code>{commit.slice(0, 7)}</code> with {rulesVersion}.
      Other files aren't scanned, so a high score means the scanned files are clean, not the whole repository.
    </p>
  );
}

export function ReportView({ result, onScanAnother }: { result: ScanResultState; onScanAnother: () => void }) {
  const { report } = result;
  const commitUrl = `https://github.com/${encodeURIComponent(result.owner)}/${encodeURIComponent(result.repo)}/tree/${report.commit}`;
  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?repo=${encodeURIComponent(commitUrl)}` : "";

  return (
    <div className="rise-in flex flex-col gap-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Report</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{result.displayRepo}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <a href={commitUrl} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 font-mono text-ink">
              @ {report.commit.slice(0, 7)}
              <ExternalLink size={13} aria-hidden />
              <span className="sr-only">(opens the commit on GitHub)</span>
            </a>
            <span>{report.rulesVersion}</span>
            <span>
              {result.scannedFiles}&nbsp;{result.scannedFiles === 1 ? "file" : "files"}
              {result.failedFiles > 0 ? `, ${result.failedFiles} unreadable` : ""}
            </span>
            <span>{result.scannedAt.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={shareUrl} label="Copy link" />
          <button type="button" onClick={onScanAnother} className="btn-secondary btn-small">
            <RotateCcw size={16} aria-hidden />
            Scan another
          </button>
        </div>
      </header>

      {result.partial ? (
        <Notice tone="warning">This repository is very large; the scan covers the first part only.</Notice>
      ) : null}
      {result.failedFiles > 0 ? (
        <Notice tone="warning">
          {result.failedFiles}&nbsp;{result.failedFiles === 1 ? "file" : "files"} couldn't be downloaded.
        </Notice>
      ) : null}

      <section aria-labelledby="score-title" className="card p-6 sm:p-10">
        <h2 id="score-title" className="eyebrow mb-4">
          Quantum readiness
        </h2>
        <ScoreBar score={report.score} breakdown={report.breakdown} />
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Findings by severity">
          {SEVERITY_ORDER.map((s) => (
            <li key={s}>
              <SeverityTag severity={s} count={report.counts[s]} />
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-col gap-3">
          <CoverageLine files={result.scannedFiles} commit={report.commit} rulesVersion={report.rulesVersion} />
          <ScoreLegend />
        </div>
      </section>

      <section aria-labelledby="inventory-title" className="flex flex-col gap-4">
        <h2 id="inventory-title" className="text-2xl font-bold">
          <span className="highlight">Inventory</span>
        </h2>
        <Inventory report={report} />
      </section>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium">Report hash</span>
        <Hash value={result.reportHash} label="report hash" />
        <span className="text-muted">keccak256 of the report's canonical JSON</span>
      </div>

      <AnchorPanel
        target={{
          owner: result.owner,
          repo: result.repo,
          report,
          reportHash: result.reportHash,
          failedFiles: result.failedFiles,
        }}
      />

      <p className="text-sm">
        Already anchored?{" "}
        <Link
          to={`/verify/${encodeURIComponent(result.owner)}/${encodeURIComponent(result.repo)}`}
          className="link font-medium"
        >
          Open the verify page
        </Link>
      </p>
    </div>
  );
}
