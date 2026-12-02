import {
  createPublicClient,
  encodeFunctionData,
  http,
  parseAbi,
  stringToHex,
  toHex,
  type Address,
  type Hex,
} from "viem";

const RPC_URL = "https://evm-testnet.qore.host";

// QoreChain's developer guide lists the two precompiles at these addresses, in lowercase.
const PQC_VERIFY_ADDRESS: Address = "0x0000000000000000000000000000000000000a01";
const PQC_KEY_STATUS_ADDRESS: Address = "0x0000000000000000000000000000000000000a02";
// ML-DSA-87: public key and signature sizes in bytes.
const ML_DSA_87_PUBLIC_KEY_LENGTH = 2592;
const ML_DSA_87_SIGNATURE_LENGTH = 4627;

const IQORE_PQC_ABI = parseAbi([
  "function pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool valid)",
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);

type ProbeResult =
  | { state: "active-returned"; data: Hex }
  | { state: "active-reverted"; reason: string }
  | { state: "inactive-empty" };

async function probePrecompile(to: Address, data: Hex): Promise<ProbeResult> {
  const client = createPublicClient({ transport: http(RPC_URL) });
  try {
    const res = await client.call({ to, data });
    if (!res.data || res.data === "0x") {
      return { state: "inactive-empty" };
    }
    return { state: "active-returned", data: res.data };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { state: "active-reverted", reason: message.split("\n")[0] };
  }
}

async function main() {
  const targetArg = process.argv[2];
  if (!targetArg || !/^0x[0-9a-fA-F]{40}$/.test(targetArg)) {
    console.error("Usage: pnpm --filter contracts check:precompiles <0x-address>");
    process.exit(1);
  }
  const target = targetArg as Address;

  const keyStatusCalldata = encodeFunctionData({
    abi: IQORE_PQC_ABI,
    functionName: "pqcKeyStatus",
    args: [target],
  });

  const invalidVerifyCalldata = encodeFunctionData({
    abi: IQORE_PQC_ABI,
    functionName: "pqcVerify",
    args: [
      toHex(new Uint8Array(ML_DSA_87_PUBLIC_KEY_LENGTH)),
      toHex(new Uint8Array(ML_DSA_87_SIGNATURE_LENGTH)),
      stringToHex("cupel-precompile-probe"),
    ],
  });

  const statusProbe = await probePrecompile(PQC_KEY_STATUS_ADDRESS, keyStatusCalldata);
  const verifyProbe = await probePrecompile(PQC_VERIFY_ADDRESS, invalidVerifyCalldata);

  const label = (r: ProbeResult) => {
    if (r.state === "active-returned") return `active (returned ${r.data.length / 2 - 1} bytes)`;
    if (r.state === "active-reverted") return `active (reverted: ${r.reason})`;
    return "inactive (succeeded with empty data)";
  };

  console.log(`RPC: ${RPC_URL}`);
  console.log(`pqcKeyStatus (${PQC_KEY_STATUS_ADDRESS}) for ${target}: ${label(statusProbe)}`);
  console.log(`pqcVerify    (${PQC_VERIFY_ADDRESS}) invalid sig probe: ${label(verifyProbe)}`);

  if (statusProbe.state === "inactive-empty" || verifyProbe.state === "inactive-empty") {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
