import { NO_OWNERSHIP_FILE_MSG, NOT_ON_DEFAULT_BRANCH_MSG, OWNER_MISMATCH_MSG } from "../ownership/cupelFile.js";
import type { StepState } from "../../ui/StatusIcon.js";

export interface ChecklistItem {
  label: string;
  state: StepState;
}

/**
 * The ownership check runs in order (the file is found, it names this account, the commit is on the
 * default branch) and stops at the first refusal; this turns its answer into one state per item.
 */
export function ownershipChecklist(result: { ok: boolean; message: string | null } | null, running: boolean): ChecklistItem[] {
  const labels = [
    ".cupel.json is in the repository at the scanned commit and on the default branch",
    "It names the account you're connected with",
    "The scanned commit is part of the default branch",
  ];
  let states: StepState[];
  if (running) states = ["running", "waiting", "waiting"];
  else if (!result) states = ["waiting", "waiting", "waiting"];
  else if (result.ok) states = ["pass", "pass", "pass"];
  else if (result.message === NO_OWNERSHIP_FILE_MSG) states = ["fail", "skipped", "skipped"];
  else if (result.message === OWNER_MISMATCH_MSG) states = ["pass", "fail", "skipped"];
  else if (result.message === NOT_ON_DEFAULT_BRANCH_MSG) states = ["pass", "pass", "fail"];
  else states = ["skipped", "skipped", "skipped"];
  return labels.map((label, i) => ({ label, state: states[i] ?? "waiting" }));
}

/** Which of the three QoreX approvals is under way, read from the anchoring step's own message. */
export function signingStage(message: string | null): 0 | 1 | 2 | null {
  if (!message) return null;
  if (message.startsWith("Step 1/3")) return 0;
  if (message.startsWith("Checking the signed approval") || message.startsWith("Step 2/3") || message.startsWith("Waiting for testnet")) return 1;
  if (message.startsWith("Step 3/3")) return 2;
  return null;
}
