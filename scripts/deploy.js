const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

async function main() {
  const [seller, buyer, courier, arbiter] = await ethers.getSigners();
  const price = ethers.parseEther("1");

  const Shop = await ethers.getContractFactory("Shop");
  const shop = await Shop.deploy("Telefonas", price, arbiter.address);
  await shop.waitForDeployment();

  const address = await shop.getAddress();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  console.log("Shop idiegta:", address);
  console.log("Tinklas:", hre.network.name, "chainId:", chainId);
  console.log("Preke: Telefonas, kaina:", ethers.formatEther(price), "ETH");
  console.log("Pardavejas (#0):", seller.address);
  console.log("Pirkejas   (#1):", buyer.address);
  console.log("Kurjeris   (#2):", courier.address);
  console.log("Arbitras   (#3):", arbiter.address);

  const artifact = await hre.artifacts.readArtifact("Shop");
  const outDir = path.join(__dirname, "..", "frontend");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "contract.json"),
    JSON.stringify({ address, chainId, abi: artifact.abi }, null, 2)
  );
  console.log("Adresas ir ABI irasyti i frontend/contract.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});