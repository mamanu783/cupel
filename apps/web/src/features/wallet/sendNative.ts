import { qorexNative, type QorexNative } from "./qorexProvider.js";
import { explainWalletError, WalletError } from "./walletErrors.js";

/** QoreX takes a memo of up to 256 bytes and up to 32 messages in one transaction. */
export const MAX_MEMO_BYTES = 256;
export const MAX_MESSAGES = 32;

export interface NativeMessage {
  typeUrl: string;
  value: Uint8Array;
}

export interface NativeSendResult {
  txHash: string;
  code: number;
  height?: number | string;
}

/** Sends native messages through QoreX, which adds the hybrid signature. A non-zero code is an error. */
export async function sendNative(args: {
  chainId: string;
  messages: readonly NativeMessage[];
  memo?: string;
  native?: QorexNative;
}): Promise<NativeSendResult> {
  if (args.messages.length === 0 || args.messages.length > MAX_MESSAGES) {
    throw new WalletError(`Send between 1 and ${MAX_MESSAGES} messages in one transaction.`);
  }
  const memo = args.memo ?? "";
  const memoBytes = new TextEncoder().encode(memo).length;
  if (memoBytes > MAX_MEMO_BYTES) {
    throw new WalletError(`A transaction memo can be at most ${MAX_MEMO_BYTES} bytes; this one is ${memoBytes}.`);
  }
  const native = args.native ?? qorexNative();
  if (!native || typeof native.signAndBroadcast !== "function") {
    throw new WalletError("QoreX is not installed, or this version cannot send transactions.");
  }

  let reply;
  try {
    reply = await native.signAndBroadcast({ chainId: args.chainId, messages: args.messages, memo });
  } catch (error) {
    throw explainWalletError(error);
  }
  if (reply.code !== 0) {
    const detail = reply.rawLog?.trim() ? `: ${reply.rawLog.trim()}` : "";
    throw new WalletError(`The QoreChain network rejected the transaction (code ${reply.code})${detail}`, {
      code: reply.code,
    });
  }
  return { txHash: reply.txHash, code: reply.code, height: reply.height };
}
