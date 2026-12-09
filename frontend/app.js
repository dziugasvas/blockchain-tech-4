const STATES = ["Listed", "Paid", "Shipped", "Delivered", "Completed", "Cancelled", "Disputed", "Refunded"];
const STATE_LT = ["Paskelbta", "Apmokėta", "Išsiųsta", "Pristatyta", "Užbaigta", "Atšaukta", "Ginčas", "Grąžinta pirkėjui"];
const CHAINS = {
  31337: {
    chainId: "0x7a69",
    chainName: "Hardhat Local",
    rpcUrls: ["http://127.0.0.1:8545"],
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  },
  11155111: {
    chainId: "0xaa36a7",
    chainName: "Sepolia",
    rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
    nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
  },
};

let info, provider, account, contract;
const $ = (id) => document.getElementById(id);

function short(addr) {
  if (!addr || addr === ethers.ZeroAddress) return "–";
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}

function same(a, b) {
  return a && b && a.toLowerCase() === b.toLowerCase();
}

function setStatus(type, text) {
  const el = $("status");
  el.className = "status " + type;
  el.textContent = text;
}

function errorMessage(e) {
  if (e.code === "ACTION_REJECTED" || e.code === 4001 || e?.info?.error?.code === 4001) {
    return "Transakcija atmesta MetaMask lange.";
  }
  if (e.reason) return "Sutartis atmetė: " + e.reason;
  const text = JSON.stringify(e) + " " + (e.message || "");
  const m = text.match(/reverted with reason string '([^']+)'/) || text.match(/execution reverted: ([^"\\]+)/);
  if (m) return "Sutartis atmetė: " + m[1];
  if (text.includes("insufficient funds")) return "Nepakanka ETH paskyroje.";
  if (text.includes("nonce")) return "Nonce klaida: MetaMask'e išvalykite paskyros istoriją (Settings → Developer tools → Delete activity and nonce data).";
  return e.shortMessage || e.message || "Nežinoma klaida";
}

async function loadContractInfo() {
  try {
    const res = await fetch("contract.json", { cache: "no-store" });
    info = await res.json();
  } catch {
    setStatus("error", "Nerastas contract.json – pirmiausia paleiskite deploy skriptą.");
  }
}

async function connect() {
  if (!window.ethereum) {
    setStatus("error", "MetaMask nerastas. Įdiekite MetaMask plėtinį naršyklėje.");
    return;
  }
  try {
    await window.ethereum.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
    await setup();
  } catch (e) {
    setStatus("error", errorMessage(e));
  }
}

async function setup() {
  provider = new ethers.BrowserProvider(window.ethereum);
  const accounts = await provider.send("eth_accounts", []);
  if (accounts.length === 0) {
    account = null;
    $("account").textContent = "Paskyra: neprisijungta";
    $("role").textContent = "";
    return;
  }
  account = ethers.getAddress(accounts[0]);
  $("account").textContent = "Paskyra: " + short(account);
  $("connectBtn").textContent = "Keisti paskyras";

  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);
  $("network").textContent = "Tinklas: chainId " + chainId;

  if (!info || chainId !== info.chainId) {
    const expected = CHAINS[info?.chainId] || CHAINS[31337];
    $("expectedNetwork").textContent = expected.chainName + " (chainId " + Number(expected.chainId) + ")";
    $("networkWarning").classList.remove("hidden");
    contract = null;
    return;
  }
  $("networkWarning").classList.add("hidden");

  if ((await provider.getCode(info.address)) === "0x") {
    setStatus("error", "Šiame tinkle sutarties nėra – ar paleidote deploy skriptą po tinklo paleidimo?");
    contract = null;
    return;
  }

  const signer = await provider.getSigner();
  contract = new ethers.Contract(info.address, info.abi, signer);
  await refresh();
}

async function switchNetwork() {
  const chain = CHAINS[info?.chainId] || CHAINS[31337];
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chain.chainId }] });
  } catch (e) {
    if (e.code === 4902) {
      await window.ethereum.request({ method: "wallet_addEthereumChain", params: [chain] });
    } else {
      setStatus("error", errorMessage(e));
    }
  }
}

