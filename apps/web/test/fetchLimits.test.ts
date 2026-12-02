import { describe, expect, it } from "vitest";
import {
  fetchOwnershipFile,
  MAX_OWNERSHIP_FILE_BYTES,
  NO_OWNERSHIP_FILE_MSG,
  OWNERSHIP_UNREADABLE_MSG,
} from "../src/features/ownership/cupelFile.js";
import { MAX_FILE_BYTES } from "../src/features/repo-source/selectFiles.js";
import { streamRawFiles } from "../src/features/repo-source/rawFiles.js";

/** A response whose body keeps producing 64 KiB chunks, counting how many were pulled. */
function endlessBody(counter: { pulled: number }) {
  const chunk = new Uint8Array(64 * 1024).fill(97);
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      counter.pulled += chunk.length;
      if (counter.pulled > 200 * 1024 * 1024) controller.close();
      else controller.enqueue(chunk);
    },
  });
  return new Response(body, { status: 200 });
}

describe("raw file downloads", () => {
  it("stops reading a file that is larger than the limit and counts it as unreadable", async () => {
    const counter = { pulled: 0 };
    const seen: string[] = [];
    const result = await streamRawFiles({
      owner: "o",
      repo: "r",
      commit: "a".repeat(40),
      files: [{ path: "big.js", size: 10, sha: "0" }],
      fetchFn: (async () => endlessBody(counter)) as unknown as typeof fetch,
      onFile: ({ path }) => void seen.push(path),
    });
    expect(result).toEqual({ fetched: 0, failed: 1 });
    expect(seen).toEqual([]);
    expect(counter.pulled).toBeLessThanOrEqual(MAX_FILE_BYTES + 128 * 1024);
  });

  it("gives up on a file the server never answers", async () => {
    const result = await streamRawFiles({
      owner: "o",
      repo: "r",
      commit: "a".repeat(40),
      files: [{ path: "slow.js", size: 10, sha: "0" }],
      fileTimeoutMs: 50,
      fetchFn: ((_url: string, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        })) as unknown as typeof fetch,
      onFile: () => undefined,
    });
    expect(result).toEqual({ fetched: 0, failed: 1 });
  });
});

describe("the ownership file", () => {
  it("refuses a .cupel.json larger than the limit without reading it all", async () => {
    const counter = { pulled: 0 };
    const result = await fetchOwnershipFile("o", "r", "a".repeat(40), (async () =>
      endlessBody(counter)) as unknown as typeof fetch);
    expect(result.found).toBe(false);
    expect(counter.pulled).toBeLessThanOrEqual(MAX_OWNERSHIP_FILE_BYTES + 128 * 1024);
  });

  it("tells a missing file from one that could not be read", async () => {
    const missing = await fetchOwnershipFile("o", "r", "a".repeat(40), (async () =>
      new Response("Not Found", { status: 404 })) as unknown as typeof fetch);
    expect(missing.unreadable).toBe(false);
    expect(missing.error).toBe(NO_OWNERSHIP_FILE_MSG);

    const down = await fetchOwnershipFile("o", "r", "a".repeat(40), (async () => {
      throw new TypeError("network down");
    }) as unknown as typeof fetch);
    expect(down.unreadable).toBe(true);
    expect(down.error).toBe(OWNERSHIP_UNREADABLE_MSG);

    const limited = await fetchOwnershipFile("o", "r", "a".repeat(40), (async () =>
      new Response("slow down", { status: 429 })) as unknown as typeof fetch);
    expect(limited.unreadable).toBe(true);
  });
});
