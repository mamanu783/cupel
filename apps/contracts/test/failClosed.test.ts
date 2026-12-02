import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { KEY_STATUS_PRECOMPILE as PQC_KEY_STATUS_ADDRESS } from "./helpers/pqTestKit.js";
import type { Hex } from "viem";

describe("CupelRegistry fail-closed when precompiles are inactive", async () => {
  it("reverts with PrecompileInactive when no PQC precompile bytecode is present", async () => {
    const { viem } = await network.create();
    const registry = await viem.deployContract("CupelRegistry");
    const dummySig = `0x${"11".repeat(4627)}` as Hex;
    const block = await (await viem.getPublicClient()).getBlock();

    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.anchor([
        "metamask/eth-sig-util",
        "0x9e0cdc2be912415e0cc9159b52d26db76ffe99b0",
        "0xcf7272c307eb9b69d3e98b44525834d8142176bd62b56f9a10bbb26872f73b40",
        76,
        1n,
        block.timestamp + 1800n,
        dummySig,
      ]),
      registry,
      "PrecompileInactive",
      [PQC_KEY_STATUS_ADDRESS],
    );

    assert.equal(
      await registry.read.usedNonce([
        (await viem.getWalletClients())[0].account.address,
        1n,
      ]),
      false,
    );
  });
});
