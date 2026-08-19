// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ISwapAdapter} from "./ISwapAdapter.sol";

/// @title BuybackCommitment
/// @notice A funded, onchain-enforceable buyback promise.
///         Spend token sits in this vault and can only leave through the approved
///         ISwapAdapter. Bought target tokens stay locked in the vault (MVP: no resale).
///         All progress is computed from real ERC20 balance changes.
contract BuybackCommitment is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        CREATED,
        FUNDED,
        IN_PROGRESS,
        FULFILLED,
        EXPIRED
    }

    error Unauthorized();
    error ZeroAmount();
    error DeadlineInPast();
    error AfterDeadline();
    error ExceedsUnspent(uint256 requested, uint256 available);
    error Slippage(uint256 received, uint256 minAmountOut);
    error NotExpired();
    error NothingToWithdraw();

    event Funded(address indexed funder, uint256 amount, uint256 fundedAmount);
    event BuybackExecuted(
        uint256 spendAmount,
        uint256 receivedAmount,
        uint256 spentAmount,
        uint256 remainingToSpend
    );
    event SpendWithdrawnAfterDeadline(address indexed to, uint256 amount);
    event TargetSwept(address indexed to, uint256 amount);

    address public immutable creator;
    IERC20 public immutable spendToken;
    IERC20 public immutable targetToken;
    uint256 public immutable minimumSpend;
    uint256 public immutable deadline;
    ISwapAdapter public immutable swapAdapter;
    bytes32 public immutable sourceHash;
    bytes32 public immutable termsHash;

    uint256 public fundedAmount;
    uint256 public spentAmount;
    uint256 public receivedAmount;

    constructor(
        address creator_,
        address spendToken_,
        address targetToken_,
        uint256 minimumSpend_,
        uint256 deadline_,
        address swapAdapter_,
        bytes32 sourceHash_,
        bytes32 termsHash_
    ) {
        if (deadline_ <= block.timestamp) revert DeadlineInPast();
        creator = creator_;
        spendToken = IERC20(spendToken_);
        targetToken = IERC20(targetToken_);
        minimumSpend = minimumSpend_;
        deadline = deadline_;
        swapAdapter = ISwapAdapter(swapAdapter_);
        sourceHash = sourceHash_;
        termsHash = termsHash_;
    }

    /// @notice Fund the vault with spend token. Funding is additive.
    function fund(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        fundedAmount += amount;
        spendToken.safeTransferFrom(msg.sender, address(this), amount);
        emit Funded(msg.sender, amount, fundedAmount);
    }

    /// @notice Execute one buyback leg through the approved adapter. Creator only.
    ///         Progress is derived from real balance deltas, never from caller input.
    function executeBuyback(
        uint256 spendAmount,
        uint256 minAmountOut,
        bytes calldata swapData
    ) external nonReentrant returns (uint256 received) {
        if (msg.sender != creator) revert Unauthorized();
        if (block.timestamp > deadline) revert AfterDeadline();
        if (spendAmount == 0) revert ZeroAmount();
        uint256 unspent = fundedAmount - spentAmount;
        if (spendAmount > unspent) revert ExceedsUnspent(spendAmount, unspent);

        uint256 spendBefore = spendToken.balanceOf(address(this));
        uint256 targetBefore = targetToken.balanceOf(address(this));

        spendToken.forceApprove(address(swapAdapter), spendAmount);
        swapAdapter.swap(address(spendToken), address(targetToken), spendAmount, minAmountOut, swapData);

        uint256 spentDelta = spendBefore - spendToken.balanceOf(address(this));
        received = targetToken.balanceOf(address(this)) - targetBefore;
        if (received < minAmountOut) revert Slippage(received, minAmountOut);

        spentAmount += spentDelta;
        receivedAmount += received;

        // Reset allowance: exact-amount approvals only.
        spendToken.forceApprove(address(swapAdapter), 0);

        emit BuybackExecuted(spentDelta, received, spentAmount, remainingToSpend());
    }

    function remainingToSpend() public view returns (uint256) {
        if (spentAmount >= minimumSpend) return 0;
        return minimumSpend - spentAmount;
    }

    function status() public view returns (Status) {
        if (spentAmount >= minimumSpend) return Status.FULFILLED;
        if (block.timestamp > deadline) return Status.EXPIRED;
        if (spentAmount > 0) return Status.IN_PROGRESS;
        if (fundedAmount > 0) return Status.FUNDED;
        return Status.CREATED;
    }

    /// @notice After the deadline, the creator may recover unspent spend token.
    function withdrawSpendAfterDeadline() external nonReentrant {
        if (msg.sender != creator) revert Unauthorized();
        if (block.timestamp <= deadline) revert NotExpired();
        uint256 bal = spendToken.balanceOf(address(this));
        if (bal == 0) revert NothingToWithdraw();
        spendToken.safeTransfer(creator, bal);
        emit SpendWithdrawnAfterDeadline(creator, bal);
    }

    /// @notice After the deadline, the creator may sweep bought target token out of the vault.
    ///         Resale is impossible before the deadline.
    function sweepTargetAfterDeadline() external nonReentrant {
        if (msg.sender != creator) revert Unauthorized();
        if (block.timestamp <= deadline) revert NotExpired();
        uint256 bal = targetToken.balanceOf(address(this));
        if (bal == 0) revert NothingToWithdraw();
        targetToken.safeTransfer(creator, bal);
        emit TargetSwept(creator, bal);
    }
}
