import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import { CUPEL_CHAIN_ID } from "../../chain/generated/contracts.js";
import { WalletButton } from "../../app/WalletButton.js";
import { CopyButton } from "../../ui/CopyButton.js";
import { ExplorerLink } from "../../ui/ExplorerLink.js";
import { Hash } from "../../ui/Hash.js";
import { Notice } from "../../ui/Notice.js";
import { StatusIcon, type StepState } from "../../ui/StatusIcon.js";
import { BadgeSnippet } from "../badge/BadgeSnippet.js";
import { checkAnchorRights } from "../ownership/cupelFile.js";
import { ScoreBar } from "../report/ScoreBar.js";
import type { Report } from "../scanner/rules/ruleTypes.js";
import { detectQorex } from "../wallet/qorexProvider.js";
import { submitAnchor, type AnchorSubmissionResult } from "./anchorReport.js";
import { ownershipChecklist, signingStage } from "./anchorSteps.js";
import { sendReportMemoTx, type MemoTxResult } from "./memoTx.js";

export interface AnchorTarget {
  owner: string;
  repo: string;
  report: Report;
  reportHash: `0x${string}`;
  failedFiles: number;
}

type Phase = "ownership" | "review" | "signing" | "done";

const STEP_TITLES = ["Connect QoreX", "Ownership", "Review", "Sign & anchor"] as const;

const INCOMPLETE_MSG = "Some files could not be downloaded, so this report is incomplete. Scan again before anchoring.";

/**
 * The owner's path: connect, show the ownership file checks, review exactly what will be signed,
 * then the three QoreX approvals. Only the Review step asks the owner to stop and read.
 */