async function refresh() {
  if (!contract) return;
  const [itemName, price, state, seller, buyer, courier, pending, balance, deliveredAt, period, block, arbiter] = await Promise.all([
    contract.itemName(),
    contract.price(),
    contract.state(),
    contract.seller(),
    contract.buyer(),
    contract.courier(),
    contract.pendingWithdrawals(account),
    provider.getBalance(info.address),
    contract.deliveredAt(),
    contract.CONFIRM_PERIOD(),
    provider.getBlock("latest"),
    contract.arbiter(),
  ]);
  const s = Number(state);
  const deadline = Number(deliveredAt + period);
  const timeoutPassed = s === 3 && block.timestamp >= deadline;

  $("itemName").textContent = itemName;
  $("price").textContent = ethers.formatEther(price) + " ETH";
  $("balance").textContent = ethers.formatEther(balance) + " ETH";
  $("state").textContent = STATES[s] + " (" + STATE_LT[s] + ")";
  $("state").className = "badge " + STATES[s];
  document.querySelectorAll("#steps li").forEach((li) => {
    const i = Number(li.dataset.state);
    const shown = s === 6 ? 3 : s;
    li.className = s === 5 || s === 7 ? "" : i < shown ? "done" : i === shown ? "current" : "";
  });

  for (const [id, addr] of [["seller", seller], ["buyer", buyer], ["courier", courier], ["arbiter", arbiter]]) {
    $(id).innerHTML = (addr === ethers.ZeroAddress ? "–" : addr) + (same(addr, account) ? ' <span class="you">(jūs)</span>' : "");
  }
  $("pending").textContent = ethers.formatEther(pending) + " ETH";

  const roles = [];
  if (same(account, seller)) roles.push(["Pardavėjas", "seller"]);
  if (same(account, buyer)) roles.push(["Pirkėjas", "buyer"]);
  if (same(account, courier)) roles.push(["Kurjeris", "courier"]);
  if (same(account, arbiter)) roles.push(["Arbitras", "arbiter"]);
  const role = roles[0] || ["Be rolės", "none"];
  $("role").textContent = role[0];
  $("role").className = "chip " + role[1];

  const allowed = {
    buy: s === 0 && !same(account, seller) && !same(account, arbiter),
    confirmOrder: s === 1 && same(account, seller),
    cancel: s === 1 && same(account, buyer),
    markDelivered: s === 2 && same(account, courier),
    confirmReceived: s === 3 && same(account, buyer),
    completeAfterTimeout: timeoutPassed && same(account, seller),
    openDispute: s === 3 && !timeoutPassed && same(account, buyer),
    resolveDispute: s === 6 && same(account, arbiter),
    withdraw: pending > 0n,
  };
  document.querySelectorAll(".action").forEach((el) => {
    const ok = allowed[el.dataset.action];
    el.classList.toggle("allowed", ok);
    el.querySelector(".hint").textContent = ok ? "✓ galima dabar" : "dabar neleidžiama šiai paskyrai";
  });

  if (s === 3 && !timeoutPassed) {
    const until = new Date(deadline * 1000).toLocaleString("lt-LT");
    document.querySelector('[data-action="completeAfterTimeout"] .hint').textContent =
      "pirkėjo terminas baigsis " + until;
  }

  await loadEvents();
}

async function loadEvents() {
  const logs = await contract.queryFilter("*", info.deployBlock || 0);
  const list = $("events");
  if (logs.length === 0) {
    list.innerHTML = '<li class="muted">Įvykių dar nėra</li>';
    return;
  }
  list.innerHTML = "";
  for (const log of logs.reverse()) {
    if (!log.fragment) continue;
    const args = log.fragment.inputs.map((inp, i) => {
      const v = log.args[i];
      return inp.type === "address" ? short(v) : ethers.formatEther(v) + " ETH";
    });
    const li = document.createElement("li");
    const text = `#${log.blockNumber} ${log.fragment.name}(${args.join(", ")})`;
    if (info.chainId === 11155111) {
      const a = document.createElement("a");
      a.href = "https://sepolia.etherscan.io/tx/" + log.transactionHash;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = text;
      li.appendChild(a);
    } else {
      li.textContent = text;
    }
    list.appendChild(li);
  }
}

async function send(label, action) {
  if (!contract) {
    setStatus("error", "Pirmiausia prisijunkite su MetaMask tinkamame tinkle.");
    return;
  }
  const buttons = document.querySelectorAll(".action button");
  buttons.forEach((b) => (b.disabled = true));
  try {
    setStatus("pending", label + ": patvirtinkite transakciją MetaMask lange…");
    const tx = await action();
    setStatus("pending", label + ": išsiųsta (" + short(tx.hash) + "), laukiama bloko…");
    const receipt = await tx.wait();
    setStatus("success", label + ": įvykdyta, blokas #" + receipt.blockNumber + ".");
  } catch (e) {
    setStatus("error", label + " nepavyko. " + errorMessage(e));
  } finally {
    buttons.forEach((b) => (b.disabled = false));
    await refresh();
  }
}

$("connectBtn").onclick = connect;
$("switchBtn").onclick = switchNetwork;
$("buyBtn").onclick = async () => {
  const price = await contract?.price();
  send("Pirkimas", () => contract.buy({ value: price }));
};
$("confirmBtn").onclick = () => {
  const courier = $("courierInput").value.trim();
  if (!ethers.isAddress(courier)) {
    setStatus("error", "Neteisingas kurjerio adresas: turi būti 0x ir 40 hex simbolių.");
    return;
  }
  send("Užsakymo patvirtinimas", () => contract.confirmOrder(courier));
};
$("cancelBtn").onclick = () => send("Atšaukimas", () => contract.cancel());
$("deliverBtn").onclick = () => send("Pristatymas", () => contract.markDelivered());
$("receivedBtn").onclick = () => send("Gavimo patvirtinimas", () => contract.confirmReceived());
$("timeoutBtn").onclick = () => send("Užbaigimas po termino", () => contract.completeAfterTimeout());
$("disputeBtn").onclick = () => send("Ginčo atidarymas", () => contract.openDispute());
$("refundBtn").onclick = () => send("Ginčo sprendimas (pirkėjui)", () => contract.resolveDispute(true));
$("payBtn").onclick = () => send("Ginčo sprendimas (pardavėjui)", () => contract.resolveDispute(false));
$("withdrawBtn").onclick = () => send("Lėšų atsiėmimas", () => contract.withdraw());

if (window.ethereum) {
  window.ethereum.on("accountsChanged", () => setup());
  window.ethereum.on("chainChanged", () => window.location.reload());
}

(async () => {
  await loadContractInfo();
  if (window.ethereum) await setup();
  setInterval(refresh, 4000);
})();