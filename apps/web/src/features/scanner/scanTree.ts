import { fetchGitTree } from "../repo-source/githubApi.js";
import { streamRawFiles } from "../repo-source/rawFiles.js";
import { selectFiles } from "../repo-source/selectFiles.js";
import { SCAN_DEADLINE_MS, withDeadline } from "./deadline.js";
import { createScanSession } from "./runScan.js";
import type { Finding } from "./rules/ruleTypes.js";

export interface TreeScanResult {
  findings: Finding[];
  /** The tree was cut by GitHub, or the file, size or count limits left files out. */
  partial: boolean;
  fetched: number;
  failed: number;
}

/**
 * Lists a commit's tree, downloads the files worth reading and runs the rules over them, all inside
 * one time limit. Nothing here trusts the repository: the number of files, their sizes, their paths
 * and the time they take are all bounded.
 */
export async function scanTree(args: {
  owner: string;
  repo: string;
  commit: string;
  treeSha: string;
  signal?: AbortSignal;
  deadlineMs?: number;
  onStatus?: (message: string) => void;
}): Promise<TreeScanResult> {
  const { owner, repo, commit, treeSha, signal, deadlineMs = SCAN_DEADLINE_MS, onStatus } = args;

  onStatus?.("Listing repository files...");
  const tree = await fetchGitTree(owner, repo, treeSha);
  const selection = selectFiles(tree.entries);
  const total = selection.files.length;

  onStatus?.(`Scanning 0 / ${total} files...`);
  const session = createScanSession(({ scannedFiles }) => {
    onStatus?.(`Scanning ${scannedFiles} / ${total} files...`);
  });
  const downloads = new AbortController();
  const stop = () => downloads.abort();
  signal?.addEventListener("abort", stop);

  const run = async (): Promise<TreeScanResult> => {
    const { fetched, failed } = await streamRawFiles({
      owner,
      repo,
      commit,
      files: selection.files,
      signal: downloads.signal,
      onFile: ({ path, content }) => session.addFile(path, content),
    });
    const findings = await session.finish();
    return { findings, partial: tree.truncated || selection.capped, fetched, failed };
  };

  try {
    return await withDeadline(run(), deadlineMs, () => {
      downloads.abort();
      session.abort();
    });
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}
