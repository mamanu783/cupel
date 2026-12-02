// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ApprovalText
/// @notice Builds the pipe-separated text a person signs, byte for byte as the web app builds it.
/// @dev Addresses and hashes are lowercase `0x` hex, numbers are plain decimal.
library ApprovalText {
    bytes16 private constant DIGITS = "0123456789abcdef";

    /// @notice An address as `0x` and 40 lowercase hex characters.
    function address_(address account) internal pure returns (string memory) {
        return _hex(abi.encodePacked(account));
    }

    /// @notice A 32-byte value as `0x` and 64 lowercase hex characters.
    function word(bytes32 value) internal pure returns (string memory) {
        return _hex(abi.encodePacked(value));
    }

    /// @notice A number in decimal digits.
    function number(uint256 value) internal pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 length;
        for (uint256 rest = value; rest != 0; rest /= 10) {
            ++length;
        }
        bytes memory out = new bytes(length);
        while (value != 0) {
            out[--length] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(out);
    }

    /// @notice The parts joined with a single `|` between them.
    function join(string[] memory parts) internal pure returns (string memory) {
        bytes memory out;
        for (uint256 i = 0; i < parts.length; ++i) {
            out = i == 0 ? bytes(parts[0]) : bytes.concat(out, "|", bytes(parts[i]));
        }
        return string(out);
    }

    function _hex(bytes memory raw) private pure returns (string memory) {
        bytes memory out = new bytes(2 + raw.length * 2);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < raw.length; ++i) {
            out[2 + i * 2] = DIGITS[uint8(raw[i]) >> 4];
            out[3 + i * 2] = DIGITS[uint8(raw[i]) & 0x0f];
        }
        return string(out);
    }
}
