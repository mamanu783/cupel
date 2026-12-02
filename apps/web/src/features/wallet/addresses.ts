import { parseAddress } from "@qorechain/qoresign";
import type { Address } from "viem";

/**
 * Both spellings of one QoreChain account are the same 20 bytes. These helpers accept either, and
 * refuse anything else: a wrong prefix, a wrong length or a bad checksum is an error, not a guess.
 */
export function toEvmAddress(address: string): Address {
  return parseAddress(address).hex as Address;
}

export function toQorAddress(address: string): string {
  return parseAddress(address).bech32;
}
