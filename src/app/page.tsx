"use client";

import { useCallback, useEffect, useState } from "react";
import { ethers, type Eip1193Provider } from "ethers";
import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/viem";
import { sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { createPublicClient, createWalletClient, custom, getAddress, http } from "viem";
import { sepolia } from "viem/chains";

type WalletProvider = Eip1193Provider & {
  on?: (
    event: "accountsChanged" | "chainChanged",
    listener: (value: string | string[]) => void,
  ) => void;
  removeListener?: (
    event: "accountsChanged" | "chainChanged",
    listener: (value: string | string[]) => void,
  ) => void;
};

declare global {
  interface Window {
    ethereum?: WalletProvider;
  }
}

const CONTRACT_ADDRESS = "0x6E982C41697225350F753b5E85D0322BcDEa1Cd4";
const SEPOLIA_CHAIN_ID = BigInt(11155111);
const ABI = [
  "function startAuction(string _itemName) external",
  "function placeBid(bytes32 encryptedAmount) external",
  "function endAuction() external",
  "function getMyBid() external view returns (bytes32)",
  "function ended() external view returns (bool)",
  "function started() external view returns (bool)",
  "function highestBidder() external view returns (address)",
  "function itemName() external view returns (string)",
  "function getBidderCount() external view returns (uint256)",
  "function getTimeLeft() external view returns (uint256)",
];

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    const walletError = error as Error & { shortMessage?: string };
    return walletError.shortMessage || walletError.message;
  }
  return "Something went wrong. Please try again.";
}

function formatTime(seconds: number) {
  if (seconds <= 0) return "00:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`;
}

function LockMark({ small = false }: { small?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={small ? "lock-mark lock-mark-small" : "lock-mark"}
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="M7.5 10V7.25a4.5 4.5 0 0 1 9 0V10m-11 0h13a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5v-8A1.5 1.5 0 0 1 5.5 10Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="15.25" r="1.15" fill="currentColor" />
    </svg>
  );
}

