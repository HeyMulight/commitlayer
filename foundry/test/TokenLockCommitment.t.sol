// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CommitmentRegistry} from "../src/CommitmentRegistry.sol";
import {TokenLockCommitment} from "../src/lock/TokenLockCommitment.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";

contract TokenLockCommitmentTest is Test {
    MockERC20 abc;
    CommitmentRegistry registry;
    TokenLockCommitment lock;

    address creator = address(0xC0FFEE);
    address beneficiary = address(0xBENE);
    address stranger = address(0xBEEF);
    uint256 constant AMOUNT = 20_000_000e18;
    uint256 unlockAt;

    function setUp() public {
        abc = new MockERC20("Mock ABC", "ABC", 18);
        registry = new CommitmentRegistry();
        unlockAt = block.timestamp + 90 days;
        vm.prank(creator);
        (, address addr) = registry.createTokenLock(
            beneficiary, address(abc), AMOUNT, unlockAt, keccak256("s"), keccak256("t"), ""
        );
        lock = TokenLockCommitment(addr);
        abc.mint(creator, AMOUNT);
        vm.prank(creator);
        abc.approve(address(lock), AMOUNT);
    }

    function test_fund() public {
        vm.prank(creator);
        lock.fund(AMOUNT);
        assertEq(abc.balanceOf(address(lock)), AMOUNT);
        assertTrue(lock.isFullyFunded());
    }

    function test_prematureWithdrawReverts() public {
        vm.prank(creator);
        lock.fund(AMOUNT);
        vm.prank(beneficiary);
        vm.expectRevert(abi.encodeWithSelector(TokenLockCommitment.NotUnlocked.selector, unlockAt));
        lock.withdraw();
    }

    function test_withdrawAfterUnlock() public {
        vm.prank(creator);
        lock.fund(AMOUNT);
        vm.warp(unlockAt);
        vm.prank(beneficiary);
        lock.withdraw();
        assertEq(abc.balanceOf(beneficiary), AMOUNT);
        assertEq(abc.balanceOf(address(lock)), 0);
    }

    function test_unauthorizedWithdrawReverts() public {
        vm.prank(creator);
        lock.fund(AMOUNT);
        vm.warp(unlockAt);
        vm.prank(stranger);
        vm.expectRevert(TokenLockCommitment.Unauthorized.selector);
        lock.withdraw();
    }
}
