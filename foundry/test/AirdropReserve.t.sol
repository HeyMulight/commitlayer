// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {CommitmentRegistry} from "../src/CommitmentRegistry.sol";
import {AirdropReserve} from "../src/airdrop/AirdropReserve.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";

contract AirdropReserveTest is Test {
    MockERC20 abc;
    CommitmentRegistry registry;
    AirdropReserve reserve;

    address creator = address(0xC0FFEE);
    address claimer1 = address(0xC1);
    address claimer2 = address(0xC2);
    uint256 constant TARGET = 500_000e18;
    uint256 claimDeadline;

    bytes32 leaf1;
    bytes32 leaf2;
    bytes32 root;

    function setUp() public {
        abc = new MockERC20("Mock ABC", "ABC", 18);
        registry = new CommitmentRegistry();
        claimDeadline = block.timestamp + 1 days;
        vm.prank(creator);
        (, address addr) = registry.createAirdropReserve(
            address(abc), TARGET, claimDeadline, keccak256("s"), keccak256("t"), ""
        );
        reserve = AirdropReserve(addr);
        abc.mint(creator, TARGET);
        vm.prank(creator);
        abc.approve(address(reserve), TARGET);

        leaf1 = keccak256(bytes.concat(keccak256(abi.encode(claimer1, 1000e18))));
        leaf2 = keccak256(bytes.concat(keccak256(abi.encode(claimer2, 2000e18))));
        root = leaf1 < leaf2
            ? keccak256(bytes.concat(leaf1, leaf2))
            : keccak256(bytes.concat(leaf2, leaf1));
    }

    function test_reserveFunds_correctBalance() public {
        vm.prank(creator);
        reserve.fund(TARGET);
        assertEq(abc.balanceOf(address(reserve)), TARGET);
        assertEq(reserve.reservedAmount(), TARGET);
        assertTrue(reserve.isFullyFunded());
    }

    function test_validClaim() public {
        vm.prank(creator);
        reserve.fund(TARGET);
        vm.prank(creator);
        reserve.setMerkleRoot(root);
        bytes32[] memory proof = new bytes32[](1);
        proof[0] = leaf2;
        vm.prank(claimer1);
        reserve.claim(1000e18, proof);
        assertEq(abc.balanceOf(claimer1), 1000e18);
    }

    function test_invalidProofReverts() public {
        vm.prank(creator);
        reserve.fund(TARGET);
        vm.prank(creator);
        reserve.setMerkleRoot(root);
        bytes32[] memory proof = new bytes32[](1);
        proof[0] = leaf1; // wrong sibling
        vm.prank(claimer1);
        vm.expectRevert(AirdropReserve.InvalidProof.selector);
        reserve.claim(1000e18, proof);
    }

    function test_doubleClaimReverts() public {
        vm.prank(creator);
        reserve.fund(TARGET);
        vm.prank(creator);
        reserve.setMerkleRoot(root);
        bytes32[] memory proof = new bytes32[](1);
        proof[0] = leaf2;
        vm.prank(claimer1);
        reserve.claim(1000e18, proof);
        vm.prank(claimer1);
        vm.expectRevert(AirdropReserve.AlreadyClaimed.selector);
        reserve.claim(1000e18, proof);
    }

    function test_postDeadline_claimReverts_andUnclaimedWithdrawn() public {
        vm.prank(creator);
        reserve.fund(TARGET);
        vm.prank(creator);
        reserve.setMerkleRoot(root);
        vm.warp(claimDeadline + 1);
        bytes32[] memory proof = new bytes32[](1);
        proof[0] = leaf1;
        vm.prank(claimer2);
        vm.expectRevert(AirdropReserve.ClaimDeadlinePassed.selector);
        reserve.claim(2000e18, proof);
        vm.prank(creator);
        reserve.withdrawUnclaimed();
        assertEq(abc.balanceOf(address(reserve)), 0);
    }
}
