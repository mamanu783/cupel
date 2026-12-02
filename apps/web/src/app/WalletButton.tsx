import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Wallet } from "lucide-react";
import { CUPEL_CHAIN_ID } from "../chain/generated/contracts.js";

/**
 * RainbowKit's connect control, drawn as a secondary button: only owners anchoring a report need a
 * wallet, so it never outranks the page's own action.
 */
export function WalletButton({ block = false }: { block?: boolean }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        const width = block ? "w-full" : "";
        if (!mounted) {
          return <span aria-hidden className={`invisible btn-secondary btn-small ${width}`}>Connect QoreX</span>;
        }
        if (!account || !chain) {
          return (
            <button type="button" onClick={openConnectModal} className={`btn-secondary btn-small ${width}`}>
              <Wallet size={16} aria-hidden />
              Connect QoreX
            </button>
          );
        }
        if (chain.unsupported || chain.id !== CUPEL_CHAIN_ID) {
          return (
            <button
              type="button"
              onClick={openChainModal}
              className={`btn-secondary btn-small bg-warn ${width}`}
            >
              Wrong network: switch QoreX to QoreChain testnet
            </button>
          );
        }
        return (
          <button type="button" onClick={openAccountModal} className={`btn-secondary btn-small ${width}`}>
            <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-ink bg-lime" />
            <span className="sr-only">Connected as </span>
            <span className="font-mono text-[13px]">{account.displayName}</span>
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
