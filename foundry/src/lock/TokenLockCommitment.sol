// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title TokenLockCommitment
/// @notice Tokens are transferred into this vault and cannot leave before unlockAt.
///         No monitoring of team wallets — the asset itself is locked. No subjective judgment.
contract TokenLockCommitment is ReentrancyGuard {
    using SafeERC20 for IERC20;

    error Unauthorized();
    error ZeroAmount();
    error UnlockInPast();
    error NotUnlocked(uint256 unlockAt);
    error AlreadyWithdrawn();
    error NothingToWithdraw();

    event Funded(address indexed funder, uint256 amount, uint256 fundedAmount);
    event Withdrawn(address indexed beneficiary, uint256 amount);

    address public immutable creator;
    address public immutable beneficiary;
    IERC20 public immutable token;
    uint256 public immutable amount;
    uint256 public immutable unlockAt;
    bytes32 public immutable sourceHash;
    bytes32 public immutable termsHash;

    uint256 public fundedAmount;
    bool public withdrawn;

    constructor(
        address creator_,
        address beneficiary_,
        address token_,
        uint256 amount_,
        uint256 unlockAt_,
        bytes32 sourceHash_,
        bytes32 termsHash_
    ) {
        if (amount_ == 0) revert ZeroAmount();
        if (unlockAt_ <= block.timestamp) revert UnlockInPast();
        creator = creator_;
        beneficiary = beneficiary_;
        token = IERC20(token_);
        amount = amount_;
        unlockAt = unlockAt_;
        sourceHash = sourceHash_;
        termsHash = termsHash_;
    }

    /// @notice Lock tokens into the vault. Additive until the promised amount is reached.
    function fund(uint256 amount_) external nonReentrant {
        if (amount_ == 0) revert ZeroAmount();
        if (withdrawn) revert AlreadyWithdrawn();
        fundedAmount += amount_;
        token.safeTransferFrom(msg.sender, address(this), amount_);
        emit Funded(msg.sender, amount_, fundedAmount);
    }

    function isFullyFunded() external view returns (bool) {
        return fundedAmount >= amount;
    }

    /// @notice Beneficiary withdraws everything after unlockAt. Reverts before.
    function withdraw() external nonReentrant {
        if (msg.sender != beneficiary) revert Unauthorized();
        if (block.timestamp < unlockAt) revert NotUnlocked(unlockAt);
        if (withdrawn) revert AlreadyWithdrawn();
        uint256 bal = token.balanceOf(address(this));
        if (bal == 0) revert NothingToWithdraw();
        withdrawn = true;
        token.safeTransfer(beneficiary, bal);
        emit Withdrawn(beneficiary, bal);
    }
}
