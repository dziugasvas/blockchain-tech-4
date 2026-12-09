const { ethers } = require("hardhat");

async function main() {
  const [seller, buyer, courier, arbiter] = await ethers.getSigners();
  const PRICE = ethers.parseEther("1");
  const Shop = await ethers.getContractFactory("Shop");
  const shop = await Shop.connect(seller).deploy("Telefonas", PRICE, arbiter.address);
  await shop.waitForDeployment();
  const net = await ethers.provider.getNetwork();
  console.log(`Tinklas: chainId ${net.chainId}, sutartis ${await shop.getAddress()}\n`);

  const rows = [];
  async function run(label, txPromise) {
    const tx = await txPromise;
    const r = await tx.wait();
    const fee = r.gasUsed * r.gasPrice;
    rows.push({ label, gasUsed: r.gasUsed, price: r.gasPrice, fee, value: tx.value, hash: r.hash });
  }

  await run("buy()", shop.connect(buyer).buy({ value: PRICE }));
  await run("confirmOrder()", shop.connect(seller).confirmOrder(courier.address));
  await run("markDelivered()", shop.connect(courier).markDelivered());
  await run("confirmReceived()", shop.connect(buyer).confirmReceived());
  await run("withdraw()", shop.connect(seller).withdraw());

  console.log("Veiksmas            gasUsed   effectiveGasPrice (gwei)   mokestis (ETH)          pervesta (ETH)");
  for (const x of rows) {
    console.log(
      x.label.padEnd(18),
      String(x.gasUsed).padStart(8),
      ethers.formatUnits(x.price, "gwei").padStart(22),
      ethers.formatEther(x.fee).padStart(24),
      ethers.formatEther(x.value).padStart(16)
    );
  }

  const data = shop.interface.encodeFunctionData("state");
  const blockBefore = await ethers.provider.getBlockNumber();
  const balBefore = await ethers.provider.getBalance(buyer.address);
  const raw = await ethers.provider.call({ to: await shop.getAddress(), data, from: buyer.address });
  const est = await ethers.provider.estimateGas({ to: await shop.getAddress(), data, from: buyer.address });
  console.log(`\neth_call state() -> ${shop.interface.decodeFunctionResult("state", raw)[0]} (4 = Completed)`);
  console.log(`  apskaičiuotas gas (estimateGas): ${est}`);
  console.log(`  blokų skaičius prieš/po: ${blockBefore} / ${await ethers.provider.getBlockNumber()}`);
  console.log(`  pirkėjo balansas pasikeitė: ${(await ethers.provider.getBalance(buyer.address)) !== balBefore}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
