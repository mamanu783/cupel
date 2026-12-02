// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract CryptoSamples {
    function checkAll(
        bytes32 digest,
        uint8 v,
        bytes32 r,
        bytes32 s,
        bytes memory sig,
        bytes memory pubkey,
        bytes memory message
    ) external view returns (address, bool) {
        address a = ecrecover(digest, v, r, s);
        address b = ECDSA.recover(digest, sig);
        bool p = P256.verify(digest, r, s, bytes32(0), bytes32(0));
        bool rOk = RSA.pkcs1Sha256(digest, sig, pubkey, message);
        bytes32 h = sha256(message);
        bool pq = IQorePQC(address(0x0a01)).pqcVerify(pubkey, sig, message);
        bool pairOk;
        assembly {
            pairOk := staticcall(gas(), 0x08, 0, 0, 0, 32)
        }
        return (a == b ? a : address(0), p && rOk && pq && pairOk && h != bytes32(0));
    }
}
