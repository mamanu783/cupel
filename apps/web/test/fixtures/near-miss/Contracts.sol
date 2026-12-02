// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract NearMissSamples {
    function helperCalls(bytes memory data) external view returns (bool) {
        ecrecoverHelper(data);
        ECDSAHelper.recover(data);
        P256Helper.verify(data);
        RSAHelper.pkcs1Sha256(data);
        sha256Helper(data);
        pqcVerifyHelper(data);
        bool ok;
        assembly {
            ok := staticcall(gas(), 0x09, 0, 0, 0, 32)
        }
        return ok;
    }
}
