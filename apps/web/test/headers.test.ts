import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Rule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  headers?: Rule[];
};

describe("security headers", () => {
  const all = new Map((config.headers ?? []).flatMap((r) => r.headers.map((h) => [h.key.toLowerCase(), h.value])));

  it("stops content-type guessing, referrer leaks and framing", () => {
    expect(all.get("x-content-type-options")).toBe("nosniff");
    expect(all.get("referrer-policy")).toBe("no-referrer");
    expect(all.get("x-frame-options")).toBe("DENY");
    expect(all.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(all.get("content-security-policy")).toContain("object-src 'none'");
    expect(all.get("content-security-policy")).toContain("base-uri 'none'");
  });

  it("applies to every page", () => {
    expect((config.headers ?? []).some((r) => r.source === "/(.*)")).toBe(true);
  });
});
