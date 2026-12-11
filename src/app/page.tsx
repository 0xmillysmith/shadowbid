"use client";

declare global {
  interface Window {
    ethereum?: any;
  }
}

import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { createPublicClient, createWalletClient, custom, http } from "viem";
import { sepolia } from "viem/chains";

const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_SHADOWBID_CONTRACT_ADDRESS || "";

const ABI = [
  "function startAuction(string _itemName) external",
  "function placeBid(bytes32 encryptedScore, bytes inputProof) external",
  "function endAuction() external",
  "function finalizeWinner(uint256 auctionId, bytes abiEncodedClearResult, bytes decryptionProof) external",
  "function getMyBid() external view returns (bytes32)",
  "function ended() external view returns (bool)",
  "function started() external view returns (bool)",
  "function winnerFinalized() external view returns (bool)",
  "function highestBidder() external view returns (address)",
  "function currentAuctionId() external view returns (uint256)",
  "function itemName() external view returns (string)",
  "function getBidderCount() external view returns (uint256)",
  "function getTimeLeft() external view returns (uint256)",
];

export default function Home() {
  const [account, setAccount] = useState("");
  const [itemNameInput, setItemNameInput] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [bidAmount, setBidAmount] = useState("");
  const [myBid, setMyBid] = useState("");
  const [status, setStatus] = useState("");
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [winner, setWinner] = useState("");
  const [winnerFinalized, setWinnerFinalized] = useState(false);
  const [itemName, setItemName] = useState("");
  const [bidderCount, setBidderCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (account) {
      loadInfo();
      const interval = setInterval(loadInfo, 3000);
      return () => clearInterval(interval);
    }
  }, [account]);

  async function connect() {
    if (!window.ethereum) return alert("Install MetaMask");
    const provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    const signer = await provider.getSigner();
    setAccount(await signer.getAddress());
  }

  async function loadInfo() {
    try {
      if (!ethers.isAddress(CONTRACT_ADDRESS) || CONTRACT_ADDRESS === ethers.ZeroAddress) {
        setStatus("The updated ShadowBid contract has not been deployed/configured yet.");
        return;
      }
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);

      const [isStarted, isEnded, isWinnerFinalized, name, count, time] = await Promise.all([
        contract.started(),
        contract.ended(),
        contract.winnerFinalized(),
        contract.itemName(),
        contract.getBidderCount(),
        contract.getTimeLeft(),
      ]);

      setStarted(isStarted);
      setEnded(isEnded);
      setWinnerFinalized(isWinnerFinalized);
      setItemName(name);
      setBidderCount(Number(count));
      setTimeLeft(Number(time));

      if (isEnded && isWinnerFinalized) {
        const w = await contract.highestBidder();
        setWinner(w);
      } else {
        setWinner("");
      }
    } catch (err) {
      console.error(err);
    }
  }

  function formatTime(seconds: number) {
    if (seconds <= 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  async function startAuction() {
    if (!ethers.isAddress(CONTRACT_ADDRESS) || CONTRACT_ADDRESS === ethers.ZeroAddress) {
      return setStatus("The updated ShadowBid contract has not been deployed/configured yet.");
    }
    if (!itemNameInput.trim()) return setStatus("Enter a round name");
    setStatus("Starting demo round...");
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const tx = await contract.startAuction(itemNameInput);
    await tx.wait();
    setStatus("Demo round started!");
    setItemNameInput("");
    loadInfo();
  }

  async function placeBid() {
    if (!ethers.isAddress(CONTRACT_ADDRESS) || CONTRACT_ADDRESS === ethers.ZeroAddress) {
      return setStatus("The updated ShadowBid contract has not been deployed/configured yet.");
    }
    if (
      !/^\\d+$/.test(bidAmount) ||
      BigInt(bidAmount || "0") <= 0n ||
      BigInt(bidAmount || "0") > 18446744073709551615n
    ) {
      return setStatus("Enter a whole-number demo score between 1 and 2^64 - 1");
    }
    setStatus("Encrypting your demo score...");

    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const address = await signer.getAddress();

    const publicClient = createPublicClient({ chain: sepolia, transport: http() });
    const walletClient = createWalletClient({
      account: address as `0x${string}`,
      chain: sepolia,
      transport: custom(window.ethereum),
    });

    const config = createConfig({
      chains: [sepoliaFhe],
      publicClient,
      walletClient,
      relayers: { [sepoliaFhe.id]: web() },
    });

    const sdk = new ZamaSDK(config);
    const { encryptedValues, inputProof } = await sdk.encrypt({
      values: [{ value: BigInt(bidAmount), type: "euint64" }],
      contractAddress: CONTRACT_ADDRESS as `0x${string}`,
      userAddress: address as `0x${string}`,
    });

    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const tx = await contract.placeBid(encryptedValues[0], inputProof);
    await tx.wait();

    setStatus("Score submitted successfully");
    setBidAmount("");
    loadInfo();
  }

  async function revealMyBid() {
    if (!ethers.isAddress(CONTRACT_ADDRESS) || CONTRACT_ADDRESS === ethers.ZeroAddress) {
      return setStatus("The updated ShadowBid contract has not been deployed/configured yet.");
    }
    setStatus("Decrypting your score...");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      const handle = await contract.getMyBid();

      const publicClient = createPublicClient({ chain: sepolia, transport: http() });
      const walletClient = createWalletClient({
        account: address as `0x${string}`,
        chain: sepolia,
        transport: custom(window.ethereum),
      });

      const config = createConfig({
        chains: [sepoliaFhe],
        publicClient,
        walletClient,
        relayers: { [sepoliaFhe.id]: web() },
      });

      const sdk = new ZamaSDK(config);
      const decrypted = await sdk.decryption.decryptValues([
        { encryptedValue: handle, contractAddress: CONTRACT_ADDRESS },
      ]);

      setMyBid(decrypted[handle]?.toString() || "Unknown");
      setStatus("Your score decrypted");
    } catch (err: any) {
      setStatus(err.shortMessage || err.message || "No bid found");
    }
  }

  async function endAuction() {
    if (!ethers.isAddress(CONTRACT_ADDRESS) || CONTRACT_ADDRESS === ethers.ZeroAddress) {
      return setStatus("The updated ShadowBid contract has not been deployed/configured yet.");
    }

    try {
      setStatus("Ending round...");
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      const tx = await contract.endAuction();
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaction receipt was not available.");

      const count = Number(await contract.getBidderCount());
      if (count === 0) {
        setStatus("Round ended. No scores were submitted.");
        await loadInfo();
        return;
      }

      const endedEvent = receipt.logs
        .map((log: any) => {
          try {
            return contract.interface.parseLog(log);
          } catch {
            return null;
          }
        })
        .find((event: any) => event?.name === "AuctionEnded");

      const winnerHandle = endedEvent?.args?.encryptedWinnerHandle as string | undefined;
      if (!winnerHandle) {
        throw new Error("Could not find the encrypted winner handle in the transaction.");
      }

      setStatus("Verifying the encrypted winner...");
      const publicClient = createPublicClient({ chain: sepolia, transport: http() });
      const walletClient = createWalletClient({
        account: address as `0x${string}`,
        chain: sepolia,
        transport: custom(window.ethereum),
      });

      const config = createConfig({
        chains: [sepoliaFhe],
        publicClient,
        walletClient,
        relayers: { [sepoliaFhe.id]: web() },
      });

      const sdk = new ZamaSDK(config);
      const result = await sdk.decryption.decryptPublicValues([
        winnerHandle as `0x${string}`,
      ]);
      const auctionId = await contract.currentAuctionId();

      const finalizeTx = await contract.finalizeWinner(
        auctionId,
        result.abiEncodedClearValues,
        result.decryptionProof,
      );
      await finalizeTx.wait();

      setStatus("Round ended. Winner successfully verified.");
      await loadInfo();
    } catch (err: any) {
      setStatus(err.shortMessage || err.message || "Could not verify the winner.");
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-900 via-black to-black" />
      <div className="relative max-w-md mx-auto px-6 py-12 text-center">
        <h1 className="text-5xl font-black tracking-tighter">
          SHADOW<span className="text-yellow-400">BID</span>
        </h1>
        <p className="text-zinc-400 mt-2">Confidential Sealed-Bid Game</p>

        {!account ? (
          <button
            onClick={connect}
            className="mt-10 bg-yellow-400 hover:bg-yellow-300 text-black font-semibold px-8 py-4 rounded-2xl"
          >
            Connect Wallet
          </button>
        ) : (
          <div className="mt-8 space-y-6">
            <p className="text-sm text-zinc-400">{account.slice(0, 6)}…{account.slice(-4)}</p>

            {/* Start Auction (anyone) */}
            {(!started || (ended && winnerFinalized)) && (
              <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 text-left">
                <p className="text-sm text-zinc-400 mb-3 text-center">Start a New Auction</p>
                
                <input
                  type="text"
                  placeholder="Round name (e.g. Secret Challenge)"
                  value={itemNameInput}
                  onChange={(e) => setItemNameInput(e.target.value)}
                  className="w-full bg-black border border-zinc-700 rounded-xl px-4 py-3 mb-3"
                />

                <label className="block text-sm text-zinc-400 mb-2">Upload Image</label>
                <p className="text-xs text-zinc-500 mb-2">Preview only: this image is stored in this browser and is not shared with other bidders.</p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full text-sm text-zinc-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-white mb-3"
                />

                {imagePreview && (
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full h-48 object-cover rounded-xl mb-3 border border-zinc-700"
                  />
                )}

                <button
                  onClick={startAuction}
                  className="w-full bg-yellow-500 hover:bg-yellow-400 text-black font-semibold py-3 rounded-xl"
                >
                  Start 2-Minute Demo Round
                </button>
              </div>
            )}

            {/* Active Auction */}
            {started && !ended && (
              <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5">
                {imagePreview && (
                  <img
                    src={imagePreview}
                    alt={itemName}
                    className="w-full h-48 object-cover rounded-xl mb-4 border border-zinc-700"
                  />
                )}
                <p className="text-sm text-zinc-400">Bidding on</p>
                <p className="text-2xl font-semibold mt-1">{itemName || "—"}</p>
                <div className="flex justify-center gap-8 mt-4 text-sm">
                  <div>
                    <span className="text-zinc-400">Bidders </span>
                    <span className="font-medium">{bidderCount}</span>
                  </div>
                  <div>
                    <span className="text-zinc-400">Time </span>
                    <span className={`font-medium ${timeLeft < 30 && timeLeft > 0 ? "text-red-400" : "text-green-400"}`}>
                      {formatTime(timeLeft)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Place Bid */}
            {started && !ended && timeLeft > 0 && (
              <div>
                <input
                  type="number"
                  placeholder="Your private demo score (whole points)"
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 mb-3"
                />
                <button
                  onClick={placeBid}
                  className="w-full bg-blue-600 hover:bg-blue-500 py-3 rounded-xl font-medium"
                >
                  Submit Encrypted Score
                </button>
              </div>
            )}

            {started && (
              <button
                onClick={revealMyBid}
                className="w-full bg-purple-600 hover:bg-purple-500 py-3 rounded-xl font-medium"
              >
                Decrypt My Score
              </button>
            )}

            {/* End Auction */}
            {started && !ended && timeLeft === 0 && (
              <button
                onClick={endAuction}
                className="w-full bg-red-600 hover:bg-red-500 py-3 rounded-xl font-medium"
              >
                End Round & Verify Winner
              </button>
            )}

            {/* Winner */}
            {ended && winner && winner !== "0x0000000000000000000000000000000000000000" && (
              <div className="bg-zinc-900 border border-yellow-500/50 rounded-2xl p-6">
                <p className="text-yellow-400 font-semibold text-lg">Auction Ended</p>
                <p className="mt-3 text-xl">Winner</p>
                <p className="font-mono mt-1">{winner.slice(0, 6)}…{winner.slice(-4)}</p>
              </div>
            )}

            {myBid && (
              <div className="text-2xl font-bold text-green-400">
                Your score: {myBid} points
              </div>
            )}

            {status && <p className="text-sm text-zinc-300">{status}</p>}
          </div>
        )}

        <p className="text-xs text-zinc-600 mt-12">
          {CONTRACT_ADDRESS ? (
          <>Contract: {CONTRACT_ADDRESS.slice(0, 6)}…{CONTRACT_ADDRESS.slice(-4)}</>
        ) : (
          "Backend contract address not configured yet"
        )}
        </p>
      </div>
    </div>
  );
}