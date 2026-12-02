/** A wallet or chain refusal, with a message a person can act on. */
export class WalletError extends Error {
  readonly code?: number;
  readonly reason?: string;

  constructor(message: string, options: { code?: number; reason?: string; cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "WalletError";
    this.code = options.code;
    this.reason = options.reason;
  }
}

interface ErrorLike {
  code?: unknown;
  reason?: unknown;
  message?: unknown;
  shortMessage?: unknown;
  cause?: unknown;
}

function pick(error: unknown) {
  const top = (error && typeof error === "object" ? error : {}) as ErrorLike;
  const inner = (top.cause && typeof top.cause === "object" ? top.cause : {}) as ErrorLike;
  const code = typeof top.code === "number" ? top.code : typeof inner.code === "number" ? inner.code : undefined;
  const reason = typeof top.reason === "string" ? top.reason : typeof inner.reason === "string" ? inner.reason : undefined;
  const text = [top.shortMessage, top.message, inner.message]
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join(" ");
  return { code, reason, text: text || (typeof error === "string" ? error : "") };
}

/**
 * Turns what QoreX threw into plain English. The codes are EIP-1193's: 4001 the person said no, 4100 not
 * authorised, 4200 not supported, 4902 unknown network.
 */
export function explainWalletError(error: unknown): WalletError {
  if (error instanceof WalletError) return error;
  const { code, reason, text } = pick(error);
  const lower = text.toLowerCase();

  if (code === 4001) {
    return new WalletError("You declined the request in QoreX.", { code, reason, cause: error });
  }
  if (reason === "pqc-key-missing" || lower.includes("pqc-key-missing")) {
    return new WalletError("Send one transaction from QoreX first to register your post-quantum key.", {
      code: code ?? 4100,
      reason: "pqc-key-missing",
      cause: error,
    });
  }
  if (lower.includes("coin 118") || lower.includes("cannot send on qorechain's evm lane")) {
    return new WalletError(
      "This account uses a QoreChain (coin 118) key and cannot send on the EVM lane. Import a MetaMask (coin 60) account in QoreX.",
      { code: code ?? 4100, reason: reason ?? "coin-118-evm-unsupported", cause: error },
    );
  }
  if (code === 4100) {
    if (lower.includes("switch the network") || lower.includes("does not match")) {
      return new WalletError("Switch to the required network inside QoreX and try again.", { code, reason, cause: error });
    }
    return new WalletError(
      "QoreX could not authorise this request. Unlock QoreX and check your selected account and network.",
      { code, reason, cause: error },
    );
  }
  if (code === 4200) {
    return new WalletError("QoreX does not support this request.", { code, reason, cause: error });
  }
  if (code === 4902) {
    return new WalletError("QoreX does not sign for this network.", { code, reason, cause: error });
  }
  return new WalletError(text || "QoreX could not complete the request.", { code, reason, cause: error });
}
