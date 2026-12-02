import { toQorAddress } from "./addresses.js";
import { qorexNative, type QorexNative } from "./qorexProvider.js";
import { explainWalletError, WalletError } from "./walletErrors.js";

/** QoreX signs between 1 and 4,096 bytes, and never a text that starts with a QoreChain signing domain. */
export const MAX_SIGNED_TEXT_BYTES = 4096;
export const RESERVED_TEXT_START = "qorechain-";
/** An ML-DSA-87 signature is 4,627 bytes. */
export const PQ_SIGNATURE_BYTES = 4627;

export interface SignedText {
  text: string;
  signatureHex: `0x${string}`;
}

export function checkSignableText(text: string): void {
  const size = new TextEncoder().encode(text).length;
  if (size === 0 || size > MAX_SIGNED_TEXT_BYTES) {
    throw new WalletError(`The text to sign must be between 1 and ${MAX_SIGNED_TEXT_BYTES} bytes.`);
  }
  if (text.startsWith(RESERVED_TEXT_START)) {
    throw new WalletError("The text to sign may not start with a QoreChain signing domain.");
  }
}

function base64ToBytes(encoded: string): Uint8Array {
  let binary: string;
  try {
    binary = atob(encoded.trim());
  } catch {
    throw new WalletError("QoreX returned a post-quantum signature that is not valid base64.");
  }
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** Reads the ML-DSA-87 half out of what `signArbitrary` returned and checks its length. */
export function postQuantumSignature(reply: unknown): `0x${string}` {
  const signature = (reply as { pq?: { signature?: unknown } } | null)?.pq?.signature;
  if (typeof signature !== "string" || signature.length === 0) {
    throw new WalletError("QoreX did not return a post-quantum signature.");
  }
  const bytes = base64ToBytes(signature);
  if (bytes.length !== PQ_SIGNATURE_BYTES) {
    throw new WalletError(`QoreX returned a signature of ${bytes.length} bytes; ${PQ_SIGNATURE_BYTES} were expected.`);
  }
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/** Asks QoreX to sign `text` with the account's ML-DSA-87 key. QoreX shows the person the whole text. */
export async function signText(args: {
  chainId: string;
  signer: string;
  text: string;
  native?: QorexNative;
}): Promise<SignedText> {
  checkSignableText(args.text);
  const signer = toQorAddress(args.signer);
  const native = args.native ?? qorexNative();
  if (!native || typeof native.signArbitrary !== "function") {
    throw new WalletError("QoreX is not installed, or this version cannot sign text.");
  }

  let reply: unknown;
  try {
    reply = await native.signArbitrary(args.chainId, signer, args.text);
  } catch (error) {
    throw explainWalletError(error);
  }
  return { text: args.text, signatureHex: postQuantumSignature(reply) };
}
