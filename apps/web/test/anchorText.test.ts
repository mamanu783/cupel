import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { submitAnchor } from "../src/features/anchoring/anchorReport.js";
import { buildAnchorText } from "../src/features/anchoring/anchorText.js";

const vector = JSON.parse(readFileSync(new URL("./vectors/anchorText.json", import.meta.url), "utf8")) as {
  registry: `0x${string}`;
  signer: `0x${string}`;
  repo: string;
  commit: `0x${string}`;
  reportHash: `0x${string}`;
  score: number;
  nonce: string;
  expiresAt: string;
  text: string;
};

const SHARED_ANCHOR_VECTOR = {
  ...vector,
  nonce: BigInt(vector.nonce),
  expiresAt: BigInt(vector.expiresAt),
  expectedText: vector.text,
};

describe("anchorText", () => {
  it("matches the shared CupelRegistry contract test vector byte for byte", () => {
    const built = buildAnchorText({
      registry: SHARED_ANCHOR_VECTOR.registry,
      signer: SHARED_ANCHOR_VECTOR.signer,
      expiresAt: SHARED_ANCHOR_VECTOR.expiresAt,
      repo: SHARED_ANCHOR_VECTOR.repo,
      commit: SHARED_ANCHOR_VECTOR.commit,
      reportHash: SHARED_ANCHOR_VECTOR.reportHash,
      score: SHARED_ANCHOR_VECTOR.score,
      nonce: SHARED_ANCHOR_VECTOR.nonce,
    });
    expect(built).toBe(SHARED_ANCHOR_VECTOR.expectedText);
  });

  it("normalizes uppercase commit and mixed-case repo/registry to lowercase", () => {
    const built = buildAnchorText({
      registry: "0x0000000000000000000000000000000000001234",
      signer: "0x0000000000000000000000000000000000005678",
      expiresAt: 1796000000n,
      repo: "MetaMask/Eth-Sig-Util",
      commit: "9E0CDC2BE912415E0CC9159B52D26DB76FFE99B0",
      reportHash: SHARED_ANCHOR_VECTOR.reportHash,
      score: SHARED_ANCHOR_VECTOR.score,
      nonce: SHARED_ANCHOR_VECTOR.nonce,
    });
    expect(built).toBe(SHARED_ANCHOR_VECTOR.expectedText);
  });

  it("names the signer: another account's text differs", () => {
    const other = buildAnchorText({
      registry: SHARED_ANCHOR_VECTOR.registry,
      signer: "0x0000000000000000000000000000000000009999",
      expiresAt: SHARED_ANCHOR_VECTOR.expiresAt,
      repo: SHARED_ANCHOR_VECTOR.repo,
      commit: SHARED_ANCHOR_VECTOR.commit,
      reportHash: SHARED_ANCHOR_VECTOR.reportHash,
      score: SHARED_ANCHOR_VECTOR.score,
      nonce: SHARED_ANCHOR_VECTOR.nonce,
    });
    expect(other).not.toBe(SHARED_ANCHOR_VECTOR.expectedText);
    expect(other).toContain("|0x0000000000000000000000000000000000009999|");
  });

  it("names the expiry: a later expiry gives different text", () => {
    const later = buildAnchorText({
      registry: SHARED_ANCHOR_VECTOR.registry,
      signer: SHARED_ANCHOR_VECTOR.signer,
      expiresAt: SHARED_ANCHOR_VECTOR.expiresAt + 1n,
      repo: SHARED_ANCHOR_VECTOR.repo,
      commit: SHARED_ANCHOR_VECTOR.commit,
      reportHash: SHARED_ANCHOR_VECTOR.reportHash,
      score: SHARED_ANCHOR_VECTOR.score,
      nonce: SHARED_ANCHOR_VECTOR.nonce,
    });
    expect(later.endsWith("|1796000001")).toBe(true);
  });
});

describe("anchor text inputs", () => {
  const base = {
    registry: SHARED_ANCHOR_VECTOR.registry,
    signer: SHARED_ANCHOR_VECTOR.signer,
    repo: SHARED_ANCHOR_VECTOR.repo,
    commit: SHARED_ANCHOR_VECTOR.commit,
    reportHash: SHARED_ANCHOR_VECTOR.reportHash,
    score: 76,
    nonce: 42n,
    expiresAt: 1796000000n,
  };

  it.each([
    ["registry", { registry: "0x12" }],
    ["signer", { signer: "qor1abc" }],
    ["report hash", { reportHash: "0x1234" }],
    ["commit", { commit: "xyz" }],
    ["score", { score: -1 }],
    ["score", { score: 1.5 }],
    ["nonce", { nonce: -1n }],
    ["nonce", { nonce: 1n << 256n }],
    ["expiry", { expiresAt: -5n }],
  ])("refuses a bad %s", (_label, change) => {
    expect(() => buildAnchorText({ ...base, ...change } as never)).toThrow();
  });

  it("accepts the largest number the registry can read", () => {
    const text = buildAnchorText({ ...base, nonce: (1n << 256n) - 1n });
    expect(text).toContain(`|${((1n << 256n) - 1n).toString()}|`);
  });

  it("stays well inside what QoreX signs and starts with a domain of its own", () => {
    const text = buildAnchorText(base);
    expect(new TextEncoder().encode(text).length).toBeLessThan(4096);
    expect(text.startsWith("cupel-v2|")).toBe(true);
    expect(text.startsWith("qorechain-")).toBe(false);
  });
});

