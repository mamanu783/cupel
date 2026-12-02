import { describe, expect, it } from "vitest";
import { encodeFunctionData, encodeAbiParameters, parseAbi, type Hex } from "viem";
import { KEY_STATUS_PRECOMPILE, KeyStatusInactiveError, readKeyStatus } from "../src/chain/keyStatus.js";

const ACCOUNT = "0xA18BbA8C2226138Cdc76180eA931E67e93Cf1494" as const;
const KEY = `0x${"ab".repeat(2592)}` as Hex;

const answer = (registered: boolean, algorithmId: number, pubkey: Hex, proven: boolean) =>
  encodeAbiParameters(
    [{ type: "bool" }, { type: "uint8" }, { type: "bytes" }, { type: "bool" }],
    [registered, algorithmId, pubkey, proven],
  );

describe("readKeyStatus", () => {
  it("asks the lowercase precompile address about the account", async () => {
    const calls: Array<{ to: string; data: Hex }> = [];
    await readKeyStatus(
      {
        call: async (args) => {
          calls.push(args);
          return { data: answer(false, 0, "0x", false) };
        },
      },
      ACCOUNT,
    );
    expect(KEY_STATUS_PRECOMPILE).toBe("0x0000000000000000000000000000000000000a02");
    expect(calls[0].to).toBe(KEY_STATUS_PRECOMPILE);
    expect(calls[0].data).toBe(
      encodeFunctionData({
        abi: parseAbi(["function pqcKeyStatus(address account) view returns (bool, uint8, bytes, bool)"]),
        functionName: "pqcKeyStatus",
        args: [ACCOUNT],
      }),
    );
  });

  it("reads a registered, proven key", async () => {
    const status = await readKeyStatus({ call: async () => ({ data: answer(true, 1, KEY, true) }) }, ACCOUNT);
    expect(status).toEqual({ registered: true, algorithmId: 1, pubkey: KEY, possessionProven: true });
  });

  it("reads an account with no key as unregistered", async () => {
    const status = await readKeyStatus({ call: async () => ({ data: answer(false, 0, "0x", false) }) }, ACCOUNT);
    expect(status.registered).toBe(false);
  });

  it.each([{ data: "0x" as Hex }, { data: undefined }, {}])("fails closed on an empty answer: %j", async (reply) => {
    await expect(readKeyStatus({ call: async () => reply }, ACCOUNT)).rejects.toBeInstanceOf(KeyStatusInactiveError);
  });

  it("does not hide a failed call as an answer", async () => {
    await expect(
      readKeyStatus(
        {
          call: async () => {
            throw new Error("node down");
          },
        },
        ACCOUNT,
      ),
    ).rejects.toThrow("node down");
  });

  it("refuses an answer that is not four values", async () => {
    await expect(readKeyStatus({ call: async () => ({ data: "0x1234" }) }, ACCOUNT)).rejects.toThrow();
  });
});
