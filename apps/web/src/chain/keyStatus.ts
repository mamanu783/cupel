import { decodeFunctionResult, encodeFunctionData, parseAbi, type Address, type Hex } from "viem";

/** QoreChain's `pqcKeyStatus` precompile, at its documented address in lowercase. */
export const KEY_STATUS_PRECOMPILE: Address = "0x0000000000000000000000000000000000000a02";

const KEY_STATUS_ABI = parseAbi([
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);

export interface AccountKeyStatus {
  registered: boolean;
  algorithmId: number;
  pubkey: Hex;
  possessionProven: boolean;
}

/** The precompile answered with nothing, so it is not active on this network. */
export class KeyStatusInactiveError extends Error {
  constructor() {
    super("QoreChain's post-quantum key lookup is not active on this network, so nothing here has been checked.");
    this.name = "KeyStatusInactiveError";
  }
}

interface KeyStatusReader {
  call(args: { to: Address; data: Hex }): Promise<{ data?: Hex }>;
}

/**
 * Reads the post-quantum key registered for `account`. An empty answer is an error, never "no key":
 * on a network where the precompile is off, every account would otherwise look unregistered.
 */
export async function readKeyStatus(client: KeyStatusReader, account: Address): Promise<AccountKeyStatus> {
  const answer = await client.call({
    to: KEY_STATUS_PRECOMPILE,
    data: encodeFunctionData({ abi: KEY_STATUS_ABI, functionName: "pqcKeyStatus", args: [account] }),
  });
  if (!answer.data || answer.data === "0x") {
    throw new KeyStatusInactiveError();
  }
  const [registered, algorithmId, pubkey, possessionProven] = decodeFunctionResult({
    abi: KEY_STATUS_ABI,
    functionName: "pqcKeyStatus",
    data: answer.data,
  });
  return { registered, algorithmId, pubkey, possessionProven };
}
