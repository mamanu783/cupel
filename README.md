# Cupel

> Find the quantum-vulnerable cryptography in a public JavaScript, TypeScript or Solidity repository, and prove you've checked with a badge anyone can verify.

## At a glance

| | |
|---|---|
| Live demo | [cupel-red.vercel.app](https://cupel-red.vercel.app) |
| Network | QoreChain testnet (`qorechain-diana`, EVM chain id 9800) |
| `CupelRegistry` | `0x95C067e094EF3bEb1e7154cC2d8d46b8e85Ea487` |
| Wallet | QoreX |
| Code | Solidity contracts (Hardhat), React + Vite web app |
| Licence | MIT |

## Contents

- [Quick start](#quick-start)
- [Why it exists](#why-it-exists)
- [Walkthrough](#walkthrough)
- [Under the hood](#under-the-hood)
- [Project map](#project-map)
- [On chain](#on-chain)
- [Tests and checks](#tests-and-checks)
- [Limits](#limits)
- [Thanks](#thanks)
- [Licence](#licence)

## Quick start

Prerequisites: Node.js 22+ and `pnpm` (verified with `pnpm 11.1.2` on Node `v24.11.1` on Windows and Node `v22.22.1` on Linux).

```sh
pnpm install
pnpm test
pnpm build
pnpm dev
```

`pnpm dev` starts the web app at `http://localhost:5173`. Scanning public repositories and opening `/verify/<owner>/<repo>` require no wallet and no GitHub token.

## Why it exists

NIST IR 8547 (final, 27 October 2026) deprecates quantum-vulnerable public-key cryptography (including RSA, ECDSA, and EdDSA) after 2030 and disallows it after 2035, with the most sensitive US federal systems migrating key establishment by 31 December 2030 (due to harvest-now-decrypt-later attacks) and signatures by 31 December 2031. The UK NCSC’s target dates are a full cryptographic discovery exercise by 2028, the highest-priority migration by 2031, and complete migration by 2035. Teams cannot migrate what they have not inventoried.

Sources: [NIST IR 8547](https://nvlpubs.nist.gov/nistpubs/ir/2026/NIST.IR.8547.pdf) · [UK NCSC, timelines for migration to post-quantum cryptography](https://www.ncsc.gov.uk/guidance/pqc-migration-timelines)

## Walkthrough

1. **Scan:** Paste a public GitHub repository URL. Cupel makes two unauthenticated GitHub API calls (one for the commit, one for its file tree) and fetches matching JS/TS, Solidity, and `package.json` files directly from `raw.githubusercontent.com` (up to 6 concurrent requests) inside the browser. A Web Worker runs `rules-v1` off the main thread.
2. **Report:** Findings are grouped by NIST-aligned severity — **Critical** (key establishment / encryption, −12 per distinct algorithm-and-file pair), **High** (quantum-vulnerable signatures and pairing proofs, −6), **Low** (NIST PQ categories 1–2 such as AES-128 and SHA-256, −1), and **Info** (categories 3–5 and post-quantum algorithms, 0 points) — starting from 100 with a floor of 0. The canonical JSON report (sorted keys, no whitespace) is hashed with `keccak256`.
3. **Prove and anchor (QoreChain testnet):** The repository owner adds `.cupel.json` (`{ "cupel": 1, "owner": "<qor1… or 0x…>" }`) on the default branch, scans a commit of that branch, signs the domain-separated anchor text (`cupel-v2|anchor|9800|<registry>|<signer>|<repo>|<commit>|<reportHash>|<score>|<nonce>|<expiresAt>`) with ML-DSA-87 in QoreX, and submits `anchor(...)` to `CupelRegistry`. The text names the registry, the signing account and an expiry 30 minutes after the chain's own time; the registry refuses an expired approval, one that runs more than a day ahead, and a name that is not lowercase `owner/repo`. The contract verifies the signature via `pqcVerify` (`0x…0a01`) against the possession-proven key from `pqcKeyStatus` (`0x…0a02`), failing closed if a precompile is inactive. Before anything is signed, the app requires `.cupel.json` to name the connected account both at the scanned commit and at the head of the default branch, and the commit to be that head or one of its ancestors. It runs the contract call as a read-only `eth_call` before asking QoreX to send it, and reports success only for a transaction that succeeded on chain.
4. **Hybrid-signed memo transaction:** QoreX sends a native `MsgSend` of 1 `uqor` to the owner's own `qor1` address with `cupel:<reportHash>` in the memo, hybrid-signed on the native lane.
5. **Badge and verify:** A shields.io static badge links to `/verify/<owner>/<repo>`, which needs no wallet. The page:
   - takes the newest anchor made by the account that `.cupel.json` on the default branch names, with one read of the registry (`latestBy`); anyone can anchor under any name, so other accounts' anchors don't count and don't slow the page down;
   - requires the anchored commit to be on the default branch and `.cupel.json` to name that account at that commit too (GitHub also serves commits that exist [only in a fork](https://docs.github.com/en/pull-requests/reference/forks) under the original repository's address);
   - re-scans the commit and compares both the report hash and the score with the anchored values;
   - states that `CupelRegistry` checked the ML-DSA-87 signature when it recorded the anchor, shows whether the owner's key has changed since, and says when the code has changed;
   - shows the verified report's score breakdown and findings.

## Under the hood

Scaffolded with [`create-qorechain-dapp`](https://www.npmjs.com/package/create-qorechain-dapp) `0.14.0` from its two official templates, each kept in its own folder under `apps/`:

- `apps/contracts` (`hardhat` template — Hardhat 3 + viem + Ignition + `scripts/window.ts`):
  ```sh
  npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
  ```
  - Template structure, `Counter` example, and `scripts/window.ts` are kept intact. Added `contracts/registry/CupelRegistry.sol`; `contracts/pqc/` (the QoreChain precompile interface, the check of an ML-DSA-87 approval against the account's registered key, and the approval-text helpers); `contracts/testing/` (stand-ins for the two precompiles, used only on a local test chain); `test/registry/CupelRegistry.test.ts`, `test/pqc.test.ts`, `test/failClosed.test.ts`, `test/helpers/pqTestKit.ts` and `test/vectors/`; `ignition/modules/CupelRegistry.ts`; `scripts/checkPrecompiles.ts`; and `scripts/exportAbi.ts`.
- `apps/web` (`viem-wagmi` template — Vite + React + wagmi + RainbowKit + `@qorechain/qorex-rainbowkit` + `@qorechain/evm`):
  ```sh
  npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
  ```
  - The template’s entry (`src/main.tsx`) and wallet config (`src/wagmi.ts`) are kept, changing only the app’s import path and its name (the page title in `index.html` too); the Vite and TypeScript configs are unchanged. The template’s demo screen `src/App.tsx` is replaced by `src/app/App.tsx`, and its README is kept with a short note at the top. Added routing (`src/app/`), `src/ui/Notice.tsx`, `src/features/repo-source/` (including the bounded download reader), `src/features/scanner/` (worker, time limit, one shared scan routine, and 48 source-cited rules in `rules-v1.json`), `src/features/report/`, `src/features/ownership/cupelFile.ts`, `src/features/anchoring/`, `src/features/wallet/` (QoreX detection, text signing, native sends and error messages), `src/chain/keyStatus.ts` (the key-status precompile read), `src/features/badge/`, `src/features/verify/`, Vitest unit tests (`test/`), and SPA rewrite config (`vercel.json`).

## Project map

[`apps/web/src/chain/generated/contracts.ts`](apps/web/src/chain/generated/contracts.ts), generated by `apps/contracts/scripts/exportAbi.ts` (`pnpm --filter contracts export:abi`).

## On chain

- **Network:** QoreChain testnet (`qorechain-diana`, EVM chain id `9800`)
- **Explorer:** `https://explore.qore.network` (switch the explorer to **Testnet** before opening the links below; it opens on mainnet)
- **`CupelRegistry` (0x):** [`0x95C067e094EF3bEb1e7154cC2d8d46b8e85Ea487`](https://explore.qore.network/address/0x95C067e094EF3bEb1e7154cC2d8d46b8e85Ea487)
- **`CupelRegistry` (qor1):** `qor1jhqx0cy5aua7k8n32nxzmr2xhr59afy8yn8wjv`
- **Deploy transaction:** [`0x6a8703c6f9227d561026f541319a6ef962432ea1adee32e184aa4f4cef4d3093`](https://explore.qore.network/tx/A92E770C15866974958F736411F7A1777746FBDAC397E487064F8D456B54AABB) (block `11112775`, gas used `1,472,223`). The explorer lists it under its Cosmos transaction hash, `A92E770C15866974958F736411F7A1777746FBDAC397E487064F8D456B54AABB`.
- **Deployment record:** [`apps/contracts/ignition/deployments/chain-9800/`](apps/contracts/ignition/deployments/chain-9800/) holds the compiler input and bytecode of this deployment; the code on chain equals the compiled bytecode.
- **Earlier deployments (retired):** `0xE713eBEe819C20ac5fE2F619f4e3B23C16A34B2D` signed a shorter text (no signer, no expiry) and had no lookup by account; `0xE219E729F3F71cA87bc0391Fd922332937E99927` used the same signed text as the current one but a different build of the signature check, which this repository now contains as its own code. Anything anchored there no longer counts.

## Tests and checks

Run all workspace tests from the repository root:

```sh
pnpm test
```

- `apps/contracts/test/` (Hardhat 3 `node:test` + viem, 30 passing):
  - `registry/CupelRegistry.test.ts` — shared approval-text vector (`cupel-v2`), valid ML-DSA-87 anchor + `Anchored` event + `keyHash`, forged signature, foreign-account submission, a second account holding the same key, expired and too-far expiry (`Expired`, `ExpiryTooFar`), expiry and registry bound into the text, replayed nonce (`NonceUsed`), invalid inputs (`ScoreOutOfRange`, `EmptyRepo`, `InvalidRepo`, `EmptyReport`), history order & `latest`, the owner's anchor found with `latestBy` behind 25 strangers' anchors, unregistered/unproven keys
  - `pqc.test.ts` — the signature check on its own: the registered key's hash, wrong chain id, wrong length, reserved prefix, no key, no proof of possession, other algorithm, either precompile without code, a refused signature; the text helpers
  - `failClosed.test.ts` — reverts `PrecompileInactive` when PQC precompiles have no code
  - `Counter.ts` — starter template baseline
- `apps/web/test/` (Vitest `3.2.7`, 22 files, 149 passing):
  - `parseRepoUrl.test.ts` — valid GitHub URLs, branch refs, and plain-English refusals
  - `selectFiles.test.ts` — supported extensions, vendored directory exclusions, 1 MB and 1,500-file caps, deterministic sorting
  - `rules.test.ts` — every rule in `rules-v1.json` has a complete source citation, hits its fixture, misses its near-miss, and produces zero findings on a clean tree
  - `score.test.ts` — NIST-ordered severity weights, distinct `(algorithm, file)` deduplication, Info = 0 points, floor at 0
  - `reportHash.test.ts` — canonical JSON key ordering, determinism across runs, sensitivity to single-finding changes
  - `anchorText.test.ts` — matches the identical shared vector verified by `CupelRegistry.test.ts`; anchoring connects to QoreX first, reports a reverted transaction as a failure and sends nothing the registry would refuse
  - `badgeUrl.test.ts` — colour band boundaries (`0`, `49`, `50`, `79`, `80`, `100`) and shields.io / verify URL encoding
  - `verifyReport.test.ts` — not anchored, verified match, report hash mismatch, anchored score mismatch, changed since check, key changed (informational), ownership file refusals, fork commits and commits outside the default branch, and keeping the owner's anchor when others anchor after it (one `latestBy` read, never a stranger's anchor)
  - `scanLimits.test.ts`, `selectFilesLimits.test.ts`, `fetchLimits.test.ts`, `deadline.test.ts` — a hostile repository: a crafted line that used to take minutes, walls of matches, symbolic links, unsafe paths, size and time budgets, oversized or unanswered downloads
  - `addresses.test.ts`, `keyStatus.test.ts`, `qorexProvider.test.ts`, `walletErrors.test.ts`, `signText.test.ts`, `sendNative.test.ts`, `memoTx.test.ts` — the wallet and chain code written for this app: address forms, an empty key-status answer refused, QoreX detection, plain-English wallet errors, signature and memo limits, the self-send message
  - `repoParams.test.ts`, `render.test.ts`, `headers.test.ts` — owner, repository and branch taken from a link; text from a repository shown as text (HTML and SVG), badge links; response headers

## Limits

- GitHub's unauthenticated API allows 60 requests per hour per IP (2 calls per scan, up to 2 more when anchoring, 2 or 3 per verify).
- Very large repositories are scanned partially and flagged as partial: where GitHub's git-trees response sets `truncated: true`, or more than 1,500 matching files exist, or the files add up to more than 64 MiB. A report lists at most 200 matches per file and 5,000 in all (the score counts each algorithm once per file). A scan that takes more than 3 minutes is stopped with a plain-English message. Symbolic links and unusual file names are skipped.
- What is scanned: `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx`, `.sol` files and `package.json`, up to 1 MB each, outside folders named `node_modules`, `dist`, `build`, `lib`, `vendor` and `.git`. Cryptography in other languages, in those folders, in larger files or past the limits above is not seen: a high score means the scanned files are clean, not the repository.
- Only the `rules-v1` rule set exists; the on-chain anchor does not store a rules version string, so verification re-scans with `rules-v1`.
- QoreChain's PQC precompiles (`0x…0a01`, `0x…0a02`) are active on testnet only.
- Anchoring on the EVM lane requires a QoreX account imported from MetaMask (coin type 60); QoreChain-key (coin 118) accounts cannot send EVM transactions yet.
- The README badge is a static image: anyone can paste a picture of any score into any README. The proof lives at the linked `/verify/<owner>/<repo>` page, which shows a score only for a report that is anchored by the repository's owner and matches the code, and which offers the badge only then.
- Control of the default branch is the proof of ownership. Removing or renaming `.cupel.json` there, naming another account, or rewriting history so that the anchored commit leaves the branch ends the verification until the owner anchors again. GitHub's raw file host may serve an older copy of a branch file for a few minutes; Cupel reads the file at the head commit it looked up.
- Anyone with a registered post-quantum key can anchor under any repository name; those anchors don't count. They fill the registry's history and cost the sender gas, but the verify page asks for the owner's own newest anchor directly, so they cannot hide it or slow the page down.
- An anchor cannot be withdrawn; a newer anchor by the same owner replaces it. If the owner's post-quantum key changes, older anchors keep verifying and the page says the key has changed.
- Approvals expire 30 minutes after the chain's time and may not run more than a day ahead. A signature is bound to one registry, one account and one nonce.
- `pnpm audit --prod` lists 6 advisories (3 high, 3 moderate) in the wallet stack that the template brings (`ws`, `zod`, `uuid`, `decode-uri-component`); they sit in wallet-stack packages the template brings. The app's wallet list is QoreX and the injected wallet only (`apps/web/src/wagmi.ts`), it has no server, and it passes no outside text to those libraries.
- Explorer links open on mainnet until the explorer is switched to Testnet.

## Thanks

### Design

- **Original design:** the look is adapted from “Positivus — Digital Marketing Agency”, a free design from the Figma Community.
- **Fonts:** Space Grotesk (SIL Open Font License 1.1, The Space Grotesk Project Authors) and JetBrains Mono (SIL Open Font License 1.1, The JetBrains Mono Project Authors), self-hosted through the Fontsource packages `@fontsource-variable/space-grotesk` `5.3.0` and `@fontsource-variable/jetbrains-mono` `5.3.0`
- **Icons:** Lucide, `lucide-react` `1.86.0` (ISC, Lucide Icons and Contributors)
- **Styling:** Tailwind CSS `4.3.5` with its official Vite plugin `@tailwindcss/vite` `4.3.5` (MIT, Tailwind Labs)
- **Colour and contrast:** ink `#191A23`, lime `#B9FF66`, light grey `#F3F3F3` and white, with status fills for success (lime), pending (grey), warning (`#FFB938`) and danger (`#FF6B5B`). Every status is shown with an icon shape and a word as well as a colour. Text pairs meet WCAG 2.2 AA: ink on white 17.31:1, on light grey 15.60:1, on lime 14.47:1, on the danger fill 6.19:1, on the warning fill 10.09:1; secondary text `#4B4C57` on white 8.50:1; borders, focus rings and the score bar against its bands are at least 6.98:1.
- **Motion:** three short transitions (the score bar's first fill, proof steps as they resolve, the anchored panel); none when the system asks for reduced motion.

### Sources and libraries

- **Kit and templates:** `create-qorechain-dapp` `0.14.0` with its `hardhat` and `viem-wagmi` templates (Apache-2.0, QoreChain)
- **QoreChain packages:** `@qorechain/evm` `0.14.0`, `@qorechain/qorex-rainbowkit` `0.1.0`, `@qorechain/sdk` `0.14.0` (Apache-2.0)
- **QoreChain kits used directly:** `@qorechain/sdk` `0.14.0` (native messages), `@qorechain/qoresign` `0.2.0` (address parsing), `@qorechain/pqc` `0.2.3` (test signatures, development only) (Apache-2.0); the post-quantum precompile interface and the message-signing format come from QoreChain's developer guide and the QoreSign specification
- **Web app:** React and React DOM, `react-router-dom` `7.18.7`, viem, wagmi, RainbowKit, TanStack Query, Vite `5.4.21`, `@vitejs/plugin-react`, Vitest `3.2.7` (all MIT), TypeScript (Apache-2.0)
- **Contracts:** Hardhat 3 and the `@nomicfoundation` plugins, viem, `tsx` (MIT), `@cosmjs/stargate` and TypeScript (Apache-2.0)
- **Badge rendering:** shields.io
- **Pinned rule-source references (`rules-v1.json`):** `ethers@6.17.0` (MIT), `@noble/curves@2.4.0` (MIT), `elliptic@6.6.1` (MIT), `tweetnacl@1.0.3` (Unlicense), `node-forge@1.4.4` (BSD-3-Clause OR GPL-2.0), `jsonwebtoken@9.0.3` (MIT), `@openzeppelin/contracts@5.6.1` (MIT), `viem@2.58.8` (MIT), `@noble/hashes@2.4.0` (MIT), `@noble/post-quantum@0.7.1` (MIT), `snarkjs@0.7.6` (GPL-3.0), `@qorechain/qoresign@0.2.0`, `@qorechain/qoreseal@0.1.0`, `qorechain-core`, Node.js `crypto` docs, MDN `SubtleCrypto` docs, Solidity `0.8.28` docs, and EIP-197
- **Standards and timelines:** NIST IR 8547 (final, 27 Oct 2026), UK NCSC PQC migration timelines, CycloneDX 1.6/1.7 specification

## Licence

MIT. See [`LICENSE`](LICENSE).
