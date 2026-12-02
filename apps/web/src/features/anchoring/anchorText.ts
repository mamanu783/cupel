import type { Address, Hex } from "viem";

export const CUPEL_APP_VERSION = "cupel-v2";
export const CUPEL_ANCHOR_ACTION = "anchor";
export const CUPEL_COSMOS_CHAIN_ID = "qorechain-diana";
/** QoreChain testnet's EVM chain id, as it appears in the signed text. */
export const CUPEL_EVM_CHAIN_ID = "9800";

/** How long the registry accepts a signed approval, counted from the chain's own clock. */
export const ANCHOR_APPROVAL_SECONDS = 1800n;

export interface AnchorTextParams {
  registry: Address;
  /** The account that signs and sends the anchor; the registry puts the same address in its own text. */
  signer: Address;
  repo: string;
  commit: string;
  reportHash: Hex;
  score: number;
  nonce: bigint;
  /** Unix time after which the registry refuses the approval. */
  expiresAt: bigint;
}

export function normalizeCommitHex(commit: string): Hex {
  const clean = commit.trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(clean)) {
    throw new Error(`Invalid 40-hex commit SHA: ${commit}`);
  }
  return `0x${clean}` as Hex;
}

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const WORD_RE = /^0x[0-9a-fA-F]{64}$/;
const MAX_UINT256 = (1n << 256n) - 1n;

function lowerAddress(value: string, label: string): string {
  if (!ADDRESS_RE.test(value)) throw new Error(`Invalid ${label} address: ${value}`);
  return value.toLowerCase();
}

function wholeNumber(value: bigint | number, label: string): string {
  const number = typeof value === "number" ? (Number.isSafeInteger(value) ? BigInt(value) : -1n) : value;
  if (number < 0n || number > MAX_UINT256) throw new Error(`Invalid ${label}: ${String(value)}`);
  return number.toString(10);
}

/**
 * The text the person signs, byte for byte what `CupelRegistry` rebuilds before it checks the
 * signature: `cupel-v2|anchor|9800|<registry>|<signer>|<repo>|<commit>|<report hash>|<score>|<nonce>|<expires at>`.
 */
export function buildAnchorText(params: AnchorTextParams): string {
  if (!WORD_RE.test(params.reportHash)) throw new Error(`Invalid report hash: ${params.reportHash}`);
  return [
    CUPEL_APP_VERSION,
    CUPEL_ANCHOR_ACTION,
    CUPEL_EVM_CHAIN_ID,
    lowerAddress(params.registry, "registry"),
    lowerAddress(params.signer, "signer"),
    params.repo.toLowerCase(),
    normalizeCommitHex(params.commit),
    params.reportHash.toLowerCase(),
    wholeNumber(params.score, "score"),
    wholeNumber(params.nonce, "nonce"),
    wholeNumber(params.expiresAt, "expiry"),
  ].join("|");
}

export function generateAnchorNonce(): bigint {
  const buf = new Uint8Array(8);
  crypto.getRandomValues(buf);
  let value = 0n;
  for (const byte of buf) {
    value = (value << 8n) | BigInt(byte);
  }
  return value === 0n ? 1n : value;
}
