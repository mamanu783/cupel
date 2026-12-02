import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { artifacts, network } from "hardhat";
import { readFileSync } from "node:fs";
import { installPrecompileDoubles, registerTestSigner } from "../helpers/pqTestKit.js";
import { keccak256, stringToBytes, type Address, type Hex } from "viem";

const HALF_HOUR = 1800n;


const vectorFile = JSON.parse(
  readFileSync(new URL("../vectors/anchorText.json", import.meta.url), "utf8"),
) as {
  registry: Address;
  signer: Address;
  repo: string;
  commit: Hex;
  reportHash: Hex;
  score: number;
  nonce: string;
  expiresAt: string;
  text: string;
};

export const SHARED_ANCHOR_VECTOR = {
  ...vectorFile,
  nonce: BigInt(vectorFile.nonce),
  expiresAt: BigInt(vectorFile.expiresAt),
  expectedText: vectorFile.text,
};

interface AnchorTuple {
  owner: Address;
  commit: Hex;
  reportHash: Hex;
  score: number;
  keyHash: Hex;
  anchoredAt: bigint;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function buildAnchorText(
  registry: Address,
  signer: Address,
  repo: string,
  commit: Hex,
  reportHash: Hex,
  score: number,
  nonce: bigint,
  expiresAt: bigint,
): string {
  return [
    "cupel-v2",
    "anchor",
    "9800",
    registry,
    signer,
    repo,
    commit,
    reportHash,
    String(score),
    String(nonce),
    String(expiresAt),
  ]
    .map((part) => (/^0x[0-9a-fA-F]+$/.test(part) ? part.toLowerCase() : part))
    .join("|");
}

function repoIdOf(repo: string): Hex {
  return keccak256(stringToBytes(`github.com/${repo}`));
}

async function setup(seed: number, walletIndex = 0) {
  const { viem, provider } = await network.create();
  await installPrecompileDoubles(provider, artifacts);
  const wallets = await viem.getWalletClients();
  const wallet = wallets[walletIndex];
  const registry = await viem.deployContract("CupelRegistry");
  const signer = await registerTestSigner({ writer: wallet, account: wallet.account.address, seed: seed,
  });
  const publicClient = await viem.getPublicClient();
  const now = async () => (await publicClient.getBlock()).timestamp;
  return { viem, provider, wallets, wallet, registry, signer, now };
}

interface Fields {
  repo?: string;
  commit?: Hex;
  reportHash?: Hex;
  score?: number;
  nonce?: bigint;
  expiresAt: bigint;
}

function fieldsOf(f: Fields) {
  return {
    repo: f.repo ?? SHARED_ANCHOR_VECTOR.repo,
    commit: f.commit ?? SHARED_ANCHOR_VECTOR.commit,
    reportHash: f.reportHash ?? SHARED_ANCHOR_VECTOR.reportHash,
    score: f.score ?? SHARED_ANCHOR_VECTOR.score,
    nonce: f.nonce ?? 1n,
    expiresAt: f.expiresAt,
  };
}

describe("CupelRegistry", async () => {
  it("matches the shared approval text vector", () => {
    const v = SHARED_ANCHOR_VECTOR;
    const built = buildAnchorText(
      v.registry,
      v.signer,
      v.repo,
      v.commit,
      v.reportHash,
      v.score,
      v.nonce,
      v.expiresAt,
    );
    assert.equal(built, v.expectedText);
  });

  it("records a valid anchor, emits Anchored, and stores keyHash = keccak256(pubkey)", async () => {
    const { registry, wallet, signer, now } = await setup(11);
    const f = fieldsOf({ expiresAt: (await now()) + HALF_HOUR });
    const text = buildAnchorText(
      registry.address,
      wallet.account.address,
      f.repo,
      f.commit,
      f.reportHash,
      f.score,
      f.nonce,
      f.expiresAt,
    );
    const approval = await signer.sign(text);
    const expectedRepoId = repoIdOf(f.repo);

    await registry.write.anchor([f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approval.signatureHex]);

    const rec = (await registry.read.latest([expectedRepoId])) as AnchorTuple;
    assert.equal(rec.owner.toLowerCase(), wallet.account.address.toLowerCase());
    assert.equal(rec.commit.toLowerCase(), f.commit.toLowerCase());
    assert.equal(rec.reportHash.toLowerCase(), f.reportHash.toLowerCase());
    assert.equal(rec.score, f.score);
    assert.equal(rec.keyHash, signer.keyHash);
    assert.ok(rec.anchoredAt > 0n);
  });

  it("emits Anchored with the repository, commit, hash, score and owner", async () => {
    const { viem, registry, wallet, signer, now } = await setup(30);
    const f = fieldsOf({ expiresAt: (await now()) + HALF_HOUR, nonce: 2n });
    const text = buildAnchorText(
      registry.address, wallet.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approval = await signer.sign(text);
    await viem.assertions.emitWithArgs(
      registry.write.anchor([f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approval.signatureHex]),
      registry,
      "Anchored",
      [repoIdOf(f.repo), f.repo, f.commit, f.reportHash, f.score, wallet.account.address],
    );
  });

  it("reverts BadSignature on a forged signature over different text", async () => {
    const { viem, registry, wallet, signer, now } = await setup(12);
    const expiresAt = (await now()) + HALF_HOUR;
    const f = fieldsOf({ expiresAt, nonce: 2n });
    const text = buildAnchorText(
      registry.address, wallet.account.address, f.repo, f.commit, f.reportHash, 75, f.nonce, expiresAt,
    );
    const approval = await signer.sign(text);
    await viem.assertions.revertWithCustomError(
      registry.write.anchor([f.repo, f.commit, f.reportHash, 76, f.nonce, expiresAt, approval.signatureHex]),
      registry,
      "BadSignature",
    );
  });

  it("refuses account B submitting account A's valid signature", async () => {
    const { viem, registry, wallets, signer, now } = await setup(13);
    const [walletA, walletB] = wallets;
    await registerTestSigner({ writer: walletB, account: walletB.account.address, seed: 14, });
    const f = fieldsOf({ expiresAt: (await now()) + HALF_HOUR, nonce: 3n });
    const text = buildAnchorText(
      registry.address, walletA.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approvalA = await signer.sign(text);
    await viem.assertions.revertWithCustomError(
      registry.write.anchor(
        [f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approvalA.signatureHex],
        { account: walletB.account },
      ),
      registry,
      "BadSignature",
    );
  });

  it("refuses a second account that holds the same post-quantum key (the text names the signer)", async () => {
    const { viem, registry, wallets, signer, now } = await setup(31);
    const [walletA, walletB] = wallets;
    // Account B registered the very same ML-DSA-87 key as account A.
    await registerTestSigner({ writer: walletB, account: walletB.account.address, seed: 31, });
    const f = fieldsOf({ expiresAt: (await now()) + HALF_HOUR, nonce: 5n });
    const text = buildAnchorText(
      registry.address, walletA.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approvalA = await signer.sign(text);
    await viem.assertions.revertWithCustomError(
      registry.write.anchor(
        [f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approvalA.signatureHex],
        { account: walletB.account },
      ),
      registry,
      "BadSignature",
    );
  });

  it("refuses an approval after its expiry and does not use up its nonce", async () => {
    const { viem, provider, registry, wallet, signer, now } = await setup(32);
    const f = fieldsOf({ expiresAt: (await now()) + 60n, nonce: 6n });
    const text = buildAnchorText(
      registry.address, wallet.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approval = await signer.sign(text);
    await provider.request({ method: "evm_increaseTime", params: [120] });
    await provider.request({ method: "evm_mine", params: [] });
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.anchor([f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approval.signatureHex]),
      registry,
      "Expired",
      [f.expiresAt],
    );
    assert.equal(await registry.read.usedNonce([wallet.account.address, f.nonce]), false);
  });

  it("refuses an expiry more than a day ahead", async () => {
    const { viem, registry, wallet, signer, now } = await setup(33);
    const expiresAt = (await now()) + 86_400n + 600n;
    const f = fieldsOf({ expiresAt, nonce: 7n });
    const text = buildAnchorText(
      registry.address, wallet.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approval = await signer.sign(text);
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.anchor([f.repo, f.commit, f.reportHash, f.score, f.nonce, expiresAt, approval.signatureHex]),
      registry,
      "ExpiryTooFar",
      [expiresAt],
    );
  });

  it("refuses an expiry that differs from the one the signer approved", async () => {
    const { viem, registry, wallet, signer, now } = await setup(34);
    const signedExpiry = (await now()) + 60n;
    const f = fieldsOf({ expiresAt: signedExpiry, nonce: 8n });
    const text = buildAnchorText(
      registry.address, wallet.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, signedExpiry,
    );
    const approval = await signer.sign(text);
    await viem.assertions.revertWithCustomError(
      registry.write.anchor([
        f.repo, f.commit, f.reportHash, f.score, f.nonce, signedExpiry + 3000n, approval.signatureHex,
      ]),
      registry,
      "BadSignature",
    );
  });

  it("refuses a signature made for another registry deployment", async () => {
    const { viem, registry, wallet, signer, now } = await setup(35);
    const f = fieldsOf({ expiresAt: (await now()) + HALF_HOUR, nonce: 9n });
    const other = "0x00000000000000000000000000000000000000aa" as Address;
    const text = buildAnchorText(
      other, wallet.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approval = await signer.sign(text);
    await viem.assertions.revertWithCustomError(
      registry.write.anchor([f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approval.signatureHex]),
      registry,
      "BadSignature",
    );
  });

  it("reverts NonceUsed when replaying a nonce", async () => {
    const { viem, registry, wallet, signer, now } = await setup(15);
    const f = fieldsOf({ expiresAt: (await now()) + HALF_HOUR, nonce: 9n });
    const text = buildAnchorText(
      registry.address, wallet.account.address, f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt,
    );
    const approval = await signer.sign(text);
    const args = [f.repo, f.commit, f.reportHash, f.score, f.nonce, f.expiresAt, approval.signatureHex] as const;
    await registry.write.anchor([...args]);
    await viem.assertions.revertWithCustomErrorWithArgs(registry.write.anchor([...args]), registry, "NonceUsed", [9n]);
  });

  it("reverts ScoreOutOfRange, EmptyRepo, InvalidRepo and EmptyReport before any signature check", async () => {
    const { viem, registry, now } = await setup(36);
    const expiresAt = (await now()) + HALF_HOUR;
    const dummySig = `0x${"00".repeat(4627)}` as Hex;
    const v = SHARED_ANCHOR_VECTOR;

    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.anchor([v.repo, v.commit, v.reportHash, 101, 1n, expiresAt, dummySig]),
      registry,
      "ScoreOutOfRange",
      [101],
    );
    await viem.assertions.revertWithCustomError(
      registry.write.anchor(["", v.commit, v.reportHash, 50, 1n, expiresAt, dummySig]),
      registry,
      "EmptyRepo",
    );
    const badRepos = [
      "MetaMask/eth-sig-util", // capitals: the app signs lowercase names
      "metamask",
      "metamask/",
      "/eth-sig-util",
      "a/b/c",
      "owner/re|po",
      "owner/repo name",
      `${"a".repeat(70)}/${"b".repeat(71)}`,
    ];
    for (const repo of badRepos) {
      await viem.assertions.revertWithCustomError(
        registry.write.anchor([repo, v.commit, v.reportHash, 50, 1n, expiresAt, dummySig]),
        registry,
        "InvalidRepo",
      );
    }
    await viem.assertions.revertWithCustomError(
      registry.write.anchor([v.repo, `0x${"00".repeat(20)}` as Hex, v.reportHash, 50, 1n, expiresAt, dummySig]),
      registry,
      "EmptyReport",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.anchor([v.repo, v.commit, `0x${"00".repeat(32)}` as Hex, 50, 1n, expiresAt, dummySig]),
      registry,
      "EmptyReport",
    );
  });

  it("tracks history order, anchorCount, latest, and returns all-zero for unknown repo", async () => {
    const { registry, wallet, signer, now } = await setup(16);
    const unknown = (await registry.read.latest([repoIdOf("nobody/missing")])) as AnchorTuple;
    assert.equal(unknown.owner, ZERO_ADDRESS);
    assert.equal(unknown.anchoredAt, 0n);

    const commit2 = "0xca43a4649897a01499311448e33d6c129718ee51" as Hex;
    const hash2 = "0x5a3070d157f20fe52ddaf1978b4629e17c9889c0d73474c4ff65028a28c0e6b6" as Hex;
    const expiresAt = (await now()) + HALF_HOUR;
    const send = async (commit: Hex, hash: Hex, score: number, nonce: bigint) => {
      const text = buildAnchorText(
        registry.address, wallet.account.address, SHARED_ANCHOR_VECTOR.repo, commit, hash, score, nonce, expiresAt,
      );
      const a = await signer.sign(text);
      await registry.write.anchor([SHARED_ANCHOR_VECTOR.repo, commit, hash, score, nonce, expiresAt, a.signatureHex]);
    };
    await send(SHARED_ANCHOR_VECTOR.commit, SHARED_ANCHOR_VECTOR.reportHash, 70, 10n);
    await send(commit2, hash2, 92, 11n);

    const rid = repoIdOf(SHARED_ANCHOR_VECTOR.repo);
    assert.equal(await registry.read.anchorCount([rid]), 2n);
    const first = (await registry.read.anchorAt([rid, 0n])) as AnchorTuple;
    const second = (await registry.read.anchorAt([rid, 1n])) as AnchorTuple;
    const newest = (await registry.read.latest([rid])) as AnchorTuple;
    assert.equal(first.score, 70);
    assert.equal(second.score, 92);
    assert.equal(newest.score, 92);
    assert.equal(newest.commit.toLowerCase(), commit2.toLowerCase());
  });

  it("finds the owner's own newest anchor in one read, however many strangers anchored after it", async () => {
    const { viem, registry, wallets, signer, now } = await setup(37);
    const [owner, stranger] = wallets;
    const strangerSigner = await registerTestSigner({ writer: stranger, account: stranger.account.address, seed: 38,
    });
    const expiresAt = (await now()) + HALF_HOUR;
    const rid = repoIdOf(SHARED_ANCHOR_VECTOR.repo);
    const v = SHARED_ANCHOR_VECTOR;

    const ownerAnchor = async (score: number, nonce: bigint) => {
      const text = buildAnchorText(
        registry.address, owner.account.address, v.repo, v.commit, v.reportHash, score, nonce, expiresAt,
      );
      const a = await signer.sign(text);
      await registry.write.anchor([v.repo, v.commit, v.reportHash, score, nonce, expiresAt, a.signatureHex]);
    };
    const nothing = (await registry.read.latestBy([rid, owner.account.address])) as AnchorTuple;
    assert.equal(nothing.owner, ZERO_ADDRESS);

    await ownerAnchor(70, 1n);
    await ownerAnchor(72, 2n);
    for (let i = 0; i < 25; i++) {
      const nonce = BigInt(100 + i);
      const text = buildAnchorText(
        registry.address, stranger.account.address, v.repo, v.commit, v.reportHash, 100, nonce, expiresAt,
      );
      const a = await strangerSigner.sign(text);
      await registry.write.anchor(
        [v.repo, v.commit, v.reportHash, 100, nonce, expiresAt, a.signatureHex],
        { account: stranger.account },
      );
    }

    assert.equal(await registry.read.anchorCount([rid]), 27n);
    const mine = (await registry.read.latestBy([rid, owner.account.address])) as AnchorTuple;
    assert.equal(mine.owner.toLowerCase(), owner.account.address.toLowerCase());
    assert.equal(mine.score, 72);
    const theirs = (await registry.read.latestBy([rid, stranger.account.address])) as AnchorTuple;
    assert.equal(theirs.owner.toLowerCase(), stranger.account.address.toLowerCase());
    assert.equal(theirs.score, 100);
    const other = (await registry.read.latestBy([repoIdOf("someone/else"), owner.account.address])) as AnchorTuple;
    assert.equal(other.owner, ZERO_ADDRESS);
    void viem;
  });

  it("reverts KeyNotRegistered and PossessionNotProven for invalid key states", async () => {
    const { viem, registry, wallets, now } = await setup(39);
    const [walletA, walletB] = wallets;
    const expiresAt = (await now()) + HALF_HOUR;
    const v = SHARED_ANCHOR_VECTOR;

    const unregistered = await registerTestSigner({ writer: walletA, account: walletA.account.address, seed: 17, registered: false,
    });
    const unproven = await registerTestSigner({ writer: walletB, account: walletB.account.address, seed: 18, possessionProven: false,
    });

    const textFor = (who: Address) =>
      buildAnchorText(registry.address, who, v.repo, v.commit, v.reportHash, 80, 1n, expiresAt);
    const sigA = await unregistered.sign(textFor(walletA.account.address));
    await viem.assertions.revertWithCustomError(
      registry.write.anchor(
        [v.repo, v.commit, v.reportHash, 80, 1n, expiresAt, sigA.signatureHex],
        { account: walletA.account },
      ),
      registry,
      "KeyNotRegistered",
    );
    const sigB = await unproven.sign(textFor(walletB.account.address));
    await viem.assertions.revertWithCustomError(
      registry.write.anchor(
        [v.repo, v.commit, v.reportHash, 80, 1n, expiresAt, sigB.signatureHex],
        { account: walletB.account },
      ),
      registry,
      "PossessionNotProven",
    );
  });
});
