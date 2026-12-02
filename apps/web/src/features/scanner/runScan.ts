import type { Finding } from "./rules/ruleTypes.js";
import type { WorkerRequest, WorkerResponse } from "./scan.worker.js";

export interface ScanProgress {
  scannedFiles: number;
  findingsSoFar: number;
}

export interface ScanSession {
  addFile: (path: string, content: string) => void;
  finish: () => Promise<Finding[]>;
  abort: () => void;
}

export function createScanSession(
  onProgress?: (progress: ScanProgress) => void,
): ScanSession {
  const worker = new Worker(new URL("./scan.worker.ts", import.meta.url), {
    type: "module",
  });

  let scannedFiles = 0;
  let findingsSoFar = 0;
  let settled = false;
  let resolveComplete: ((findings: Finding[]) => void) | null = null;
  let rejectComplete: ((err: Error) => void) | null = null;

  const donePromise = new Promise<Finding[]>((resolve, reject) => {
    resolveComplete = resolve;
    rejectComplete = reject;
  });

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const msg = event.data;
    if (msg.type === "fileDone") {
      scannedFiles++;
      findingsSoFar += msg.count;
      onProgress?.({ scannedFiles, findingsSoFar });
      return;
    }
    if (msg.type === "complete" && !settled) {
      settled = true;
      worker.terminate();
      resolveComplete?.(msg.findings);
    }
  };

  worker.onerror = (event: ErrorEvent) => {
    if (!settled) {
      settled = true;
      worker.terminate();
      rejectComplete?.(new Error(event.message || "Scanner worker failed."));
    }
  };

  return {
    addFile(path: string, content: string) {
      if (settled) return;
      const req: WorkerRequest = { type: "scanFile", path, content };
      worker.postMessage(req);
    },
    finish() {
      if (!settled) {
        const req: WorkerRequest = { type: "finish" };
        worker.postMessage(req);
      }
      return donePromise;
    },
    abort() {
      if (!settled) {
        settled = true;
        worker.terminate();
        rejectComplete?.(new Error("Scan cancelled."));
      }
    },
  };
}
