// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {CommitmentRegistry} from "../src/CommitmentRegistry.sol";

/// Deploys only the core registry. Run:
/// forge script script/DeployCore.s.sol --rpc-url $XLAYER_TESTNET_RPC --broadcast
contract DeployCore is Script {
    function run() external {
        vm.startBroadcast();
        CommitmentRegistry registry = new CommitmentRegistry();
        vm.stopBroadcast();

        string memory json = "core";
        vm.serializeAddress(json, "CommitmentRegistry", address(registry));
        vm.writeJson(json, "deployments/xlayer-testnet.json");
    }
}