export default function Home() {
  const [account, setAccount] = useState("");
  const [isSepolia, setIsSepolia] = useState<boolean | null>(null);
  const [itemNameInput, setItemNameInput] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [bidAmount, setBidAmount] = useState("");
  const [myBid, setMyBid] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [winner, setWinner] = useState("");
  const [itemName, setItemName] = useState("");
  const [bidderCount, setBidderCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);

  const loadInfo = useCallback(async () => {
    if (!account || !window.ethereum) return;

    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();
      const onSepolia = network.chainId === SEPOLIA_CHAIN_ID;
      setIsSepolia(onSepolia);
      if (!onSepolia) {
        setStarted(false);
        setEnded(false);
        setWinner("");
        setItemName("");
        setBidderCount(0);
        setTimeLeft(0);
        return;
      }

      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
      const [isStarted, isEnded, name, count, time] = await Promise.all([
        contract.started(),
        contract.ended(),
        contract.itemName(),
        contract.getBidderCount(),
        contract.getTimeLeft(),
      ]);

      setStarted(isStarted);
      setEnded(isEnded);
      setItemName(name);
      setBidderCount(Number(count));
      setTimeLeft(Number(time));

      if (isEnded) {
        setWinner(await contract.highestBidder());
      } else {
        setWinner("");
      }
    } catch (error) {
      console.error("Could not refresh the auction", error);
      setStatus("Could not refresh the auction. Check your connection and try again.");
    }
  }, [account]);

  useEffect(() => {
    if (!account) return;
    const initialRefresh = window.setTimeout(() => void loadInfo(), 0);
    const interval = window.setInterval(() => void loadInfo(), 5000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
    };
  }, [account, loadInfo]);

  useEffect(() => {
    const wallet = window.ethereum;
    if (!wallet?.on) return;

    const handleAccounts = (value: string | string[]) => {
      const nextAccount = Array.isArray(value) ? value[0] || "" : value;
      setAccount(nextAccount);
      setMyBid("");
      setStatus(nextAccount ? "Wallet account changed." : "Wallet disconnected.");
    };
    const handleChain = (value: string | string[]) => {
      const chainId = Array.isArray(value) ? value[0] : value;
      setIsSepolia(Number(chainId) === Number(SEPOLIA_CHAIN_ID));
      setStatus(
        Number(chainId) === Number(SEPOLIA_CHAIN_ID)
          ? "Connected to Sepolia."
          : "Switch your wallet to Sepolia to use the auction.",
      );
      if (Number(chainId) === Number(SEPOLIA_CHAIN_ID)) {
        void loadInfo();
      } else {
        setStarted(false);
        setEnded(false);
        setWinner("");
        setItemName("");
        setBidderCount(0);
        setTimeLeft(0);
      }
    };

    wallet.on("accountsChanged", handleAccounts);
    wallet.on("chainChanged", handleChain);
    return () => {
      wallet.removeListener?.("accountsChanged", handleAccounts);
      wallet.removeListener?.("chainChanged", handleChain);
    };
  }, [loadInfo]);

  async function getWalletContext() {
    if (!window.ethereum) {
      throw new Error("Install a wallet such as MetaMask to continue.");
    }

    const provider = new ethers.BrowserProvider(window.ethereum);
    const network = await provider.getNetwork();
    if (network.chainId !== SEPOLIA_CHAIN_ID) {
      setIsSepolia(false);
      throw new Error("Switch your wallet to Sepolia to use the auction.");
    }

    return { provider, signer: await provider.getSigner() };
  }

  async function runAction(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setStatus(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    if (!window.ethereum) {
      throw new Error("Install a wallet such as MetaMask to connect.");
    }

    const provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    const signer = await provider.getSigner();
    const network = await provider.getNetwork();
    const onSepolia = network.chainId === SEPOLIA_CHAIN_ID;
    setAccount(await signer.getAddress());
    setIsSepolia(onSepolia);
    setStatus(
      onSepolia
        ? "Wallet connected. Your bid stays encrypted."
        : "Wallet connected. Switch to Sepolia to enter the auction.",
    );
  }

  function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus("Choose an image file for the lot artwork.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatus("Choose an image smaller than 5 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") setImagePreview(reader.result);
    };
    reader.onerror = () => setStatus("That image could not be opened.");
    reader.readAsDataURL(file);
  }

  async function startAuction() {
    if (!itemNameInput.trim()) throw new Error("Give this lot a name first.");
    setStatus("Opening the auction room...");
    const { signer } = await getWalletContext();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const transaction = await contract.startAuction(itemNameInput.trim());
    setStatus("Waiting for the auction to open on Sepolia...");
    await transaction.wait();
    setStatus("The room is open. Let the sealed bids begin.");
    setItemNameInput("");
    await loadInfo();
  }

  async function placeBid() {
    const amount = Number(bidAmount);
    if (!bidAmount || !Number.isSafeInteger(amount) || amount <= 0) {
      throw new Error("Enter a whole-dollar bid greater than zero.");
    }

    setStatus("Encrypting your bid before it reaches the chain...");
    const { signer } = await getWalletContext();
    const address = getAddress(await signer.getAddress());
    const publicClient = createPublicClient({ chain: sepolia, transport: http() });
    const walletClient = createWalletClient({
      account: address,
      chain: sepolia,
      transport: custom(window.ethereum!),
    });
    const config = createConfig({
      chains: [sepoliaFhe],
      publicClient,
      walletClient,
      relayers: { [sepoliaFhe.id]: web() },
    });
    const sdk = new ZamaSDK(config);
    const encrypted = await sdk.encrypt({
      values: [{ type: "euint64", value: BigInt(amount) }],
      contractAddress: CONTRACT_ADDRESS,
      userAddress: address,
    });

    setStatus("Sending your encrypted bid to Sepolia...");
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const transaction = await contract.placeBid(encrypted.encryptedValues[0]);
    await transaction.wait();
    setStatus("Your encrypted bid is in. Your amount stays yours.");
    setBidAmount("");
    setMyBid("");
    await loadInfo();
  }

  async function revealMyBid() {
    setStatus("Requesting decryption of your bid...");
    const { provider, signer } = await getWalletContext();
    const address = getAddress(await signer.getAddress());
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);
    const handle = await contract.getMyBid();
    const publicClient = createPublicClient({ chain: sepolia, transport: http() });
    const walletClient = createWalletClient({
      account: address,
      chain: sepolia,
      transport: custom(window.ethereum!),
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
    setStatus("Your bid was decrypted for you.");
  }

  async function endAuction() {
    setStatus("Closing the room...");
    const { signer } = await getWalletContext();
    const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    const transaction = await contract.endAuction();
    setStatus("Waiting for the result on Sepolia...");
    await transaction.wait();
    setStatus("The auction has ended.");
    await loadInfo();
  }

  const canCreateAuction = !started || ended;
  const activeAuction = started && !ended;
  const zeroAddress = "0x0000000000000000000000000000000000000000";

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <header className="topbar">
        <a className="brand" href="#" aria-label="ShadowBid home">
          <span className="brand-symbol"><LockMark small /></span>
          <span>shadow<span>bid</span></span>
        </a>
        <div className="topbar-right">
          <span className="network-pill">
            <span className={`network-dot ${isSepolia ? "network-dot-live" : ""}`} />
            {isSepolia === false ? "Wrong network" : isSepolia ? "Sepolia testnet" : "Sepolia · testnet"}
          </span>
          {account ? (
            <button
              className="wallet-button wallet-connected"
              onClick={() => setStatus(`Connected as ${account}`)}
              type="button"
            >
              <span className="wallet-dot" />
              {account.slice(0, 6)}…{account.slice(-4)}
            </button>
          ) : (
            <button
              className="wallet-button"
              onClick={() => void runAction(connect)}
              disabled={busy}
              type="button"
            >
              {busy ? "Connecting…" : "Connect wallet"}
              <span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
      </header>

      <div className="page-content">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-line" /> A new kind of auction</p>
            <h1>Bid boldly.<br /><span>Stay invisible.</span></h1>
            <p className="hero-description">
              A live auction where the number you bid is yours alone. No peeking.
              No price anchoring. Just your instinct and a sealed bid.
            </p>
            <div className="hero-proof">
              <span className="proof-icon"><LockMark small /></span>
              <span>Private by cryptography.<br /><strong>Fair by design.</strong></span>
            </div>
          </div>
          <div className="hero-art" aria-label="Abstract illustration of a sealed auction lot">
            <div className="art-orbit orbit-outer" />
            <div className="art-orbit orbit-inner" />
            <div className="art-spark spark-one">✳</div>
            <div className="art-spark spark-two">✦</div>
            <div className="art-seal"><LockMark /></div>
            <div className="art-caption"><span>THE SEALED ROOM</span><span>NO ONE SEES YOUR NUMBER</span></div>
          </div>
        </section>

        <section className="room-section" aria-labelledby="room-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow"><span className="live-indicator" /> THE AUCTION ROOM</p>
              <h2 id="room-heading">{activeAuction ? "One lot. Hidden bids." : "The room is yours."}</h2>
            </div>
            <span className="chain-label"><span className="chain-mark">◆</span> Powered by Zama FHE</span>
          </div>

          <div className="auction-grid">
            <article className={`lot-card ${activeAuction ? "lot-card-active" : ""}`}>
              <div className={`lot-art ${imagePreview ? "lot-art-uploaded" : ""}`}>
                {imagePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imagePreview} alt={`Artwork for ${itemName || "the auction lot"}`} />
                ) : (
                  <div className="lot-placeholder">
                    <div className="lot-glow" />
                    <div className="lot-ring ring-back" />
                    <div className="lot-ring ring-front" />
                    <div className="lot-gem"><span>✦</span></div>
                    <span className="lot-art-label">SHADOWBID<br />COLLECTION 001</span>
                  </div>
                )}
                <span className="lot-status">
                  <span className={activeAuction ? "live-indicator" : "status-dash"} />
                  {activeAuction ? "LIVE LOT" : ended ? "ROOM CLOSED" : "READY FOR A LOT"}
                </span>
                <span className="lot-edition">SB / 001</span>
              </div>
              <div className="lot-details">
                <div>
                  <p className="lot-kicker">{activeAuction ? "NOW UP FOR BIDS" : ended ? "LAST LOT" : "THE NEXT LOT"}</p>
                  <h3>{activeAuction || ended ? itemName || "Untitled lot" : "An object of intrigue"}</h3>
                  <p className="lot-description">
                    {activeAuction
                      ? "The lot is public. Every bid amount is encrypted."
                      : "A sealed-bid auction, reimagined for the onchain world."}
                  </p>
                </div>
                <div className="lot-stats">
                  <div className="stat-block">
                    <span className="stat-label">IN THE ROOM</span>
                    <span className="stat-value">{activeAuction ? bidderCount : "—"} <small>{activeAuction ? "bidders" : "bidders"}</small></span>
                  </div>
                  <div className="stat-divider" />
                  <div className="stat-block">
                    <span className="stat-label">TIME REMAINING</span>
                    <span className={`stat-value timer-value ${activeAuction && timeLeft <= 30 ? "timer-urgent" : ""}`}>
                      {activeAuction ? formatTime(timeLeft) : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </article>

            <aside className="action-card">
              <div className="action-card-top">
                <div className="action-icon"><LockMark /></div>
                <span className="private-tag"><span /> ENCRYPTED</span>
              </div>

              {!account ? (
                <div className="action-content">
                  <p className="action-kicker">YOUR MOVE</p>
                  <h3>Enter the<br />sealed room.</h3>
                  <p className="action-description">
                    Connect your wallet to see the live auction and place a bid only you can read.
                  </p>
                  <button
                    className="primary-button"
                    onClick={() => void runAction(connect)}
                    disabled={busy}
                    type="button"
                  >
                    {busy ? "Connecting…" : "Connect wallet"}
                    <span aria-hidden="true">↗</span>
                  </button>
                  <p className="fine-print">No account? No sign-up. Just your wallet.</p>
                </div>
              ) : isSepolia === false ? (
                <div className="action-content">
                  <p className="action-kicker">NETWORK REQUIRED</p>
                  <h3>Switch to<br />Sepolia.</h3>
                  <p className="action-description">ShadowBid is running on the Sepolia testnet. Change networks in your wallet, then you can play.</p>
                </div>
              ) : activeAuction ? (
                <div className="action-content">
                  <p className="action-kicker">MAKE YOUR PLAY</p>
                  <h3>Your number.<br />Your secret.</h3>
                  {timeLeft > 0 ? (
                    <>
                      <label className="input-label" htmlFor="bid-amount">YOUR SEALED BID <span>USD · WHOLE DOLLARS</span></label>
                      <div className="bid-input-wrap">
                        <span className="currency-sign">$</span>
                        <input
                          id="bid-amount"
                          type="number"
                          min="0"
                          step="1"
                          placeholder="0.00"
                          value={bidAmount}
                          onChange={(event) => setBidAmount(event.target.value)}
                          disabled={busy}
                        />
                        <span className="input-lock"><LockMark small /></span>
                      </div>
                      <p className="input-note">Encrypted before submission. Never shown to other bidders.</p>
                      <button
                        className="primary-button"
                        onClick={() => void runAction(placeBid)}
                        disabled={busy || !isSepolia}
                        type="button"
                      >
                        {busy ? "Working…" : "Place sealed bid"}
                        {!busy && <span aria-hidden="true">↗</span>}
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="action-description">Bidding time is up. Close the round to announce its onchain winner.</p>
                      <button
                        className="primary-button"
                        onClick={() => void runAction(endAuction)}
                        disabled={busy || !isSepolia}
                        type="button"
                      >
                        {busy ? "Closing room…" : "End auction & announce winner"}
                        {!busy && <span aria-hidden="true">↗</span>}
                      </button>
                    </>
                  )}
                  <button
                    className="text-button"
                    onClick={() => void runAction(revealMyBid)}
                    disabled={busy}
                    type="button"
                  >
                    Reveal my bid to me <span aria-hidden="true">→</span>
                  </button>
                  {myBid && <p className="revealed-bid">Your decrypted bid <strong>${myBid}</strong></p>}
                </div>
              ) : canCreateAuction ? (
                <div className="action-content">
                  <p className="action-kicker">{ended ? "START THE NEXT ROUND" : "HOST A ROUND"}</p>
                  <h3>{ended ? "Open a new room." : "Bring a lot<br />to the light."}</h3>
                  <p className="action-description">Name an item to auction. The item is public; every player&apos;s bid stays private.</p>
                  <label className="input-label" htmlFor="lot-name">LOT NAME</label>
                  <input
                    id="lot-name"
                    className="text-input"
                    type="text"
                    maxLength={80}
                    placeholder="e.g. First edition, rare find…"
                    value={itemNameInput}
                    onChange={(event) => setItemNameInput(event.target.value)}
                    disabled={busy}
                  />
                  <label className="upload-button" htmlFor="lot-image">
                    <span aria-hidden="true">＋</span>
                    {imagePreview ? "Change lot artwork" : "Add lot artwork"}
                    <span className="upload-optional">OPTIONAL</span>
                  </label>
                  <input id="lot-image" className="visually-hidden" type="file" accept="image/*" onChange={handleImageUpload} />
                  <button
                    className="primary-button"
                    onClick={() => void runAction(startAuction)}
                    disabled={busy || !isSepolia}
                    type="button"
                  >
                    {busy ? "Opening room…" : "Open the auction"}
                    {!busy && <span aria-hidden="true">↗</span>}
                  </button>
                  <p className="fine-print">Artwork is a local preview; the contract stores the lot name.</p>
                </div>
              ) : (
                <div className="action-content">
                  <p className="action-kicker">AUCTION CLOSED</p>
                  <h3>The room<br />has spoken.</h3>
                  <p className="action-description">The sealed round is complete. The onchain winner is announced below.</p>
                </div>
              )}
              {status && <p className="status-message" role="status" aria-live="polite">{status}</p>}
            </aside>
          </div>
        </section>

        {ended && winner && winner.toLowerCase() !== zeroAddress && (
          <section className="winner-banner" aria-live="polite">
            <span className="winner-star">✦</span>
            <div>
              <p className="eyebrow">THE ROUND IS COMPLETE</p>
              <h2>One winner. No leaks.</h2>
              <p>Winning wallet <a href={`https://sepolia.etherscan.io/address/${winner}`} target="_blank" rel="noreferrer">{winner.slice(0, 8)}…{winner.slice(-6)} <span aria-hidden="true">↗</span></a></p>
            </div>
          </section>
        )}

        <section className="how-section" aria-labelledby="how-heading">
          <div className="how-heading">
            <p className="eyebrow">A BETTER KIND OF ONCHAIN GAME</p>
            <h2 id="how-heading">The secret is the point.</h2>
            <p>Transparent blockchains made auctions easy to watch—and easy to game. FHE changes what players can safely do.</p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <span className="step-number">01</span>
              <div className="step-icon"><span>◈</span></div>
              <h3>Choose your number</h3>
              <p>Set your bid without seeing anyone else&apos;s. No public prices to chase or manipulate.</p>
            </article>
            <article className="step-card">
              <span className="step-number">02</span>
              <div className="step-icon"><LockMark small /></div>
              <h3>Seal it with FHE</h3>
              <p>Your amount is encrypted before submission using Zama&apos;s FHE tooling. The chain carries ciphertext, not your bid.</p>
            </article>
            <article className="step-card">
              <span className="step-number">03</span>
              <div className="step-icon"><span>✧</span></div>
              <h3>Let the round resolve</h3>
              <p>When the auction ends, the contract announces the winning wallet—without exposing every player&apos;s private number.</p>
            </article>
          </div>
          <p className="transparency-note">
            <LockMark small />
            <span><strong>Privacy has limits.</strong> Wallet addresses, transactions, lot names, and bidder count are public on Sepolia. Only the bid amount is designed to stay encrypted.</span>
          </p>
        </section>

        <footer className="footer">
          <a className="brand footer-brand" href="#" aria-label="ShadowBid home">
            <span className="brand-symbol"><LockMark small /></span>
            <span>shadow<span>bid</span></span>
          </a>
          <span>Confidential gaming, built on Zama FHE.</span>
          <a className="contract-link" href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`} target="_blank" rel="noreferrer">
            CONTRACT <span>{CONTRACT_ADDRESS.slice(0, 6)}…{CONTRACT_ADDRESS.slice(-4)}</span> ↗
          </a>
        </footer>
      </div>
    </main>
  );
}