export function AnchorPanel({ target }: { target: AnchorTarget }) {
  const { address, chainId, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId: CUPEL_CHAIN_ID });
  const { data: walletClient } = useWalletClient({ chainId: CUPEL_CHAIN_ID });

  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("ownership");
  const [checking, setChecking] = useState(false);
  const [rights, setRights] = useState<{ ok: boolean; message: string | null } | null>(null);
  const [anchorStep, setAnchorStep] = useState<string | null>(null);
  const [anchorError, setAnchorError] = useState<string | null>(null);
  const [anchorResult, setAnchorResult] = useState<AnchorSubmissionResult | null>(null);
  const [memoResult, setMemoResult] = useState<MemoTxResult | null>(null);
  const [memoError, setMemoError] = useState<string | null>(null);
  const [sendingMemo, setSendingMemo] = useState(false);

  // A different account or report starts the checks again; an anchor already made stays shown.
  useEffect(() => {
    if (phase === "done" || phase === "signing") return;
    setPhase("ownership");
    setRights(null);
    setAnchorError(null);
  }, [address, target.reportHash]);

  /** Checks that need no network: the wallet, its network and the report itself. */
  function readyToAnchor(): string | null {
    if (chainId !== CUPEL_CHAIN_ID) {
      return "Switch QoreX to QoreChain testnet (qorechain-diana, chain 9800) and retry.";
    }
    const qorex = detectQorex();
    if (!qorex.present || !qorex.canSignText) {
      return "QoreX with signArbitrary support is required to sign and anchor a report.";
    }
    if (!walletClient || !publicClient) {
      return "Wallet client is not ready yet. Reconnect QoreX on testnet and retry.";
    }
    // Verification re-scans every file, so a report with a missing file could never match.
    if (target.failedFiles > 0) return INCOMPLETE_MSG;
    return null;
  }

  async function handleCheckOwnership() {
    if (!isConnected || !address) return;
    setAnchorError(null);
    setRights(null);
    const problem = readyToAnchor();
    if (problem) {
      setAnchorError(problem);
      return;
    }
    setChecking(true);
    try {
      const answer = await checkAnchorRights({
        owner: target.owner,
        repo: target.repo,
        commit: target.report.commit,
        account: address,
      });
      setRights(answer);
      if (answer.ok) setPhase("review");
    } catch (err) {
      setAnchorError(err instanceof Error ? err.message : "Anchoring failed.");
    } finally {
      setChecking(false);
    }
  }

  async function handleSignAndAnchor() {
    if (!isConnected || !address) return;
    setAnchorError(null);
    setMemoError(null);
    const problem = readyToAnchor();
    if (problem || !walletClient || !publicClient) {
      setAnchorError(problem ?? "Wallet client is not ready yet. Reconnect QoreX on testnet and retry.");
      return;
    }

    setPhase("signing");
    try {
      const anchored = await submitAnchor({
        walletClient,
        publicClient,
        account: address,
        repo: target.report.repo,
        commit: target.report.commit,
        reportHash: target.reportHash,
        score: target.report.score,
        onStep: setAnchorStep,
      });
      setAnchorResult(anchored);

      setAnchorStep("Step 3/3: Approve the hybrid-signed memo transaction in QoreX...");
      try {
        const memo = await sendReportMemoTx({ ownerAddress: address, reportHash: target.reportHash });
        setMemoResult(memo);
      } catch (err) {
        setMemoError(
          err instanceof Error
            ? err.message
            : "The native memo transaction failed. Your on-chain anchor stands; you can retry the memo transaction.",
        );
      }
      setAnchorStep(null);
      setPhase("done");
    } catch (err) {
      setAnchorStep(null);
      setAnchorError(err instanceof Error ? err.message : "Anchoring failed.");
      setPhase("review");
    }
  }

  async function handleRetryMemo() {
    if (!address) return;
    setMemoError(null);
    setSendingMemo(true);
    try {
      const memo = await sendReportMemoTx({ ownerAddress: address, reportHash: target.reportHash });
      setMemoResult(memo);
    } catch (err) {
      setMemoError(err instanceof Error ? err.message : "Native memo transaction failed.");
    } finally {
      setSendingMemo(false);
    }
  }

  const stepIndex = !isConnected ? 0 : phase === "ownership" ? 1 : phase === "review" ? 2 : 3;
  const verifyPath = `/verify/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;

  return (
    <section aria-labelledby="anchor-title" className="card overflow-hidden">
      <h2 id="anchor-title" className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="anchor-body"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-5 text-left text-lg font-semibold hover:bg-mist sm:px-8"
        >
          <span>Prove you own this repository and anchor the report</span>
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink bg-lime">
            <ChevronDown size={20} aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`} />
          </span>
        </button>
      </h2>

      <div id="anchor-body" hidden={!open} className="border-t border-ink px-5 py-6 sm:px-8">
        {phase === "done" && anchorResult ? (
          <AnchorSuccess
            target={target}
            anchorResult={anchorResult}
            memoResult={memoResult}
            memoError={memoError}
            sendingMemo={sendingMemo}
            onRetryMemo={handleRetryMemo}
            verifyPath={verifyPath}
          />
        ) : (
          <>
            <ol className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Anchoring steps">
              {STEP_TITLES.map((title, i) => {
                const state: StepState = i < stepIndex ? "pass" : i === stepIndex ? "running" : "waiting";
                return (
                  <li
                    key={title}
                    aria-current={i === stepIndex ? "step" : undefined}
                    className={`flex items-center gap-2 rounded-control border px-3 py-2 text-sm ${i === stepIndex ? "border-ink bg-lime font-semibold" : "border-line"}`}
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink bg-paper text-xs font-bold tabular-nums">
                      {i + 1}
                    </span>
                    {title}
                    <span className="sr-only">
                      {state === "pass" ? " (done)" : state === "running" ? " (current step)" : ""}
                    </span>
                  </li>
                );
              })}
            </ol>

            {target.failedFiles > 0 ? <Notice tone="warning">{INCOMPLETE_MSG}</Notice> : null}

            {!isConnected ? (
              <div className="flex flex-col gap-4">
                <p className="max-w-2xl">
                  Anchoring needs a QoreX testnet account imported from MetaMask and a little testnet QOR for gas.
                  Scanning and verifying never need a wallet.
                </p>
                <div>
                  <WalletButton />
                </div>
              </div>
            ) : null}

            {isConnected && phase === "ownership" ? (
              <OwnershipStep
                address={address ?? ""}
                checking={checking}
                rights={rights}
                disabled={target.failedFiles > 0}
                onCheck={handleCheckOwnership}
              />
            ) : null}

            {isConnected && (phase === "review" || phase === "signing") ? (
              <ReviewStep
                target={target}
                signing={phase === "signing"}
                anchorStep={anchorStep}
                onBack={() => {
                  setPhase("ownership");
                  setRights(null);
                  setAnchorError(null);
                }}
                onSign={handleSignAndAnchor}
              />
            ) : null}

            {anchorError ? (
              <div className="mt-4">
                <Notice tone="error">{anchorError}</Notice>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

function OwnershipStep({
  address,
  checking,
  rights,
  disabled,
  onCheck,
}: {
  address: string;
  checking: boolean;
  rights: { ok: boolean; message: string | null } | null;
  disabled: boolean;
  onCheck: () => void;
}) {
  const items = ownershipChecklist(rights, checking);
  const fileText = `{ "cupel": 1, "owner": "${address}" }`;
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-2xl">
        The repository names its owner in a <code>.cupel.json</code> file at its root on the default branch.
        Cupel reads it from GitHub before anything is signed.
      </p>
      <ul className="flex flex-col gap-3" aria-live="polite">
        {items.map((item) => (
          <li key={item.label} className="flex items-start gap-3">
            <StatusIcon state={item.state} size="sm" />
            <span className={item.state === "waiting" || item.state === "skipped" ? "text-muted" : ""}>{item.label}</span>
          </li>
        ))}
      </ul>
      {checking ? <p className="text-sm text-muted">Checking .cupel.json and the default branch…</p> : null}
      {rights && !rights.ok && rights.message ? <Notice tone="error">{rights.message}</Notice> : null}
      {rights && !rights.ok ? (
        <div className="rounded-control border border-ink bg-mist p-4">
          <p className="text-sm">Put this file at the repository root on the default branch, then scan again:</p>
          <pre className="mt-2 overflow-x-auto rounded-[8px] bg-paper p-2 text-[13px]">
            <code>{fileText}</code>
          </pre>
          <CopyButton text={`${fileText}\n`} label="Copy file" className="mt-2" />
        </div>
      ) : null}
      <div>
        <button type="button" className="btn-primary" disabled={checking || disabled} onClick={onCheck}>
          {checking ? "Checking…" : rights ? "Check again" : "Check ownership"}
        </button>
      </div>
    </div>
  );
}

const SIGNING_ITEMS = [
  { label: "Approve the ML-DSA-87 signature in QoreX", hint: null },
  {
    label: "Approve the anchor transaction",
    hint: "QoreX may ask twice: once to open a window for this transaction, once to send it.",
  },
  { label: "Approve the hybrid-signed memo transaction", hint: null },
] as const;

function ReviewStep({
  target,
  signing,
  anchorStep,
  onBack,
  onSign,
}: {
  target: AnchorTarget;
  signing: boolean;
  anchorStep: string | null;
  onBack: () => void;
  onSign: () => void;
}) {
  const stage = signingStage(anchorStep);
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-card border border-ink p-5">
        <h3 className="text-lg font-semibold">Review what you'll sign</h3>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
          <dt className="text-muted">Repository</dt>
          <dd className="font-medium [overflow-wrap:anywhere]">github.com/{target.report.repo}</dd>
          <dt className="text-muted">Commit</dt>
          <dd>
            <Hash value={target.report.commit} label="commit" />
          </dd>
          <dt className="text-muted">Score</dt>
          <dd className="max-w-sm">
            <ScoreBar score={target.report.score} compact animate={false} />
          </dd>
          <dt className="text-muted">Report hash</dt>
          <dd>
            <Hash value={target.reportHash} label="report hash" />
          </dd>
          <dt className="text-muted">Approval</dt>
          <dd>Expires 30 minutes after the chain's time</dd>
        </dl>
      </div>
      <div className="rounded-control border border-ink bg-warn px-4 py-3">
        <strong className="font-semibold">Anchoring is permanent and public.</strong> An anchor can't be withdrawn;
        a newer anchor by you replaces it. QoreX will ask you to approve three times.
      </div>

      {signing ? (
        <ol className="flex flex-col gap-3" aria-label="QoreX approvals">
          {SIGNING_ITEMS.map((item, i) => {
            const state: StepState = stage === null ? "waiting" : i < stage ? "pass" : i === stage ? "running" : "waiting";
            return (
              <li key={item.label} className="flex items-start gap-3">
                <StatusIcon state={state} size="sm" />
                <span>
                  <span className={state === "running" ? "font-semibold" : ""}>{item.label}</span>
                  {item.hint && state === "running" ? <span className="block text-sm text-muted">{item.hint}</span> : null}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
      {signing && anchorStep ? (
        <p className="text-sm text-muted" aria-live="polite">
          {anchorStep}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-primary" disabled={signing} onClick={onSign}>
          {signing ? "Anchoring…" : "Sign and anchor"}
        </button>
        <button type="button" className="btn-secondary" disabled={signing} onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}

function AnchorSuccess({
  target,
  anchorResult,
  memoResult,
  memoError,
  sendingMemo,
  onRetryMemo,
  verifyPath,
}: {
  target: AnchorTarget;
  anchorResult: AnchorSubmissionResult;
  memoResult: MemoTxResult | null;
  memoError: string | null;
  sendingMemo: boolean;
  onRetryMemo: () => void;
  verifyPath: string;
}) {
  return (
    <div className="rise-in flex flex-col gap-5" role="status">
      <div className="flex items-center gap-3">
        <StatusIcon state="pass" />
        <h3 className="text-2xl font-bold">
          <span className="highlight">Anchored</span> on QoreChain testnet
        </h3>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="text-muted">Anchor transaction</dt>
        <dd className="flex flex-col gap-1">
          <Hash value={anchorResult.txHash} label="anchor transaction hash" />
          <span className="text-muted">Gas used: {anchorResult.gasUsed.toString()}</span>
          {anchorResult.explorerHash ? <ExplorerLink path={`tx/${anchorResult.explorerHash}`} /> : null}
        </dd>
        <dt className="text-muted">Hybrid-signed memo transaction</dt>
        <dd className="flex flex-col gap-1">
          {memoResult ? (
            <>
              <Hash value={memoResult.txHash} label="memo transaction hash" />
              <code className="text-[13px] [overflow-wrap:anywhere]">{memoResult.memo}</code>
              <ExplorerLink path={`tx/${memoResult.txHash}`} />
            </>
          ) : (
            <span className="text-muted">Not sent</span>
          )}
        </dd>
      </dl>
      {memoError ? (
        <Notice tone="warning" title="Native memo transaction incomplete">
          <p className="mb-2">{memoError}</p>
          <button type="button" className="btn-secondary btn-small" disabled={sendingMemo} onClick={onRetryMemo}>
            {sendingMemo ? "Retrying…" : "Retry memo transaction"}
          </button>
        </Notice>
      ) : null}
      <BadgeSnippet owner={target.owner} repo={target.repo} score={target.report.score} />
      <div>
        <Link to={verifyPath} className="btn-primary">
          Open verify page
        </Link>
      </div>
    </div>
  );
}
