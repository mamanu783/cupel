import { describe, expect, it, vi } from "vitest";
import { ScanTimeoutError, withDeadline } from "../src/features/scanner/deadline.js";

describe("withDeadline", () => {
  it("passes the result through when the work finishes in time", async () => {
    const onExpire = vi.fn();
    await expect(withDeadline(Promise.resolve(7), 1_000, onExpire)).resolves.toBe(7);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it("stops the work and refuses in plain English when the time is up", async () => {
    const onExpire = vi.fn();
    const never = new Promise<number>(() => undefined);
    const error = await withDeadline(never, 20, onExpire).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ScanTimeoutError);
    expect((error as Error).message).toBe(
      "Scanning took too long, so Cupel stopped. This repository is too large or too unusual to check in a browser.",
    );
    expect(onExpire).toHaveBeenCalledOnce();
  });

  it("passes the work's own failure through", async () => {
    await expect(withDeadline(Promise.reject(new Error("boom")), 1_000, () => undefined)).rejects.toThrow("boom");
  });
});
