export interface AnchoredRecord {
  owner: `0x${string}`;
  commit: `0x${string}`;
  reportHash: `0x${string}`;
  score: number;
  keyHash: `0x${string}`;
  anchoredAt: bigint;
}

export interface KeyStatusInput {
  registered: boolean;
  possessionProven: boolean;
  keyHash: `0x${string}` | null;
}

export interface OwnershipCheckInput {
  found: boolean;
  ownerHex: `0x${string}` | null;
}

export interface VerifyReportInput {
  anchor: AnchoredRecord | null;
  keyStatus: KeyStatusInput | null;
  /** `.cupel.json` at the anchored commit. */
  ownership: OwnershipCheckInput | null;
  /** `.cupel.json` at the head of the default branch. */
  headOwnership: OwnershipCheckInput | null;
  /** Whether the anchored commit is the head of the default branch or one of its ancestors. */
  onDefaultBranch: boolean | null;
  reScanHash: `0x${string}` | null;
  reScanScore: number | null;
  headCommit: string | null;
}

export type VerifyStatus =
  | "not-anchored"
  | "no-ownership-file"
  | "owner-mismatch"
  | "not-on-default-branch"
  | "report-mismatch"
  | "verified";

export interface VerifyReportOutcome {
  status: VerifyStatus;
  message: string;
  changedSince: boolean;
  changedSinceMessage: string | null;
  keyChanged: boolean;
  keyChangedMessage: string | null;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function normalizeHex(hex: string): string {
  return hex.toLowerCase().replace(/^0x/, "");
}

/**
 * Anyone may anchor under any repository name, so a repository's anchor is the newest one made by the
 * account its `.cupel.json` names. The registry answers that in one read, so strangers anchoring
 * under the same name can neither hide the owner's anchor nor slow the page down. An answer that
 * names another account, or none, means the owner has not anchored.
 */
export async function findOwnerAnchor(args: {
  owner: `0x${string}` | null;
  readLatestBy: (account: `0x${string}`) => Promise<AnchoredRecord>;
}): Promise<AnchoredRecord | null> {
  const { owner, readLatestBy } = args;
  if (!owner) return null;

  const anchor = await readLatestBy(owner);
  if (anchor.anchoredAt === 0n || anchor.owner.toLowerCase() !== owner.toLowerCase()) return null;
  return anchor;
}

export function verifyReport(input: VerifyReportInput): VerifyReportOutcome {
  const { anchor, keyStatus, ownership, headOwnership, reScanHash, reScanScore, headCommit } = input;

  // Anchors exist under this name but nobody can be shown to own the repository, so none can count.
  if (!anchor && headOwnership && !headOwnership.found) {
    return {
      status: "no-ownership-file",
      message: "Add a .cupel.json file with your address to the repository, then scan again.",
      changedSince: false,
      changedSinceMessage: null,
      keyChanged: false,
      keyChangedMessage: null,
    };
  }

  if (!anchor || anchor.owner.toLowerCase() === ZERO_ADDRESS || anchor.anchoredAt === 0n) {
    return {
      status: "not-anchored",
      message: "This repository has not been anchored on QoreChain yet.",
      changedSince: false,
      changedSinceMessage: null,
      keyChanged: false,
      keyChangedMessage: null,
    };
  }

  const keyChanged = Boolean(
    !keyStatus ||
      !keyStatus.registered ||
      !keyStatus.possessionProven ||
      !keyStatus.keyHash ||
      keyStatus.keyHash.toLowerCase() !== anchor.keyHash.toLowerCase(),
  );
  const changedSince = Boolean(
    headCommit && normalizeHex(headCommit) !== normalizeHex(anchor.commit),
  );

  const outcome = (status: VerifyStatus, message: string): VerifyReportOutcome => ({
    status,
    message,
    changedSince,
    changedSinceMessage: changedSince ? "The code changed since this check." : null,
    keyChanged,
    keyChangedMessage: keyChanged
      ? "The owner's post-quantum key on QoreChain has changed since this report was anchored."
      : null,
  });

  const ownershipFailure = (file: OwnershipCheckInput | null): VerifyReportOutcome | null => {
    if (!file || !file.found || !file.ownerHex) {
      return outcome(
        "no-ownership-file",
        "Add a .cupel.json file with your address to the repository, then scan again.",
      );
    }
    if (file.ownerHex.toLowerCase() !== anchor.owner.toLowerCase()) {
      return outcome("owner-mismatch", "The .cupel.json file names a different address.");
    }
    return null;
  };

  // The default branch decides who owns the repository and which commits are part of it: GitHub
  // also serves a fork's commits, with the fork's own .cupel.json, under this repository's address.
  const headFailure = ownershipFailure(headOwnership);
  if (headFailure) return headFailure;

  if (input.onDefaultBranch !== true) {
    return outcome(
      "not-on-default-branch",
      "The anchored commit is not part of this repository's default branch.",
    );
  }

  const commitFailure = ownershipFailure(ownership);
  if (commitFailure) return commitFailure;

  if (!reScanHash || reScanHash.toLowerCase() !== anchor.reportHash.toLowerCase()) {
    return outcome("report-mismatch", "This report doesn't match the code at that commit.");
  }

  // The contract stores the score next to the report hash without recomputing it.
  if (reScanScore !== anchor.score) {
    return outcome(
      "report-mismatch",
      `This report doesn't match the code at that commit: the anchored score is ${anchor.score}, but the code scores ${reScanScore}.`,
    );
  }

  return outcome("verified", "The anchored report matches the code at the scanned commit.");
}
