import { useEffect, useState } from "react";
import { CUPEL_REGISTRY_ADDRESS } from "../chain/generated/contracts.js";
import { readChainSnapshot, REGISTRY_DEPLOY_BLOCK, type ChainSnapshot } from "../chain/chainSnapshot.js";
import { shortHash } from "../ui/Hash.js";
import { StatusIcon } from "../ui/StatusIcon.js";
import { EXPLORER_URL } from "./links.js";

type Load = { status: "loading" } | { status: "ready"; data: ChainSnapshot } | { status: "error" };

/** Read from QoreChain testnet when the page opens: nothing here is typed in by hand. */
export function LiveChainCard() {
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    readChainSnapshot()
      .then((data) => !cancelled && setLoad({ status: "ready", data }))
      .catch(() => !cancelled && setLoad({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const data = load.status === "ready" ? load.data : null;
  const fmt = (n: bigint | number) => n.toLocaleString("en-GB");
  const networkOk = data ? data.chainId === 9800 : null;

  return (
    <section aria-labelledby="live-title" className="on-dark rounded-card border border-ink bg-ink p-6 text-paper shadow-hard sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 id="live-title" className="text-lg font-semibold">
          Live from QoreChain testnet
        </h2>
        <span className="inline-flex items-center gap-2 text-sm text-muted-on-dark" aria-live="polite">
          <span
            aria-hidden
            className={`h-2.5 w-2.5 rounded-full border border-paper ${load.status === "ready" ? "bg-lime" : load.status === "error" ? "bg-danger" : "bg-paper"}`}
          />
          {load.status === "loading" ? "Reading…" : load.status === "error" ? "Node didn't answer" : "Read just now"}
        </span>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
        <div>
          <dt className="text-muted-on-dark">Network</dt>
          <dd className="mt-1 flex items-center gap-2 font-medium">
            {networkOk === null ? "—" : networkOk ? `chain ${data?.chainId}` : `chain ${data?.chainId} (unexpected)`}
          </dd>
        </div>
        <div>
          <dt className="text-muted-on-dark">Newest block</dt>
          <dd className="mt-1 font-medium tabular-nums">{data ? fmt(data.blockNumber) : "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-on-dark">CupelRegistry</dt>
          <dd className="mt-1">
            <a
              href={`${EXPLORER_URL}/address/${CUPEL_REGISTRY_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="link font-mono text-lime hover:text-ink"
            >
              {shortHash(CUPEL_REGISTRY_ADDRESS)}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-muted-on-dark">Contract code</dt>
          <dd className="mt-1 font-medium tabular-nums">
            {data ? (data.registryCodeBytes > 0 ? `${fmt(data.registryCodeBytes)} bytes` : "none found") : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-on-dark">Deployed in block</dt>
          <dd className="mt-1 font-medium tabular-nums">{fmt(REGISTRY_DEPLOY_BLOCK)}</dd>
        </div>
        <div>
          <dt className="text-muted-on-dark">Anchors recorded</dt>
          <dd className="mt-1 font-medium tabular-nums">{data?.anchorCount ?? "—"}</dd>
        </div>
      </dl>
      <p className="mt-5 flex items-start gap-2 text-sm text-muted-on-dark">
        <span className="text-ink">
          <StatusIcon state="info" size="sm" />
        </span>
        Anchors include the developers' own test runs. The explorer opens on mainnet: switch it to Testnet.
      </p>
    </section>
  );
}
