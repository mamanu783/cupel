// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IQorePQC} from "./IQorePQC.sol";

/// @title PqcSignatureCheck
/// @notice Checks that an account approved a text with the ML-DSA-87 key registered for it on QoreChain.
/// @dev Every refusal is a custom error. A precompile that answers with no data (not active on this
/// network) is refused, never read as "valid" or "not registered".
library PqcSignatureCheck {
    address internal constant VERIFY_PRECOMPILE = 0x0000000000000000000000000000000000000a01;
    address internal constant KEY_STATUS_PRECOMPILE = 0x0000000000000000000000000000000000000a02;

    uint256 internal constant SIGNATURE_LENGTH = 4627;
    uint8 internal constant ML_DSA_87 = 1;

    /// @dev QoreChain signs `qorechain-msg-v1|<chain id>|<text>`; the same prefix may not start the text itself.
    bytes private constant MESSAGE_DOMAIN = "qorechain-msg-v1|";
    bytes private constant RESERVED_START = "qorechain-";

    /// @notice The signature is not 4,627 bytes long.
    error BadSignatureLength(uint256 length);
    /// @notice The text starts with a prefix QoreChain reserves for its own signatures.
    error ReservedPrefix();
    /// @notice The account has no post-quantum key.
    error KeyNotRegistered();
    /// @notice The account's key is not ML-DSA-87.
    error UnsupportedAlgorithm(uint8 algorithmId);
    /// @notice The account's key was registered without a proof of possession.
    error PossessionNotProven();
    /// @notice The signature does not verify for the account's key and the text.
    error BadSignature();
    /// @notice A precompile answered with no usable data, so it is not active on this network.
    error PrecompileInactive(address precompile);
    /// @notice A call to a precompile failed.
    error PrecompileCallFailed(address precompile);

    /// @notice Reverts unless `signer`'s registered key signed `text` for `cosmosChainId`.
    /// @return keyHash The keccak256 of the key that signed.
    function check(address signer, string memory cosmosChainId, bytes memory text, bytes memory signature)
        internal
        view
        returns (bytes32 keyHash)
    {
        if (signature.length != SIGNATURE_LENGTH) {
            revert BadSignatureLength(signature.length);
        }
        if (_startsWith(text, RESERVED_START)) {
            revert ReservedPrefix();
        }

        bytes memory pubkey = _registeredKey(signer);

        bytes memory message = bytes.concat(MESSAGE_DOMAIN, bytes(cosmosChainId), "|", text);
        (bool ok, bytes memory answer) =
            VERIFY_PRECOMPILE.staticcall(abi.encodeCall(IQorePQC.pqcVerify, (pubkey, signature, message)));
        if (!ok) {
            revert PrecompileCallFailed(VERIFY_PRECOMPILE);
        }
        if (answer.length == 0) {
            revert PrecompileInactive(VERIFY_PRECOMPILE);
        }
        if (answer.length != 32) {
            revert PrecompileCallFailed(VERIFY_PRECOMPILE);
        }
        if (!abi.decode(answer, (bool))) {
            revert BadSignature();
        }
        return keccak256(pubkey);
    }

    function _registeredKey(address signer) private view returns (bytes memory pubkey) {
        (bool ok, bytes memory answer) =
            KEY_STATUS_PRECOMPILE.staticcall(abi.encodeCall(IQorePQC.pqcKeyStatus, (signer)));
        if (!ok) {
            revert PrecompileCallFailed(KEY_STATUS_PRECOMPILE);
        }
        // A real answer is at least four head words; nothing at all means the precompile is off.
        if (answer.length == 0) {
            revert PrecompileInactive(KEY_STATUS_PRECOMPILE);
        }
        if (answer.length < 128) {
            revert PrecompileCallFailed(KEY_STATUS_PRECOMPILE);
        }

        bool registered;
        uint8 algorithmId;
        bool possessionProven;
        (registered, algorithmId, pubkey, possessionProven) = abi.decode(answer, (bool, uint8, bytes, bool));

        if (!registered) {
            revert KeyNotRegistered();
        }
        if (algorithmId != ML_DSA_87) {
            revert UnsupportedAlgorithm(algorithmId);
        }
        if (!possessionProven) {
            revert PossessionNotProven();
        }
    }

    function _startsWith(bytes memory text, bytes memory prefix) private pure returns (bool) {
        if (text.length < prefix.length) {
            return false;
        }
        for (uint256 i = 0; i < prefix.length; ++i) {
            if (text[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }
}
