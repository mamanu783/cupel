import { describe, expect, it } from "vitest";
import { proofSteps, verdictOf, type ProofInput } from "../src/features/verify/proofSteps.js";
import { verifyReport, type AnchoredRecord, type VerifyReportInput } from "../src/features/verify/verifyReport.js";

const OWNER = "0x1111111111111111111111111111111111111111" as const;
const OTHER = "0x2222222222222222222222222222222222222222" as const;
const COMMIT = "0x9e0cdc2be912415e0cc9159b52d26db76ffe99b0" as const;
const HASH = "0xcf7272c307eb9b69d3e98b44525834d8142176bd62b56f9a10bbb26872f73b40" as const;
const OTHER_HASH = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as const;
const KEY_HASH = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" as const;

const ANCHOR: AnchoredRecord = {
  owner: OWNER,
  commit: COMMIT,
  reportHash: HASH,
  score: 76,
  keyHash: KEY_HASH,
  anchoredAt: 1796000000n,
};

function verifyInput(overrides: Partial<VerifyReportInput> = {}): VerifyReportInput {
  return {
    anchor: ANCHOR,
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

/** The proof chain for a finished check, built from the same inputs `verifyReport` judged. */
function finished(overrides: Partial<VerifyReportInput> = {}) {
  const v = verifyInput(overrides);
  const outcome = verifyReport(v);
  const input: ProofInput = {
    repoLabel: "owner/repo",
    stage: "done",
    outcome,
    headOwnership: v.headOwnership,
    anchor: v.anchor,
    ownership: v.ownership,
    onDefaultBranch: v.onDefaultBranch,
    scannedFiles: 17,
    rulesVersion: "rules-v1",
    headCommit: v.headCommit,
  };
  const steps = proofSteps(input);
  return { outcome, steps, state: Object.fromEntries(steps.map((s) => [s.id, s.state])) };
}

describe("proofSteps", () => {
  it("shows every step passed for a verified report, with the signature checked at anchoring", () => {
    const { outcome, steps, state } = finished();
    expect(verdictOf(outcome)).toBe("verified");
    expect(state).toEqual({
      repository: "pass",
      owner: "pass",
      anchored: "pass",
      commit: "pass",
      reproduced: "pass",
      signed: "pass",
      key: "pass",
      code: "pass",
    });
    const signed = steps.find((s) => s.id === "signed")!;
    expect(signed.text).toContain("when it recorded this anchor");
    expect(signed.text).not.toMatch(/verified now/i);
    expect(steps.find((s) => s.id === "reproduced")!.text).toContain("17 files");
  });

  it("fails the re-scan step on a forged score and keeps the flow's own words", () => {
    const { outcome, steps, state } = finished({ reScanScore: 57 });
    expect(verdictOf(outcome)).toBe("mismatch");
    expect(state.reproduced).toBe("fail");
    expect(steps.find((s) => s.id === "reproduced")!.text).toBe(
      "This report doesn't match the code at that commit: the anchored score is 76, but the code scores 57.",
    );
    expect(state.owner).toBe("pass");
    expect(state.commit).toBe("pass");
  });

  it("fails the re-scan step when the hashes differ", () => {
    const { state, steps } = finished({ reScanHash: OTHER_HASH });
    expect(state.reproduced).toBe("fail");
    expect(steps.find((s) => s.id === "reproduced")!.text).toBe("This report doesn't match the code at that commit.");
  });

  it("fails the commit step and skips the re-scan when the commit left the default branch", () => {
    const { outcome, state } = finished({ onDefaultBranch: false });
    expect(verdictOf(outcome)).toBe("unverifiable");
    expect(state.commit).toBe("fail");
    expect(state.reproduced).toBe("skipped");
  });

  it("fails the commit step when the commit's own .cupel.json names someone else", () => {
    const { outcome, state, steps } = finished({ ownership: { found: true, ownerHex: OTHER } });
    expect(outcome.status).toBe("owner-mismatch");
    expect(state.owner).toBe("pass");
    expect(state.commit).toBe("fail");
    expect(steps.find((s) => s.id === "commit")!.text).toBe("The .cupel.json file names a different address.");
  });

  it("fails the owner step when the default branch has no ownership file", () => {
    const { outcome, state } = finished({ anchor: null, headOwnership: { found: false, ownerHex: null } });
    expect(outcome.status).toBe("no-ownership-file");
    expect(state.owner).toBe("fail");
    expect(state.anchored).toBe("skipped");
    expect(state.signed).toBe("skipped");
  });

  it("shows a neutral anchored step when nothing is anchored", () => {
    const { outcome, state, steps } = finished({ anchor: null, headOwnership: null });
    expect(verdictOf(outcome)).toBe("not-anchored");
    expect(state.anchored).toBe("info");
    expect(steps.find((s) => s.id === "anchored")!.text).toBe("This repository has not been anchored on QoreChain yet.");
    expect(state.reproduced).toBe("skipped");
  });

  it("marks a changed key and newer code as warnings that leave the verdict alone", () => {
    const { outcome, state } = finished({
      headCommit: "ca43a4649897a01499311448e33d6c129718ee51",
      keyStatus: { registered: true, possessionProven: true, keyHash: OTHER_HASH },
    });
    expect(verdictOf(outcome)).toBe("verified");
    expect(state.key).toBe("warn");
    expect(state.code).toBe("warn");
  });

  it("resolves steps one stage at a time while the page is still checking", () => {
    const base: ProofInput = {
      repoLabel: "owner/repo",
      stage: "anchors",
      outcome: null,
      headOwnership: null,
      anchor: null,
      ownership: null,
      onDefaultBranch: null,
      scannedFiles: null,
      rulesVersion: "rules-v1",
      headCommit: null,
    };
    const states = (input: ProofInput) => Object.fromEntries(proofSteps(input).map((s) => [s.id, s.state]));

    expect(states(base)).toMatchObject({ repository: "pass", owner: "waiting", reproduced: "waiting" });
    expect(states({ ...base, stage: "ownership" })).toMatchObject({ owner: "running", anchored: "running" });
    expect(
      states({ ...base, stage: "commit", headOwnership: { found: true, ownerHex: OWNER }, anchor: ANCHOR }),
    ).toMatchObject({ owner: "pass", anchored: "pass", commit: "running", reproduced: "waiting" });
    expect(
      states({
        ...base,
        stage: "rescan",
        headOwnership: { found: true, ownerHex: OWNER },
        anchor: ANCHOR,
        ownership: { found: true, ownerHex: OWNER },
        onDefaultBranch: true,
      }),
    ).toMatchObject({ commit: "pass", reproduced: "running" });
  });
});
