import { ExternalLink } from "lucide-react";
import { EXPLORER_URL } from "../app/links.js";

/** A link to the QoreChain explorer, which opens on mainnet until the visitor switches it. */
export function ExplorerLink({ path, label = "View on the QoreChain explorer" }: { path: string; label?: string }) {
  return (
    <span>
      <a
        href={`${EXPLORER_URL}/${path}`}
        target="_blank"
        rel="noreferrer"
        className="link inline-flex items-center gap-1"
      >
        {label}
        <ExternalLink size={14} aria-hidden />
      </a>{" "}
      <span className="text-muted">(switch the explorer to Testnet)</span>
    </span>
  );
}
