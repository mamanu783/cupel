import { compareWithHead, fetchCommitRef } from "../repo-source/githubApi.js";
import { rawFileUrl } from "../repo-source/rawFiles.js";
import { toEvmAddress } from "../wallet/addresses.js";
import { BodyTooLargeError, readTextLimited } from "../repo-source/readLimited.js";

export interface OwnershipResult {
  found: boolean;
  ownerRaw: string | null;
  ownerHex: `0x${string}` | null;
  error: string | null;
  /** True when GitHub could not be asked, so nothing is known about the file either way. */
  unreadable?: boolean;
}

/** An ownership file is a few dozen bytes; anything near this size is not one. */
export const MAX_OWNERSHIP_FILE_BYTES = 64 * 1024;
const OWNERSHIP_FETCH_TIMEOUT_MS = 30_000;

export const NO_OWNERSHIP_FILE_MSG =
  "Add a .cupel.json file with your address to the repository, then scan again.";
export const OWNERSHIP_UNREADABLE_MSG =
  "Couldn't read the repository's .cupel.json from GitHub just now, so nothing has been checked. Try again in a minute.";
export const OWNER_MISMATCH_MSG = "The .cupel.json file names a different address.";
export const NOT_ON_DEFAULT_BRANCH_MSG =
  "Only a commit on the repository's default branch can be anchored.";

export function parseCupelJson(content: string): OwnershipResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return {
      found: false,
      ownerRaw: null,
      ownerHex: null,
      error: NO_OWNERSHIP_FILE_MSG,
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { found: false, ownerRaw: null, ownerHex: null, error: NO_OWNERSHIP_FILE_MSG };
  }

  const record = parsed as { cupel?: unknown; owner?: unknown };
  if (record.cupel !== 1 || typeof record.owner !== "string" || !record.owner.trim()) {
    return { found: false, ownerRaw: null, ownerHex: null, error: NO_OWNERSHIP_FILE_MSG };
  }

  const ownerRaw = record.owner.trim();
  try {
    const hex = toEvmAddress(ownerRaw).toLowerCase() as `0x${string}`;
    return { found: true, ownerRaw, ownerHex: hex, error: null };
  } catch {
    return { found: false, ownerRaw, ownerHex: null, error: NO_OWNERSHIP_FILE_MSG };
  }
}

export async function fetchOwnershipFile(
  owner: string,
  repo: string,
  commit: string,
  fetchFn: typeof fetch = fetch,
): Promise<OwnershipResult> {
  const url = rawFileUrl(owner, repo, commit, ".cupel.json");
  const missing: OwnershipResult = {
    found: false,
    ownerRaw: null,
    ownerHex: null,
    error: NO_OWNERSHIP_FILE_MSG,
    unreadable: false,
  };
  const unreadable: OwnershipResult = {
    found: false,
    ownerRaw: null,
    ownerHex: null,
    error: OWNERSHIP_UNREADABLE_MSG,
    unreadable: true,
  };

  const attempt = new AbortController();
  const timer = setTimeout(() => attempt.abort(), OWNERSHIP_FETCH_TIMEOUT_MS);
  try {
    const res = await fetchFn(url, { method: "GET", signal: attempt.signal });
    if (res.status === 404) return missing;
    if (!res.ok) return unreadable;
    return { ...parseCupelJson(await readTextLimited(res, MAX_OWNERSHIP_FILE_BYTES)), unreadable: false };
  } catch (error) {
    return error instanceof BodyTooLargeError ? missing : unreadable;
  } finally {
    clearTimeout(timer);
  }
}

export function checkOwnerMatches(
  ownership: OwnershipResult,
  connectedAddress: string,
): { ok: boolean; message: string | null } {
  if (ownership.unreadable) {
    return { ok: false, message: OWNERSHIP_UNREADABLE_MSG };
  }
  if (!ownership.found || !ownership.ownerHex) {
    return { ok: false, message: NO_OWNERSHIP_FILE_MSG };
  }
  const connectedHex = toEvmAddress(connectedAddress).toLowerCase();
  if (ownership.ownerHex.toLowerCase() !== connectedHex) {
    return { ok: false, message: OWNER_MISMATCH_MSG };
  }
  return { ok: true, message: null };
}

/**
 * Whether `account` may anchor a report for `commit`: `.cupel.json` must name it at that commit and
 * on the default branch, and the commit must belong to the default branch's history.
 */
export async function checkAnchorRights(args: {
  owner: string;
  repo: string;
  commit: string;
  account: string;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; message: string | null }> {
  const { owner, repo, commit, account, fetchFn = fetch } = args;
  const head = await fetchCommitRef(owner, repo, "HEAD", fetchFn);

  for (const ref of new Set([commit, head.commit])) {
    const match = checkOwnerMatches(await fetchOwnershipFile(owner, repo, ref, fetchFn), account);
    if (!match.ok) return match;
  }

  if (commit !== head.commit) {
    const comparison = await compareWithHead(owner, repo, commit, head.commit, fetchFn);
    if (!comparison.onDefaultBranch) return { ok: false, message: NOT_ON_DEFAULT_BRANCH_MSG };
  }
  return { ok: true, message: null };
}
