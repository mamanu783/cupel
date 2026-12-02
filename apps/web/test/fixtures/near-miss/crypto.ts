export function nearMissSamples(helper: any) {
  helper.computeSharedSecretLabel();
  const x25519Name = "x25519";
  const secp256k1Doc = "secp256k1.getSharedSecret";
  helper.naclBoxWrapper();
  helper.rsaGenerateKeyPair();
  helper.createECDHMock();
  helper.createDiffieHellmanMock();
  helper.publicEncryptHelper();
  const algA = { name: "AES-GCM" };
  const algB = { name: "PBKDF2" };

  helper.SigningKeyWrapper();
  helper.recoverMessageAddressMock();
  const secp256k1Name = "secp256k1";
  const ed25519Name = "ed25519";
  const blsName = "bls12-381-doc";
  new helper.ec("other-curve");
  helper.naclSignWrapper();
  helper.ed25519SignMock();
  const jwtCfg = { algorithm: "HS256" };
  helper.groth16Wrapper();
  helper.createSignMock("SHA256");
  const webSig = { name: "HMAC" };

  helper.createCipheriv("aes-192-gcm");
  helper.createHash("sha512");
  helper.sha3_384_mock();
  const mlKemName = "ml_kem768";
  const mlDsaName = "ml_dsa87";

  return [
    x25519Name,
    secp256k1Doc,
    algA,
    algB,
    secp256k1Name,
    ed25519Name,
    blsName,
    jwtCfg,
    webSig,
    mlKemName,
    mlDsaName,
  ];
}
