import { qorechainRegistry } from "@qorechain/sdk";
import { afterEach, describe, expect, it } from "vitest";
import { buildReportMemo, buildSelfSend, sendReportMemoTx } from "../src/features/anchoring/memoTx.js";

const OWNER = "0xA18BbA8C2226138Cdc76180eA931E67e93Cf1494";
const QOR = "qor15x9m4rpzycfcehrkrq82jv0x06fu79y54xv3f4";
const HASH = `0x${"ab".repeat(32)}` as const;
const page = globalThis as { qorex?: unknown };

afterEach(() => {
  delete page.qorex;
});

describe("the memo transaction", () => {
  it("is a MsgSend of 1 uqor from the account to itself", () => {
    const message = buildSelfSend(QOR);
    expect(message.typeUrl).toBe("/cosmos.bank.v1beta1.MsgSend");
    expect(qorechainRegistry().decode(message)).toMatchObject({
      fromAddress: QOR,
      toAddress: QOR,
      amount: [{ denom: "uqor", amount: "1" }],
    });
  });

  it("carries the report hash in a lowercase memo", () => {
    expect(buildReportMemo(HASH.toUpperCase().replace("0X", "0x") as `0x${string}`)).toBe(`cupel:${HASH}`);
  });

  it("goes to QoreX on the testnet's chain id with that memo", async () => {
    const requests: Array<{ chainId: string; memo: string; messages: unknown[] }> = [];
    page.qorex = {
      native: {
        signAndBroadcast: async (request: (typeof requests)[number]) => {
          requests.push(request);
          return { txHash: "FEED", code: 0 };
        },
      },
    };
    const result = await sendReportMemoTx({ ownerAddress: OWNER, reportHash: HASH });
    expect(result).toEqual({ txHash: "FEED", memo: `cupel:${HASH}`, qor1Address: QOR });
    expect(requests[0].chainId).toBe("qorechain-diana");
    expect(requests[0].memo).toBe(`cupel:${HASH}`);
    expect(requests[0].messages).toHaveLength(1);
  });
});
