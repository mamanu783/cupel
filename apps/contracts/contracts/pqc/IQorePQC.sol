// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IQorePQC
/// @notice QoreChain's two post-quantum precompiles, as listed in the chain's developer guide.
/// @dev `pqcVerify` lives at 0x...0a01 and `pqcKeyStatus` at 0x...0a02. On a network where a
/// precompile is not active the address answers a call with success and no data.
interface IQorePQC {
    /// @notice Checks an ML-DSA-87 signature.
    /// @param pubkey The signer's public key (2,592 bytes).
    /// @param signature The signature (4,627 bytes).
    /// @param message The bytes that were signed.
    /// @return valid Whether the signature is valid for the key and the message.
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    /// @notice Reports the post-quantum key registered for an account.
    /// @param account The account to look up.
    /// @return registered Whether the account has a key.
    /// @return algorithmId The key's algorithm; 1 is ML-DSA-87.
    /// @return pubkey The key's bytes.
    /// @return possessionProven Whether the key was registered with a verified proof of possession.
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}
