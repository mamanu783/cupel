export interface CommitLookupResult {
  commit: string;
  treeSha: string;
}

export interface GitTreeItem {
  path: string;
  type: string;
  sha: string;
  size?: number;
  /** Git file mode: `120000` is a symbolic link, `160000` a submodule. */
  mode?: string;
}

export interface GitTreeResult {
  entries: GitTreeItem[];
  truncated: boolean;
}

export interface HeadComparison {
  /** True when the commit is the head itself or one of its ancestors. */
  onDefaultBranch: boolean;
  /** Tree of the compared commit, or null when GitHub knows no such commit. */
  treeSha: string | null;
}

export class GitHubApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

const API_BASE = "https://api.github.com";
const HEADERS = { Accept: "application/vnd.github+json" };

function formatResetTime(resetHeader: string | null): string | null {
  if (!resetHeader) return null;
  const epochSeconds = Number(resetHeader);
  if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) return null;
  const date = new Date(epochSeconds * 1000);
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} UTC`;
}

function throwForStatus(res: Response): never {
  const remaining = res.headers.get("x-ratelimit-remaining");
  if ((res.status === 403 || res.status === 429) && remaining === "0") {
    const resetTime = formatResetTime(res.headers.get("x-ratelimit-reset"));
    const when = resetTime ? `at ${resetTime}` : "within the hour";
    throw new GitHubApiError(
      `GitHub allows 60 lookups an hour from your connection. Try again ${when}.`,
      res.status,
    );
  }
  if (res.status === 404) {
    throw new GitHubApiError(
      "Repository or branch not found. Make sure it is a public GitHub repository.",
      res.status,
    );
  }
  throw new GitHubApiError(
    `GitHub returned status ${res.status}. Please try again.`,
    res.status,
  );
}

export async function fetchCommitRef(
  owner: string,
  repo: string,
  ref = "HEAD",
  fetchFn: typeof fetch = fetch,
): Promise<CommitLookupResult> {
  const encodedRef = ref.split("/").map(encodeURIComponent).join("/");
  const url = `${API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodedRef}`;
  const res = await fetchFn(url, { method: "GET", headers: HEADERS });
  if (!res.ok) {
    throwForStatus(res);
  }

  const data = (await res.json()) as {
    sha?: unknown;
    commit?: { tree?: { sha?: unknown } };
  };
  const commit = typeof data.sha === "string" ? data.sha : "";
  const treeSha = typeof data.commit?.tree?.sha === "string" ? data.commit.tree.sha : "";
  if (!/^[0-9a-f]{40}$/i.test(commit) || !/^[0-9a-f]{40}$/i.test(treeSha)) {
    throw new GitHubApiError("GitHub returned an unexpected commit response.", res.status);
  }
  return { commit: commit.toLowerCase(), treeSha: treeSha.toLowerCase() };
}

export async function fetchGitTree(
  owner: string,
  repo: string,
  treeSha: string,
  fetchFn: typeof fetch = fetch,
): Promise<GitTreeResult> {
  const url = `${API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(treeSha)}?recursive=1`;
  const res = await fetchFn(url, { method: "GET", headers: HEADERS });
  if (!res.ok) {
    throwForStatus(res);
  }

  const data = (await res.json()) as {
    tree?: GitTreeItem[];
    truncated?: boolean;
  };
  if (!Array.isArray(data.tree)) {
    throw new GitHubApiError("GitHub returned an unexpected tree response.", res.status);
  }
  return {
    entries: data.tree,
    truncated: Boolean(data.truncated),
  };
}

/**
 * Compares a commit with the head of the default branch. GitHub also serves commits that exist only
 * in a fork under the original repository, so a commit being readable there does not make it part of it.
 */
export async function compareWithHead(
  owner: string,
  repo: string,
  commit: string,
  head: string,
  fetchFn: typeof fetch = fetch,
): Promise<HeadComparison> {
  // The second page leaves out the changed files, which keeps the answer small for an old commit.
  const url = `${API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeURIComponent(commit)}...${encodeURIComponent(head)}?per_page=1&page=2`;
  const res = await fetchFn(url, { method: "GET", headers: HEADERS });
  if (res.status === 404) {
    return { onDefaultBranch: false, treeSha: null };
  }
  if (!res.ok) {
    throwForStatus(res);
  }

  const data = (await res.json()) as {
    status?: unknown;
    base_commit?: { commit?: { tree?: { sha?: unknown } } };
  };
  const sha = data.base_commit?.commit?.tree?.sha;
  const treeSha = typeof sha === "string" ? sha : "";
  if (typeof data.status !== "string" || !/^[0-9a-f]{40}$/i.test(treeSha)) {
    throw new GitHubApiError("GitHub returned an unexpected comparison response.", res.status);
  }
  return {
    onDefaultBranch: data.status === "ahead" || data.status === "identical",
    treeSha: treeSha.toLowerCase(),
  };
}
