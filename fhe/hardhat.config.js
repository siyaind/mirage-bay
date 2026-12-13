require("@nomicfoundation/hardhat-ethers")
require("@fhevm/hardhat-plugin")
const { subtask } = require("hardhat/config")
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require("hardhat/builtin-tasks/task-names")

subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async ({solcVersion}, hre, runSuper) => {
  if (solcVersion !== "0.8.28") return runSuper()
  return {
    compilerPath: require.resolve("solc/soljson.js"),
    isSolcJs: true,
    version: solcVersion,
    longVersion: require("solc").version()
  }
})

module.exports = {
  networks:{hardhat:{accounts:{count:34}}},
  solidity: {
    version:"0.8.28",
    settings: { evmVersion:"cancun", optimizer:{enabled:true, runs:200} }
  },
  mocha: { timeout: 120000 }
}
