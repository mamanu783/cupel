import type { StepState } from "../../ui/StatusIcon.js";
import type { AnchoredRecord, OwnershipCheckInput, VerifyReportOutcome } from "./verifyReport.js";

/** The verify page's stages, in the order it runs them. */
export type VerifyStage = "anchors" | "ownership" | "commit" | "rescan" | "done";

export type ProofStepId = "repository" | "owner" | "anchored" | "commit" | "reproduced" | "signed" | "key" | "code";

export interface ProofStep {
  id: ProofStepId;
  label: string;
  state: StepState;
  text: string;
  /** Shown for information; it never changes the verdict. */
  informational: boolean;
}

export interface ProofInput {
  /** `owner/repo` when the link names a real GitHub repository. */
  repoLabel: string;
  stage: VerifyStage;
  outcome: VerifyReportOutcome | null;
  headOwnership: OwnershipCheckInput | null;
  anchor: AnchoredRecord | null;
  /** `.cupel.json` at the anchored commit. */
  ownership: OwnershipCheckInput | null;
  onDefaultBranch: boolean | null;
  scannedFiles: number | null;
  rulesVersion: string;
  headCommit: string | null;
}

export type Verdict = "checking" | "verified" | "mismatch" | "unverifiable" | "not-anchored";

const NOT_CHECKED = "Not checked: an earlier check failed.";
const STAGE_ORDER: VerifyStage[] = ["anchors", "ownership", "commit", "rescan", "done"];

export function shortAddress(hex: string): string {
  return hex.length > 12 ? `${hex.slice(0, 6)}…${hex.slice(-4)}` : hex;
}

function shortCommit(hex: string): string {
  return hex.replace(/^0x/, "").slice(0, 7);
}

export function verdictOf(outcome: VerifyReportOutcome | null): Verdict {
  if (!outcome) return "checking";
  switch (outcome.status) {
    case "verified":
      return "verified";
    case "report-mismatch":
      return "mismatch";
    case "not-anchored":
      return "not-anchored";
    default:
      return "unverifiable";
  }
}

/**
 * Turns the verify page's real checks into the proof chain: one step per check, each with its own
 * state and words. While the page is still working, a step shows as running until its stage is done;
 * the final states come from `verifyReport`'s outcome, so the chain and the verdict always agree.
 */
