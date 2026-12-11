import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";

describe("ShadowBid", function () {
  let contract: any;
  let contractAddress: string;
  let deployer: any;
  let alice: any;
  let bob: any;

  beforeEach(async function () {
    if (!fhevm.isMock) {
      this.skip();
    }

    [deployer, alice, bob] = await ethers.getSigners();

    const factory = await ethers.getContractFactory("ShadowBid");
    contract = await factory.deploy();
    await contract.waitForDeployment();
    contractAddress = await contract.getAddress();
  });

  async function encryptScore(signer: any, clearScore: number) {
    return fhevm
      .createEncryptedInput(contractAddress, signer.address)
      .add64(clearScore)
      .encrypt();
  }

  it("accepts an encrypted score and lets its owner decrypt it", async function () {
    await contract.connect(deployer).startAuction("Demo round");

    const encrypted = await encryptScore(alice, 73);
    await (
      await contract
        .connect(alice)
        .placeBid(encrypted.handles[0], encrypted.inputProof)
    ).wait();

    expect(await contract.getBidderCount()).to.equal(1);

    const personalHandle = await contract.connect(alice).getMyBid();
    const decryptedScore = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      personalHandle,
      contractAddress,
      alice,
    );

    expect(decryptedScore).to.equal(73);
  });

  it("does not allow a participant to submit a second score in the same round", async function () {
    await contract.startAuction("One submission only");

    const first = await encryptScore(alice, 10);
    await (
      await contract
        .connect(alice)
        .placeBid(first.handles[0], first.inputProof)
    ).wait();

    const second = await encryptScore(alice, 20);
    await expect(
      contract
        .connect(alice)
        .placeBid(second.handles[0], second.inputProof),
    ).to.be.revertedWith("Already placed a bid");
  });

  it("rejects scores after the round timer expires", async function () {
    await contract.startAuction("Timed round");
    await time.increase(121);

    const encrypted = await encryptScore(bob, 15);
    await expect(
      contract
        .connect(bob)
        .placeBid(encrypted.handles[0], encrypted.inputProof),
    ).to.be.revertedWith("Bidding has ended");
  });

  it("can close an empty round and start another round", async function () {
    await contract.startAuction("Empty round");
    await time.increase(121);
    await (await contract.endAuction()).wait();

    expect(await contract.ended()).to.equal(true);
    expect(await contract.winnerFinalized()).to.equal(true);

    await (await contract.startAuction("Second round")).wait();
    expect(await contract.currentAuctionId()).to.equal(2n);
    expect(await contract.itemName()).to.equal("Second round");
    expect(await contract.getBidderCount()).to.equal(0);
  });

  it("does not end a round before the timer expires", async function () {
    await contract.startAuction("Still open");
    await expect(contract.endAuction()).to.be.revertedWith(
      "Bidding is still open",
    );
  });
});
