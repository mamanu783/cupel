// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ApprovalText} from "../pqc/ApprovalText.sol";
import {PqcSignatureCheck} from "../pqc/PqcSignatureCheck.sol";

/// @title PqcHarness
/// @notice Exposes the two internal libraries so tests can call them directly. TEST ONLY; never deploy it.
contract PqcHarness {
    function check(address signer, string calldata chainId, bytes calldata text, bytes calldata signature)
        external
        view
        returns (bytes32)
    {
        return PqcSignatureCheck.check(signer, chainId, text, signature);
    }

    function addressText(address value) external pure returns (string memory) {
        return ApprovalText.address_(value);
    }

    function wordText(bytes32 value) external pure returns (string memory) {
        return ApprovalText.word(value);
    }

    function numberText(uint256 value) external pure returns (string memory) {
        return ApprovalText.number(value);
    }

    function joined(string[] calldata parts) external pure returns (string memory) {
        return ApprovalText.join(parts);
    }
}
