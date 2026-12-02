import { bank, qorechainRegistry } from "@qorechain/sdk";
import type { Address, Hex } from "viem";
import { toQorAddress } from "../wallet/addresses.js";
import { sendNative, type NativeMessage } from "../wallet/sendNative.js";
import { CUPEL_COSMOS_CHAIN_ID } from "./anchorText.js";

export interface MemoTxResult {
  txHash: string;
  memo: string;
  qor1Address: string;
}

export function buildReportMemo(reportHash: Hex): string {
  return `cupel:${reportHash.toLowerCase()}`;
}

/** One `MsgSend` of 1 uqor from the account to itself; the memo is what carries the report hash. */
export function buildSelfSend(qor1: string): NativeMessage {
  const message = bank.send({
    fromAddress: qor1,
    toAddress: qor1,
    amount: [{ denom: "uqor", amount: "1" }],
  });
  return { typeUrl: message.typeUrl, value: qorechainRegistry().encode(message) };
}

export async function sendReportMemoTx(args: {
  ownerAddress: Address | string;
  reportHash: Hex;
}): Promise<MemoTxResult> {
  const qor1 = toQorAddress(args.ownerAddress);
  const memo = buildReportMemo(args.reportHash);
  const msg = buildSelfSend(qor1);

  const res = await sendNative({
    chainId: CUPEL_COSMOS_CHAIN_ID,
    messages: [msg],
    memo,
  });

  return {
    txHash: res.txHash,
    memo,
    qor1Address: qor1,
  };
}
