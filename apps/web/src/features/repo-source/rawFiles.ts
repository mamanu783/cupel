import { readTextLimited } from "./readLimited.js";
import { MAX_FILE_BYTES, type FileEntry } from "./selectFiles.js";

export interface FetchedFile {
  path: string;
  content: string;
}

export interface StreamRawFilesOptions {
  owner: string;
  repo: string;
  commit: string;
  files: readonly FileEntry[];
  concurrency?: number;
  /** Longest a single file may take to arrive, in milliseconds. */
  fileTimeoutMs?: number;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  onFile: (file: FetchedFile) => void | Promise<void>;
  onError?: (path: string, status: number) => void;
}

export const RAW_CONCURRENCY = 6;
export const FILE_TIMEOUT_MS = 30_000;

export function rawFileUrl(
  owner: string,
  repo: string,
  commit: string,
  path: string,
): string {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(commit)}/${encodedPath}`;
}

export async function streamRawFiles(
  options: StreamRawFilesOptions,
): Promise<{ fetched: number; failed: number }> {
  const {
    owner,
    repo,
    commit,
    files,
    concurrency = RAW_CONCURRENCY,
    fileTimeoutMs = FILE_TIMEOUT_MS,
    fetchFn = fetch,
    signal,
    onFile,
    onError,
  } = options;

  let nextIndex = 0;
  let fetched = 0;
  let failed = 0;
  const limit = Math.max(1, Math.min(concurrency, RAW_CONCURRENCY, files.length || 1));

  async function worker(): Promise<void> {
    while (true) {
      if (signal?.aborted) return;
      const idx = nextIndex++;
      if (idx >= files.length) return;
      const entry = files[idx];
      const url = rawFileUrl(owner, repo, commit, entry.path);
      const attempt = new AbortController();
      const stop = () => attempt.abort();
      signal?.addEventListener("abort", stop);
      const timer = setTimeout(stop, fileTimeoutMs);
      try {
        const res = await fetchFn(url, { method: "GET", signal: attempt.signal });
        if (!res.ok) {
          failed++;
          onError?.(entry.path, res.status);
          continue;
        }
        const content = await readTextLimited(res, MAX_FILE_BYTES);
        fetched++;
        await onFile({ path: entry.path, content });
      } catch {
        if (signal?.aborted) return;
        failed++;
        onError?.(entry.path, 0);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return { fetched, failed };
}
