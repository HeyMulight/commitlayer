// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {BuybackCommitment} from "./buyback/BuybackCommitment.sol";
import {TokenLockCommitment} from "./lock/TokenLockCommitment.sol";
import {AirdropReserve} from "./airdrop/AirdropReserve.sol";

/// @title CommitmentRegistry
/// @notice Registry + factory. Every commitment is created here and indexed by events,
///         so the Explore page can be rebuilt purely from chain data.
///         Only hashes go into storage; the source URL travels in the event.
contract CommitmentRegistry {
    enum CommitmentType {
        BUYBACK,
        TOKEN_LOCK,
        AIRDROP_RESERVE
    }

    struct CommitmentRecord {
        uint256 id;
        CommitmentType commitmentType;
        address creator;
        address commitmentContract;
        bytes32 sourceHash;
        bytes32 termsHash;
        uint256 createdAt;
    }

    event CommitmentCreated(
        uint256 indexed id,
        CommitmentType indexed commitmentType,
        address indexed creator,
        address commitmentContract,
        bytes32 sourceHash,
        bytes32 termsHash,
        string sourceUri
    );

    CommitmentRecord[] private _commitments;

    function commitmentCount() external view returns (uint256) {
        return _commitments.length;
    }

    function getCommitment(uint256 id) external view returns (CommitmentRecord memory) {
        return _commitments[id];
    }

    function createBuyback(
        address spendToken,
        address targetToken,
        uint256 minimumSpend,
        uint256 deadline,
        address swapAdapter,
        bytes32 sourceHash,
        bytes32 termsHash,
        string calldata sourceUri
    ) external returns (uint256 id, address commitment) {
        commitment = address(
            new BuybackCommitment(
                msg.sender, spendToken, targetToken, minimumSpend, deadline, swapAdapter, sourceHash, termsHash
            )
        );
        id = _record(CommitmentType.BUYBACK, commitment, sourceHash, termsHash, sourceUri);
    }

    function createTokenLock(
        address beneficiary,
        address token,
        uint256 amount,
        uint256 unlockAt,
        bytes32 sourceHash,
        bytes32 termsHash,
        string calldata sourceUri
    ) external returns (uint256 id, address commitment) {
        commitment = address(
            new TokenLockCommitment(msg.sender, beneficiary, token, amount, unlockAt, sourceHash, termsHash)
        );
        id = _record(CommitmentType.TOKEN_LOCK, commitment, sourceHash, termsHash, sourceUri);
    }

    function createAirdropReserve(
        address token,
        uint256 targetAmount,
        uint256 claimDeadline,
        bytes32 sourceHash,
        bytes32 termsHash,
        string calldata sourceUri
    ) external returns (uint256 id, address commitment) {
        commitment = address(
            new AirdropReserve(msg.sender, token, targetAmount, claimDeadline, sourceHash, termsHash)
        );
        id = _record(CommitmentType.AIRDROP_RESERVE, commitment, sourceHash, termsHash, sourceUri);
    }

    function _record(
        CommitmentType commitmentType,
        address commitment,
        bytes32 sourceHash,
        bytes32 termsHash,
        string calldata sourceUri
    ) internal returns (uint256 id) {
        id = _commitments.length;
        _commitments.push(
            CommitmentRecord({
                id: id,
                commitmentType: commitmentType,
                creator: msg.sender,
                commitmentContract: commitment,
                sourceHash: sourceHash,
                termsHash: termsHash,
                createdAt: block.timestamp
            })
        );
        emit CommitmentCreated(id, commitmentType, msg.sender, commitment, sourceHash, termsHash, sourceUri);
    }
}
