import { describe, expect, it } from "vitest";
import { MAX_MEMO_BYTES, MAX_MESSAGES, sendNative } from "../src/features/wallet/sendNative.js";
import type { QorexNative } from "../src/features/wallet/qorexProvider.js";

const message = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: new Uint8Array([1, 2, 3]) };

function wallet(reply: unknown) {
  const requests: unknown[] = [];
  const native: QorexNative = {
    signAndBroadcast: async (request) => {
      requests.push(request);
      if (reply instanceof Error) throw reply;
      return reply as never;
    },
  };
  return { native, requests };
}

describe("sendNative", () => {
  it("sends the messages and the memo, and returns the hash", async () => {
    const { native, requests } = wallet({ txHash: "ABC", code: 0, height: 5 });
    const result = await sendNative({ chainId: "qorechain-diana", messages: [message], memo: "cupel:0x1", native });
    expect(result).toEqual({ txHash: "ABC", code: 0, height: 5 });
    expect(requests).toEqual([{ chainId: "qorechain-diana", messages: [message], memo: "cupel:0x1" }]);
  });

  it("refuses no messages, too many messages and a memo over 256 bytes (counted in bytes)", async () => {
    const { native, requests } = wallet({ txHash: "x", code: 0 });
    await expect(sendNative({ chainId: "c", messages: [], native })).rejects.toThrow("between 1 and 32 messages");
    await expect(
      sendNative({ chainId: "c", messages: Array(MAX_MESSAGES + 1).fill(message), native }),
    ).rejects.toThrow("between 1 and 32 messages");
    await expect(
      sendNative({ chainId: "c", messages: [message], memo: "é".repeat(MAX_MEMO_BYTES / 2 + 1), native }),
    ).rejects.toThrow("at most 256 bytes");
    expect(requests).toEqual([]);
    await expect(
      sendNative({ chainId: "c", messages: [message], memo: "a".repeat(MAX_MEMO_BYTES), native }),
    ).resolves.toBeTruthy();
  });

  it("reports a transaction the network rejected, with its log", async () => {
    const { native } = wallet({ txHash: "x", code: 5, rawLog: " insufficient funds " });
    await expect(sendNative({ chainId: "c", messages: [message], native })).rejects.toThrow(
      "The QoreChain network rejected the transaction (code 5): insufficient funds",
    );
  });

  it("says so when QoreX cannot send, and explains a refusal", async () => {
    await expect(sendNative({ chainId: "c", messages: [message], native: {} })).rejects.toThrow(
      "QoreX is not installed, or this version cannot send transactions.",
    );
    const { native } = wallet(Object.assign(new Error("no"), { code: 4001 }));
    await expect(sendNative({ chainId: "c", messages: [message], native })).rejects.toThrow(
      "You declined the request in QoreX.",
    );
  });
});
