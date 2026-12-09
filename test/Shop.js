const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("Shop", function () {
  const PRICE = ethers.parseEther("1");

  async function deployFixture() {
    const [seller, buyer, courier, arbiter, stranger] = await ethers.getSigners();
    const Shop = await ethers.getContractFactory("Shop");
    const shop = await Shop.deploy("Telefonas", PRICE, arbiter.address);
    return { shop, seller, buyer, courier, arbiter, stranger };
  }

  async function paidFixture() {
    const f = await deployFixture();
    await f.shop.connect(f.buyer).buy({ value: PRICE });
    return f;
  }

  async function shippedFixture() {
    const f = await paidFixture();
    await f.shop.connect(f.seller).confirmOrder(f.courier.address);
    return f;
  }

  async function deliveredFixture() {
    const f = await shippedFixture();
    await f.shop.connect(f.courier).markDelivered();
    return f;
  }

  describe("Diegimas", function () {
    it("nustato pardaveja, preke, kaina ir busena Listed", async function () {
      const { shop, seller } = await loadFixture(deployFixture);
      expect(await shop.seller()).to.equal(seller.address);
      expect(await shop.itemName()).to.equal("Telefonas");
      expect(await shop.price()).to.equal(PRICE);
      expect(await shop.state()).to.equal(0);
    });

    it("neleidzia kainos 0", async function () {
      const Shop = await ethers.getContractFactory("Shop");
      await expect(Shop.deploy("Telefonas", 0, ethers.Wallet.createRandom().address)).to.be.revertedWith("Kaina turi buti didesne uz 0");
    });
  });

  describe("Sekminga eiga", function () {
    it("pereina visas busenas ir pardavejas atsiima pinigus", async function () {
      const { shop, seller, buyer, courier } = await loadFixture(deployFixture);

      await expect(shop.connect(buyer).buy({ value: PRICE }))
        .to.emit(shop, "Purchased").withArgs(buyer.address, PRICE);
      expect(await shop.state()).to.equal(1);

      await expect(shop.connect(seller).confirmOrder(courier.address))
        .to.emit(shop, "OrderConfirmed").withArgs(courier.address);
      expect(await shop.state()).to.equal(2);

      await expect(shop.connect(courier).markDelivered())
        .to.emit(shop, "Delivered").withArgs(courier.address);
      expect(await shop.state()).to.equal(3);

      await expect(shop.connect(buyer).confirmReceived())
        .to.emit(shop, "Completed").withArgs(buyer.address, PRICE);
      expect(await shop.state()).to.equal(4);
      expect(await shop.pendingWithdrawals(seller.address)).to.equal(PRICE);

      await expect(shop.connect(seller).withdraw())
        .to.changeEtherBalances([seller, shop], [PRICE, -PRICE]);
      expect(await shop.pendingWithdrawals(seller.address)).to.equal(0);
    });

    it("pirkimo metu pinigai lieka sutartyje", async function () {
      const { shop, buyer } = await loadFixture(deployFixture);
      await expect(shop.connect(buyer).buy({ value: PRICE }))
        .to.changeEtherBalances([buyer, shop], [-PRICE, PRICE]);
    });
  });

  describe("Dalyviu teises", function () {
    it("pardavejas negali pirkti savo prekes", async function () {
      const { shop, seller } = await loadFixture(deployFixture);
      await expect(shop.connect(seller).buy({ value: PRICE }))
        .to.be.revertedWith("Pardavejas negali pirkti savo prekes");
    });

    it("tik pardavejas gali patvirtinti uzsakyma", async function () {
      const { shop, buyer, courier, stranger } = await loadFixture(paidFixture);
      await expect(shop.connect(stranger).confirmOrder(courier.address))
        .to.be.revertedWith("Tik pardavejas gali patvirtinti");
      await expect(shop.connect(buyer).confirmOrder(courier.address))
        .to.be.revertedWith("Tik pardavejas gali patvirtinti");
    });

    it("svetimas adresas negali pazymeti pristatymo", async function () {
      const { shop, buyer, stranger } = await loadFixture(shippedFixture);
      await expect(shop.connect(stranger).markDelivered())
        .to.be.revertedWith("Tik kurjeris gali pazymeti pristatyma");
      await expect(shop.connect(buyer).markDelivered())
        .to.be.revertedWith("Tik kurjeris gali pazymeti pristatyma");
    });

    it("tik pirkejas gali patvirtinti gavima", async function () {
      const { shop, courier, seller } = await loadFixture(deliveredFixture);
      await expect(shop.connect(courier).confirmReceived())
        .to.be.revertedWith("Tik pirkejas gali patvirtinti gavima");
      await expect(shop.connect(seller).confirmReceived())
        .to.be.revertedWith("Tik pirkejas gali patvirtinti gavima");
    });

    it("tik pirkejas gali atsaukti", async function () {
      const { shop, seller, stranger } = await loadFixture(paidFixture);
      await expect(shop.connect(stranger).cancel()).to.be.revertedWith("Tik pirkejas gali atsaukti");
      await expect(shop.connect(seller).cancel()).to.be.revertedWith("Tik pirkejas gali atsaukti");
    });
  });

  describe("Netinkami duomenys", function () {
    it("reikia sumoketi tiksliai kaina", async function () {
      const { shop, buyer } = await loadFixture(deployFixture);
      await expect(shop.connect(buyer).buy({ value: PRICE - 1n }))
        .to.be.revertedWith("Reikia sumoketi tiksliai kaina");
      await expect(shop.connect(buyer).buy({ value: PRICE + 1n }))
        .to.be.revertedWith("Reikia sumoketi tiksliai kaina");
      expect(await shop.state()).to.equal(0);
    });

    it("kurjeris negali buti tuscias adresas, pardavejas ar pirkejas", async function () {
      const { shop, seller, buyer } = await loadFixture(paidFixture);
      await expect(shop.connect(seller).confirmOrder(ethers.ZeroAddress))
        .to.be.revertedWith("Netinkamas kurjerio adresas");
      await expect(shop.connect(seller).confirmOrder(seller.address))
        .to.be.revertedWith("Kurjeris turi buti kitas asmuo");
      await expect(shop.connect(seller).confirmOrder(buyer.address))
        .to.be.revertedWith("Kurjeris turi buti kitas asmuo");
    });
  });

  describe("Veiksmu tvarka ir pakartojimai", function () {
    it("negalima nupirkti antra karta", async function () {
      const { shop, stranger } = await loadFixture(paidFixture);
      await expect(shop.connect(stranger).buy({ value: PRICE })).to.be.revertedWith("Preke jau nupirkta");
    });

    it("negalima patvirtinti uzsakymo pries pirkima", async function () {
      const { shop, seller, courier } = await loadFixture(deployFixture);
      await expect(shop.connect(seller).confirmOrder(courier.address))
        .to.be.revertedWith("Uzsakymas nelaukia patvirtinimo");
    });

    it("negalima patvirtinti gavimo pries pristatyma", async function () {
      const { shop, buyer } = await loadFixture(shippedFixture);
      await expect(shop.connect(buyer).confirmReceived()).to.be.revertedWith("Preke dar nepristatyta");
    });

    it("kurjeris negali pazymeti pristatymo du kartus", async function () {
      const { shop, courier } = await loadFixture(deliveredFixture);
      await expect(shop.connect(courier).markDelivered()).to.be.revertedWith("Uzsakymas dar neissiustas");
    });

    it("pardavejas negali atsiimti dar neuzbaigto uzsakymo pinigu", async function () {
      const { shop, seller } = await loadFixture(deliveredFixture);
      await expect(shop.connect(seller).withdraw()).to.be.revertedWith("Nera lesu atsiimti");
    });

    it("mokejimas neismokamas du kartus", async function () {
      const { shop, seller, buyer } = await loadFixture(deliveredFixture);
      await shop.connect(buyer).confirmReceived();
      await shop.connect(seller).withdraw();
      await expect(shop.connect(seller).withdraw()).to.be.revertedWith("Nera lesu atsiimti");
      await expect(shop.connect(buyer).confirmReceived()).to.be.revertedWith("Preke dar nepristatyta");
    });
  });

  describe("Atsaukimas", function () {
    it("pirkejas atsaukia ir atgauna pinigus", async function () {
      const { shop, buyer } = await loadFixture(paidFixture);
      await expect(shop.connect(buyer).cancel()).to.emit(shop, "Cancelled").withArgs(buyer.address, PRICE);
      expect(await shop.state()).to.equal(5);
      await expect(shop.connect(buyer).withdraw()).to.changeEtherBalances([buyer, shop], [PRICE, -PRICE]);
    });

    it("negalima atsaukti po pardavejo patvirtinimo", async function () {
      const { shop, buyer } = await loadFixture(shippedFixture);
      await expect(shop.connect(buyer).cancel())
        .to.be.revertedWith("Atsaukti galima tik pries pardavejo patvirtinima");
      expect(await shop.state()).to.equal(2);
    });

    it("atsauktas uzsakymas negali buti testiamas ir grazinamas tik karta", async function () {
      const { shop, seller, buyer, courier } = await loadFixture(paidFixture);
      await shop.connect(buyer).cancel();
      await expect(shop.connect(seller).confirmOrder(courier.address))
        .to.be.revertedWith("Uzsakymas nelaukia patvirtinimo");
      await expect(shop.connect(buyer).cancel())
        .to.be.revertedWith("Atsaukti galima tik pries pardavejo patvirtinima");
      await shop.connect(buyer).withdraw();
      await expect(shop.connect(buyer).withdraw()).to.be.revertedWith("Nera lesu atsiimti");
      expect(await shop.pendingWithdrawals(seller.address)).to.equal(0);
    });
  });

    describe("Pirkejo patvirtinimo terminas", function () {
    const PERIOD = 3 * 24 * 60 * 60;

    it("pristatymo metu isimenamas laikas", async function () {
      const { shop } = await loadFixture(deliveredFixture);
      expect(await shop.deliveredAt()).to.equal(await time.latest());
    });

    it("po termino pardavejas pats uzbaigia ir atsiima pinigus", async function () {
      const { shop, seller } = await loadFixture(deliveredFixture);
      await time.increase(PERIOD);
      await expect(shop.connect(seller).completeAfterTimeout())
        .to.emit(shop, "AutoCompleted").withArgs(seller.address, PRICE);
      expect(await shop.state()).to.equal(4);
      await expect(shop.connect(seller).withdraw())
        .to.changeEtherBalances([seller, shop], [PRICE, -PRICE]);
    });

    it("pries termina uzbaigti negalima", async function () {
      const { shop, seller } = await loadFixture(deliveredFixture);
      await time.increase(PERIOD - 10);
      await expect(shop.connect(seller).completeAfterTimeout())
        .to.be.revertedWith("Pirkejo patvirtinimo terminas dar nesibaige");
      expect(await shop.state()).to.equal(3);
    });

    it("tik pardavejas gali uzbaigti po termino", async function () {
      const { shop, buyer, courier, stranger } = await loadFixture(deliveredFixture);
      await time.increase(PERIOD);
      for (const who of [buyer, courier, stranger]) {
        await expect(shop.connect(who).completeAfterTimeout())
          .to.be.revertedWith("Tik pardavejas gali uzbaigti po termino");
      }
    });

    it("negalima uzbaigti, jei preke dar nepristatyta", async function () {
      const { shop, seller } = await loadFixture(shippedFixture);
      await time.increase(PERIOD);
      await expect(shop.connect(seller).completeAfterTimeout())
        .to.be.revertedWith("Uzsakymas nelaukia pirkejo patvirtinimo");
    });

    it("jei pirkejas jau patvirtino, pinigai nepriskiriami antra karta", async function () {
      const { shop, seller, buyer } = await loadFixture(deliveredFixture);
      await shop.connect(buyer).confirmReceived();
      await time.increase(PERIOD);
      await expect(shop.connect(seller).completeAfterTimeout())
        .to.be.revertedWith("Uzsakymas nelaukia pirkejo patvirtinimo");
      expect(await shop.pendingWithdrawals(seller.address)).to.equal(PRICE);
    });
  });

  describe("Gincas ir arbitras (ispletimas)", function () {
    const PERIOD = 3 * 24 * 60 * 60;

    async function disputedFixture() {
      const f = await deliveredFixture();
      await f.shop.connect(f.buyer).openDispute();
      return f;
    }

    it("arbitras nustatomas diegiant, netinkamas adresas atmetamas", async function () {
      const { shop, seller, arbiter } = await loadFixture(deployFixture);
      expect(await shop.arbiter()).to.equal(arbiter.address);
      const Shop = await ethers.getContractFactory("Shop");
      await expect(Shop.deploy("Telefonas", PRICE, ethers.ZeroAddress)).to.be.revertedWith("Netinkamas arbitro adresas");
      await expect(Shop.deploy("Telefonas", PRICE, seller.address)).to.be.revertedWith("Netinkamas arbitro adresas");
    });

    it("arbitras negali buti pirkejas ar kurjeris", async function () {
      const { shop, seller, buyer, arbiter } = await loadFixture(deployFixture);
      await expect(shop.connect(arbiter).buy({ value: PRICE })).to.be.revertedWith("Arbitras negali pirkti");
      await shop.connect(buyer).buy({ value: PRICE });
      await expect(shop.connect(seller).confirmOrder(arbiter.address)).to.be.revertedWith("Kurjeris turi buti kitas asmuo");
    });

    it("pirkejas atidaro ginca po pristatymo", async function () {
      const { shop, buyer } = await loadFixture(deliveredFixture);
      await expect(shop.connect(buyer).openDispute()).to.emit(shop, "DisputeOpened").withArgs(buyer.address);
      expect(await shop.state()).to.equal(6);
    });

    it("tik pirkejas ir tik pristatymo busenoje gali atidaryti ginca", async function () {
      const { shop, seller, courier, buyer } = await loadFixture(deliveredFixture);
      for (const who of [seller, courier]) {
        await expect(shop.connect(who).openDispute()).to.be.revertedWith("Tik pirkejas gali atidaryti ginca");
      }
      const f = await loadFixture(shippedFixture);
      await expect(f.shop.connect(f.buyer).openDispute()).to.be.revertedWith("Preke dar nepristatyta");
    });

    it("pasibaigus terminui gincas nebeatidaromas", async function () {
      const { shop, buyer } = await loadFixture(deliveredFixture);
      await time.increase(PERIOD);
      await expect(shop.connect(buyer).openDispute()).to.be.revertedWith("Ginco terminas pasibaige");
    });

    it("ginco metu pardavejas negali uzbaigti po termino", async function () {
      const { shop, seller } = await loadFixture(disputedFixture);
      await time.increase(PERIOD);
      await expect(shop.connect(seller).completeAfterTimeout()).to.be.revertedWith("Uzsakymas nelaukia pirkejo patvirtinimo");
    });

    it("arbitras grazina pinigus pirkejui", async function () {
      const { shop, buyer, seller, arbiter } = await loadFixture(disputedFixture);
      await expect(shop.connect(arbiter).resolveDispute(true))
        .to.emit(shop, "DisputeResolved").withArgs(buyer.address, PRICE);
      expect(await shop.state()).to.equal(7);
      expect(await shop.pendingWithdrawals(seller.address)).to.equal(0);
      await expect(shop.connect(buyer).withdraw()).to.changeEtherBalances([buyer, shop], [PRICE, -PRICE]);
    });

    it("arbitras ismoka pardavejui", async function () {
      const { shop, seller, buyer, arbiter } = await loadFixture(disputedFixture);
      await expect(shop.connect(arbiter).resolveDispute(false))
        .to.emit(shop, "DisputeResolved").withArgs(seller.address, PRICE);
      expect(await shop.state()).to.equal(4);
      expect(await shop.pendingWithdrawals(buyer.address)).to.equal(0);
      await expect(shop.connect(seller).withdraw()).to.changeEtherBalances([seller, shop], [PRICE, -PRICE]);
    });

    it("tik arbitras sprendzia ir tik viena karta", async function () {
      const { shop, seller, buyer, arbiter } = await loadFixture(disputedFixture);
      for (const who of [seller, buyer]) {
        await expect(shop.connect(who).resolveDispute(true)).to.be.revertedWith("Tik arbitras gali spresti ginca");
      }
      await shop.connect(arbiter).resolveDispute(true);
      await expect(shop.connect(arbiter).resolveDispute(false)).to.be.revertedWith("Gincas neatidarytas");
    });
  });
});
