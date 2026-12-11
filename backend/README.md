# ShadowBid FHE Backend

This folder is the Hardhat workspace for ShadowBid.

## Scope of this prototype

This is an educational, non-monetary demo-points round. It does not accept or transfer money, tokens, NFTs, or other assets, and it does not award cash or prizes. The encrypted number is a game score only.

## What the contract does

- Starts one timed round at a time.
- Accepts one encrypted score per participant, up to 25 participants.
- Keeps each participant's score encrypted.
- Compares scores with FHE operations and updates the encrypted leader.
- Lets a participant decrypt only their own submitted score.
- After the timer ends, requests public decryption of the winner address.
- Verifies the Zama decryption proof on-chain before publishing the winner.

A strict greater-than comparison is used. When scores tie, the earlier submitted score remains the leader.

## Requirements

- Node.js 20 or newer
- npm
- A wallet is not needed to run the local contract tests.

## Install and run

From this folder:

```bash
npm install
npm run compile
npm test
```

The tests use the FHEVM Hardhat mock environment. They cover encrypted input submission, a participant decrypting their own score, duplicate-bid rejection, the timer, and closing an empty round. The encrypted-leader comparison and public winner-decryption proof still need a full end-to-end test before any deployment.

These are local development tests, not evidence that the contract has been deployed or verified on Sepolia.

## Sepolia environment

Copy `.env.example` to `.env` and add your own Sepolia RPC URL and a dedicated testnet deployer private key. The Hardhat configuration loads this file locally. Do not use a wallet that holds valuable assets, and never commit the `.env` file.

This initial workspace does not include a deployment task yet. Deployment will be added after compilation and the FHE tests pass.

## Important integration note

The frontend currently submits only the encrypted handle. The contract's secure input method requires both the encrypted handle and its `inputProof`. The frontend ABI and encryption call must therefore be updated together before this backend can be connected to the UI.

The winner flow also requires off-chain public decryption and submission of the returned proof through `finalizeWinner`. Reading `highestBidder()` before that proof is verified will return the zero address.

## Security notes

- Scores are encrypted, but round metadata and bidder addresses are public.
- The winner address is intentionally revealed after the round closes.
- No bid score is publicly revealed by the winner-resolution flow.
- This is a prototype and has not undergone an independent security audit.
