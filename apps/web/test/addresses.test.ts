import { describe, expect, it } from "vitest";
import { toEvmAddress, toQorAddress } from "../src/features/wallet/addresses.js";

// Script account 1 of the testnet runs: one account, two spellings.
const EVM = "0xA18BbA8C2226138Cdc76180eA931E67e93Cf1494";
const QOR = "qor15x9m4rpzycfcehrkrq82jv0x06fu79y54xv3f4";

describe("QoreChain addresses", () => {
  it("turns either spelling into the other", () => {
    expect(toQorAddress(EVM)).toBe(QOR);
    expect(toEvmAddress(QOR)).toBe(EVM);
    expect(toEvmAddress(EVM.toLowerCase())).toBe(EVM);
    expect(toQorAddress(QOR)).toBe(QOR);
  });

  it.each([
    "cosmos15x9m4rpzycfcehrkrq82jv0x06fu79y5l3d8km",
    "qor15x9m4rpzycfcehrkrq82jv0x06fu79y54xv3f5",
    "0x1234",
    `0x${"g".repeat(40)}`,
    "",
    "qor1",
  ])("refuses %j", (address) => {
    expect(() => toEvmAddress(address)).toThrow();
    expect(() => toQorAddress(address)).toThrow();
  });
});
