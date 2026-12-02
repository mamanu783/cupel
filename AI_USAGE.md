# AI Usage

## Tools used

- **Antigravity coding assistant (Gemini):** repository scaffolding, implementation, unit tests, documentation drafts and verification scripts.
- **Claude Code (Claude Sonnet 5.5):** code review, scripted testnet runs, defect fixes with their tests, and updates to the documentation.
- **Claude Code (Claude Opus 5.5):** the interface redesign of 2 December: layout, components, styles, their tests and the design notes in the README.

## What AI generated

- Workspace configuration (`pnpm-workspace.yaml`, root `package.json`) and documentation (`README.md`, `AI_USAGE.md`).
- Smart contract (`apps/contracts/contracts/registry/CupelRegistry.sol`) and its post-quantum signature check and text helpers (`contracts/pqc/`), with test stand-ins for the two precompiles (`contracts/testing/`), Hardhat tests (`test/registry/CupelRegistry.test.ts`, `test/failClosed.test.ts`), Ignition module (`ignition/modules/CupelRegistry.ts`) and utility scripts (`scripts/checkPrecompiles.ts`, `scripts/exportAbi.ts`).
- Web application modules under `apps/web/src/`: app shell (`app/`, `ui/`), GitHub repository loader (`features/repo-source/`), Web Worker scanner and `rules-v1.json` (`features/scanner/`), scoring and canonical report hashing (`features/report/`), ownership check (`features/ownership/cupelFile.ts`), anchoring and hybrid memo transaction (`features/anchoring/`), badge generator (`features/badge/`) and verification page and logic (`features/verify/`).
- The wallet and chain code under `apps/web/src/features/wallet/` and `apps/web/src/chain/keyStatus.ts`, written on QoreChain's official kits.
- Vitest unit tests and fixtures under `apps/web/test/`.
- SPA rewrite configuration (`apps/web/vercel.json`), derived from official Vercel documentation.
- Fixes found by running the app end to end: the verify page compares the anchored score with the re-scanned score; a reverted anchor transaction is reported as a failure; the anchor call is checked with `eth_call` before the wallet is asked to send it; a refused wallet request shows a short message; a scan or re-scan with files that could not be downloaded is not anchored or judged; the scanner listens for messages only inside its worker; the report page fits a phone screen.
- Ownership hardening after those runs: `.cupel.json` must name the owner on the default branch too, the anchored commit must belong to that branch, verification uses the owner's newest anchor rather than anyone's, the verify page shows the verified findings and what was checked on chain, and explorer links point at hashes the explorer resolves.

## What AI ran and checked

- Every detection rule in `rules-v1.json` was checked against pinned local clones or saved official documentation snapshots, with file and line citations.
- Unit tests, intentional guard break-and-restore checks, production builds and live scans of public repositories (`MetaMask/eth-sig-util`, `Uniswap/v3-core`, `pmndrs/zustand`).
- The `CupelRegistry` testnet deployment, and a live probe of the post-quantum precompiles.
- End-to-end testnet runs of scan, anchor, memo transaction, badge and verify, plus refusal and abuse cases. These used **script test accounts and a stand-in for the wallet**, with a stand-in for GitHub serving a demo repository. They were not QoreX approvals.

## How the interface was made (2 December 2026)

The project owner chose a free Figma Community design, “Positivus — Digital Marketing Agency”, as a mood board for the look: its type, palette, outlines and hard shadows, card shapes and buttons. An AI coding session (Claude Code) then built the interface from the project's own UI research (content, structure, screens, wording and the two key visuals: the proof chain on the verify page and the score bar with its arithmetic) in that style, writing its own components. Nothing from the reference design's layout, text or images was copied. The session ran the tests and builds, computed every colour pair's contrast, and checked each page in a headless browser at desktop and phone widths. Scanning, hashing, anchoring, signing and verification logic, the contract and the refusal messages were left as they were.

## What people did

- The project owner delegated the open design questions to the AI on 30 November, to be decided from cited research, and supplied the `LICENSE` copyright line.
- The project owner decided the product scope and name, the severity order, the scoring formula, the licence (MIT), the hosting and package manager, approved the architecture, and funded the testnet deployer account.
- Left to the project owner: reviewing the work, the QoreX wallet run, git commits and pushes, public repository settings, the Vercel deployment and the hackathon submission.
