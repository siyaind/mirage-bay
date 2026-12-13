# MirageCup · confidential games on Ethereum Sepolia

[MirageCup.sol](contracts/MirageCup.sol) holds one encrypted chip balance per wallet across Midnight Derby, slots, two-player poker and four quick games. Each wallet starts with **10,000 test chips** per contract. These chips have no cash value. The contract has no owner, withdrawal, purchase, redemption or transfer function. The multiplayer resort server maintains a separate balance and runs its own games.

## Sepolia playtest on 13 December 2026

All seven Zama Lounge games used the [same deployed contract](https://sepolia.etherscan.io/address/0xB91d89DCd9f70357F9F297e6584251E098627750) on chain 11155111. Dedicated test wallets signed the plays and viewing permits. This test did not exercise hosted Privy sign-in or sponsored gas.

| Game | Confirmed transactions | Check performed |
| --- | --- | --- |
| Midnight Derby | [Entry](https://sepolia.etherscan.io/tx/0x2b6febb7c350c6c5100d3d077159981b8b80b9f1efeca0d2810c852981ce0f96) · [Settlement](https://sepolia.etherscan.io/tx/0x326b0d753b971135de59e4701ee33463fcfc3c71e9ecfb18d1ae867e753ec62f) | The winner stayed sealed until settlement. Ruby Rush passed the signature check for round 9984228. The three other horses failed. |
| Slots | [Spin](https://sepolia.etherscan.io/tx/0x720c7ada6691080301f0eeec405c3faf47020b5a8fd48215c558d0c23ad2590e) | The private reels, payout and resulting balance agreed. |
| Roulette | [Half wheel](https://sepolia.etherscan.io/tx/0xfe418536fa0a858bfaa9030d74a68de0d69cc1fa8b791f53739ae68375d5b4ff) | The private pocket and side gave the expected return. |
| Blackjack | [Dealer on 16](https://sepolia.etherscan.io/tx/0xff98681e89c3ba0b1b2a5bf6c06f93d2e2c1ba1d44b483f478cfbd803b19b807) | The decrypted dealer draw and payout agreed. |
| Craps | [Lucky seven](https://sepolia.etherscan.io/tx/0xef0614a92419d7e18d4b6c3cc69930f356811702b0e451d9ec96498268dce04f) | Both dice and the resulting balance agreed with the payout rules. |
| Baccarat | [Point duel](https://sepolia.etherscan.io/tx/0x9549f08d9274cb05b153d3d21d01ee849ca2d9710dcbd10467ad65a3202763bb) | Both point draws and the payout agreed. |
| Cipher Poker | [Seat A](https://sepolia.etherscan.io/tx/0x96c3f870e40c9e0ef6d1c79a2a64bac26742c72c4cdb6cce0c24583da655cf9f) · [Seat B](https://sepolia.etherscan.io/tx/0xf063b92cd14b86b36bf1a6a2f64b391c168a7e03a4318070e535516c4fc6c27d) · [Bet](https://sepolia.etherscan.io/tx/0x3cf28e182e4636660e000452c3d6b9f93cd48c88efe8d292b2c70eb0d741a5fe) · [Call](https://sepolia.etherscan.io/tx/0x0bcfbfc99d867b257d383d06304f4f74c0da8c2e953ff74f2fe039591802f33f) | Each wallet could reveal its own card. The opposing wallet lacked access. Payouts conserved the combined chip balance at showdown. |

The transaction links demonstrate execution. Checks of private amounts were performed using the test wallets' viewing permits. The [public receipt](../src/sepolia-race.json) lets anyone verify the Derby winner. It excludes all private chip values and ticket details.

From the repository root, run `node test/relay/check-sepolia.mjs` for read-only checks of the example, onchain bytecode and permissions. With the game running locally and Playwright installed, `python test/relay/receipt.py` also verifies the winner in two browser sizes and tests an incorrect claim.

## Reproduce the local tests

Use Node 22 or 24. In this directory, run `npm ci`, then `npm test`. Hardhat uses the pinned local solc compiler with Cancun bytecode. The build artifact is `artifacts/contracts/MirageCup.sol/MirageCup.json` and the constructor takes no arguments. No wallet secret is needed for these tests.

The Zama Hardhat plugin exercises the Solidity code, input proof verification and access control using a local mock coprocessor. The mock can inspect plaintext for testing. These results alone do not establish that a Sepolia relayer submitted or decrypted anything.

## Local browser playground

Run `npm run local` from the game root for the first install and `npm run practice` on later visits. The game creates a random proxy key in memory, starts a private Hardhat process, and serves the browser on the loopback interface by default. Wait for “Mirage Cup playground ready” before choosing the local simulation.

The default configuration supports up to 32 local guest accounts. Use separate browser profiles for two distinct guests. Profiles sharing browser storage may act as the same guest. Have each guest enter the same Derby round, then reveal each ticket privately. Advance the local clock, settle both and compare their shared winner. A separate test is to join a poker hand together and reveal each player's own rank.

**Advancing time is a local practice feature only.** It affects all guests on the same mock network, including poker deadlines. Restarting the server clears the mock contract and test balances.

The underlying `npm run playground` command requires `MIRAGE_LOCAL_KEY` from the local server. It accepts only authenticated JSON posts to `127.0.0.1:8547/practice` and exposes no JSON-RPC service. Keep both the playground and its proxy private. The local process sees plaintext inputs and returns test decryptions. It uses no live wallet, Sepolia funds or live cryptographic relayer.

## How the encrypted balance works

On Sepolia, build each encrypted input in the browser for the contract address and sending wallet. A Derby ticket or quick game uses an 8-bit pick followed by a 16-bit stake. A spin uses just a 16-bit stake. Send their ciphertext handles and matching input proof. Poker deals directly on the contract. `balanceOf(player)` returns a 64-bit encrypted value's handle. A zero handle means no ciphertext is present. Use the wallet's signed viewing permit to decrypt authorized values.

Stakes outside **10–500 chips**, insufficient funds and out-of-range private picks produce an encrypted accepted stake of zero. This avoids exposing acceptance through a public branch. A submitted zero-stake Derby ticket still takes a seat. Public rule violations such as a closed round, an invalid game ID or an invalid proof revert. `topUp()` privately resets available balances below 10 to 10,000. Poker uses its own fixed reserve.

### Midnight Derby

- `currentRound()` is the block timestamp divided by 180, rounded down. Each round accepts up to **20 tickets** through `enter(round, horse, stake, proof)`. One address gets one ticket and must settle any previous ticket first. `entrants(round)` is public.
- The first ticket triggers one bounded encrypted random draw from 0 through 15. `weather(round)` cycles through Sun, Rain, Wind and Mist. The favored horse is `round % 4`. Starting there and wrapping around horse indices 0–3, `weight(round, horse)` assigns 6, 5, 3 and 2 chances out of 16. Popularity affects payout, never the draw.
- Every entry updates all four `pools(round, horse)` handles. Only the contract has permission to compute with these encrypted sums. `latestRound(player)` and `ticket(round, player)` identify the player's pick, accepted stake, payout handles and public settlement flag.
- After the round closes, anyone can call `settle(round, player)` once for that ticket. The first settlement makes the winner publicly decryptable and fixes one encrypted multiplier. The contract computes each payout on ciphertext and credits the ticket holder. Settlement needs no plaintext result from the client.

| Winning horse's share of all accepted chips | Gross return on a winning ticket |
| --- | --- |
| Up to 1/8 | 8× |
| Above 1/8 through 1/6 | 6× |
| Above 1/6 through 1/4 | 4× |
| Above 1/4, including a solo ticket | 2× |

Gross returns include the stake. Losing tickets pay zero. This tiered system can distribute more or fewer test chips than the pool contains. Winning players can infer the tier from their payout, while the exact pools remain encrypted.

### Verify a Derby winner

Use the expected chain and trusted contract address. Once the first ticket settles, read `result(round)` and request public decryption of **that handle alone**. The Zama relayer returns the clear winner and a proof signed by the key management service (KMS). Call the read-only `verifyWinner(round, horse, proof)` with the zero-based winner index and proof. It checks the threshold signatures over the stored handle and ABI-encoded winner. Accept only `true`. A mismatched, malformed or premature result can return `false` or revert.

The proof attests to the decryption of that round's stored result. It reveals no personal ticket and does not certify a replay animation, the player's payout, the underlying randomness or unrelated resort games. Practice proofs come from test signers and cannot establish a live Sepolia result.

### Blind Poker

[BlindPoker.sol](contracts/BlindPoker.sol) implements heads-up Kuhn poker. `pokerJoin()` claims a seat and reserves 100 chips when funded. The second wallet joins the waiting hand. Each player receives a distinct encrypted rank, with 0 for jack, 1 for queen and 2 for king. `pokerWaiting()`, `pokerLatest(player)` and `pokerHands(id)` expose the queue, latest hand ID and hand state.

Use `pokerMove(id, move)` with 0 check, 1 bet, 2 call or 3 fold. Seat A opens. If both check, the showdown risks 50 chips per seat. A called bet risks 100 each. A fold or turn timeout forfeits 50. Higher rank wins the showdown. A player waiting for a match may cancel with `pokerTimeout(id)`. Anyone can enforce an expired 180-second deadline. If either wallet lacks the full reserve, the contract voids the hand and refunds what it held.

Phases are 1 waiting, 2 A opens, 3 B after check, 4 B facing a bet, 5 A facing a bet, 6 showdown, 7 A folded, 8 B folded and 9 cancelled. Private outcome codes are 0 void, 1 loss and 2 win. Returns include unused reserves. Seat addresses, actions, folds and deadlines are public. A player can infer information from their own rank, the other player's actions and the outcome.

### Slots and quick games

`spin(stake, proof)` draws three independent encrypted symbols from 0 through 3. A triple pays 6×, exactly one pair returns 1× and three different symbols pay zero. `lastSpin(player)` holds the latest private receipt.

`quick(game, side, stake, proof)` runs the shorter variants in [AfterHours.sol](contracts/AfterHours.sol). The game ID is public. Side, draws, stake and payout are encrypted. Each win pays 2×, each push returns 1× and each loss pays zero. `lastQuick(player)` holds the most recent quick receipt across all four games.

| Game ID | Side 0 | Side 1 | Special outcome |
| --- | --- | --- | --- |
| 0 · Roulette | 1–18 | 19–36 | 0 loses on both sides |
| 1 · Blackjack | Dealer on 16 draws 1–5 | Dealer draws 6–10 and busts | One point draw |
| 2 · Craps | Two dice total below 7 | Total above 7 | 7 pushes |
| 3 · Baccarat | First point draw wins | Second point draw wins | Equal draws push |

The quick variants use a 64-bit encrypted random value modulo the needed range. Each individual outcome's probability differs from uniform by less than 2⁻⁶⁴. The same bound applies to poker's first rank.

## Privacy and test boundaries

Wallet addresses, calls, gas, timing, round and hand IDs, participation counts and ciphertext handles are visible onchain. The contract grants access to private game data to the relevant player and itself. Decryptions can reveal relationships between bets or outcomes, especially in small groups. Never share private keys, viewing permits or unredacted personal receipts.

The local tests exercise legal moves and payouts, rejected decryptions, all price boundaries, the 20-seat cap, duplicate settlement and proof tampering. Some test fixtures deliberately inspect hidden state with the mock debugger. The production contract exposes no such method. Local success provides neither a security audit nor evidence of a confirmed live transaction.

## Optional deployment from a local terminal

The game already uses a shared [Sepolia deployment](https://sepolia.etherscan.io/address/0xB91d89DCd9f70357F9F297e6584251E098627750). To check this deployment, use the dry run below.

For a new deployment, use a dedicated Ethereum Sepolia test wallet. The contract never needs access to its deployer's key again. Keep the key out of the game, the repository, cloud build settings, terminal arguments and chat.

From the `fhe` directory, run the following checks first.

```sh
npm ci
npm test
npm run deploy:sepolia -- --dry-run
```

The dry run uses read-only JSON-RPC calls. It checks Ethereum Sepolia, the four Zama host contracts and their configuration, then simulates the constructor and compares the returned runtime bytecode with the pinned build. It also checks any saved address that has matching code. It leaves the game's `miragecup.json` unchanged. The default RPC is `https://ethereum-sepolia-rpc.publicnode.com`. Optionally set `SEPOLIA_RPC_URL` to another trusted HTTPS Sepolia endpoint.

When ready, inject `SEPOLIA_PRIVATE_KEY` from a secret manager for the deployment command only. Alternatively, use this Bash subshell to enter the key at a hidden prompt.

```bash
(
  read -rs -p 'Dedicated Sepolia test key: ' SEPOLIA_PRIVATE_KEY
  printf '\n'
  export SEPOLIA_PRIVATE_KEY
  npm run deploy:sepolia
)
```

The deployment command sends a creation transaction only when there is no saved address for this exact bytecode. It checks test ETH balance and the maximum quoted fee, capped at 0.01 Sepolia ETH. It waits for two confirmations, compares the runtime bytecode and verifies the stored Zama addresses, protocol ID and race interval. Only then does it update `../miragecup.json`. Rebuild the game from its root and redeploy the frontend to use the verified address.

- `npm run export:artifact` recompiles and updates the game's public ABI and bytecode offline. Any saved address is retained only if both creation and runtime bytecode match. The address is cleared after a code change.
- If a transaction was submitted but final verification timed out, first check the printed transaction link. If creation succeeded, set `MIRAGECUP_ADDRESS` to the public contract address and run `npm run attach:sepolia`. It verifies the live contract before syncing without sending another transaction or using a signing key.
- Exported fields are limited to `abi`, `bytecode`, `deployedBytecode` and `address`. Runtime checks do not publish verified source code to a block explorer or test the private decryption path.

## Compatibility

The package lock pins the plugin-compatible Solidity library and mock SDK. Ethereum Sepolia chain ID is 11155111. The contract inherits the Zama Ethereum network configuration. The pinned Solidity 0.11.1 Sepolia ACL, coprocessor and KMS verifier address entries match the 0.13.4 configuration. Verify these values again before any future deployment. The relayer and gateway may change independently.

The cost test reports local estimates for selected operations and checks the contract's runtime size. On-chain gas use and processing time depend on the current host contracts, input proof and network conditions.
