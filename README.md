# ShadowBid

**ShadowBid is an educational confidential sealed-bid game prototype using Zama FHEVM.**

Participants submit private demo-point scores. The contract compares the encrypted scores and reveals only the winning participant after the round closes and the public-decryption proof is verified.

> **Prototype scope:** Scores are demo points only. This repository is not designed to accept money, tokens, NFTs, valuable assets, entry fees, or to pay prizes. It is not a production auction or gambling application.

## Repository structure

- `src/` — Next.js frontend.
- `backend/contracts/ShadowBid.sol` — FHEVM smart contract.
- `backend/test/ShadowBid.ts` — local Hardhat tests.
- `backend/hardhat.config.ts` — Hardhat and FHEVM configuration.

## Frontend setup

Requirements: Node.js 20 or newer and npm.

1. Install the frontend dependencies from the repository root:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set the address only after the updated backend contract has been deployed to Sepolia:

   ```env
   NEXT_PUBLIC_SHADOWBID_CONTRACT_ADDRESS=0xYourDeployedContractAddress
   ```

3. Start the frontend:

   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000).

Other frontend commands:

```bash
npm run build
npm run start
npm run lint
```

The frontend uses MetaMask, ethers.js, viem, and the Zama TypeScript SDK. Use Sepolia in the wallet. A contract address is intentionally not prefilled: the older address in the original UI has not been verified against the new backend ABI.

## Backend setup

The Hardhat project is inside `backend/`. From that directory:

```bash
npm install
npm run compile
npm test
```

The local test suite covers basic encrypted input submission, personal score decryption, duplicate submission rejection, timer enforcement, and empty-round handling. The encrypted winner-comparison and public winner-decryption flow still need a complete end-to-end test.

To configure Sepolia deployment later, copy `backend/.env.example` to `backend/.env` and provide a Sepolia RPC URL and a dedicated testnet deployer private key. Never commit a real private key, seed phrase, or `.env` file.

**No deployment script has been added yet.** Compile and test the backend before creating a deployment script or deploying it.

## Confidentiality design

The backend uses Zama FHEVM encrypted inputs. The contract validates an input handle together with its proof, compares encrypted demo scores, and selects an encrypted leading score and winner address. After a round closes, the winning address is made publicly decryptable; the returned decryption proof is checked on-chain before the winner is stored.

The round name, round timing, bidder addresses, and bidder count are public. Individual scores are intended to remain encrypted.

## Current limitations

- The backend has been added as a new workspace, but it has not yet been compiled or tested in this working environment.
- The winner-comparison and public-decryption path still requires end-to-end tests.
- A deployment task and a verified Sepolia contract address are not yet available.
- The frontend's image upload is only a browser-local preview; it does not upload an image for other participants.
- The prototype has not undergone an independent security audit.

## Official references

- [Zama Developer Program: Confidential Gaming](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)
- [Zama sealed-bid auction tutorial](https://github.com/zama-ai/fhevm/blob/main/docs/examples/sealed-bid-auction-tutorial.md)
- [Zama encrypted inputs guide](https://docs.zama.org/protocol/solidity-guides/smart-contract/inputs)
- [Zama encrypt and decrypt guide](https://github.com/zama-ai/sdk/blob/main/docs/gitbook/src/guides/encrypt-decrypt.md)
