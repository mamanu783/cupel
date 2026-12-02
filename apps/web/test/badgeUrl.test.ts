import { describe, expect, it } from "vitest";
import {
  badgeColour,
  badgeImageUrl,
  badgeMarkdown,
  verifyPageUrl,
} from "../src/features/badge/badgeUrl.js";

describe("badgeUrl", () => {
  it("maps scores to the exact colour bands at boundaries 0, 49, 50, 79, 80, 100", () => {
    expect(badgeColour(0)).toBe("red");
    expect(badgeColour(49)).toBe("red");
    expect(badgeColour(50)).toBe("yellow");
    expect(badgeColour(79)).toBe("yellow");
    expect(badgeColour(80)).toBe("brightgreen");
    expect(badgeColour(100)).toBe("brightgreen");
  });

  it("encodes shields.io image URL and verify link with caller origin", () => {
    expect(badgeImageUrl(72)).toBe(
      "https://img.shields.io/badge/quantum%20readiness-72%2F100-yellow",
    );
    expect(badgeImageUrl(100)).toBe(
      "https://img.shields.io/badge/quantum%20readiness-100%2F100-brightgreen",
    );
    expect(verifyPageUrl("https://cupel.example/", "QoreChain", "demo")).toBe(
      "https://cupel.example/verify/QoreChain/demo",
    );
    expect(badgeMarkdown("https://cupel.example", "owner", "repo", 45)).toBe(
      "[![Cupel quantum readiness](https://img.shields.io/badge/quantum%20readiness-45%2F100-red)](https://cupel.example/verify/owner/repo)",
    );
  });
});
