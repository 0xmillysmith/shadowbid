# ShadowBid

**Bid boldly. Stay invisible.** ShadowBid is a sealed-bid auction experience for confidential gaming on the Zama Protocol. Players choose their own price without watching other bids move in public.

## Play on Sepolia

The frontend is configured to use the auction contract at [`0x6E982C41697225350F753b5E85D0322BcDEa1Cd4`](https://sepolia.etherscan.io/address/0x6E982C41697225350F753b5E85D0322BcDEa1Cd4) on Sepolia. Connect a wallet on Sepolia to host a round, place an encrypted bid, request decryption of your own bid, or view the announced winning wallet after the round ends.

## How confidentiality works

- The frontend encrypts the entered bid with the Zama SDK before submitting its encrypted handle to the contract.
- A player can request decryption of their own bid from the interface.
- The lot name, bidder count, wallet addresses, and transactions are public onchain. This is not anonymous bidding: only the bid amount is intended to remain encrypted.
- Optional lot artwork is only a local browser preview. It is not uploaded or stored by the contract.

## Run locally

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and connect a wallet configured for Sepolia. To check the project:

```bash
npm run lint
npm run build
```

## Stack

Next.js, React, ethers, viem, and the Zama FHE SDK. The current repository contains the frontend integration and ABI used by the app; the auction contract is referenced by its deployed Sepolia address above.
