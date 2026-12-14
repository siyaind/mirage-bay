# Mirage Bay

Explore the 3D resort as a guest, verify a signed race result or connect a Privy wallet to play. All seven games share one Zama-encrypted chip balance on Ethereum Sepolia. Each wallet starts with **10,000 free test chips** on the shared contract. Chips have no cash value. There are no deposits, purchases, transfers, exchanges or withdrawals.

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

The encrypted chips are **internal test points**. There is no ERC-7984 token implementation or transferable asset. The game does not require a token approval.

## Play on Sepolia

1. **Choose a game.** Press **G** or tap the games menu. Select the footprints to walk to a game or its illustration to open it. Near a table, press **E** or tap the prompt. The map and lounge open the same games.
2. **Connect once.** Use **Connect wallet** and sign the gas-free profile message. Returning players should use the same account. A previous server game balance stays in its original profile. The contract uses only the wallet's encrypted balance.
3. **Enable gasless play.** An eligible embedded wallet can approve a session in the game for up to **20 submissions or 30 minutes**, whichever comes first. Each move still needs a player action and Sepolia confirmation. Privy requests sponsorship for that move without a separate wallet confirmation. Sponsorship must be enabled by the app owner. A rejected request stops play without switching to player-paid gas.
4. **Try Slots.** Choose a stake, spin and reveal the result. Approve the separate Zama viewing permit when asked. The browser reuses it in memory across games. Open another table to play with the updated balance. If fewer than 10 chips remain, use the private refill to reset to 10,000.
5. **Play together.** Open Cipher Poker in two different eligible wallets or enter the same three-minute Midnight Derby. The invite link opens a public table or queue. It does not reserve a seat. The online panel shows who is visiting each venue. To wave, use an emote.

