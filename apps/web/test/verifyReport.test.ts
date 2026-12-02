import { describe, expect, it } from "vitest";
import {
  checkAnchorRights,
  NOT_ON_DEFAULT_BRANCH_MSG,
  OWNER_MISMATCH_MSG,
} from "../src/features/ownership/cupelFile.js";
import { compareWithHead } from "../src/features/repo-source/githubApi.js";
import {
  findOwnerAnchor,
  verifyReport,
  type AnchoredRecord,
  type VerifyReportInput,
} from "../src/features/verify/verifyReport.js";

const OWNER = "0x1111111111111111111111111111111111111111" as const;
const OTHER = "0x2222222222222222222222222222222222222222" as const;
const COMMIT = "0x9e0cdc2be912415e0cc9159b52d26db76ffe99b0" as const;
const NEWER_COMMIT = "ca43a4649897a01499311448e33d6c129718ee51";
const HASH = "0xcf7272c307eb9b69d3e98b44525834d8142176bd62b56f9a10bbb26872f73b40" as const;
const OTHER_HASH = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as const;
const KEY_HASH = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" as const;
const OTHER_KEY_HASH = "0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc" as const;

const BASE_ANCHOR: AnchoredRecord = {
  owner: OWNER,
  commit: COMMIT,
  reportHash: HASH,
  score: 76,
  keyHash: KEY_HASH,
  anchoredAt: 1796000000n,
};

function makeBaseInput(overrides: Partial<VerifyReportInput> = {}): VerifyReportInput {
  return {
    anchor: BASE_ANCHOR,
    keyStatus: { registered: true, possessionProven: true, keyHash: KEY_HASH },
    ownership: { found: true, ownerHex: OWNER },
    headOwnership: { found: true, ownerHex: OWNER },
    onDefaultBranch: true,
    reScanHash: HASH,
    reScanScore: 76,
    headCommit: COMMIT.slice(2),
    ...overrides,
  };
}

describe("verifyReport", () => {
  it("reports not-anchored when anchor is null or zero", () => {
    expect(verifyReport(makeBaseInput({ anchor: null })).status).toBe("not-anchored");
    expect(
      verifyReport(
        makeBaseInput({
          anchor: {
            ...BASE_ANCHOR,
            owner: "0x0000000000000000000000000000000000000000",
            anchoredAt: 0n,
          },
        }),
      ).status,
    ).toBe("not-anchored");
  });

  it("reports verified when anchor, ownership, key, hash, and HEAD all match", () => {
    const out = verifyReport(makeBaseInput());
    expect(out.status).toBe("verified");
    expect(out.changedSince).toBe(false);
    expect(out.keyChanged).toBe(false);
  });

  it("reports report-mismatch when re-scan hash differs", () => {
    const out = verifyReport(makeBaseInput({ reScanHash: OTHER_HASH }));
    expect(out.status).toBe("report-mismatch");
    expect(out.message).toBe("This report doesn't match the code at that commit.");
  });

  it("reports report-mismatch when the anchored score differs from the re-scan", () => {
    const out = verifyReport(makeBaseInput({ anchor: { ...BASE_ANCHOR, score: 100 } }));
    expect(out.status).toBe("report-mismatch");
    expect(out.message).toBe(
      "This report doesn't match the code at that commit: the anchored score is 100, but the code scores 76.",
    );
  });

  it("flags changedSince when HEAD differs from anchored commit", () => {
    const out = verifyReport(makeBaseInput({ headCommit: NEWER_COMMIT }));
    expect(out.status).toBe("verified");
    expect(out.changedSince).toBe(true);
    expect(out.changedSinceMessage).toBe("The code changed since this check.");
  });

  it("flags keyChanged as informational without failing verification", () => {
    const out = verifyReport(
      makeBaseInput({
        keyStatus: { registered: true, possessionProven: true, keyHash: OTHER_KEY_HASH },
      }),
    );
    expect(out.status).toBe("verified");
    expect(out.keyChanged).toBe(true);
    expect(out.keyChangedMessage).not.toBeNull();
  });

  it("refuses a fork commit that names the signer while the default branch names the owner", () => {
    const out = verifyReport(
      makeBaseInput({
        anchor: { ...BASE_ANCHOR, owner: OTHER },
        ownership: { found: true, ownerHex: OTHER },
        headOwnership: { found: true, ownerHex: OWNER },
        onDefaultBranch: false,
        headCommit: NEWER_COMMIT,
      }),
    );
    expect(out.status).toBe("owner-mismatch");
    expect(out.message).toBe("The .cupel.json file names a different address.");
  });

  it("refuses an anchored commit outside the default branch, even from the owner", () => {
    const out = verifyReport(makeBaseInput({ onDefaultBranch: false, headCommit: NEWER_COMMIT }));
    expect(out.status).toBe("not-on-default-branch");
    expect(out.message).toBe("The anchored commit is not part of this repository's default branch.");
  });

  it("needs the ownership file on the default branch as well", () => {
    const out = verifyReport(makeBaseInput({ headOwnership: { found: false, ownerHex: null } }));
    expect(out.status).toBe("no-ownership-file");
  });

  it("reports owner-mismatch and no-ownership-file in plain English", () => {
    const mismatch = verifyReport(
      makeBaseInput({ ownership: { found: true, ownerHex: OTHER } }),
    );
    expect(mismatch.status).toBe("owner-mismatch");
    expect(mismatch.message).toBe("The .cupel.json file names a different address.");

    const missing = verifyReport(
      makeBaseInput({ ownership: { found: false, ownerHex: null } }),
    );
    expect(missing.status).toBe("no-ownership-file");
    expect(missing.message).toBe(
      "Add a .cupel.json file with your address to the repository, then scan again.",
    );
  });
});

