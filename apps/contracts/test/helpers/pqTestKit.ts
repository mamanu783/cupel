import { mldsa87 } from "@qorechain/pqc";
import { encodeAbiParameters, keccak256, stringToBytes, toHex, type Address, type Hex } from "viem";

/** Where QoreChain puts its two post-quantum precompiles. */
export const VERIFY_PRECOMPILE: Address = "0x0000000000000000000000000000000000000a01";
export const KEY_STATUS_PRECOMPILE: Address = "0x0000000000000000000000000000000000000a02";

export const COSMOS_CHAIN_ID = "qorechain-diana";

const VERIFY_DOUBLE_ABI = [
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "digest", type: "bytes32" }], outputs: [] },
] as const;

const KEY_STATUS_DOUBLE_ABI = [
  {
    type: "function",
    name: "set",
    stateMutability: "nonpayable",
    inputs: [
      { name: "account", type: "address" },
      { name: "registered", type: "bool" },
      { name: "algorithmId", type: "uint8" },
      { name: "pubkey", type: "bytes" },
      { name: "possessionProven", type: "bool" },
    ],
    outputs: [],
  },
] as const;

interface ChainProvider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}
interface ArtifactReader {
  readArtifact(name: string): Promise<{ deployedBytecode: string }>;
}
interface Writer {
  writeContract(args: {
    address: Address;
    abi: readonly unknown[];
    functionName: string;
    args?: readonly unknown[];
  }): Promise<Hex>;
}

/** Puts the two test doubles at the precompile addresses of a local test chain. */
export async function installPrecompileDoubles(
  provider: ChainProvider,
  artifacts: ArtifactReader,
  which: { verify?: boolean; keyStatus?: boolean } = {},
): Promise<void> {
  if (which.verify !== false) {
    const { deployedBytecode } = await artifacts.readArtifact("PqcVerifyDouble");
    await provider.request({ method: "hardhat_setCode", params: [VERIFY_PRECOMPILE, deployedBytecode] });
  }
  if (which.keyStatus !== false) {
    const { deployedBytecode } = await artifacts.readArtifact("PqcKeyStatusDouble");
    await provider.request({ method: "hardhat_setCode", params: [KEY_STATUS_PRECOMPILE, deployedBytecode] });
  }
}

/** The bytes QoreChain's wallet signs for a text: the message domain, the chain id, then the text. */
export function signedBytes(chainId: string, text: string): Uint8Array {
  return stringToBytes(`qorechain-msg-v1|${chainId}|${text}`);
}

export interface TestSigner {
  account: Address;
  pubkeyHex: Hex;
  keyHash: Hex;
  /** Signs `text` with a real ML-DSA-87 key, checks it, and tells the verify double to accept it. */
  sign(text: string, chainId?: string): Promise<{ signatureHex: Hex }>;
  /** Changes what the key-status double reports for the account. */
  setStatus(change: { registered?: boolean; algorithmId?: number; possessionProven?: boolean }): Promise<void>;
}

/**
 * Registers a throwaway ML-DSA-87 key for `account` in the key-status double. Two accounts given the
 * same `seed` hold the same key.
 */
export async function registerTestSigner(args: {
  writer: Writer;
  account: Address;
  seed: number;
  registered?: boolean;
  algorithmId?: number;
  possessionProven?: boolean;
}): Promise<TestSigner> {
  const keys = mldsa87.keygen(new Uint8Array(32).fill(args.seed));
  const pubkeyHex = toHex(keys.publicKey);
  let status = {
    registered: args.registered ?? true,
    algorithmId: args.algorithmId ?? 1,
    possessionProven: args.possessionProven ?? true,
  };
  const write = () =>
    args.writer.writeContract({
      address: KEY_STATUS_PRECOMPILE,
      abi: KEY_STATUS_DOUBLE_ABI,
      functionName: "set",
      args: [args.account, status.registered, status.algorithmId, pubkeyHex, status.possessionProven],
    });
  await write();

  return {
    account: args.account,
    pubkeyHex,
    keyHash: keccak256(pubkeyHex),
    async sign(text, chainId = COSMOS_CHAIN_ID) {
      const message = signedBytes(chainId, text);
      const signature = mldsa87.sign(keys.secretKey, message);
      if (!mldsa87.verify(keys.publicKey, message, signature)) {
        throw new Error("The test signature does not verify off chain.");
      }
      const signatureHex = toHex(signature);
      const digest = keccak256(
        encodeAbiParameters(
          [{ type: "bytes" }, { type: "bytes" }, { type: "bytes" }],
          [pubkeyHex, signatureHex, toHex(message)],
        ),
      );
      await args.writer.writeContract({
        address: VERIFY_PRECOMPILE,
        abi: VERIFY_DOUBLE_ABI,
        functionName: "approve",
        args: [digest],
      });
      return { signatureHex };
    },
    async setStatus(change) {
      status = { ...status, ...change };
      await write();
    },
  };
}
