// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {MockSwapAdapter} from "../src/buyback/MockSwapAdapter.sol";

/// Deploys demo assets for the X Layer Testnet demo (NO real value):
/// MockUSDT (6dp), MockABC (18dp), MockSwapAdapter at 100 USDT -> 1000 ABC.
/// Seeds the adapter with 100M ABC of swap inventory.
contract DeployDemoTokens is Script {
    function run() external {
        vm.startBroadcast();
        MockERC20 usdt = new MockERC20("Mock USDT", "USDT", 6);
        MockERC20 abc = new MockERC20("Mock ABC", "ABC", 18);
        MockSwapAdapter adapter = new MockSwapAdapter(10_000_000_000_000, 1); // 1e6 USDT -> 1e19 ABC
        abc.mint(address(adapter), 100_000_000e18);
        vm.stopBroadcast();

        string memory json = "demo";
        vm.serializeAddress(json, "MockUSDT", address(usdt));
        vm.serializeAddress(json, "MockABC", address(abc));
        vm.serializeAddress(json, "MockSwapAdapter", address(adapter));
        vm.writeJson(json, "deployments/xlayer-testnet.json");
    }
}
