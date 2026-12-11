"use client";

import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { createPublicClient, createWalletClient, custom, http } from "viem";
import { sepolia } from "viem/chains";

const CONTRACT_ADDRESS = "0x2175a6341370C46f7812d3869a79b3bc1C9D6724";

const ABI = [
  "function dealDice() external",
  "function getDiceHandles(address player) external view returns (bytes32[5])",
  "function hasDice(address player) external view returns (bool)",
  "function makeClaim(uint8 face, uint8 quantity) external",
  "function challenge() external",
  "function currentClaim() external view returns (address claimant, uint8 face, uint8 quantity, bool active, bool resolved, bool wasTrue)",
];

declare global {
  interface Window {
    ethereum?: any;
  }
}

export default function Home() {
  const [account, setAccount] = useState("");
  const [dice, setDice] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [face, setFace] = useState(1);
  const [quantity, setQuantity] = useState(1);
  const [claim, setClaim] = useState<any>(null);
  const [hasDealt, setHasDealt] = useState(false);

  useEffect(() => {
    if (account) {
      checkDealt();
      loadClaim();
    }
  }, [account]);

  async function connect() {
    if (!window.ethereum) return alert("Please install MetaMask");
    const provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    const signer = await provider.getSigner();
    setAccount(await signer.getAddress());
  }

  async function checkDealt() {
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
      const dealt = await contract.hasDice(account);
      setHasDealt(dealt);
    } catch {}
  }

  async function loadClaim() {
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
      const c = await contract.currentClaim();
      setClaim({
        claimant: c.claimant,
        face: Number(c.face),
        quantity: Number(c.quantity),
        active: c.active,
      });
    } catch {}
  }

  async function deal() {
    setStatus("Dealing dice...");
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const tx = await contract.dealDice();
    await tx.wait();
    setHasDealt(true);
    setStatus("Dice dealt successfully");
  }

  async function decryptDice() {
    setStatus("Decrypting your dice...");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
      const handles = await contract.getDiceHandles(address);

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
      const requests = handles.map((h: string) => ({
        encryptedValue: h,
        contractAddress: CONTRACT_ADDRESS,
      }));

      const decrypted = await sdk.decryption.decryptValues(requests);
      const diceValues = handles.map((h: string) => {
        const val = (decrypted as any)[h];
        return val !== undefined ? val.toString() : "?";
      });

      setDice(diceValues);
      setStatus("Dice decrypted");
    } catch (err: any) {
      setStatus(err.shortMessage || err.message || "Decrypt failed");
    }
  }

  async function makeClaim() {
    setStatus("Submitting claim...");
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const tx = await contract.makeClaim(face, quantity);
    await tx.wait();
    setStatus(`Claimed ${quantity} × ${face}`);
    loadClaim();
  }

  async function challenge() {
    setStatus("Challenging...");
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const tx = await contract.challenge();
    await tx.wait();
    setStatus("Challenge submitted");
    loadClaim();
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-900 via-black to-black opacity-80" />
      
      <div className="relative max-w-xl mx-auto px-6 py-16">
        <div className="text-center mb-12">
          <h1 className="text-6xl font-black tracking-tighter">SHADOW<span className="text-yellow-400">DICE</span></h1>
          <p className="text-zinc-400 mt-3 text-lg">A confidential Liar’s Dice game on Zama</p>
        </div>

        {!account ? (
          <div className="text-center">
            <button
              onClick={connect}
              className="bg-yellow-400 hover:bg-yellow-300 text-black font-semibold px-10 py-4 rounded-2xl text-lg transition-all hover:scale-105"
            >
              Connect Wallet
            </button>
          </div>
        ) : (
          <div className="text-center text-sm text-zinc-400 mb-8">
            {account.slice(0, 6)}…{account.slice(-4)}
          </div>
        )}

        {account && (
          <div className="space-y-6">
            {!hasDealt ? (
              <button
                onClick={deal}
                className="w-full bg-blue-600 hover:bg-blue-500 py-4 rounded-2xl font-semibold text-lg transition"
              >
                Deal Dice
              </button>
            ) : (
              <button
                onClick={decryptDice}
                className="w-full bg-purple-600 hover:bg-purple-500 py-4 rounded-2xl font-semibold text-lg transition"
              >
                Reveal My Dice
              </button>
            )}

            {dice.length > 0 && (
              <div className="flex justify-center gap-3 py-4">
                {dice.map((d, i) => (
                  <div
                    key={i}
                    className="w-16 h-16 bg-zinc-900 border border-zinc-700 rounded-xl flex items-center justify-center text-3xl font-bold"
                  >
                    {d}
                  </div>
                ))}
              </div>
            )}

            <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-6">
              <h3 className="font-semibold mb-4">Make a Claim</h3>
              <div className="flex gap-4 items-end">
                <div className="flex-1">
                  <label className="text-xs text-zinc-400">Face (1-6)</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={face}
                    onChange={(e) => setFace(Number(e.target.value))}
                    className="w-full mt-1 bg-black border border-zinc-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-xs text-zinc-400">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full mt-1 bg-black border border-zinc-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <button
                  onClick={makeClaim}
                  className="bg-green-600 hover:bg-green-500 px-6 py-2 rounded-lg font-medium"
                >
                  Claim
                </button>
              </div>
            </div>

            {claim?.active && (
              <div className="bg-zinc-900/60 border border-yellow-600/30 rounded-2xl p-6">
                <p className="text-yellow-400 font-medium mb-3">Active Claim</p>
                <p className="text-lg">
                  {claim.claimant.slice(0, 6)}…{claim.claimant.slice(-4)} claims{" "}
                  <span className="font-bold">{claim.quantity} × {claim.face}</span>
                </p>
                <button
                  onClick={challenge}
                  className="mt-4 w-full bg-red-600 hover:bg-red-500 py-3 rounded-xl font-medium"
                >
                  Challenge
                </button>
              </div>
            )}

            {status && (
              <div className="text-center text-sm text-zinc-300 py-2">{status}</div>
            )}
          </div>
        )}

        <div className="text-center text-xs text-zinc-600 mt-16">
          Built with Zama FHE · Contract: {CONTRACT_ADDRESS.slice(0, 6)}…{CONTRACT_ADDRESS.slice(-4)}
        </div>
      </div>
    </div>
  );
}