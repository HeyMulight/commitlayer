// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CommitmentRegistry} from "../src/CommitmentRegistry.sol";
import {BuybackCommitment} from "../src/buyback/BuybackCommitment.sol";
import {MockSwapAdapter} from "../src/buyback/MockSwapAdapter.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";

contract BuybackCommitmentTest is Test {
    MockERC20 usdt; // 6 decimals
    MockERC20 abc; // 18 decimals
    MockSwapAdapter adapter; // 100 USDT -> 1000 ABC
    CommitmentRegistry registry;
    BuybackCommitment buyback;

    address creator = address(0xC0FFEE);
    address stranger = address(0xBEEF);
    bytes32 sourceHash = keccak256("announcement");
    bytes32 termsHash = keccak256("terms");
    uint256 constant MIN_SPEND = 100_000e6;
    uint256 deadline;

    function setUp() public {
        usdt = new MockERC20("Mock USDT", "USDT", 6);
        abc = new MockERC20("Mock ABC", "ABC", 18);
        adapter = new MockSwapAdapter(10_000_000_000_000, 1);
        registry = new CommitmentRegistry();
        abc.mint(address(adapter), 100_000_000e18);
        deadline = block.timestamp + 1 days;

        vm.prank(creator);
        (, address addr) = registry.createBuyback(
            address(usdt), address(abc), MIN_SPEND, deadline, address(adapter), sourceHash, termsHash, "https://x"
        );
        buyback = BuybackCommitment(addr);

        usdt.mint(creator, 120_000e6);
        vm.prank(creator);
        usdt.approve(address(buyback), type(uint256).max);
    }

    function test_create_recordsAndEmits() public view {
        assertEq(registry.commitmentCount(), 1);
        CommitmentRegistry.CommitmentRecord memory r = registry.getCommitment(0);
        assertEq(uint256(r.commitmentType), uint256(CommitmentRegistry.CommitmentType.BUYBACK));
        assertEq(r.creator, creator);
        assertEq(r.sourceHash, sourceHash);
        assertEq(r.termsHash, termsHash);
        assertEq(uint256(buyback.status()), uint256(BuybackCommitment.Status.CREATED));
    }

    function test_fund() public {
        vm.prank(creator);
        vm.expectEmit(true, false, false, true);
        emit BuybackCommitment.Funded(creator, MIN_SPEND, MIN_SPEND);
        buyback.fund(MIN_SPEND);
        assertEq(usdt.balanceOf(address(buyback)), MIN_SPEND);
        assertEq(buyback.fundedAmount(), MIN_SPEND);
        assertEq(uint256(buyback.status()), uint256(BuybackCommitment.Status.FUNDED));
    }

    function test_partialBuyback_progressFromChain() public {
        vm.prank(creator);
        buyback.fund(MIN_SPEND);
        vm.prank(creator);
        buyback.executeBuyback(25_000e6, 249_000e18, "");
        assertEq(buyback.spentAmount(), 25_000e6);
        assertEq(buyback.receivedAmount(), 250_000e18);
        assertEq(abc.balanceOf(address(buyback)), 250_000e18); // target locked in vault
        assertEq(buyback.remainingToSpend(), 75_000e6);
        assertEq(uint256(buyback.status()), uint256(BuybackCommitment.Status.IN_PROGRESS));
    }

    function test_fullBuyback_fulfilled() public {
        vm.prank(creator);
        buyback.fund(MIN_SPEND);
        vm.startPrank(creator);
        buyback.executeBuyback(25_000e6, 0, "");
        buyback.executeBuyback(75_000e6, 0, "");
        vm.stopPrank();
        assertEq(uint256(buyback.status()), uint256(BuybackCommitment.Status.FULFILLED));
        assertEq(buyback.remainingToSpend(), 0);
    }

    function test_cannotSpendMoreThanFunded() public {
        vm.prank(creator);
        buyback.fund(MIN_SPEND);
        vm.prank(creator);
        vm.expectRevert(
            abi.encodeWithSelector(BuybackCommitment.ExceedsUnspent.selector, 100_001e6, 100_000e6)
        );
        buyback.executeBuyback(100_001e6, 0, "");
    }

    function test_cannotExecuteAfterDeadline() public {
        vm.prank(creator);
        buyback.fund(MIN_SPEND);
        vm.warp(deadline + 1);
        assertEq(uint256(buyback.status()), uint256(BuybackCommitment.Status.EXPIRED));
        vm.prank(creator);
        vm.expectRevert(BuybackCommitment.AfterDeadline.selector);
        buyback.executeBuyback(1e6, 0, "");
    }

    function test_onlyCreatorExecutes() public {
        vm.prank(creator);
        buyback.fund(MIN_SPEND);
        vm.prank(stranger);
        vm.expectRevert(BuybackCommitment.Unauthorized.selector);
        buyback.executeBuyback(1e6, 0, "");
    }

    function test_unauthorizedAdapterRejected() public {
        // A rogue adapter has no allowance from the vault and cannot pull funds.
        MockSwapAdapter rogue = new MockSwapAdapter(999, 1);
        vm.prank(stranger);
        vm.expectRevert();
        rogue.swap(address(usdt), address(abc), 1e6, 0, "");
        // The commitment only ever calls the adapter fixed at creation.
        assertEq(address(buyback.swapAdapter()), address(adapter));
    }

    function test_withdrawSpendAfterDeadline() public {
        vm.prank(creator);
        buyback.fund(MIN_SPEND);
        vm.warp(deadline + 1);
        vm.prank(stranger);
        vm.expectRevert(BuybackCommitment.Unauthorized.selector);
        buyback.withdrawSpendAfterDeadline();
        vm.prank(creator);
        buyback.withdrawSpendAfterDeadline();
        assertEq(usdt.balanceOf(address(buyback)), 0);
    }
}