Gasless play uses Privy’s [native EVM sponsorship](https://docs.privy.io/wallets/gas-and-asset-management/gas/overview). The first sponsored action can upgrade the embedded account on Sepolia via EIP-7702. Ending an in-game session stops new submissions. It does not reverse an account upgrade or cancel transactions already sent. See [wallet eligibility and sponsor setup](auth/README.md#sponsored-play-on-ethereum-sepolia).

## Run locally

Use Node.js 24, npm and a WebGL 2 browser. Install from the repository root.

```sh
npm ci
npm run install:local
npm run dev
```

Open [localhost:3000](http://localhost:3000/). This starts the same social server and Sepolia game flow used for hosting. Allow the exact local origin in your development Privy app to sign in. For a wallet-free check, open the [Proof Center](http://localhost:3000/?play=cup&game=proof). Use Ctrl+C to stop. `npm run build` rewrites `dist/` and `npm start` serves an existing build.

### Practice without a wallet

Use `npm run practice` after installation, or `npm run local` to install and start practice in one step. Wait for `Mirage Cup playground ready`. Open the [Zama Lounge](http://localhost:3000/?play=cup) and select **Try local simulation**. Pick a runner, choose 100 chips and enter a ticket. Use **Advance round**, **Settle ticket**, then **Watch the race**. Change camera angles during the replay. Switch to **Slots** and check the balance.

Practice runs the Solidity contract with Hardhat and Zama’s mock coprocessor. The simulator sees plaintext inputs and uses test keys. Separate browser profiles provide separate guests. Advancing time affects everyone on that simulator. Restarting it resets mock contract state. Keep the game and mock ports (3000 and 8547) on a private development machine.

Practice also exposes the legacy server tables, guest chips and Midnight Club for regression tests. Those use a separate file at `.bay-state.json.practice` by default. Practice ignores Redis. The hosted game and normal `npm start` server reject legacy table actions. They share only social information through WebSockets and keep existing server chip records untouched.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrow keys | Walk |
| Drag the scene | Look around |
| Click or tap the ground | Walk to a point |
| Shift and Space | Sprint and jump |
| M or minimap | Choose a destination |
| C and mouse wheel | Change camera and zoom |
| G and E | Open games and interact with a nearby table |
| Esc, R and H | Leave or cancel, return to plaza, show controls |

On a phone, use the left stick to move and drag the scene to look around. Tap the camera icon to switch views. Audio starts muted.

## Zama Lounge

[MirageCup.sol](fhe/contracts/MirageCup.sol) checks the encrypted stake against the available chips and applies payouts to the same balance across all seven games. Valid stakes are 10–500 chips, with a fixed reserve for poker. An unfunded or invalid private stake becomes zero. A confirmed transaction can therefore leave the balance unchanged. Decrypt the receipt to see what was accepted.

### Midnight Derby

Up to 20 wallets play the same 180-second race. The first ticket triggers a single encrypted draw. Four weather conditions rotate which runner gets each probability, from 12.5% to 37.5%. Weather is public. On Sepolia the SDK encrypts the horse and stake on the player's device. All four pool handles change with every ticket so observers cannot identify the selected horse by seeing which pool changed.

| Share of accepted chips backing the winner | Gross return on a winning ticket |
| --- | --- |
| Up to 1/8 | 8× |
| Over 1/8 through 1/6 | 6× |
| Over 1/6 through 1/4 | 4× |
| Over 1/4, including a solo ticket | 2× |

The tier system rewards correctly anticipating a less popular horse. It does not divide a fixed pot. The contract uses encrypted comparisons to determine the multiplier at settlement. A winning ticket lets its owner infer the winning tier. Other players’ exact stakes and the four pool totals stay encrypted, though sparse rounds can allow inferences.

After closing, anyone can settle a ticket. The contract credits the ticket owner and releases only the winning horse for public decryption. Choose **Watch the race** to see a 3D finish before reading your receipt. The motion and other finishing positions are illustrative. The proof verifies the winning horse.

### Try the Proof Center

The [Sepolia playtest](fhe/README.md#sepolia-playtest-on-13-december-2026) records confirmed transactions for all seven games using dedicated test wallets. These transactions predate the sponsored Privy flow.

Open the [Proof Center](http://localhost:3000/?play=cup&game=proof) in a fresh tab without connecting a wallet. Choose **Verify** to check the [signed receipt](src/sepolia-race.json) for round 9984228 against Sepolia. Select a different horse and verify again. The signature stays fixed, so only the actual winner should pass. A build with a different contract address omits this example.

**More games** checks six recorded Sepolia plays without a wallet. For Slots and the four quick games the browser verifies the mined call and deployed code, reads the ciphertext handles at that block and traces Zama executor events from the random draws through the payout and balance update. The Cipher Poker example links the deal to the two stored cards, then checks that both cards feed both encrypted showdown results and payouts. After decryption, the browser also recomputes the latest private spin and quick-table payouts. Poker checks for inconsistent rank, seat, outcome or payout combinations without reading the rival card.

**Gas receipt** accepts a Mirage Bay Sepolia transaction hash, including your most recent play during a connected session. A verified ERC-4337 operation with a paymaster is distinguished from a direct transaction. For a sponsored request that returns a direct receipt, the game ends the play session and flags the direct payment. The application never retries with a paid submission. Unsupported bundles, including multiple game calls, may be inconclusive. A paymaster check verifies sponsorship onchain and cannot identify the wallet UI used to submit it.

**Limits.** These read-only checks rely on Sepolia RPC providers for historical blocks, logs and state. The encrypted execution checker uses Tenderly’s public Sepolia gateway and retries the entire read on PublicNode if the gateway or historical state is unavailable. A failed privacy or receipt check stops verification. They verify encrypted computation dependencies. They do not independently certify random entropy or expose private outcomes. Each example check reads the Zama ACL and fails if any checked result, stake, choice, card or payout has been opened for public decryption. The checker never requests a decryption of those fields or changes a permission. The Derby winner is public by design after settlement. All other games default to private. Run `node test/relay/check-games.mjs` to reproduce the six example checks and verify acceptance and rejection of Zama signatures.

To verify a new race, use your own ticket.

1. Enter the Derby, wait for the round to close, settle the ticket and reveal the result.
2. Open **Proof Center**. Inspect the available ciphertext handles. Verify the winner, then select a different horse and retry. Both checks call the contract against the same round and signed outcome.
3. On Sepolia, choose **Save public proof** to download a receipt without a wallet address, stake or payout. A spectator can load it in the Proof Center without signing in. The app checks the configured shared contract, network, bytecode, round, handle and signed winner through read-only RPC. Local mock results cannot be exported as Sepolia proofs.

### Six other contract games

| Game | How it works |
| --- | --- |
| Cipher Poker | Heads-up Kuhn poker with a three-card deck. Reserve 100 each and play a 50-chip ante and one possible 50-chip bet. Each player's rank stays private through showdown. |
| Private slots | A pair returns 1× and a triple returns 6×. Only the player sees the symbols and payout. |
| Roulette · Half wheel | Pick 1–18 or 19–36. Zero loses both sides. |
| Blackjack · Dealer on 16 | Predict safe or bust after a single draw worth 1–10. |
| Craps · Lucky seven | Pick under or over seven on two dice. Seven returns your stake. |
| Baccarat · Point duel | Pick the higher of two 0–9 draws. Ties return your stake. |

These four quick games are distinct side games with 2× gross wins. Poker moves, seat addresses, deadlines and the fixed stakes are public. Cards, private receipts and the shared wallet balance are protected by the contract's access rules. Each side's receipt may allow deductions about the other player's hand or ability to fund the game. See [all rules and privacy limits](fhe/README.md).

| Mode | Privacy and verification |
| --- | --- |
| Local simulation | Hardhat runs the same Solidity using Zama’s mock coprocessor. Local inputs are visible to the simulator. Verification uses mock signing keys. |
| Ethereum Sepolia | The browser encrypts inputs and checks the proof against the contract. Viewing private receipts requires a wallet permit. Addresses, actions, timing, handles and gas usage remain public. |

The [public manifest](miragecup.json) points to [MirageCup on Ethereum Sepolia](https://sepolia.etherscan.io/address/0xB91d89DCd9f70357F9F297e6584251E098627750). The [deployment transaction](https://sepolia.etherscan.io/tx/0xb4620c573469a531b3fbbf9e4c5b9da28c5f043d46867f6a6ba5bfd2539f6769) created the shared test game. The default build requests sponsored game calls. A new contract deployment requires separate test gas. Never put a deployer key in the frontend or Vercel environment.

Run `npm --prefix fhe run deploy:sepolia -- --dry-run` to recheck the live bytecode and Zama configuration without spending gas. See the [Sepolia guide](fhe/README.md) for changing deployments.

The pinned Hardhat plugin uses `@zama-fhe/relayer-sdk` 0.4.1. npm marks it deprecated. The automated local tests use mocks. Repeat a live relayer check before releases because the network and SDK can change independently.

## Sign-in and hosting

The [Privy integration](auth/README.md) loads on demand. To switch apps, set `PRIVY_APP_ID` at build time. Configure the allowed origins, embedded wallets and **App pays** gas sponsorship in the Privy dashboard. An ineligible wallet has read-only game access. No private key or app secret belongs in the frontend.

The server handles profiles, movement, emotes and venue presence. Other players can see the selected venue. The server never needs a player's private inputs, decrypted receipts or viewing permit. Normal local starts use `.bay-state.json` unless Redis is configured. Never commit local state, environment files, signing keys or Redis credentials.

### GitHub and Vercel

1. Make the **contents** of the extracted project the root of a new repository. Include the dotfiles, all three lockfiles, `api/`, `engine/`, `src/`, `auth/`, `fhe/`, `test/` and the public manifest. Use the entire repo as the Vercel root.
2. Import the repo into Vercel with the **Other** framework preset and Node 24. Keep [vercel.json](vercel.json) in control of installation, build and output. It builds the frontend into `dist/` and serves [the live endpoint](api/live.js) through [Vercel Functions with WebSockets](https://vercel.com/docs/functions/websockets). Use Fluid compute. The local Hardhat playground is excluded from hosting.
3. Connect a Redis database that supports hashes and Lua EVAL. Use a dedicated database per environment. Supply **one** of the configurations below through server environment variables. Keep secrets out of client code. The app reads runtime environment variables directly. It does not automatically load a local .env file.
4. Add the final domain to Privy’s allowed origins. Check the displayed app name, email login, embedded wallet settings and any desired social providers. Redeploy after changes to build variables or the manifest.
5. Check `/api/live` on the deployed domain for `"ok":true` and `"storage":"redis"`. Check venue presence and reconnect using two independent browser profiles. Follow the [sponsored play checklist](auth/README.md#live-check) before recording a demo.

| Redis connection | Environment variables |
| --- | --- |
| Vercel KV-compatible REST | `KV_REST_API_URL` and `KV_REST_API_TOKEN` |
| Upstash REST | `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` |
| Redis over TCP or TLS | `REDIS_URL` or `KV_URL` |

With no Redis connection, a Vercel instance keeps temporary state in memory. Players on separate instances can then see different rooms and lose profile changes. The wallet balance stays on Sepolia. With Redis, all instances update one shared room atomically. The browser reconnects after a connection ends. This build targets small groups. Monitor Redis commands and function usage before scaling up.

## Tests

After the first install, use the following command from the project root. It builds the game, runs the game, authentication, adapter and contract suites, then starts an isolated local simulator for the 20-player integration test. This leaves any open practice session untouched.

```sh
npm run verify
```

The two-server integration test needs a disposable Redis instance and skips itself unless `MIRAGE_TEST_REDIS_URL` is set. For example, with a test database on port 6379, use the following command.

```sh
MIRAGE_TEST_REDIS_URL=redis://127.0.0.1:6379 npm run verify
```

After building, run `python test/gasless.py links` and `python test/gasless.py mobile` with Chromium and Python Playwright installed. These cover the live game's seven routes, invitations, session approval, two games on a shared balance, sign-out and a read-only wallet. They use an isolated local social server, a disposable wallet and simulated sponsorship and contract results.

To check a hosted WebSocket endpoint, set `SECURE_LIVE_URL` to the site origin and run `node --test test/secure-world.mjs`. It connects guests, checks shared presence and uses no wallet transactions. Reserve `LIVE_URL` and `test/live.mjs` for the legacy practice server.

For practice browser checks, install Python Playwright and Chromium, then run these in another terminal while `npm run practice` is running. Use an idle test room for the two-player check.

```sh
python test/browser.py
python test/browser.py mobile
python test/pair.py
python test/practice.py
python test/midnight.py
(cd auth && python smoke.py --offline)
```

After starting the game, run `python test/relay/receipt.py` to check the signed example and JSON upload at phone and desktop widths. Run `node test/relay/check-sepolia.mjs` to verify the deployed contract, reject all three incorrect winners and check spectator access to the four pools directly. Both checks need network access and cost no gas.

These scripts capture screenshots in `/tmp` on Linux. The optional `python test/relay/verify.py` requests a real encrypted input proof from the public Zama relayer without a wallet transaction. It requires internet access. Neither the mock contract tests nor an input proof alone verifies a live Sepolia settlement. The contract and backend have not undergone a production security audit.