describe("submitAnchor", () => {
  const COSMOS_HASH = "AB".repeat(32);
  const page = globalThis as { qorex?: unknown };

  afterEach(() => {
    delete page.qorex;
  });

  /** A wallet, a node and a REST lookup that record what the app asks of them, in order. */
  function run(options: { receipt?: "success" | "reverted"; refusal?: Error } = {}) {
    const steps: string[] = [];
    const signed: unknown[][] = [];
    const sent: unknown[][] = [];
    page.qorex = {
      native: {
        enable: async (chainId: string) => {
          steps.push(`enable ${chainId}`);
        },
        signArbitrary: async (...args: unknown[]) => {
          steps.push("sign");
          signed.push(args);
          return { pq: { signature: Buffer.alloc(4627).toString("base64") } };
        },
      },
    };
    const publicClient = {
      getBlock: async () => ({ timestamp: 1_796_000_000n }),
      simulateContract: async () => {
        steps.push("simulate");
        if (options.refusal) throw options.refusal;
      },
      waitForTransactionReceipt: async () => ({
        status: options.receipt ?? "success",
        gasUsed: 400000n,
        logs: [],
      }),
    };
    const walletClient = {
      writeContract: async (call: { args: unknown[] }) => {
        steps.push("send");
        sent.push(call.args);
        return `0x${"cd".repeat(32)}`;
      },
    };
    const result = submitAnchor({
      walletClient: walletClient as never,
      publicClient: publicClient as never,
      account: "0x1111111111111111111111111111111111111111",
      repo: SHARED_ANCHOR_VECTOR.repo,
      commit: SHARED_ANCHOR_VECTOR.commit,
      reportHash: SHARED_ANCHOR_VECTOR.reportHash,
      score: SHARED_ANCHOR_VECTOR.score,
      fetchFn: (async () =>
        Response.json({ tx_responses: [{ txhash: COSMOS_HASH }] })) as unknown as typeof fetch,
    });
    return { result, steps, signed, sent };
  }

  it("connects, signs, checks and sends, then returns the explorer's transaction hash", async () => {
    const { result, steps } = run();
    expect((await result).explorerHash).toBe(COSMOS_HASH);
    expect(steps).toEqual(["enable qorechain-diana", "sign", "simulate", "send"]);
  });

  it("signs text that names the account and an expiry half an hour after the chain's own time", async () => {
    const { result, signed, sent } = run();
    await result;
    const signedText = JSON.stringify(signed[0]);
    expect(signedText).toContain(
      "|0x1111111111111111111111111111111111111111|metamask/eth-sig-util|",
    );
    expect(signedText.endsWith('1796001800"]') || signedText.includes("|1796001800")).toBe(true);
    expect(sent[0]?.[5]).toBe(1_796_001_800n);
  });

  it("does not sign when the chain's time cannot be read", async () => {
    const steps: string[] = [];
    page.qorex = {
      native: { enable: async () => void steps.push("enable"), signArbitrary: async () => void steps.push("sign") },
    };
    const publicClient = {
      getBlock: async () => {
        throw new Error("node down");
      },
    };
    await expect(
      submitAnchor({
        walletClient: {} as never,
        publicClient: publicClient as never,
        account: "0x1111111111111111111111111111111111111111",
        repo: SHARED_ANCHOR_VECTOR.repo,
        commit: SHARED_ANCHOR_VECTOR.commit,
        reportHash: SHARED_ANCHOR_VECTOR.reportHash,
        score: SHARED_ANCHOR_VECTOR.score,
      }),
    ).rejects.toThrow();
    expect(steps).not.toContain("sign");
  });

  it("reports an anchor transaction that reverted on chain as a failure", async () => {
    await expect(run({ receipt: "reverted" }).result).rejects.toThrow(
      "The anchor transaction failed on chain, so nothing was anchored",
    );
  });

  it("does not ask the wallet to send an anchor the registry would refuse", async () => {
    const { result, steps } = run({ refusal: new Error("refused by the registry") });
    await expect(result).rejects.toThrow("refused by the registry");
    expect(steps).not.toContain("send");
  });
});
