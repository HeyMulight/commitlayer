// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ISwapAdapter} from "./ISwapAdapter.sol";

/// @title MockSwapAdapter — X Layer Testnet Demo Router. NOT OKX DEX.
/// @notice Fixed-rate swap against inventory held by this contract.
///         amountOut = amountIn * rateNumerator / rateDenominator.
///         Demo default: 100 MockUSDT -> 1000 MockABC
///         (numerator = 1e13, denominator = 1 with 6-dec USDT / 18-dec ABC).
contract MockSwapAdapter is ISwapAdapter, ReentrancyGuard {
    using SafeERC20 for IERC20;

    error ZeroAmount();
    error InsufficientInventory(uint256 requested, uint256 available);
    error SlippageExceeded(uint256 amountOut, uint256 minAmountOut);

    uint256 public immutable rateNumerator;
    uint256 public immutable rateDenominator;

    constructor(uint256 rateNumerator_, uint256 rateDenominator_) {
        require(rateDenominator_ > 0, "denominator=0");
        rateNumerator = rateNumerator_;
        rateDenominator = rateDenominator_;
    }

    function quote(address, address, uint256 amountIn) external view returns (uint256) {
        return (amountIn * rateNumerator) / rateDenominator;
    }

    function swap(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        bytes calldata
    ) external nonReentrant returns (uint256 amountOut) {
        if (amountIn == 0) revert ZeroAmount();
        amountOut = (amountIn * rateNumerator) / rateDenominator;
        uint256 inventory = IERC20(tokenOut).balanceOf(address(this));
        if (amountOut > inventory) revert InsufficientInventory(amountOut, inventory);
        if (amountOut < minAmountOut) revert SlippageExceeded(amountOut, minAmountOut);

        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        IERC20(tokenOut).safeTransfer(msg.sender, amountOut);
    }
}
