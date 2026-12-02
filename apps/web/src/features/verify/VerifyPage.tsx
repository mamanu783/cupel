import { ArrowRight, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { createPublicClient, http, keccak256, stringToBytes, type Hex } from "viem";
import { qorechainTestnet } from "@qorechain/evm";
import {
  CUPEL_CHAIN_ID,
  CUPEL_REGISTRY_ABI,
  CUPEL_REGISTRY_ADDRESS,
} from "../../chain/generated/contracts.js";
import { readKeyStatus } from "../../chain/keyStatus.js";
import { CopyButton } from "../../ui/CopyButton.js";
import { ExplorerLink } from "../../ui/ExplorerLink.js";
import { Hash } from "../../ui/Hash.js";
import { Notice } from "../../ui/Notice.js";
import { StatusIcon } from "../../ui/StatusIcon.js";
import { BadgeSnippet } from "../badge/BadgeSnippet.js";
import { fetchOwnershipFile, OWNERSHIP_UNREADABLE_MSG } from "../ownership/cupelFile.js";
import { compareWithHead, fetchCommitRef } from "../repo-source/githubApi.js";
import { parseRepoSegments } from "../repo-source/parseRepoUrl.js";
import { buildReport, hashReport } from "../report/reportHash.js";
import { Inventory } from "../report/Inventory.js";
import { CoverageLine } from "../report/ReportView.js";
import { ScoreBar } from "../report/ScoreBar.js";
import type { Report } from "../scanner/rules/ruleTypes.js";
import { scanTree } from "../scanner/scanTree.js";
import { EvidenceLink, ProofChain } from "./ProofChain.js";
import { proofSteps, verdictOf, type ProofStepId, type VerifyStage } from "./proofSteps.js";
import { VerifyForm } from "./VerifyEntry.js";
import {
  findOwnerAnchor,
  verifyReport,
  type AnchoredRecord,
  type OwnershipCheckInput,
  type VerifyReportOutcome,
} from "./verifyReport.js";

const PUBLIC_CLIENT = createPublicClient({
  chain: qorechainTestnet,
  transport: http("https://evm-testnet.qore.host"),
});

const WRONG_NETWORK_MSG =
  "The QoreChain testnet node answered as a different network, so nothing here has been checked.";

const RULES_VERSION = "rules-v1";

interface VerifyPageState {
  loading: boolean;
  stage: VerifyStage;
  progress: string;
  error: string | null;
  anchor: AnchoredRecord | null;
  outcome: VerifyReportOutcome | null;
  report: Report | null;
  reScanHash: Hex | null;
  headCommit: string | null;
  partial: boolean;
  headOwnership: OwnershipCheckInput | null;
  ownership: OwnershipCheckInput | null;
  onDefaultBranch: boolean | null;
  scannedFiles: number | null;
}

const INITIAL_STATE: VerifyPageState = {
  loading: true,
  stage: "anchors",
  progress: "Reading the on-chain anchors...",
  error: null,
  anchor: null,
  outcome: null,
  report: null,
  reScanHash: null,
  headCommit: null,
  partial: false,
  headOwnership: null,
  ownership: null,
  onDefaultBranch: null,
  scannedFiles: null,
};

async function readLatestBy(repoId: Hex, account: Hex): Promise<AnchoredRecord> {
  const raw = await PUBLIC_CLIENT.readContract({
    address: CUPEL_REGISTRY_ADDRESS,
    abi: CUPEL_REGISTRY_ABI,
    functionName: "latestBy",
    args: [repoId, account],
  });
  return {
    owner: raw.owner,
    commit: raw.commit,
    reportHash: raw.reportHash,
    score: Number(raw.score),
    keyHash: raw.keyHash,
    anchoredAt: raw.anchoredAt,
  };
}

/** The link's own text is shown only when it is a real GitHub name; anything else is not echoed back. */
function repoLabel(owner: string, repo: string): string | null {
  try {
    const names = parseRepoSegments(owner, repo);
    return `${names.owner}/${names.repo}`;
  } catch {
    return null;
  }
}

export function VerifyPage() {
  const { owner = "", repo = "" } = useParams();
  const [state, setState] = useState<VerifyPageState>(INITIAL_STATE);
  const [attempt, setAttempt] = useState(0);
  const label = repoLabel(owner, repo);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const progress = (message: string) => {
      if (!cancelled) setState((prev) => ({ ...prev, progress: message }));
    };
    const advance = (stage: VerifyStage, found: Partial<VerifyPageState> = {}) => {
      if (!cancelled) setState((prev) => ({ ...prev, ...found, stage }));
    };
    const finish = (result: Partial<VerifyPageState>) => {
      if (!cancelled) setState({ ...INITIAL_STATE, loading: false, stage: "done", progress: "", ...result });
    };

    async function runVerification() {
      setState(INITIAL_STATE);
      let names;
      try {
        names = parseRepoSegments(owner, repo);
      } catch (err) {
        finish({ error: err instanceof Error ? err.message : "Paste a public GitHub repository link." });
        return;
      }
      const repoLower = names.fullNameLower;
      const repoId = keccak256(stringToBytes(`github.com/${repoLower}`));

      try {
        if ((await PUBLIC_CLIENT.getChainId()) !== CUPEL_CHAIN_ID) {
          throw new Error(WRONG_NETWORK_MSG);
        }
        const count = await PUBLIC_CLIENT.readContract({
          address: CUPEL_REGISTRY_ADDRESS,
          abi: CUPEL_REGISTRY_ABI,
          functionName: "anchorCount",
          args: [repoId],
        });

        advance("ownership");
        progress("Checking repository ownership on the default branch...");
        const head = count === 0n ? null : await fetchCommitRef(owner, repo, "HEAD");
        const headOwnership = head ? await fetchOwnershipFile(owner, repo, head.commit) : null;
        if (headOwnership?.unreadable) throw new Error(OWNERSHIP_UNREADABLE_MSG);
        const headOwnershipInput = headOwnership
          ? { found: headOwnership.found, ownerHex: headOwnership.ownerHex }
          : null;
        const anchor = await findOwnerAnchor({
          owner: headOwnership?.ownerHex ?? null,
          readLatestBy: (account) => readLatestBy(repoId, account),
        });

        if (!anchor || !head) {
          finish({
            headOwnership: headOwnershipInput,
            outcome: verifyReport({
              anchor: null,
              keyStatus: null,
              ownership: null,
              headOwnership: headOwnershipInput,
              onDefaultBranch: null,
              reScanHash: null,
              reScanScore: null,
              headCommit: null,
            }),
          });
          return;
        }

        const anchoredCommit = anchor.commit.toLowerCase().replace(/^0x/, "");
        advance("commit", { headOwnership: headOwnershipInput, anchor });
        progress("Checking the post-quantum key and the anchored commit...");
        const [ks, ownership, comparison] = await Promise.all([
          readKeyStatus(PUBLIC_CLIENT, anchor.owner),
          fetchOwnershipFile(owner, repo, anchoredCommit),
          anchoredCommit === head.commit
            ? { onDefaultBranch: true, treeSha: head.treeSha }
            : compareWithHead(owner, repo, anchoredCommit, head.commit),
        ]);
        if (ownership.unreadable) throw new Error(OWNERSHIP_UNREADABLE_MSG);
        const ownershipInput = { found: ownership.found, ownerHex: ownership.ownerHex };

        let report: Report | null = null;
        let partial = false;
        let scannedFiles: number | null = null;
        if (comparison.treeSha) {
          advance("rescan", { ownership: ownershipInput, onDefaultBranch: comparison.onDefaultBranch });
          progress("Re-scanning anchored commit with rules-v1...");
          const scanned = await scanTree({
            owner,
            repo,
            commit: anchoredCommit,
            treeSha: comparison.treeSha,
            signal: controller.signal,
            onStatus: progress,
          });
          partial = scanned.partial;
          scannedFiles = scanned.fetched;
          if (scanned.failed > 0) {
            throw new Error(
              "Some files could not be downloaded, so the report could not be checked. Reload the page to try again.",
            );
          }
          report = buildReport(repoLower, anchoredCommit, scanned.findings);
        }
        const reScanHash = report ? hashReport(report) : null;

        const currentKeyHash = ks.pubkey && ks.pubkey !== "0x" ? keccak256(ks.pubkey) : null;
        const outcome = verifyReport({
          anchor,
          keyStatus: {
            registered: ks.registered,
            possessionProven: ks.possessionProven,
            keyHash: currentKeyHash,
          },
          ownership: ownershipInput,
          headOwnership: headOwnershipInput,
          onDefaultBranch: comparison.onDefaultBranch,
          reScanHash,
          reScanScore: report?.score ?? null,
          headCommit: head.commit,
        });

        finish({
          anchor,
          outcome,
          report,
          reScanHash,
          headCommit: head.commit,
          partial,
          headOwnership: headOwnershipInput,
          ownership: ownershipInput,
          onDefaultBranch: comparison.onDefaultBranch,
          scannedFiles,
        });
      } catch (err) {
        finish({ error: err instanceof Error ? err.message : "Verification failed." });
      }
    }

    void runVerification();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [owner, repo, attempt]);

  if (!label) {
    return (
      <PageFrame>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Verify a badge</h1>
        <div className="card mt-6 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <StatusIcon state="fail" />
            <p className="pt-1 text-lg">
              This link doesn't name a GitHub repository. Check the address, or paste a repository link below.
            </p>
          </div>
          <div className="mt-6">
            <VerifyForm />
          </div>
        </div>
      </PageFrame>
    );
  }

  const verdict = verdictOf(state.outcome);
  const steps = proofSteps({
    repoLabel: label,
    stage: state.stage,
    outcome: state.outcome,
    headOwnership: state.headOwnership,
    anchor: state.anchor,
    ownership: state.ownership,
    onDefaultBranch: state.onDefaultBranch,
    scannedFiles: state.scannedFiles,
    rulesVersion: RULES_VERSION,
    headCommit: state.headCommit,
  });
  const pageUrl = typeof window !== "undefined" ? window.location.href : "";
  const repoUrl = `https://github.com/${label}`;

  return (
    <PageFrame>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Verify</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">
            github.com/{label}
          </h1>
        </div>
        <CopyButton text={pageUrl} label="Copy link" />
      </div>

      {state.error ? (
        <div className="card mt-8 p-6 sm:p-8">
          <Notice tone="error">{state.error}</Notice>
          <button type="button" className="btn-primary mt-2" onClick={() => setAttempt((n) => n + 1)}>
            <RotateCcw size={18} aria-hidden />
            Try again
          </button>
        </div>
      ) : (
        <>
          <VerdictCard verdict={verdict} state={state} label={label} />

          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0">
              <ProofChain steps={steps} evidence={buildEvidence(state, label, repoUrl)} />
              {state.partial ? (
                <Notice tone="warning">This repository is very large; the scan covers the first part only.</Notice>
              ) : null}
            </div>
            <OnChainCard anchor={state.anchor} />
          </div>

          {state.outcome?.changedSince ? (
            <div className="mt-6">
              <Link to={`/?repo=${encodeURIComponent(repoUrl)}`} className="btn-secondary">
                Scan the current code
                <ArrowRight size={18} aria-hidden />
              </Link>
            </div>
          ) : null}

          {state.outcome?.status === "verified" && state.report ? (
            <details className="group mt-10">
              <summary className="card flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                The anchored report
                <span className="text-sm font-normal text-muted">
                  {state.report.findings.length} {state.report.findings.length === 1 ? "finding" : "findings"} · show
                </span>
              </summary>
              <div className="mt-6 flex flex-col gap-6">
                <CoverageLine files={state.scannedFiles ?? undefined} commit={state.report.commit} rulesVersion={state.report.rulesVersion} />
                <Inventory report={state.report} />
              </div>
            </details>
          ) : null}

          {state.anchor && state.outcome?.status === "verified" ? (
            <div className="mt-8">
              <BadgeSnippet owner={owner} repo={repo} score={state.anchor.score} />
            </div>
          ) : null}

          {state.anchor && state.outcome ? <PlainRecord state={state} /> : null}
        </>
      )}
    </PageFrame>
  );
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-8 sm:pt-12">{children}</div>;
}

