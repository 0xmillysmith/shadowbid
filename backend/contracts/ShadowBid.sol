// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {
    FHE,
    ebool,
    eaddress,
    euint64,
    externalEuint64
} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ShadowBid
/// @notice A sealed-bid demo-points game using Zama FHEVM.
/// @dev This prototype does not accept money, tokens, NFTs, or other assets.
contract ShadowBid is ZamaEthereumConfig {
    uint256 public constant MAX_BIDDERS = 25;
    uint256 public constant BIDDING_DURATION = 2 minutes;

    struct Auction {
        string itemName;
        uint256 biddingEndTime;
        uint256 bidderCount;
        bool started;
        bool ended;
        bool winnerRevealRequested;
        bool winnerFinalized;
        euint64 highestScore;
        eaddress encryptedWinner;
        address winner;
    }

    uint256 public currentAuctionId;

    mapping(uint256 => Auction) private auctions;
    mapping(uint256 => mapping(address => euint64)) private encryptedScores;
    mapping(uint256 => mapping(address => bool)) private hasSubmittedScore;

    event AuctionStarted(uint256 indexed auctionId, string itemName, uint256 endTime);
    event BidPlaced(uint256 indexed auctionId, address indexed bidder);
    event AuctionEnded(uint256 indexed auctionId, bytes32 encryptedWinnerHandle);
    event AuctionWinnerRevealed(uint256 indexed auctionId, address indexed winner);

    /// @notice Starts a new demo round.
    /// @dev A previous round must be ended and, when it had bidders, its winner must be verified.
    function startAuction(string calldata _itemName) external {
        require(bytes(_itemName).length > 0, "Item name required");

        if (currentAuctionId != 0) {
            Auction storage previous = auctions[currentAuctionId];
            require(previous.ended, "Previous round is still active");
            require(previous.winnerFinalized, "Previous winner is not finalized");
        }

        currentAuctionId += 1;
        Auction storage auction = auctions[currentAuctionId];

        auction.itemName = _itemName;
        auction.biddingEndTime = block.timestamp + BIDDING_DURATION;
        auction.started = true;

        emit AuctionStarted(currentAuctionId, _itemName, auction.biddingEndTime);
    }

    /// @notice Submits one encrypted demo-point score for the caller.
    /// @dev The encrypted input proof is validated by FHE.fromExternal.
    ///      The first bidder wins ties because the comparison is strictly greater-than.
    function placeBid(
        externalEuint64 encryptedScore,
        bytes calldata inputProof
    ) external {
        Auction storage auction = auctions[currentAuctionId];

        require(auction.started && !auction.ended, "No active round");
        require(block.timestamp < auction.biddingEndTime, "Bidding has ended");
        require(!hasSubmittedScore[currentAuctionId][msg.sender], "Already placed a bid");
        require(auction.bidderCount < MAX_BIDDERS, "Maximum bidders reached");

        euint64 score = FHE.fromExternal(encryptedScore, inputProof);

        encryptedScores[currentAuctionId][msg.sender] = score;
        hasSubmittedScore[currentAuctionId][msg.sender] = true;
        auction.bidderCount += 1;

        // The bidder may decrypt their own score; the contract may use it in FHE operations.
        FHE.allowThis(score);
        FHE.allow(score, msg.sender);

        if (FHE.isInitialized(auction.highestScore)) {
            ebool isHigher = FHE.lt(auction.highestScore, score);

            auction.highestScore = FHE.select(
                isHigher,
                score,
                auction.highestScore
            );

            auction.encryptedWinner = FHE.select(
                isHigher,
                FHE.asEaddress(msg.sender),
                auction.encryptedWinner
            );
        } else {
            auction.highestScore = score;
            auction.encryptedWinner = FHE.asEaddress(msg.sender);
        }

        // The contract retains access to the updated encrypted leader state.
        FHE.allowThis(auction.highestScore);
        FHE.allowThis(auction.encryptedWinner);

        emit BidPlaced(currentAuctionId, msg.sender);
    }

    /// @notice Ends the round after its timer expires.
    /// @dev Only the encrypted winner address is made publicly decryptable; scores stay private.
    function endAuction() external {
        Auction storage auction = auctions[currentAuctionId];

        require(auction.started && !auction.ended, "No active round");
        require(block.timestamp >= auction.biddingEndTime, "Bidding is still open");

        auction.ended = true;

        // An empty round can be closed without attempting to decrypt an uninitialized handle.
        if (auction.bidderCount == 0) {
            auction.winnerFinalized = true;
            emit AuctionEnded(currentAuctionId, bytes32(0));
            return;
        }

        auction.winnerRevealRequested = true;
        FHE.makePubliclyDecryptable(auction.encryptedWinner);

        emit AuctionEnded(
            currentAuctionId,
            FHE.toBytes32(auction.encryptedWinner)
        );
    }

    /// @notice Verifies the public decryption proof and records the winner.
    /// @param auctionId The round being finalized.
    /// @param abiEncodedClearResult ABI-encoded decrypted winner address from the Zama relayer.
    /// @param decryptionProof The Zama public-decryption proof.
    function finalizeWinner(
        uint256 auctionId,
        bytes calldata abiEncodedClearResult,
        bytes calldata decryptionProof
    ) external {
        Auction storage auction = auctions[auctionId];

        require(auction.ended, "Round has not ended");
        require(auction.winnerRevealRequested, "Winner reveal was not requested");
        require(!auction.winnerFinalized, "Winner already finalized");

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(auction.encryptedWinner);

        FHE.checkSignatures(handles, abiEncodedClearResult, decryptionProof);

        address revealedWinner = abi.decode(abiEncodedClearResult, (address));
        require(hasSubmittedScore[auctionId][revealedWinner], "Decrypted winner is not a bidder");

        auction.winner = revealedWinner;
        auction.winnerFinalized = true;

        emit AuctionWinnerRevealed(auctionId, revealedWinner);
    }

    /// @notice Returns the caller's encrypted score for the current round.
    function getMyBid() external view returns (euint64) {
        require(
            hasSubmittedScore[currentAuctionId][msg.sender],
            "No score submitted"
        );
        return encryptedScores[currentAuctionId][msg.sender];
    }

    function itemName() external view returns (string memory) {
        return auctions[currentAuctionId].itemName;
    }

    function biddingEndTime() external view returns (uint256) {
        return auctions[currentAuctionId].biddingEndTime;
    }

    function started() external view returns (bool) {
        return auctions[currentAuctionId].started;
    }

    function ended() external view returns (bool) {
        return auctions[currentAuctionId].ended;
    }

    function highestBidder() external view returns (address) {
        return auctions[currentAuctionId].winner;
    }

    function winnerFinalized() external view returns (bool) {
        return auctions[currentAuctionId].winnerFinalized;
    }

    function getBidderCount() external view returns (uint256) {
        return auctions[currentAuctionId].bidderCount;
    }

    function getTimeLeft() external view returns (uint256) {
        Auction storage auction = auctions[currentAuctionId];

        if (
            !auction.started ||
            auction.ended ||
            block.timestamp >= auction.biddingEndTime
        ) {
            return 0;
        }

        return auction.biddingEndTime - block.timestamp;
    }
}
