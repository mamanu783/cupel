export type ScanStage = "resolving" | "listing" | "scanning";

export interface ScanProgressView {
  stage: ScanStage;
  scanned: number | null;
  total: number | null;
}

/** Reads the scanner's own status lines ("Scanning 12 / 17 files...") into a stage and a count. */
export function readScanStatus(status: string | null): ScanProgressView | null {
  if (!status) return null;
  const counted = /^Scanning (\d+) \/ (\d+) files/.exec(status);
  if (counted) return { stage: "scanning", scanned: Number(counted[1]), total: Number(counted[2]) };
  if (status.startsWith("Listing")) return { stage: "listing", scanned: null, total: null };
  if (status.startsWith("Resolving")) return { stage: "resolving", scanned: null, total: null };
  return null;
}
