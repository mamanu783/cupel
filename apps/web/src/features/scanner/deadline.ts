/** The longest a whole scan may take, from the first request to the last rule. */
export const SCAN_DEADLINE_MS = 180_000;

export class ScanTimeoutError extends Error {
  constructor() {
    super(
      "Scanning took too long, so Cupel stopped. This repository is too large or too unusual to check in a browser.",
    );
    this.name = "ScanTimeoutError";
  }
}

/**
 * Settles with `work` unless `ms` pass first; then `onExpire` stops whatever the work is doing
 * (the scan worker, the downloads) and the caller gets a plain-English refusal.
 */
export async function withDeadline<T>(work: Promise<T>, ms: number, onExpire: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      onExpire();
      reject(new ScanTimeoutError());
    }, ms);
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}
