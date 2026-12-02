export interface ParsedRepoUrl {
  owner: string;
  repo: string;
  ownerLower: string;
  repoLower: string;
  fullNameLower: string;
  ref?: string;
}

export class RepoUrlError extends Error {
  constructor(message = "Paste a public GitHub repository link.") {
    super(message);
    this.name = "RepoUrlError";
  }
}

const SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const MAX_OWNER_LENGTH = 39;
const MAX_REPO_LENGTH = 100;

function isNameSegment(segment: string, maxLength: number): boolean {
  return (
    segment.length > 0 &&
    segment.length <= maxLength &&
    SEGMENT_RE.test(segment) &&
    segment !== "." &&
    segment !== ".."
  );
}

/** Checks an owner and repository that arrive as separate pieces, such as the parts of a verify link. */
export function parseRepoSegments(owner: string, repo: string): ParsedRepoUrl {
  if (!isNameSegment(owner, MAX_OWNER_LENGTH) || !isNameSegment(repo, MAX_REPO_LENGTH)) {
    throw new RepoUrlError();
  }
  const ownerLower = owner.toLowerCase();
  const repoLower = repo.toLowerCase();
  return { owner, repo, ownerLower, repoLower, fullNameLower: `${ownerLower}/${repoLower}` };
}

export function parseRepoUrl(input: string): ParsedRepoUrl {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new RepoUrlError();
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new RepoUrlError();
  }

  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "github.com") {
    throw new RepoUrlError();
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    throw new RepoUrlError();
  }

  const owner = segments[0];
  let repo = segments[1];
  if (repo.endsWith(".git")) {
    repo = repo.slice(0, -4);
  }

  const names = parseRepoSegments(owner ?? "", repo ?? "");

  let ref: string | undefined;
  if (segments.length > 2) {
    if (segments[2] !== "tree" || segments.length < 4) {
      throw new RepoUrlError();
    }
    try {
      ref = segments.slice(3).map(decodeURIComponent).join("/");
    } catch {
      throw new RepoUrlError();
    }
    // The branch name becomes part of a lookup address: no empty, dot or control-character pieces.
    // eslint-disable-next-line no-control-regex
    const unsafe = /[\u0000-\u001f\u007f\\]/.test(ref) || ref.length > 255;
    if (!ref || unsafe || ref.split("/").some((part) => part === "" || part === "." || part === "..")) {
      throw new RepoUrlError();
    }
  }

  return { ...names, ref };
}
