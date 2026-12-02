import { describe, expect, it } from "vitest";
import { detectQorex } from "../src/features/wallet/qorexProvider.js";

const noop = async () => undefined;

describe("detectQorex", () => {
  it("finds nothing when QoreX is not on the page", () => {
    expect(detectQorex({})).toEqual({ present: false, canSignText: false, canSendNative: false });
    expect(detectQorex({ qorex: {} })).toEqual({ present: false, canSignText: false, canSendNative: false });
  });

  it("believes a build that lists its capabilities", () => {
    const listed = { capabilities: ["signAndBroadcast"], signArbitrary: noop, signAndBroadcast: noop };
    expect(detectQorex({ qorex: { native: listed } })).toEqual({
      present: true,
      canSignText: false,
      canSendNative: true,
    });
  });

  it("looks for the methods on a build that lists none (QoreX app 1.2.0)", () => {
    expect(detectQorex({ qorex: { native: { signArbitrary: noop } } })).toEqual({
      present: true,
      canSignText: true,
      canSendNative: false,
    });
    expect(detectQorex({ qorex: { native: { capabilities: [] } } }).canSignText).toBe(false);
  });
});
