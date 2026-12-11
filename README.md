# ShadowBid

**A confidential sealed-bid auction prototype built with Next.js and Zama's FHE tooling.**

ShadowBid explores a simple idea: bidders should be able to compete without exposing their bid amounts to everyone watching the blockchain. Participants submit encrypted bid values, and the auction is intended to determine the result while preserving bid confidentiality.

> **Important:** The confidentiality and fairness guarantees depend on the deployed Solidity contract, its FHE access-control permissions, and its result-decryption flow. This repository currently contains the frontend only; review the deployed contract and its verified source before making security claims.

## Current frontend

The current interface includes:

- MetaMask wallet connection.
- Creation of an auction item.
- Client-side bid encryption through `@zama-fhe/sdk`.
- Submission of an encrypted bid to the configured Sepolia contract.
- Auction status, bidder count, and remaining-time display.
- A personal bid-decryption action.
- Display of the winning bidder after the auction ends.

The current interface models one active auction at a time.

## Technology

- Next.js 16 and React 19
- TypeScript
- ethers.js
- viem
- Zama FHE SDK
- Ethereum Sepolia

## Run locally

Use a Node.js version supported by the installed Next.js release.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Useful scripts:

```bash
npm run dev      # local development
npm run build    # production build
npm run start    # serve the production build
npm run lint     # run ESLint
```

## Deployed contract

The frontend currently references this Sepolia contract address in `src/app/page.tsx`:

`0x6E982C41697225350F753b5E85D0322BcDEa1Cd4`

The frontend ABI expects these functions:

- `startAuction(string)`
- `placeBid(bytes32)`
- `endAuction()`
- `getMyBid()`
- `ended()`
- `started()`
- `highestBidder()`
- `itemName()`
- `getBidderCount()`
- `getTimeLeft()`

Make sure this ABI matches the deployed contract exactly.

## FHE review checklist

Before treating ShadowBid as a working confidential auction, verify the deployed Solidity source and tests for all of the following:

1. **Encrypted input validation:** user-provided ciphertexts must be validated using the appropriate external encrypted-input type and proof. Zama's sealed-bid auction example uses `FHE.fromExternal(encryptedAmount, inputProof)`.
2. **Encrypted winner comparison:** bids should be compared while encrypted, with encrypted conditional selection used to update the leading bid and bidder.
3. **Access control:** the contract must have permission to compute on the encrypted state, and personal bid decryption must be limited to the relevant bidder.
4. **Auction lifecycle:** the contract must enforce start/end times and prevent bids after the auction closes.
5. **Result verification:** the winner reveal must follow the protocol's supported decryption and proof-verification flow.
6. **Fairness edge cases:** define and test tie handling, repeated bids, invalid bids, and empty auctions.

Official references:
- [Zama Season 5: Confidential Gaming](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)
- [Zama sealed-bid auction tutorial](https://github.com/zama-ai/fhevm/blob/main/docs/examples/sealed-bid-auction-tutorial.md)
- [Zama encrypted inputs guide](https://docs.zama.org/protocol/solidity-guides/smart-contract/inputs)
- [Zama user decryption example](https://docs.zama.org/protocol/examples/basic/decryption/fhe-user-decrypt-single-value)

## Current repository limitation

This GitHub repository currently contains the Next.js frontend, but does not include the Solidity contract source, deployment scripts, or automated contract tests. Those are important for reviewers to reproduce the deployment and verify the confidentiality design. Add them (or link a public contract repository) before the final submission.

The item image upload currently creates a local browser preview; it is not uploaded to shared storage, so other participants will not automatically see it. The current bidder-count presentation also should not be interpreted as an on-chain maximum unless that limit is enforced by the contract.