const VERDICT_COPY = {
  checking: { title: "Checking…", state: "running", fill: "bg-paper" },
  verified: { title: "Verified", state: "pass", fill: "bg-lime" },
  mismatch: { title: "Doesn't match", state: "fail", fill: "bg-danger" },
  unverifiable: { title: "Can't be verified", state: "fail", fill: "bg-danger" },
  "not-anchored": { title: "Not anchored yet", state: "info", fill: "bg-mist" },
} as const;

function VerdictCard({ verdict, state, label }: { verdict: ReturnType<typeof verdictOf>; state: VerifyPageState; label: string }) {
  const copy = VERDICT_COPY[verdict];
  const scanUrl = `/?repo=${encodeURIComponent(`https://github.com/${label}`)}`;
  return (
    <section aria-labelledby="verdict-title" className="card mt-8 overflow-hidden">
      <div className={`flex items-center gap-3 border-b border-ink px-6 py-4 sm:px-8 ${copy.fill}`}>
        <StatusIcon state={copy.state} />
        <h2 id="verdict-title" className="text-2xl font-bold">
          {copy.title}
        </h2>
      </div>
      <div className="flex flex-col gap-5 px-6 py-6 sm:px-8" role="status" aria-live="polite">
        {verdict === "checking" ? (
          <p className="text-muted">{state.progress.replace(/\.\.\.$/, "…")}</p>
        ) : (
          <p className="text-lg">{state.outcome?.message}</p>
        )}
        {state.anchor && (verdict === "verified" || verdict === "mismatch") ? (
          <div className="max-w-xl">
            <ScoreBar score={state.anchor.score} label="Anchored score" compact={verdict !== "verified"} />
          </div>
        ) : null}
        {verdict === "mismatch" ? (
          <p className="text-sm">
            Badge images can be edited by anyone. This page shows only what the owner anchored on QoreChain.
          </p>
        ) : null}
        {verdict === "not-anchored" ? (
          <div className="flex flex-col gap-3 rounded-control border border-ink bg-mist p-4 sm:flex-row sm:items-center sm:justify-between">
            <p>Owners anchor a report after scanning. Want to see what Cupel finds here?</p>
            <Link to={scanUrl} className="btn-primary shrink-0">
              Scan it now
              <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function OnChainCard({ anchor }: { anchor: AnchoredRecord | null }) {
  return (
    <aside aria-labelledby="onchain-title" className="h-fit rounded-card border border-ink bg-ink p-6 text-paper on-dark">
      <h2 id="onchain-title" className="eyebrow text-lime">
        On chain
      </h2>
      <dl className="mt-4 flex flex-col gap-3 text-sm">
        <div>
          <dt className="text-muted-on-dark">Registry</dt>
          <dd className="font-mono">{CUPEL_REGISTRY_ADDRESS.slice(0, 6)}…{CUPEL_REGISTRY_ADDRESS.slice(-4)}</dd>
        </div>
        <div>
          <dt className="text-muted-on-dark">Network</dt>
          <dd>QoreChain testnet · chain 9800</dd>
        </div>
        {anchor ? (
          <>
            <div>
              <dt className="text-muted-on-dark">Owner</dt>
              <dd className="font-mono">{anchor.owner.slice(0, 6)}…{anchor.owner.slice(-4)}</dd>
            </div>
            <div>
              <dt className="text-muted-on-dark">Key hash at anchoring</dt>
              <dd className="font-mono">{anchor.keyHash.slice(0, 6)}…{anchor.keyHash.slice(-4)}</dd>
            </div>
          </>
        ) : null}
      </dl>
      <p className="mt-4 text-sm">
        <a
          href={`https://explore.qore.network/address/${CUPEL_REGISTRY_ADDRESS}`}
          target="_blank"
          rel="noreferrer"
          className="link text-lime hover:text-ink"
        >
          Registry on the explorer
        </a>{" "}
        <span className="text-muted-on-dark">(switch the explorer to Testnet)</span>
      </p>
    </aside>
  );
}

function buildEvidence(state: VerifyPageState, label: string, repoUrl: string): Partial<Record<ProofStepId, React.ReactNode>> {
  const { anchor, headCommit, reScanHash } = state;
  const evidence: Partial<Record<ProofStepId, React.ReactNode>> = {
    repository: <EvidenceLink href={repoUrl}>github.com/{label}</EvidenceLink>,
  };
  if (state.headOwnership?.ownerHex && headCommit) {
    evidence.owner = (
      <div className="flex flex-col gap-2">
        <span>Account named on the default branch:</span>
        <Hash value={state.headOwnership.ownerHex} label="owner address" full />
        <EvidenceLink href={`${repoUrl}/blob/${headCommit}/.cupel.json`}>.cupel.json at {headCommit.slice(0, 7)}</EvidenceLink>
      </div>
    );
  }
  if (anchor) {
    const at = new Date(Number(anchor.anchoredAt) * 1000);
    const commit = anchor.commit.replace(/^0x/, "");
    evidence.anchored = (
      <div className="flex flex-col gap-2">
        <span>
          Recorded at {Number.isFinite(at.getTime()) ? at.toISOString().replace("T", " ").slice(0, 16) : "—"} UTC by
        </span>
        <Hash value={anchor.owner} label="anchoring account" full />
        <ExplorerLink path={`address/${CUPEL_REGISTRY_ADDRESS}`} label="CupelRegistry on the explorer" />
      </div>
    );
    evidence.commit = (
      <div className="flex flex-col gap-2">
        <Hash value={commit} label="anchored commit" full />
        <EvidenceLink href={`${repoUrl}/tree/${commit}`}>The commit on GitHub</EvidenceLink>
      </div>
    );
    evidence.reproduced = (
      <div className="flex flex-col gap-3">
        <div>
          <div className="font-medium">Anchored report hash</div>
          <Hash value={anchor.reportHash} label="anchored report hash" full />
        </div>
        <div>
          <div className="font-medium">Re-scanned report hash ({RULES_VERSION})</div>
          {reScanHash ? <Hash value={reScanHash} label="re-scanned report hash" full /> : <span>Not computed</span>}
        </div>
        {state.report ? (
          <div>
            Anchored score {anchor.score}; re-scan scores {state.report.score}.
          </div>
        ) : null}
      </div>
    );
    evidence.signed = (
      <div className="flex flex-col gap-2">
        <span>
          The registry stores an anchor only after QoreChain's built-in signature check (pqcVerify) accepts the
          owner's ML-DSA-87 signature over this repository, commit, report hash and score. Key hash at that time:
        </span>
        <Hash value={anchor.keyHash} label="key hash" full />
      </div>
    );
    if (headCommit) {
      evidence.code = (
        <div className="flex flex-col gap-2">
          <span>
            Anchored <code>{commit.slice(0, 7)}</code> · latest <code>{headCommit.slice(0, 7)}</code>
          </span>
          {commit !== headCommit ? (
            <EvidenceLink href={`${repoUrl}/compare/${commit}...${headCommit}`}>Compare on GitHub</EvidenceLink>
          ) : null}
        </div>
      );
    }
  }
  return evidence;
}

/** The record as plain fields, for auditors who want the raw values. */
function PlainRecord({ state }: { state: VerifyPageState }) {
  const { anchor } = state;
  if (!anchor) return null;
  return (
    <details className="group mt-8">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
        Show as plain record
      </summary>
      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 rounded-control border border-ink bg-mist p-4 font-mono text-[13px] [overflow-wrap:anywhere] sm:grid-cols-[max-content_1fr]">
        <dt className="font-sans font-medium">Anchored score</dt>
        <dd>{anchor.score} / 100</dd>
        <dt className="font-sans font-medium">Owner</dt>
        <dd>{anchor.owner}</dd>
        <dt className="font-sans font-medium">Anchored commit</dt>
        <dd>{anchor.commit.replace(/^0x/, "")}</dd>
        {state.headCommit ? (
          <>
            <dt className="font-sans font-medium">Current HEAD</dt>
            <dd>{state.headCommit}</dd>
          </>
        ) : null}
        <dt className="font-sans font-medium">Anchored report hash</dt>
        <dd>{anchor.reportHash}</dd>
        {state.reScanHash ? (
          <>
            <dt className="font-sans font-medium">Re-scanned report hash (rules-v1)</dt>
            <dd>{state.reScanHash}</dd>
          </>
        ) : null}
        <dt className="font-sans font-medium">Key hash at anchoring</dt>
        <dd>{anchor.keyHash}</dd>
        <dt className="font-sans font-medium">Registry contract</dt>
        <dd>{CUPEL_REGISTRY_ADDRESS}</dd>
      </dl>
    </details>
  );
}
