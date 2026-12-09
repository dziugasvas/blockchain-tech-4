require("@nomicfoundation/hardhat-toolbox");
const { vars } = require("hardhat/config");

const networks = {};
if (vars.has("SEPOLIA_PRIVATE_KEY")) {
  networks.sepolia = {
    url: vars.get("SEPOLIA_RPC_URL", "https://ethereum-sepolia-rpc.publicnode.com"),
    accounts: [vars.get("SEPOLIA_PRIVATE_KEY")],
  };
}

module.exports = {
  solidity: "0.8.28",
  networks,
};
