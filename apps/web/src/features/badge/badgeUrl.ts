export type BadgeColour = "brightgreen" | "yellow" | "red";

export function badgeColour(score: number): BadgeColour {
  if (score >= 80) return "brightgreen";
  if (score >= 50) return "yellow";
  return "red";
}

export function badgeImageUrl(score: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const colour = badgeColour(clamped);
  return `https://img.shields.io/badge/quantum%20readiness-${clamped}%2F100-${colour}`;
}

/** `encodeURIComponent` leaves `( ) ! ' *` alone, and a `)` would end a Markdown link early. */
function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function verifyPageUrl(origin: string, owner: string, repo: string): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/verify/${encodeSegment(owner)}/${encodeSegment(repo)}`;
}

export function badgeMarkdown(
  origin: string,
  owner: string,
  repo: string,
  score: number,
): string {
  const img = badgeImageUrl(score);
  const target = verifyPageUrl(origin, owner, repo);
  return `[![Cupel quantum readiness](${img})](${target})`;
}
