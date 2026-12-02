import type { GitTreeItem } from "./githubApi.js";

export interface FileEntry {
  path: string;
  size: number;
  sha: string;
}

export interface FileSelectionResult {
  files: FileEntry[];
  capped: boolean;
  totalMatching: number;
}

export const MAX_FILE_BYTES = 1_048_576;
export const MAX_FILE_COUNT = 1_500;
/** Everything one scan downloads and reads; the rest of a larger repository is left out and flagged. */
export const MAX_TOTAL_BYTES = 64 * 1_048_576;
const MAX_PATH_LENGTH = 1_024;
const SYMLINK_MODE = "120000";

const ALLOWED_EXTENSIONS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".tsx",
  ".sol",
]);

const SKIPPED_SEGMENTS = new Set([
  "node_modules",
  "dist",
  "build",
  "lib",
  "vendor",
  ".git",
]);

/**
 * A path from a repository's tree is untrusted text that becomes part of a download address:
 * only plain names between single slashes are allowed.
 */
function isPlainPath(path: string): boolean {
  if (path.length === 0 || path.length > MAX_PATH_LENGTH) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return false;
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

function hasSkippedSegment(path: string): boolean {
  const segments = path.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (SKIPPED_SEGMENTS.has(segments[i])) {
      return true;
    }
  }
  return false;
}

function isSupportedFile(path: string): boolean {
  const lastSlash = path.lastIndexOf("/");
  const base = lastSlash === -1 ? path : path.slice(lastSlash + 1);
  if (base === "package.json") {
    return true;
  }
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return false;
  }
  const ext = base.slice(dot).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

export function selectFiles(
  entries: readonly GitTreeItem[],
  maxFiles = MAX_FILE_COUNT,
  maxBytes = MAX_FILE_BYTES,
  maxTotalBytes = MAX_TOTAL_BYTES,
): FileSelectionResult {
  const matched: FileEntry[] = [];

  for (const entry of entries) {
    if (entry.type !== "blob") continue;
    if (entry.mode === SYMLINK_MODE) continue;
    if (!isPlainPath(entry.path) || hasSkippedSegment(entry.path)) continue;
    if (!isSupportedFile(entry.path)) continue;

    const size = typeof entry.size === "number" ? entry.size : 0;
    if (size > maxBytes) continue;

    matched.push({
      path: entry.path,
      size,
      sha: entry.sha,
    });
  }

  matched.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  // Path order decides what is left out, so the same commit always gives the same selection.
  const files: FileEntry[] = [];
  let totalBytes = 0;
  for (const file of matched) {
    if (files.length >= maxFiles || totalBytes + file.size > maxTotalBytes) break;
    files.push(file);
    totalBytes += file.size;
  }
  return {
    files,
    capped: files.length < matched.length,
    totalMatching: matched.length,
  };
}
