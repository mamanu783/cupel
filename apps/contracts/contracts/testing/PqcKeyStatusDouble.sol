// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PqcKeyStatusDouble
/// @notice Stand-in for the `pqcKeyStatus` precompile, put at 0x...0a02 only on a local test chain.
/// @dev TEST ONLY. It keeps no constructor state, because its runtime code is copied to the address.
contract PqcKeyStatusDouble {
    struct Status {
        bool registered;
        uint8 algorithmId;
        bytes pubkey;
        bool possessionProven;
    }

    mapping(address => Status) private statuses;

    function set(address account, bool registered, uint8 algorithmId, bytes calldata pubkey, bool possessionProven)
        external
    {
        statuses[account] = Status(registered, algorithmId, pubkey, possessionProven);
    }

    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven)
    {
        Status storage s = statuses[account];
        return (s.registered, s.algorithmId, s.pubkey, s.possessionProven);
    }
}
