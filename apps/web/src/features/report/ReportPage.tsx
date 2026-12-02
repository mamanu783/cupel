import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Landing } from "../../app/Landing.js";
import { LiveChainCard } from "../../app/LiveChainCard.js";
import { SAMPLE_SCAN_URL, SAMPLE_VERIFIED_REPO } from "../../app/links.js";
import { fetchCommitRef } from "../repo-source/githubApi.js";
import { parseRepoUrl } from "../repo-source/parseRepoUrl.js";
import { scanTree } from "../scanner/scanTree.js";
import { buildReport, hashReport } from "./reportHash.js";
import { ReportView, type ScanResultState } from "./ReportView.js";
import { ScanForm } from "./ScanForm.js";
import { ScanProgress } from "./ScanProgress.js";

export function ReportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [urlInput, setUrlInput] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanLabel, setScanLabel] = useState("");
  const [result, setResult] = useState<ScanResultState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastRequested = useRef<string | null>(null);

  async function runScan(url: string) {
    abortRef.current?.abort();
    setError(null);
    setResult(null);

    let parsed;
    try {
      parsed = parseRepoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Paste a public GitHub repository link.");
      inputRef.current?.focus();
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setScanning(true);
    setScanLabel(`${parsed.owner}/${parsed.repo}`);

    try {
      setStatus(`Resolving ${parsed.owner}/${parsed.repo}...`);
      const { commit, treeSha } = await fetchCommitRef(parsed.owner, parsed.repo, parsed.ref);
      if (controller.signal.aborted) return;

      const scanned = await scanTree({
        owner: parsed.owner,
        repo: parsed.repo,
        commit,
        treeSha,
        signal: controller.signal,
        onStatus: (message) => {
          if (!controller.signal.aborted) setStatus(message);
        },
      });
      if (controller.signal.aborted) return;
      const report = buildReport(parsed.fullNameLower, commit, scanned.findings);
      const digest = hashReport(report);

      setResult({
        owner: parsed.owner,
        repo: parsed.repo,
        displayRepo: `${parsed.owner}/${parsed.repo}`,
        report,
        reportHash: digest,
        partial: scanned.partial,
        scannedFiles: scanned.fetched,
        failedFiles: scanned.failed,
        scannedAt: new Date(),
      });
      setStatus(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      setStatus(null);
      setError(err instanceof Error ? err.message : "Scan failed. Please try again.");
    } finally {
      if (abortRef.current === controller) setScanning(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = urlInput.trim();
    lastRequested.current = url;
    // The address bar carries the repository, so a report can be shared or reloaded.
    let valid = false;
    try {
      parseRepoUrl(url);
      valid = true;
    } catch {
      valid = false;
    }
    if (valid) setSearchParams({ repo: url }, { replace: true });
    void runScan(url);
  }

  function handleCancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setScanning(false);
    setStatus(null);
  }

  function handleScanAnother() {
    handleCancel();
    setResult(null);
    setUrlInput("");
    lastRequested.current = null;
    setSearchParams({}, { replace: true });
    window.scrollTo({ top: 0 });
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  // `/?repo=<link>` fills the field and starts the scan, so sample and shared links work in one click.
  const repoParam = searchParams.get("repo");
  useEffect(() => {
    if (!repoParam || repoParam === lastRequested.current) return;
    lastRequested.current = repoParam;
    setUrlInput(repoParam);
    void runScan(repoParam);
  }, [repoParam]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      // A remount (React's development double-mount included) may start the linked scan again.
      lastRequested.current = null;
    },
    [],
  );

  const idle = !scanning && !result;

  if (idle) {
    return (
      <>
        <section aria-labelledby="hero-title" className="mx-auto max-w-[1200px] px-4 pt-10 sm:px-8 sm:pt-16">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center">
            <div className="flex flex-col gap-6">
              <h1 id="hero-title" className="text-4xl leading-[1.08] font-bold tracking-tight sm:text-6xl">
                Find the <span className="highlight">quantum-vulnerable</span> cryptography in any codebase, and{" "}
                <span className="highlight">prove</span> you've checked.
              </h1>
              <p className="max-w-2xl text-lg sm:text-xl">
                Paste a public GitHub repository. Cupel scans its JavaScript, TypeScript and Solidity in your browser:
                no sign-up, no wallet.
              </p>
              <ScanForm
                value={urlInput}
                onChange={setUrlInput}
                onSubmit={handleSubmit}
                scanning={scanning}
                error={error}
                inputRef={inputRef}
              />
              <p className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <span>
                  <span className="font-medium">Sample:</span>{" "}
                  <Link to={`/?repo=${encodeURIComponent(SAMPLE_SCAN_URL)}`} className="link font-mono">
                    MetaMask/eth-sig-util @ 9e0cdc2b
                  </Link>
                </span>
                {SAMPLE_VERIFIED_REPO ? (
                  <span>
                    <span className="font-medium">Sample:</span>{" "}
                    <Link
                      to={`/verify/${encodeURIComponent(SAMPLE_VERIFIED_REPO.owner)}/${encodeURIComponent(SAMPLE_VERIFIED_REPO.repo)}`}
                      className="link"
                    >
                      a verified badge
                    </Link>
                  </span>
                ) : null}
              </p>
            </div>
            <LiveChainCard />
          </div>
        </section>
        <Landing />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-8 sm:pt-12">
      <ScanForm
        value={urlInput}
        onChange={setUrlInput}
        onSubmit={handleSubmit}
        scanning={scanning}
        error={error}
        inputRef={inputRef}
        size="compact"
      />
      {scanning ? <ScanProgress repoLabel={scanLabel} status={status} onCancel={handleCancel} /> : null}
      {result && !scanning ? (
        <div className="mt-10">
          <ReportView result={result} onScanAnother={handleScanAnother} />
        </div>
      ) : null}
    </div>
  );
}
