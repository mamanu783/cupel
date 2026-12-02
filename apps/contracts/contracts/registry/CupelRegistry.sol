// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ApprovalText} from "../pqc/ApprovalText.sol";
import {PqcSignatureCheck} from "../pqc/PqcSignatureCheck.sol";

/// @title CupelRegistry
/// @notice Anchors Cupel cryptographic inventory reports verified by ML-DSA-87 approvals on QoreChain testnet.
contract CupelRegistry {
    /// @notice Cosmos chain identifier bound into QoreX signArbitrary messages.
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";

    /// @notice On-chain record of an anchored Cupel report.
    struct Anchor {
        address owner;
        bytes20 commit;
        bytes32 reportHash;
        uint16 score;
        bytes32 keyHash;
        uint64 anchoredAt;
    }

    /// @notice Longest validity an approval may claim, so a signature cannot wait unused for long.
    uint256 public constant MAX_APPROVAL_VALIDITY = 1 days;

    /// @notice Longest accepted repository name: 39 characters of owner, a slash and 100 of repository.
    uint256 private constant MAX_REPO_LENGTH = 140;

    mapping(bytes32 => Anchor[]) private _anchors;

    /// @dev Position plus one of each account's newest anchor per repository; zero means none.
    mapping(bytes32 => mapping(address => uint256)) private _newestByAccount;

    /// @notice Tracks whether a signer has already consumed a replay-protection nonce.
    mapping(address => mapping(uint256 => bool)) public usedNonce;

    /// @notice Thrown when the repository identifier is empty.
    error EmptyRepo();

    /// @notice Thrown when the repository name is not lowercase `owner/repo` made of letters, digits, dots, hyphens and underscores.
    error InvalidRepo();

    /// @notice Thrown when the commit or the report hash is all zeros.
    error EmptyReport();

    /// @notice Thrown when the approval's expiry has passed.
    /// @param expiresAt Expiry the signer approved.
    error Expired(uint256 expiresAt);

    /// @notice Thrown when the approval's expiry is more than `MAX_APPROVAL_VALIDITY` ahead.
    /// @param expiresAt Expiry the signer approved.
    error ExpiryTooFar(uint256 expiresAt);

    /// @notice Thrown when the score exceeds 100.
    /// @param score Out-of-range score provided by the caller.
    error ScoreOutOfRange(uint16 score);

    /// @notice Thrown when the caller attempts to reuse an already consumed nonce.
    /// @param nonce Nonce already marked as used for `msg.sender`.
    error NonceUsed(uint256 nonce);

    /// @notice Emitted whenever a report anchor is verified and recorded.
    /// @param repoId `keccak256(bytes(string.concat("github.com/", repo)))`.
    /// @param repo Lowercase `owner/repo` string.
    /// @param commit 20-byte Git commit SHA.
    /// @param reportHash `keccak256` hash of the canonical JSON report.
    /// @param score Readiness score between 0 and 100 inclusive.
    /// @param owner Signer and submitter of the anchor.
    event Anchored(
        bytes32 indexed repoId,
        string repo,
        bytes20 commit,
        bytes32 reportHash,
        uint16 score,
        address indexed owner
    );

    /// @notice Verifies the caller's ML-DSA-87 signature and appends an anchor for `repo`.
    /// @param repo Lowercase `owner/repo` identifier.
    /// @param commit 20-byte Git commit SHA.
    /// @param reportHash `keccak256` digest of the canonical JSON report.
    /// @param score Quantum readiness score (0..100).
    /// @param nonce Unique replay-protection nonce for `msg.sender`.
    /// @param expiresAt Unix time after which the approval no longer counts; at most `MAX_APPROVAL_VALIDITY` ahead.
    /// @param pqSignature Raw 4,627-byte ML-DSA-87 signature from QoreX `signArbitrary`.
    function anchor(
        string calldata repo,
        bytes20 commit,
        bytes32 reportHash,
        uint16 score,
        uint256 nonce,
        uint256 expiresAt,
        bytes calldata pqSignature
    ) external {
        _checkInputs(repo, commit, reportHash, score, expiresAt);
        if (usedNonce[msg.sender][nonce]) {
            revert NonceUsed(nonce);
        }

        bytes32 keyHash = PqcSignatureCheck.check(
            msg.sender,
            COSMOS_CHAIN_ID,
            bytes(_approvalText(repo, commit, reportHash, score, nonce, expiresAt)),
            pqSignature
        );

        usedNonce[msg.sender][nonce] = true;
        _record(repo, commit, reportHash, score, keyHash);
    }

    /// @notice Returns the newest anchor for `repoId`, or an all-zero anchor if none exists.
    /// @param repoId `keccak256("github.com/<owner>/<repo>")` in lowercase.
    /// @return Latest anchor record.
    function latest(bytes32 repoId) external view returns (Anchor memory) {
        uint256 len = _anchors[repoId].length;
        if (len == 0) {
            return Anchor({
                owner: address(0),
                commit: bytes20(0),
                reportHash: bytes32(0),
                score: 0,
                keyHash: bytes32(0),
                anchoredAt: 0
            });
        }
        return _anchors[repoId][len - 1];
    }

    /// @notice Returns the newest anchor `account` made for `repoId`, or an all-zero anchor if it made none.
    /// @dev Anyone may anchor under any repository name, so readers ask for the repository owner's own anchor.
    /// @param repoId `keccak256("github.com/<owner>/<repo>")` in lowercase.
    /// @param account Account whose newest anchor is wanted.
    /// @return Newest anchor record made by `account`.
    function latestBy(bytes32 repoId, address account) external view returns (Anchor memory) {
        uint256 positionPlusOne = _newestByAccount[repoId][account];
        if (positionPlusOne == 0) {
            return Anchor({
                owner: address(0),
                commit: bytes20(0),
                reportHash: bytes32(0),
                score: 0,
                keyHash: bytes32(0),
                anchoredAt: 0
            });
        }
        return _anchors[repoId][positionPlusOne - 1];
    }

    /// @notice Returns the total number of anchors recorded for `repoId`.
    /// @param repoId `keccak256("github.com/<owner>/<repo>")` in lowercase.
    /// @return Count of anchored reports.
    function anchorCount(bytes32 repoId) external view returns (uint256) {
        return _anchors[repoId].length;
    }

    /// @notice Returns the anchor at `index` for `repoId`.
    /// @param repoId `keccak256("github.com/<owner>/<repo>")` in lowercase.
    /// @param index Zero-based index into the repository's anchor history.
    /// @return Anchor record at `index`.
    function anchorAt(bytes32 repoId, uint256 index) external view returns (Anchor memory) {
        return _anchors[repoId][index];
    }

    /// @dev Refuses anything the signed text could not describe truthfully, before any signature work.
    function _checkInputs(
        string calldata repo,
        bytes20 commit,
        bytes32 reportHash,
        uint16 score,
        uint256 expiresAt
    ) private view {
        if (bytes(repo).length == 0) {
            revert EmptyRepo();
        }
        if (!_isValidRepo(bytes(repo))) {
            revert InvalidRepo();
        }
        if (commit == bytes20(0) || reportHash == bytes32(0)) {
            revert EmptyReport();
        }
        if (score > 100) {
            revert ScoreOutOfRange(score);
        }
        if (expiresAt < block.timestamp) {
            revert Expired(expiresAt);
        }
        if (expiresAt > block.timestamp + MAX_APPROVAL_VALIDITY) {
            revert ExpiryTooFar(expiresAt);
        }
    }

    /// @dev The text the signer approved: version, action, chain, this contract, the signer, then the anchor's fields.
    function _approvalText(
        string calldata repo,
        bytes20 commit,
        bytes32 reportHash,
        uint16 score,
        uint256 nonce,
        uint256 expiresAt
    ) private view returns (string memory) {
        string[] memory parts = new string[](11);
        parts[0] = "cupel-v2";
        parts[1] = "anchor";
        parts[2] = "9800";
        parts[3] = ApprovalText.address_(address(this));
        parts[4] = ApprovalText.address_(msg.sender);
        parts[5] = repo;
        parts[6] = ApprovalText.address_(address(commit));
        parts[7] = ApprovalText.word(reportHash);
        parts[8] = ApprovalText.number(score);
        parts[9] = ApprovalText.number(nonce);
        parts[10] = ApprovalText.number(expiresAt);
        return ApprovalText.join(parts);
    }

    /// @dev Appends the anchor, remembers it as the sender's newest for the repository, and announces it.
    function _record(
        string calldata repo,
        bytes20 commit,
        bytes32 reportHash,
        uint16 score,
        bytes32 keyHash
    ) private {
        bytes32 repoId = keccak256(bytes(string.concat("github.com/", repo)));
        _newestByAccount[repoId][msg.sender] = _anchors[repoId].length + 1;
        _anchors[repoId].push(
            Anchor({
                owner: msg.sender,
                commit: commit,
                reportHash: reportHash,
                score: score,
                keyHash: keyHash,
                anchoredAt: uint64(block.timestamp)
            })
        );
        emit Anchored(repoId, repo, commit, reportHash, score, msg.sender);
    }

    /// @dev Accepts one slash between two non-empty parts, each made of `a-z`, `0-9`, `.`, `-` and `_`.
    function _isValidRepo(bytes memory repo) private pure returns (bool) {
        uint256 length = repo.length;
        if (length < 3 || length > MAX_REPO_LENGTH) {
            return false;
        }
        uint256 slashAt = 0;
        for (uint256 i = 0; i < length; ++i) {
            bytes1 c = repo[i];
            if (c == "/") {
                if (slashAt != 0 || i == 0 || i == length - 1) {
                    return false;
                }
                slashAt = i;
            } else if (
                !((c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "." || c == "-" || c == "_")
            ) {
                return false;
            }
        }
        return slashAt != 0;
    }
}
