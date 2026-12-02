/** The QoreChain explorer. It opens on mainnet and takes no network parameter. */
export const EXPLORER_URL = "https://explore.qore.network";

/** A pinned public repository the scanner was checked against; linked as "Sample", never as a result. */
export const SAMPLE_SCAN_URL = "https://github.com/MetaMask/eth-sig-util/tree/9e0cdc2b";

/**
 * A repository whose owner anchored a report that verifies live. None does yet, so the sample badge
 * link stays hidden rather than pointing at a stand-in.
 */
export const SAMPLE_VERIFIED_REPO: { owner: string; repo: string } | null = null;