describe("findOwnerAnchor", () => {
  const registry = (byAccount: Record<string, AnchoredRecord>) => {
    const reads: string[] = [];
    const readLatestBy = async (account: `0x${string}`) => {
      reads.push(account);
      return (
        byAccount[account.toLowerCase()] ?? {
          ...BASE_ANCHOR,
          owner: "0x0000000000000000000000000000000000000000" as const,
          anchoredAt: 0n,
        }
      );
    };
    return { readLatestBy, reads };
  };

  it("asks the registry once for the owner's own anchor, however many strangers anchored", async () => {
    const { readLatestBy, reads } = registry({ [OWNER]: { ...BASE_ANCHOR, anchoredAt: 2n } });
    const found = await findOwnerAnchor({ owner: OWNER, readLatestBy });
    expect(found?.anchoredAt).toBe(2n);
    expect(reads).toEqual([OWNER]);
  });

  it("never returns a stranger's anchor: no anchor by the owner means none", async () => {
    const { readLatestBy } = registry({ [OTHER]: { ...BASE_ANCHOR, owner: OTHER } });
    expect(await findOwnerAnchor({ owner: OWNER, readLatestBy })).toBeNull();
  });

  it("returns nothing when no account is named", async () => {
    const { readLatestBy, reads } = registry({});
    expect(await findOwnerAnchor({ owner: null, readLatestBy })).toBeNull();
    expect(reads).toEqual([]);
  });

  it("ignores an answer that names another account", async () => {
    const readLatestBy = async () => ({ ...BASE_ANCHOR, owner: OTHER });
    expect(await findOwnerAnchor({ owner: OWNER, readLatestBy })).toBeNull();
  });
});

describe("a repository whose owner cannot be told", () => {
  it("is not verified when anchors exist but the default branch has no ownership file", () => {
    const outcome = verifyReport(
      makeBaseInput({ anchor: null, headOwnership: { found: false, ownerHex: null } }),
    );
    expect(outcome.status).toBe("no-ownership-file");
  });

  it("is simply not anchored when the owner never anchored", () => {
    const outcome = verifyReport(
      makeBaseInput({ anchor: null, headOwnership: { found: true, ownerHex: OWNER } }),
    );
    expect(outcome.status).toBe("not-anchored");
  });
});

describe("ownership of the scanned commit", () => {
  const SCANNED = "1".repeat(40);
  const TIP = "2".repeat(40);
  const TREE = "3".repeat(40);

  /** GitHub as far as the check sees it: the head, a comparison, and `.cupel.json` per commit. */
  function fakeGitHub(files: Record<string, string | null>, compare: string | 404) {
    const calls: string[] = [];
    const fetchFn = (async (input: string) => {
      calls.push(input);
      if (input.endsWith("/commits/HEAD")) {
        return Response.json({ sha: TIP, commit: { tree: { sha: TREE } } });
      }
      if (input.includes("/compare/")) {
        return compare === 404
          ? new Response("Not Found", { status: 404 })
          : Response.json({ status: compare, base_commit: { commit: { tree: { sha: TREE } } } });
      }
      const owner = files[input.split("/").at(-2) ?? ""];
      return owner
        ? Response.json({ cupel: 1, owner })
        : new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;
    return { fetchFn, calls };
  }

  const check = (fetchFn: typeof fetch, commit = SCANNED, account: string = OWNER) =>
    checkAnchorRights({ owner: "o", repo: "r", commit, account, fetchFn });

  it("accepts an earlier commit of the default branch", async () => {
    const { fetchFn } = fakeGitHub({ [SCANNED]: OWNER, [TIP]: OWNER }, "ahead");
    expect(await check(fetchFn)).toEqual({ ok: true, message: null });
  });

  it("makes no comparison for the head itself", async () => {
    const { fetchFn, calls } = fakeGitHub({ [TIP]: OWNER }, "diverged");
    expect((await check(fetchFn, TIP)).ok).toBe(true);
    expect(calls.filter((url) => url.includes("/compare/"))).toEqual([]);
  });

  it("refuses a fork commit naming the signer when the default branch names someone else", async () => {
    const { fetchFn } = fakeGitHub({ [SCANNED]: OTHER, [TIP]: OWNER }, "diverged");
    expect(await check(fetchFn, SCANNED, OTHER)).toEqual({ ok: false, message: OWNER_MISMATCH_MSG });
  });

  it("refuses a commit outside the default branch", async () => {
    for (const status of ["diverged", "behind", 404] as const) {
      const { fetchFn } = fakeGitHub({ [SCANNED]: OWNER, [TIP]: OWNER }, status);
      expect(await check(fetchFn)).toEqual({ ok: false, message: NOT_ON_DEFAULT_BRANCH_MSG });
    }
  });

  it("counts only the head and its ancestors as the default branch", async () => {
    const results: boolean[] = [];
    for (const status of ["identical", "ahead", "behind", "diverged"]) {
      const { fetchFn } = fakeGitHub({}, status);
      results.push((await compareWithHead("o", "r", SCANNED, TIP, fetchFn)).onDefaultBranch);
    }
    expect(results).toEqual([true, true, false, false]);
  });
});
