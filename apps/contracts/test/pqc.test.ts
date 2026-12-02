import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { artifacts, network } from "hardhat";
import type { Address, Hex } from "viem";
import { COSMOS_CHAIN_ID, installPrecompileDoubles, registerTestSigner, signedBytes } from "./helpers/pqTestKit.js";

const TEXT = "cupel-v2|anchor|9800|hello";
const ZERO_SIG = `0x${"00".repeat(4627)}` as Hex;

async function setup(options: { doubles?: { verify?: boolean; keyStatus?: boolean } } = {}) {
  const { viem, provider } = await network.create();
  if (options.doubles !== undefined) {
    await installPrecompileDoubles(provider, artifacts, options.doubles);
  } else {
    await installPrecompileDoubles(provider, artifacts);
  }
  const [wallet] = await viem.getWalletClients();
  const harness = await viem.deployContract("PqcHarness");
  return { viem, provider, wallet, harness };
}

const asBytes = (text: string) => `0x${Buffer.from(text).toString("hex")}` as Hex;

describe("PqcSignatureCheck", () => {
  it("accepts a signature from the registered key and returns the key's hash", async () => {
    const { wallet, harness } = await setup();
    const signer = await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: 1 });
    const { signatureHex } = await signer.sign(TEXT);
    const keyHash = await harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), signatureHex]);
    assert.equal(keyHash, signer.keyHash);
  });

  it("signs the domain, the chain id and the text, in that order", () => {
    assert.equal(Buffer.from(signedBytes("qorechain-diana", "x")).toString(), "qorechain-msg-v1|qorechain-diana|x");
  });

  it("refuses a signature made for another chain id", async () => {
    const { viem, wallet, harness } = await setup();
    const signer = await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: 2 });
    const { signatureHex } = await signer.sign(TEXT, "qorechain-vladi");
    await viem.assertions.revertWithCustomError(
      harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), signatureHex]),
      harness,
      "BadSignature",
    );
  });

  it("refuses a signature of the wrong length", async () => {
    const { viem, wallet, harness } = await setup();
    await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: 3 });
    await viem.assertions.revertWithCustomErrorWithArgs(
      harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), "0x1234"]),
      harness,
      "BadSignatureLength",
      [2n],
    );
  });

  it("refuses a text that starts with a prefix QoreChain reserves", async () => {
    const { viem, wallet, harness } = await setup();
    await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: 4 });
    await viem.assertions.revertWithCustomError(
      harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes("qorechain-pqc-hybrid-v2|x"), ZERO_SIG]),
      harness,
      "ReservedPrefix",
    );
  });

  it("refuses an account with no key, a key without proof of possession and a key of another algorithm", async () => {
    const { viem, wallet, harness } = await setup();
    const signer = await registerTestSigner({
      writer: wallet,
      account: wallet.account.address,
      seed: 5,
      registered: false,
    });
    const call = () => harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), ZERO_SIG]);
    await viem.assertions.revertWithCustomError(call(), harness, "KeyNotRegistered");

    await signer.setStatus({ registered: true, possessionProven: false });
    await viem.assertions.revertWithCustomError(call(), harness, "PossessionNotProven");

    await signer.setStatus({ possessionProven: true, algorithmId: 2 });
    await viem.assertions.revertWithCustomErrorWithArgs(call(), harness, "UnsupportedAlgorithm", [2]);
  });

  it("fails closed when the key-status precompile has no code", async () => {
    const { viem, wallet, harness } = await setup({ doubles: { keyStatus: false } });
    await viem.assertions.revertWithCustomErrorWithArgs(
      harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), ZERO_SIG]),
      harness,
      "PrecompileInactive",
      ["0x0000000000000000000000000000000000000a02"],
    );
  });

  it("fails closed when the verify precompile has no code, even for a registered key", async () => {
    const { viem, wallet, harness } = await setup({ doubles: { verify: false } });
    await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: 6 });
    await viem.assertions.revertWithCustomErrorWithArgs(
      harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), ZERO_SIG]),
      harness,
      "PrecompileInactive",
      ["0x0000000000000000000000000000000000000a01"],
    );
  });

  it("refuses a signature the verify precompile does not accept", async () => {
    const { viem, wallet, harness } = await setup();
    await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: 7 });
    await viem.assertions.revertWithCustomError(
      harness.read.check([wallet.account.address, COSMOS_CHAIN_ID, asBytes(TEXT), ZERO_SIG]),
      harness,
      "BadSignature",
    );
  });
});

describe("ApprovalText", () => {
  it("writes addresses, hashes and numbers as the web app does", async () => {
    const { harness } = await setup();
    const account = "0xA18BbA8C2226138Cdc76180eA931E67e93Cf1494" as Address;
    assert.equal(await harness.read.addressText([account]), "0xa18bba8c2226138cdc76180ea931e67e93cf1494");
    assert.equal(await harness.read.addressText(["0x0000000000000000000000000000000000000000"]), `0x${"00".repeat(20)}`);
    assert.equal(await harness.read.wordText([`0x${"ab".repeat(31)}01`]), `0x${"ab".repeat(31)}01`);
    assert.equal(await harness.read.numberText([0n]), "0");
    assert.equal(await harness.read.numberText([7n]), "7");
    assert.equal(await harness.read.numberText([1796000000n]), "1796000000");
    const max = 2n ** 256n - 1n;
    assert.equal(await harness.read.numberText([max]), max.toString());
  });

  it("joins parts with one pipe and handles none or one", async () => {
    const { harness } = await setup();
    assert.equal(await harness.read.joined([["a", "b", "c"]]), "a|b|c");
    assert.equal(await harness.read.joined([["only"]]), "only");
    assert.equal(await harness.read.joined([[]]), "");
    assert.equal(await harness.read.joined([["", "x"]]), "|x");
  });
});
