import { createPublicClient, http } from "viem";
import { qorechainTestnet } from "@qorechain/evm";
import { CUPEL_REGISTRY_ABI, CUPEL_REGISTRY_ADDRESS } from "./generated/contracts.js";

/** The block in which the current CupelRegistry was deployed (from its deployment record). */
export const REGISTRY_DEPLOY_BLOCK = 11_112_775n;

/** The testnet node answers log queries over at most 10,000 blocks at a time. */
const LOG_CHUNK = 10_000n;
const MAX_CHUNKS = 40;

const ANCHORED_EVENT = CUPEL_REGISTRY_ABI.find(
  (item): item is Extract<(typeof CUPEL_REGISTRY_ABI)[number], { type: "event"; name: "Anchored" }> =>
    item.type === "event" && item.name === "Anchored",
);

export interface ChainSnapshot {
  chainId: number;
  blockNumber: bigint;
  registryCodeBytes: number;
  /** Anchors recorded by the registry so far, or null when the node would not say. */
  anchorCount: number | null;
}

const client = createPublicClient({
  chain: qorechainTestnet,
  transport: http("https://evm-testnet.qore.host"),
});

/** Reads what the landing page shows live: the network, its newest block, and the registry's record. */
export async function readChainSnapshot(): Promise<ChainSnapshot> {
  const [chainId, blockNumber, code] = await Promise.all([
    client.getChainId(),
    client.getBlockNumber(),
    client.getCode({ address: CUPEL_REGISTRY_ADDRESS }),
  ]);
  const registryCodeBytes = code ? (code.length - 2) / 2 : 0;

  let anchorCount: number | null = null;
  try {
    let total = 0;
    let chunks = 0;
    for (let from = REGISTRY_DEPLOY_BLOCK; from <= blockNumber; from += LOG_CHUNK + 1n) {
      if (++chunks > MAX_CHUNKS) throw new Error("too many blocks to count");
      const to = from + LOG_CHUNK > blockNumber ? blockNumber : from + LOG_CHUNK;
      const logs = await client.getLogs({ address: CUPEL_REGISTRY_ADDRESS, event: ANCHORED_EVENT, fromBlock: from, toBlock: to });
      total += logs.length;
    }
    anchorCount = total;
  } catch {
    anchorCount = null;
  }
  return { chainId, blockNumber, registryCodeBytes, anchorCount };
}
