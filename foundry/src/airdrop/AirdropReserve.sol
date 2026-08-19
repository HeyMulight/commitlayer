// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title AirdropReserve
/// @notice P0: tokens are verifiably reserved in this contract (anyone can check the balance).
///         P1: simple Merkle distribution with double-claim protection and a claim deadline.
contract AirdropReserve is ReentrancyGuard {
    using SafeERC20 for IERC20;

    error Unauthorized();
    error ZeroAmount();
    error ClaimDeadlinePassed();
    error ClaimWindowStillOpen();
    error InvalidProof();
    error AlreadyClaimed();
    error NothingToWithdraw();

    event Funded(address indexed funder, uint256 amount, uint256 reservedAmount);
    event MerkleRootSet(bytes32 merkleRoot);
    event Claimed(address indexed account, uint256 amount);
    event UnclaimedWithdrawn(address indexed to, uint256 amount);

    address public immutable creator;
    IERC20 public immutable token;
    uint256 public immutable targetAmount;
    uint256 public immutable claimDeadline; // 0 = no deadline
    bytes32 public immutable sourceHash;
    bytes32 public immutable termsHash;

    uint256 public reservedAmount;
    bytes32 public merkleRoot;
    mapping(address => uint256) public claimed;

    constructor(
        address creator_,
        address token_,
        uint256 targetAmount_,
        uint256 claimDeadline_,
        bytes32 sourceHash_,
        bytes32 termsHash_
    ) {
        if (targetAmount_ == 0) revert ZeroAmount();
        creator = creator_;
        token = IERC20(token_);
        targetAmount = targetAmount_;
        claimDeadline = claimDeadline_;
        sourceHash = sourceHash_;
        termsHash = termsHash_;
    }

    /// @notice Reserve tokens in the vault. Additive. Anyone can fund the promise.
    function fund(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        reservedAmount += amount;
        token.safeTransferFrom(msg.sender, address(this), amount);
        emit Funded(msg.sender, amount, reservedAmount);
    }

    function isFullyFunded() external view returns (bool) {
        return reservedAmount >= targetAmount;
    }

    /// @notice Creator publishes the distribution list root. MVP: updatable until the deadline.
    function setMerkleRoot(bytes32 root) external {
        if (msg.sender != creator) revert Unauthorized();
        merkleRoot = root;
        emit MerkleRootSet(root);
    }

    /// @notice Claim with a Merkle proof. One claim per account, before the deadline.
    function claim(uint256 amount, bytes32[] calldata proof) external nonReentrant {
        if (claimDeadline != 0 && block.timestamp > claimDeadline) revert ClaimDeadlinePassed();
        if (claimed[msg.sender] != 0 || amount == 0) {
            if (claimed[msg.sender] != 0) revert AlreadyClaimed();
            revert ZeroAmount();
        }
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(msg.sender, amount))));
        if (!MerkleProof.verify(proof, merkleRoot, leaf)) revert InvalidProof();

        claimed[msg.sender] = amount;
        token.safeTransfer(msg.sender, amount);
        emit Claimed(msg.sender, amount);
    }

    /// @notice After the claim deadline, the creator recovers whatever was not claimed.
    function withdrawUnclaimed() external nonReentrant {
        if (msg.sender != creator) revert Unauthorized();
        if (claimDeadline == 0 || block.timestamp <= claimDeadline) revert ClaimWindowStillOpen();
        uint256 bal = token.balanceOf(address(this));
        if (bal == 0) revert NothingToWithdraw();
        token.safeTransfer(creator, bal);
        emit UnclaimedWithdrawn(creator, bal);
    }
}
