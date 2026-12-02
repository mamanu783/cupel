export function sampleCryptoCalls(
  signingKey: any,
  x25519: any,
  secp256k1: any,
  ed25519: any,
  bls12_381: any,
  nacl: any,
  pki: any,
  cryptoMod: any,
  subtle: any,
  SigningKey: any,
  recoverMessageAddress: any,
  elliptic: any,
  jwt: any,
  groth16: any,
  sha3_384: any,
  ml_kem768: any,
  ml_dsa87: any,
) {
  signingKey.computeSharedSecret("0x04");
  x25519.getSharedSecret(new Uint8Array(32), new Uint8Array(32));
  secp256k1.getSharedSecret(new Uint8Array(32), new Uint8Array(33));
  nacl.box(new Uint8Array(8), new Uint8Array(24), new Uint8Array(32), new Uint8Array(32));
  pki.rsa.generateKeyPair({ bits: 2048 });
  cryptoMod.createECDH("secp256k1");
  cryptoMod.createDiffieHellman(2048);
  cryptoMod.publicEncrypt("key", Buffer.from("msg"));
  subtle.encrypt({ name: "RSA-OAEP" }, {}, new Uint8Array(8));
  subtle.deriveBits({ name: "ECDH", public: {} }, {}, 256);

  new SigningKey("0x01");
  recoverMessageAddress({ message: "hi", signature: "0x00" });
  secp256k1.sign(new Uint8Array(32), new Uint8Array(32));
  ed25519.sign(new Uint8Array(8), new Uint8Array(32));
  bls12_381.sign(new Uint8Array(8), new Uint8Array(32));
  new elliptic.ec("secp256k1");
  nacl.sign.detached(new Uint8Array(8), new Uint8Array(64));
  pki.ed25519.sign({ message: "hi", privateKey: new Uint8Array(32) });
  jwt.sign({ sub: "1" }, "pem", { algorithm: "RS256" });
  groth16.verify({}, [], {});
  cryptoMod.createSign("SHA256");
  subtle.sign({ name: "ECDSA", hash: "SHA-256" }, {}, new Uint8Array(8));

  cryptoMod.createCipheriv("aes-128-gcm", new Uint8Array(16), new Uint8Array(12));
  cryptoMod.createHash("sha256");

  cryptoMod.createCipheriv("aes-256-gcm", new Uint8Array(32), new Uint8Array(12));
  sha3_384(new Uint8Array(8));
  ml_kem768.encapsulate(new Uint8Array(32));
  ml_dsa87.sign(new Uint8Array(8), new Uint8Array(32));
}
