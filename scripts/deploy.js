const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

async function main() {
  const [seller, buyer, courier, localArbiter] = await ethers.getSigners();
  const arbiterAddress = process.env.ARBITER || localArbiter?.address;
  if (!arbiterAddress) throw new Error("Nurodykite arbitro adresa: ARBITER=0x... npx hardhat run ...");
  const price = ethers.parseEther(process.env.PRICE || "1");

  const Shop = await ethers.getContractFactory("Shop");
  const shop = await Shop.deploy("Telefonas", price, arbiterAddress);
  await shop.waitForDeployment();
  const deployBlock = (await shop.deploymentTransaction().wait()).blockNumber;

  const address = await shop.getAddress();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  console.log("Shop idiegta:", address);
  console.log("Tinklas:", hre.network.name, "chainId:", chainId);
  console.log("Preke: Telefonas, kaina:", ethers.formatEther(price), "ETH");
  console.log("Pardavejas:", seller.address);
  if (buyer) console.log("Pirkejas   (#1):", buyer.address);
  if (courier) console.log("Kurjeris   (#2):", courier.address);
  console.log("Arbitras:", arbiterAddress);

  const artifact = await hre.artifacts.readArtifact("Shop");
  const outDir = path.join(__dirname, "..", "frontend");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "contract.json"),
    JSON.stringify({ address, chainId, deployBlock, abi: artifact.abi }, null, 2)
  );
  console.log("Adresas ir ABI irasyti i frontend/contract.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});