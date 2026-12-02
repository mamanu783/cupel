// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PqcVerifyDouble
/// @notice Stand-in for the `pqcVerify` precompile, put at 0x...0a01 only on a local test chain.
/// @dev TEST ONLY. It accepts exactly the (key, signature, message) triples a test has approved
/// beforehand, after checking them with the real ML-DSA-87 code off chain. Never deploy it.
contract PqcVerifyDouble {
    mapping(bytes32 => bool) private approved;

    function approve(bytes32 digest) external {
        approved[digest] = true;
    }

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool)
    {
        return approved[keccak256(abi.encode(pubkey, signature, message))];
    }
}
