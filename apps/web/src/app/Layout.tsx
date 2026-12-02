import { ExternalLink, Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { CUPEL_REGISTRY_ADDRESS } from "../chain/generated/contracts.js";
import { shortHash } from "../ui/Hash.js";
import { LogoMark } from "../ui/Logo.js";
import { EXPLORER_URL } from "./links.js";
import { TESTNET_NOTE, TestnetChip } from "./TestnetChip.js";
import { WalletButton } from "./WalletButton.js";

interface LayoutProps {
  children: ReactNode;
}

const NAV = [
  { to: "/#how-it-works", label: "How it works" },
  { to: "/verify", label: "Verify a badge" },
] as const;

function navClass({ isActive }: { isActive: boolean }) {
  return `rounded-tag px-2 py-1 text-[17px] underline-offset-8 hover:underline hover:decoration-lime hover:decoration-[3px] ${isActive ? "underline decoration-ink decoration-2" : ""}`;
}

export function Layout({ children }: LayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMenuOpen(false), [location.pathname, location.hash]);

  // "How it works" points into the home page; scroll there once the section is on screen.
  useEffect(() => {
    if (!location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ block: "start" });
  }, [location.pathname, location.hash]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-control focus:border focus:border-ink focus:bg-lime focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-ink bg-paper">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5 rounded-tag" aria-label="Cupel home">
            <LogoMark />
            <span className="text-2xl font-bold tracking-tight">Cupel</span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-5 lg:flex">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end className={item.to.includes("#") ? () => navClass({ isActive: false }) : navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <TestnetChip />
            <div className="hidden lg:block">
              <WalletButton />
            </div>
            <button
              type="button"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-ink lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            </button>
          </div>
        </div>
        <div id="mobile-menu" hidden={!menuOpen} className="border-t border-ink bg-paper px-4 pt-2 pb-4 lg:hidden">
          <nav aria-label="Menu" className="flex flex-col">
            {NAV.map((item) => (
              <Link key={item.to} to={item.to} className="border-b border-line py-3 text-lg">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4">
            <WalletButton block />
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        {children}
      </main>

      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <footer className="on-dark mx-auto mt-16 w-full max-w-[1200px] px-4 sm:px-8">
      <div className="rounded-t-card bg-ink-2 px-6 pt-10 pb-8 text-paper sm:rounded-t-panel sm:px-12">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-md">
            <div className="flex items-center gap-2.5">
              <LogoMark />
              <span className="text-2xl font-bold">Cupel</span>
            </div>
            <p className="mt-4 text-muted-on-dark">
              Find the quantum-vulnerable cryptography in a codebase, and prove you've checked with a badge
              anyone can verify.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link to="/" className="link hover:text-ink">Scan a repository</Link>
            <Link to="/verify" className="link hover:text-ink">Verify a badge</Link>
            <Link to="/#how-it-works" className="link hover:text-ink">How it works</Link>
          </nav>
        </div>

        <div className="mt-8 grid gap-4 border-t border-muted pt-6 text-sm lg:grid-cols-2">
          <p>
            <span className="highlight mr-2 font-medium">Testnet</span>
            {TESTNET_NOTE}
          </p>
          <p>
            <span className="mr-2 inline-block rounded-tag bg-paper px-2 py-0.5 font-medium text-ink">Demo data</span>
            Anything marked <strong>Sample</strong> or <strong>Illustration</strong> is an example. Every other
            score, hash and address comes from GitHub or QoreChain testnet as you watch.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-3 text-sm text-muted-on-dark sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p>
            CupelRegistry{" "}
            <a
              href={`${EXPLORER_URL}/address/${CUPEL_REGISTRY_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="link inline-flex items-center gap-1 font-mono text-paper hover:text-ink"
            >
              {shortHash(CUPEL_REGISTRY_ADDRESS)}
              <ExternalLink size={14} aria-hidden />
              <span className="sr-only">(opens the QoreChain explorer)</span>
            </a>{" "}
            (switch the explorer to Testnet)
          </p>
          <p>MIT licence · A cupel is the small vessel used to assay precious metal.</p>
        </div>
      </div>
    </footer>
  );
}