export function proofSteps(input: ProofInput): ProofStep[] {
  const { outcome, anchor, headOwnership, ownership } = input;
  const reached = (stage: VerifyStage) => STAGE_ORDER.indexOf(input.stage) > STAGE_ORDER.indexOf(stage);
  const running = (stage: VerifyStage) => input.stage === stage;
  const pending = (stage: VerifyStage): StepState => (running(stage) ? "running" : "waiting");

  const step = (id: ProofStepId, label: string, state: StepState, text: string, informational = false): ProofStep => ({
    id,
    label,
    state,
    text,
    informational,
  });

  const repository = step("repository", "Repository", "pass", `github.com/${input.repoLabel}`);

  // Still working: show what has been read so far, and keep judging for the end.
  if (!outcome) {
    const headOk = Boolean(headOwnership?.found && headOwnership.ownerHex);
    const owner = reached("ownership") && headOk
      ? step("owner", "Owner named", "pass", `.cupel.json on the default branch names ${shortAddress(headOwnership!.ownerHex!)}`)
      : step("owner", "Owner named", pending("ownership"), "Checking repository ownership on the default branch…");
    const anchored = reached("ownership") && anchor
      ? step("anchored", "Anchored by that owner", "pass", `Anchored with score ${anchor.score}`)
      : step("anchored", "Anchored by that owner", pending("ownership"), "Reading the on-chain anchors…");
    const commitDone = reached("commit") && input.onDefaultBranch === true && ownership?.found;
    const commit = commitDone && anchor
      ? step("commit", "Commit is part of the repository", "pass", `Commit ${shortCommit(anchor.commit)} is on the default branch`)
      : step("commit", "Commit is part of the repository", pending("commit"), "Checking the anchored commit…");
    const reproduced = step(
      "reproduced",
      "Report reproduced",
      pending("rescan"),
      running("rescan") ? `Re-scanning the anchored commit with ${input.rulesVersion}, so nobody has to take our word for it…` : "Waiting for the re-scan",
    );
    const signed = anchor
      ? step("signed", "Signed with ML-DSA-87", "pass", "CupelRegistry checked the owner's ML-DSA-87 signature with pqcVerify when it recorded this anchor.")
      : step("signed", "Signed with ML-DSA-87", "waiting", "Waiting for the anchor");
    return [
      repository,
      owner,
      anchored,
      commit,
      reproduced,
      signed,
      step("key", "Key today", reached("commit") ? "running" : "waiting", "Checking the owner's post-quantum key…", true),
      step("code", "Code today", "waiting", "Compared with the latest commit at the end", true),
    ];
  }

  const status = outcome.status;
  const headOk = Boolean(headOwnership?.found && headOwnership.ownerHex);
  let failedAlready = false;

  // Owner named: the head of the default branch decides who owns the repository.
  let owner: ProofStep;
  if (headOk) {
    owner = step("owner", "Owner named", "pass", `.cupel.json on the default branch names ${shortAddress(headOwnership!.ownerHex!)}`);
  } else if (status === "no-ownership-file") {
    owner = step("owner", "Owner named", "fail", outcome.message);
    failedAlready = true;
  } else {
    owner = step("owner", "Owner named", "skipped", "Not checked: nothing is anchored under this name.");
  }

  // Anchored by that owner.
  let anchored: ProofStep;
  if (anchor) {
    const when = new Date(Number(anchor.anchoredAt) * 1000);
    const date = Number.isFinite(when.getTime())
      ? when.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
      : "";
    anchored = step("anchored", "Anchored by that owner", "pass", `Anchored ${date ? `${date} (your time) ` : ""}· score ${anchor.score}`);
  } else if (status === "not-anchored") {
    anchored = step("anchored", "Anchored by that owner", "info", outcome.message);
  } else {
    anchored = step("anchored", "Anchored by that owner", "skipped", failedAlready ? NOT_CHECKED : "No anchor by the owner was found.");
  }

  // The anchored commit: on the default branch, and its own .cupel.json names the same owner.
  const NOT_REACHED = "Not reached: there is no anchor to check.";
  let commit: ProofStep;
  if (!anchor || failedAlready) {
    commit = step("commit", "Commit is part of the repository", "skipped", failedAlready ? NOT_CHECKED : NOT_REACHED);
  } else if (status === "not-on-default-branch" || status === "owner-mismatch" || status === "no-ownership-file") {
    commit = step("commit", "Commit is part of the repository", "fail", outcome.message);
    failedAlready = true;
  } else {
    commit = step(
      "commit",
      "Commit is part of the repository",
      "pass",
      `Commit ${shortCommit(anchor.commit)} is on the default branch, and its .cupel.json names the same owner`,
    );
  }

  // The report: re-scanned at that commit, same hash and same score.
  let reproduced: ProofStep;
  if (!anchor || failedAlready) {
    reproduced = step("reproduced", "Report reproduced", "skipped", failedAlready ? NOT_CHECKED : NOT_REACHED);
  } else if (status === "report-mismatch") {
    reproduced = step("reproduced", "Report reproduced", "fail", outcome.message);
  } else {
    const files = input.scannedFiles === null ? "" : `${input.scannedFiles} ${input.scannedFiles === 1 ? "file" : "files"} `;
    reproduced = step("reproduced", "Report reproduced", "pass", `Re-scanned ${files}with ${input.rulesVersion}: same report hash and score`);
  }

  // The registry records nothing unless the owner's signature passes, so a record is the proof of it.
  const signed = anchor
    ? step("signed", "Signed with ML-DSA-87", "pass", "CupelRegistry checked the owner's ML-DSA-87 signature with pqcVerify when it recorded this anchor.")
    : step("signed", "Signed with ML-DSA-87", "skipped", NOT_REACHED);

  const key = !anchor
    ? step("key", "Key today", "skipped", "Not reached: there is no anchor to compare with.", true)
    : outcome.keyChanged
      ? step("key", "Key today", "warn", outcome.keyChangedMessage ?? "", true)
      : step("key", "Key today", "pass", "The owner's post-quantum key is unchanged.", true);

  const code = !anchor
    ? step("code", "Code today", "skipped", "Not reached: there is no anchor to compare with.", true)
    : outcome.changedSince
      ? step("code", "Code today", "warn", outcome.changedSinceMessage ?? "", true)
      : step("code", "Code today", "pass", "The anchored commit is still the latest.", true);

  return [repository, owner, anchored, commit, reproduced, signed, key, code];
}
