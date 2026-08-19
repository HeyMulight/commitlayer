// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {CommitmentRegistry} from "../src/CommitmentRegistry.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {MockSwapAdapter} from "../src/buyback/MockSwapAdapter.sol";

/// Seeds one funded demo BUYBACK commitment so the Explore page is not empty.
/// Requires deployments/xlayer-testnet.json to exist (run DeployCore + DeployDemoTokens first).
contract SeedDemo is Script {
    function run() external {
        string memory json = vm.readFile("deployments/xlayer-testnet.json");
        CommitmentRegistry registry = CommitmentRegistry(vm.parseJsonAddress(json, ".CommitmentRegistry"));
        MockERC20 usdt = MockERC20(vm.parseJsonAddress(json, ".MockUSDT"));
        MockERC20 abc = MockERC20(vm.parseJsonAddress(json, ".MockABC"));
        MockSwapAdapter adapter = MockSwapAdapter(vm.parseJsonAddress(json, ".MockSwapAdapter"));

        string memory announcement = "We will use at least 100,000 USDC to repurchase ABC before August 31.";

        vm.startBroadcast();
        usdt.mint(msg.sender, 100_000e6);
        (, address commitment) = registry.createBuyback(
            address(usdt),
            address(abc),
            100_000e6,
            block.timestamp + 30 days,
            address(adapter),
            keccak256(bytes(announcement)),
            keccak256("demo-terms"),
            "https://example.com/announcement"
        );
        usdt.approve(commitment, 100_000e6);
        (bool ok, ) = commitment.call(abi.encodeWithSignature("fund(uint256)", 100_000e6));
        require(ok, "fund failed");
        vm.stopBroadcast();
    }
}
