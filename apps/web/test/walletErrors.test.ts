import { describe, expect, it } from "vitest";
import { explainWalletError, WalletError } from "../src/features/wallet/walletErrors.js";

describe("explainWalletError", () => {
  it.each([
    [{ code: 4001, message: "User rejected" }, "You declined the request in QoreX."],
    [{ code: 4100, reason: "pqc-key-missing" }, "Send one transaction from QoreX first to register your post-quantum key."],
    [{ message: "pqc-key-missing" }, "Send one transaction from QoreX first to register your post-quantum key."],
    [{ code: 4100, message: "switch the network in QoreX itself" }, "Switch to the required network inside QoreX and try again."],
    [{ code: 4100, message: "locked" }, "QoreX could not authorise this request. Unlock QoreX and check your selected account and network."],
    [{ code: 4200 }, "QoreX does not support this request."],
    [{ code: 4902 }, "QoreX does not sign for this network."],
    [{ message: "this is a coin 118 account" }, "This account uses a QoreChain (coin 118) key and cannot send on the EVM lane. Import a MetaMask (coin 60) account in QoreX."],
  ])("explains %j", (error, message) => {
    expect(explainWalletError(error).message).toBe(message);
  });

  it("reads the code and reason from a wrapped cause", () => {
    expect(explainWalletError({ message: "request failed", cause: { code: 4001 } }).code).toBe(4001);
    expect(explainWalletError({ cause: { reason: "pqc-key-missing" } }).reason).toBe("pqc-key-missing");
  });

  it("keeps an unknown message and gives a plain one when there is none", () => {
    expect(explainWalletError(new Error("something odd")).message).toBe("something odd");
    expect(explainWalletError(undefined).message).toBe("QoreX could not complete the request.");
    expect(explainWalletError("plain text").message).toBe("plain text");
  });

  it("passes its own errors through", () => {
    const own = new WalletError("already plain");
    expect(explainWalletError(own)).toBe(own);
  });
});
