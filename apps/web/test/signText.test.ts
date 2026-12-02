import { describe, expect, it } from "vitest";
import {
  checkSignableText,
  MAX_SIGNED_TEXT_BYTES,
  postQuantumSignature,
  signText,
} from "../src/features/wallet/signText.js";
import type { QorexNative } from "../src/features/wallet/qorexProvider.js";

const SIGNER = "0xA18BbA8C2226138Cdc76180eA931E67e93Cf1494";
const QOR = "qor15x9m4rpzycfcehrkrq82jv0x06fu79y54xv3f4";
const b64 = (bytes: number) => Buffer.alloc(bytes, 7).toString("base64");

function wallet(reply: unknown) {
  const calls: unknown[][] = [];
  const native: QorexNative = {
    signArbitrary: async (...args) => {
      calls.push(args);
      return reply;
    },
  };
  return { native, calls };
}

describe("what may be signed", () => {
  it("refuses empty text, text over 4,096 bytes and a reserved start", () => {
    expect(() => checkSignableText("")).toThrow("between 1 and 4096 bytes");
    expect(() => checkSignableText("a".repeat(MAX_SIGNED_TEXT_BYTES + 1))).toThrow("between 1 and 4096 bytes");
    expect(() => checkSignableText("é".repeat(2049))).toThrow("between 1 and 4096 bytes");
    expect(() => checkSignableText("qorechain-msg-v1|x")).toThrow("signing domain");
    expect(() => checkSignableText("a".repeat(MAX_SIGNED_TEXT_BYTES))).not.toThrow();
    expect(() => checkSignableText("cupel-v2|anchor")).not.toThrow();
  });
});

describe("the post-quantum signature in a reply", () => {
  it("is the 4,627 bytes under pq.signature, as hex", () => {
    const hex = postQuantumSignature({ pq: { signature: b64(4627) } });
    expect(hex).toBe(`0x${"07".repeat(4627)}`);
  });

  it.each([null, {}, { pq: {} }, { pq: { signature: "" } }, { pq: { signature: 5 } }])("refuses %j", (reply) => {
    expect(() => postQuantumSignature(reply)).toThrow("did not return a post-quantum signature");
  });

  it("refuses the wrong length and bad base64", () => {
    expect(() => postQuantumSignature({ pq: { signature: b64(4626) } })).toThrow("4626 bytes");
    expect(() => postQuantumSignature({ pq: { signature: "***" } })).toThrow("not valid base64");
  });
});

describe("signText", () => {
  it("asks QoreX with the chain id, the signer's qor1 address and the text", async () => {
    const { native, calls } = wallet({ pq: { signature: b64(4627) } });
    const signed = await signText({ chainId: "qorechain-diana", signer: SIGNER, text: "cupel-v2|anchor", native });
    expect(calls).toEqual([["qorechain-diana", QOR, "cupel-v2|anchor"]]);
    expect(signed.signatureHex.length).toBe(2 + 4627 * 2);
    expect(signed.text).toBe("cupel-v2|anchor");
  });

  it("does not ask QoreX to sign what may not be signed", async () => {
    const { native, calls } = wallet({ pq: { signature: b64(4627) } });
    await expect(signText({ chainId: "c", signer: SIGNER, text: "qorechain-x", native })).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  it("says so when QoreX is missing or cannot sign text", async () => {
    await expect(signText({ chainId: "c", signer: SIGNER, text: "x", native: {} })).rejects.toThrow(
      "QoreX is not installed, or this version cannot sign text.",
    );
  });

  it("explains a refusal", async () => {
    const native: QorexNative = {
      signArbitrary: async () => {
        throw { code: 4001 };
      },
    };
    await expect(signText({ chainId: "c", signer: SIGNER, text: "x", native })).rejects.toThrow(
      "You declined the request in QoreX.",
    );
  });

  it("refuses a signer that is not a QoreChain address", async () => {
    await expect(signText({ chainId: "c", signer: "0x12", text: "x", native: wallet({}).native })).rejects.toThrow();
  });
});
