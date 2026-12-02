/** The part of `window.qorex.native` that Cupel uses, as QoreX's integration guide describes it. */
export interface QorexNative {
  capabilities?: readonly string[];
  enable?(chainId: string): Promise<void>;
  signArbitrary?(chainId: string, signer: string, data: string): Promise<unknown>;
  signAndBroadcast?(request: {
    chainId: string;
    messages: ReadonlyArray<{ typeUrl: string; value: Uint8Array }>;
    memo?: string;
    gasLimit?: number;
  }): Promise<{ txHash: string; code: number; height?: number | string; rawLog?: string }>;
}

export interface QorexWindowLike {
  qorex?: { native?: QorexNative };
}

export interface QorexDetection {
  present: boolean;
  canSignText: boolean;
  canSendNative: boolean;
}

/** The provider on this page, if QoreX put one there. */
export function qorexNative(page: QorexWindowLike | undefined = globalThis as QorexWindowLike): QorexNative | undefined {
  return page?.qorex?.native;
}

/**
 * What this QoreX build can do. A build that lists its capabilities is believed; QoreX app 1.2.0 has
 * the methods but lists none, so for it the methods themselves are looked for (QoreX integration guide).
 */
export function detectQorex(page?: QorexWindowLike): QorexDetection {
  const native = qorexNative(page);
  if (!native) return { present: false, canSignText: false, canSendNative: false };

  const listed = Array.isArray(native.capabilities) && native.capabilities.length > 0;
  return {
    present: true,
    canSignText: listed ? native.capabilities!.includes("signArbitrary") : typeof native.signArbitrary === "function",
    canSendNative: listed
      ? native.capabilities!.includes("signAndBroadcast")
      : typeof native.signAndBroadcast === "function",
  };
}
