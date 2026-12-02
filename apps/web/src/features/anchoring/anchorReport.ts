import { classifyEvmWindowRejection, type EvmWindowRejection } from "@qorechain/evm";
import {
  BaseError,
  ContractFunctionRevertedError,
  decodeEventLog,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import {
  CUPEL_REGISTRY_ABI,
  CUPEL_REGISTRY_ADDRESS,
} from "../../chain/generated/contracts.js";
import {
  ANCHOR_APPROVAL_SECONDS,
  CUPEL_COSMOS_CHAIN_ID,
  buildAnchorText,
  generateAnchorNonce,
  normalizeCommitHex,
} from "./anchorText.js";
import { qorexNative } from "../wallet/qorexProvider.js";
import { signText } from "../wallet/signText.js";
import { explainWalletError } from "../wallet/walletErrors.js";

const WINDOW_REMEDY: Record<EvmWindowRejection, string> = {
  "no-pqc-key": "Send one transaction from QoreX first to register your post-quantum key.",
  "no-window": "No EVM authorisation window covers this transaction. Approve the window prompt in QoreX and retry.",
  exhausted: "Your EVM authorisation window ran out of blocks, transactions, or value. Retry to open a new one.",
  invalid: "QoreChain refused the EVM window parameters.",
};

const CONTRACT_ERROR_MESSAGES: Record<string, string> = {
  EmptyRepo: "The repository name cannot be empty.",
  InvalidRepo: "The repository name must be lowercase owner/repo.",
  EmptyReport: "The commit and the report hash cannot be empty.",
  Expired: "The approval ran out before the transaction was sent. Please try anchoring again.",
  ExpiryTooFar: "The approval's expiry is too far ahead. Please try anchoring again.",
  ScoreOutOfRange: "The report score must be between 0 and 100.",
  NonceUsed: "That signature nonce was already used. Please try anchoring again.",
  BadSignature: "The ML-DSA-87 signature did not verify on chain.",
  BadSignatureLength: "QoreX returned a signature with an unexpected length.",
  KeyNotRegistered: "Send one transaction from QoreX first to register your post-quantum key.",
  PossessionNotProven: "Your post-quantum key on QoreChain does not have proof of possession.",
  UnsupportedAlgorithm: "Only ML-DSA-87 post-quantum keys are supported.",
  PrecompileInactive: "QoreChain's PQC precompiles are inactive on this network.",
  PrecompileCallFailed: "QoreChain's PQC precompile rejected the verification call.",
};

const REST_URL = "https://api-testnet.qore.host";

/** EIP-1193 codes QoreX uses: refused, not authorised, unsupported, unknown network. */
const WALLET_ERROR_CODES = new Set([4001, 4100, 4200, 4902]);

export interface AnchorSubmissionResult {
  txHash: Hex;
  repoId: Hex | null;
  nonce: bigint;
  gasUsed: bigint;
  /** Hash under which the explorer lists the anchor, when the lookup answered. */
  explorerHash: string | null;
}

export function formatAnchorError(error: unknown): string {
  const windowRejection = classifyEvmWindowRejection(error);
  if (windowRejection) {
    return WINDOW_REMEDY[windowRejection];
  }

  let walletError = error;
  if (error instanceof BaseError) {
    const revert = error.walk((err) => err instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const errorName = revert.data?.errorName;
      if (errorName && CONTRACT_ERROR_MESSAGES[errorName]) {
        return CONTRACT_ERROR_MESSAGES[errorName];
      }
    }
    // viem nests the wallet's coded error under its own, whose message dumps the whole request.
    const coded = error.walk((err) => WALLET_ERROR_CODES.has((err as { code?: number }).code ?? 0));
    if (!coded) return error.shortMessage;
    walletError = coded;
  }

  const explained = explainWalletError(walletError);
  if (explained.reason === "coin-118-evm-unsupported") {
    return "Anchoring needs a QoreX account imported from MetaMask; QoreChain-key accounts can't send EVM transactions yet.";
  }
  return explained.message;
}

/**
 * QoreChain's explorer lists an EVM transaction under the hash of the Cosmos transaction that
 * carries it. The lookup is a convenience, so every failure simply yields null.
 */
export async function findCosmosTxHash(
  evmHash: Hex,
  fetchFn: typeof fetch = fetch,
  attempts = 4,
  delayMs = 1500,
): Promise<string | null> {
  const query = encodeURIComponent(`ethereum_tx.ethereumTxHash='${evmHash.toLowerCase()}'`);
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetchFn(`${REST_URL}/cosmos/tx/v1beta1/txs?query=${query}`);
      const body = (await res.json()) as { tx_responses?: Array<{ txhash?: unknown }> };
      const hash = body.tx_responses?.[0]?.txhash;
      if (typeof hash === "string" && /^[0-9a-fA-F]{64}$/.test(hash)) return hash;
    } catch {
      // The node may not have indexed the transaction yet; try again.
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
}

export async function submitAnchor(args: {
  walletClient: WalletClient;
  publicClient: PublicClient;
  account: Address;
  repo: string;
  commit: string;
  reportHash: Hex;
  score: number;
  onStep?: (message: string) => void;
  fetchFn?: typeof fetch;
}): Promise<AnchorSubmissionResult> {
  const nonce = generateAnchorNonce();
  const commitHex = normalizeCommitHex(args.commit);

  try {
    // The registry judges the expiry by the chain's clock, so the approval is timed by it too.
    const { timestamp } = await args.publicClient.getBlock();
    const expiresAt = timestamp + ANCHOR_APPROVAL_SECONDS;
    const text = buildAnchorText({
      registry: CUPEL_REGISTRY_ADDRESS,
      signer: args.account,
      repo: args.repo,
      commit: commitHex,
      reportHash: args.reportHash,
      score: args.score,
      nonce,
      expiresAt,
    });

    // QoreX's documented first step for a site, before it asks the native lane to sign.
    await qorexNative()?.enable?.(CUPEL_COSMOS_CHAIN_ID);

    args.onStep?.("Step 1/3: Approve the ML-DSA-87 approval text in QoreX...");
    const signed = await signText({
      chainId: CUPEL_COSMOS_CHAIN_ID,
      signer: args.account,
      text,
    });

    const call = {
      address: CUPEL_REGISTRY_ADDRESS,
      abi: CUPEL_REGISTRY_ABI,
      functionName: "anchor",
      args: [
        args.repo.toLowerCase(),
        commitHex,
        args.reportHash,
        args.score,
        nonce,
        expiresAt,
        signed.signatureHex,
      ],
      account: args.account,
    } as const;

    // An eth_call first, so a refusal by the registry is explained before QoreX asks to send.
    args.onStep?.("Checking the signed approval against CupelRegistry...");
    await args.publicClient.simulateContract(call);

    args.onStep?.(
      "Step 2/3: Approve the EVM anchor transaction in QoreX (QoreX opens a per-transaction window for CupelRegistry and may ask for a second tap because QoreChain nodes cannot simulate token effects)...",
    );

    const txHash = await args.walletClient.writeContract({
      ...call,
      chain: args.walletClient.chain,
    });

    args.onStep?.("Waiting for testnet confirmation...");
    const receipt = await args.publicClient.waitForTransactionReceipt({ hash: txHash });
    if (receipt.status !== "success") {
      throw new Error(`The anchor transaction failed on chain, so nothing was anchored: ${txHash}`);
    }

    let repoId: Hex | null = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== CUPEL_REGISTRY_ADDRESS.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({
          abi: CUPEL_REGISTRY_ABI,
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName === "Anchored") {
          repoId = decoded.args.repoId;
          break;
        }
      } catch {
        continue;
      }
    }

    return {
      txHash,
      repoId,
      nonce,
      gasUsed: receipt.gasUsed,
      explorerHash: await findCosmosTxHash(txHash, args.fetchFn),
    };
  } catch (error) {
    throw new Error(formatAnchorError(error));
  }
}
