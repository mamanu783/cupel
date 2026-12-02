import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BadgeSnippet } from "../src/features/badge/BadgeSnippet.js";
import { badgeMarkdown, verifyPageUrl } from "../src/features/badge/badgeUrl.js";
import { Inventory } from "../src/features/report/Inventory.js";
import { ScoreBar } from "../src/features/report/ScoreBar.js";
import { ExplorerLink } from "../src/ui/ExplorerLink.js";
import { buildReport } from "../src/features/report/reportHash.js";
import { Notice } from "../src/ui/Notice.js";
import type { Finding } from "../src/features/scanner/rules/ruleTypes.js";

const HOSTILE = [
  `</code></pre><script>alert(1)</script>`,
  `<img src=x onerror="alert(1)">`,
  `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><a href="javascript:alert(1)">x</a></svg>`,
  `"><iframe srcdoc="<script>alert(1)</script>"></iframe>`,
];

function findingWith(text: string): Finding {
  return {
    ruleId: "sol-ecrecover",
    algorithm: `ECDSA ${text}`,
    use: `signature ${text}`,
    severity: "High",
    path: `src/${text}.sol`,
    line: 3,
    excerpt: text,
  };
}

describe("text that comes from a repository", () => {
  it.each(HOSTILE)("is shown as text, never as markup: %s", (text) => {
    const report = buildReport("owner/repo", "a".repeat(40), [findingWith(text)]);
    const html = renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(Inventory, { report }),
        createElement(ScoreBar, { score: report.score, breakdown: report.breakdown }),
      ),
    );
    const tags = html.match(/<[^>]+>/g) ?? [];
    const allowed = /^<\/?(div|section|h3|span|ul|li|details|summary|a|code|pre|strong|p|button|svg|path|circle|line|polyline|rect|figure|figcaption)\b/;
    expect(tags.every((tag) => allowed.test(tag))).toBe(true);
    // Links out go to GitHub only, at the scanned commit.
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.every((href) => href.startsWith("https://github.com/owner/repo/blob/"))).toBe(true);
    expect(tags.some((tag) => /\son[a-z]+\s*=/i.test(tag))).toBe(false);
    expect(tags.some((tag) => /javascript:/i.test(tag))).toBe(false);
    expect(html).toContain("&lt;");
  });

  it("is shown as text in a notice and an explorer link", () => {
    const html = renderToStaticMarkup(
      createElement(Notice, { tone: "error", title: HOSTILE[1] }, HOSTILE[2], createElement(ExplorerLink, { path: "tx/ABC" })),
    );
    expect(html).not.toMatch(/<(img|iframe|script)\b/i);
    // The only drawings are the app's own icons; the hostile SVG stays text.
    const svgs = html.match(/<svg\b[^>]*>/gi) ?? [];
    expect(svgs.every((tag) => /class="lucide /.test(tag))).toBe(true);
    expect((html.match(/<[^>]+>/g) ?? []).some((tag) => /\son[a-z]+\s*=/i.test(tag))).toBe(false);
    expect(html).not.toMatch(/href="javascript:/i);
  });

  it("keeps a hostile owner or repository inside the badge link", () => {
    const markdown = badgeMarkdown("https://cupel.example", "o)", "r](javascript:alert(1))!'*", 90);
    expect(markdown.match(/\(/g)?.length).toBe(2);
    expect(markdown.match(/\)/g)?.length).toBe(2);
    expect(markdown).not.toContain("javascript:alert(1))");
    expect(verifyPageUrl("https://cupel.example", "o)", "r(")).toBe("https://cupel.example/verify/o%29/r%28");

    const html = renderToStaticMarkup(
      createElement(BadgeSnippet, { owner: HOSTILE[0], repo: HOSTILE[1], score: 80, origin: "https://cupel.example" }),
    );
    expect(html).not.toMatch(/<(script|iframe)\b/i);
    expect(html).not.toContain('onerror="alert');
  });
});
