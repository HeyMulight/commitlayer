// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ISwapAdapter
/// @notice Pluggable swap interface. Testnet uses MockSwapAdapter (X Layer Testnet Demo Router).
///         Mainnet integration will be an OKX DEX / Onchain OS Trade API adapter, implemented
///         against the official docs at implementation time — no guessed router addresses.
interface ISwapAdapter {
    /// @notice Pulls `amountIn` of `tokenIn` from the caller and sends `tokenOut` back to the caller.
    /// @return amountOut Actual amount of tokenOut delivered to the caller.
    function swap(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        bytes calldata data
    ) external returns (uint256 amountOut);
}
