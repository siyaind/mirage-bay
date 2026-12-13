# Mirage Bay

Walk from Palm Plaza into Aurora Casino, meet another player for heads-up poker, then head to the Royal Derby grandstand. The same 3D resort works with keyboard, mouse and touch. The Zama Lounge combines Midnight Derby, Cipher Poker, slots and four private side games in one Solidity contract.

All chips are free test credits. There are no deposits, purchases, cash prizes, withdrawals or transfers between players.

## Start locally

Install Node.js 24 with npm and use a WebGL 2 browser. From the folder containing this README, run the following command.

```sh
npm run local
```

Open [localhost:3000](http://localhost:3000/) after the terminal prints `Mirage Cup playground ready`. The command installs dependencies from all three lockfiles, compiles the contract, builds the web app and starts the game with the local Zama simulation. Guest play and the simulation need no wallet, test ETH or hosted database.

- For subsequent starts, use `npm run practice`. Stop the server with Ctrl+C. Port 3000 serves the game and the local mock uses loopback port 8547. Keep practice mode on a private development machine.
- To work only on the resort, use `npm ci`, `npm ci --prefix auth` and `npm run dev`. This omits the local simulation. `npm run build` rewrites `dist/` and `npm start` serves an existing build.
- The local server saves regular profiles and tables to `.bay-state.json` unless Redis is configured. The practice contract resets on each restart. Never commit local state, environment files, signing keys or Redis credentials.

## A first visit

1. **Walk to a game.** Press **G** and select the footprints beside Royal Derby to walk to the track. Choose the illustration to sit down immediately. Near a table, press **E** or tap the prompt.
2. **Play with a friend.** Open [Poker](http://localhost:3000/?play=poker) in a normal window and a private window for two distinct guests on the same computer. Both players can join the live queue. The game also offers a bot. Two tabs in the same browser profile share a guest, and the newest connection takes over.
3. **Meet in the resort.** The online panel shows the roster. Choose a name and one of nine avatars from the chip panel. Use an emote to wave. The invite button copies the current game link. It opens a public queue or shared venue, with no reserved seats. A localhost link only works on the machine running the game.
4. **Try the contract.** Open the [Zama Lounge](http://localhost:3000/?play=cup) and select **Try local simulation**. Pick a runner, choose 100 chips and enter a ticket. Use **Advance round**, **Settle ticket**, then **Watch the race**. Choose **Reveal result** for an instant receipt. Switch the camera during the 3D replay. Return to your ticket and try **Slots** to see both games use the same balance. Advancing the mock clock affects everyone on this local server.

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

## Seven regular games

The Node server deals cards, draws results and settles play chips. Each profile starts with 10,000 chips. Refill from the profile when fewer than 100 remain. A wallet login selects a separate profile. Guest chips stay with the guest.

| Game | What players share |
| --- | --- |
| Royal Derby | A live four-horse race, one betting window and multiple camera views |
| Poker | Heads-up Hold’em against another player or a bot. Opponents see hole cards only at showdown. |
| Blackjack | Each player has a dealer hand to beat, with split and double options. Others can see activity. |
| Roulette | A European wheel, one shared spin and individual wagers |
| Sunset Sevens | An individual three-reel slot machine |
| Craps | Individual line and field bets with a shared history of recent rolls |
| Baccarat | A common shoe and player, banker or tie wagers |

The regular games trust the server with hidden information. All seven Zama Lounge variants use the FHE contract. The lounge balance is separate from resort chips and any currency held by a wallet.

## Midnight Club

Open the chip panel and choose **Club**. Finish regular games to earn experience, unlock four outfit colors and collect six achievements. Players advance through Visitor, Regular, Insider, Headliner and Midnight Ace.

Enter **Midnight Circuit** to compete for the ten-minute title. After joining, start and finish at least three different games in the same window. Only the first two eligible results at each game score. A win earns 20 points, a tie 10 and a loss 5. The winning score earns a title and 30 XP. Chip size has no effect. The leaderboard uses display names. Private lounge games stay out of it so the server does not need private results.

## Zama Lounge

[MirageCup.sol](fhe/contracts/MirageCup.sol) holds a single private balance across seven game variants. Each wallet starts with 10,000 free test chips per contract. Tap the lock in a regular game to open its lounge counterpart. The regular game server maintains its own chips and never has authority to set the contract balance.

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

See the [Sepolia playtest](fhe/README.md#sepolia-playtest-on-13-december-2026) for confirmed transactions from all seven games.

Open the [Proof Center](http://localhost:3000/?play=cup&game=proof) in a fresh tab without connecting a wallet. Choose **Verify** to check the [signed receipt](src/sepolia-race.json) for round 9984228 against Sepolia. Select a different horse and verify again. The signature stays fixed, so only the actual winner should pass. A build with a different contract address omits this example.

To verify a new race, use your own ticket.

1. Enter the Derby, close the round, settle the ticket and reveal the result.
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

The [public manifest](miragecup.json) points to [MirageCup on Ethereum Sepolia](https://sepolia.etherscan.io/address/0xB91d89DCd9f70357F9F297e6584251E098627750). The [deployment transaction](https://sepolia.etherscan.io/tx/0xb4620c573469a531b3fbbf9e4c5b9da28c5f043d46867f6a6ba5bfd2539f6769) created the shared test game. Players can connect directly. They need Sepolia test ETH for gas unless sponsorship is enabled. Never put a deployer key in the frontend or Vercel environment.

Run `npm --prefix fhe run deploy:sepolia -- --dry-run` to recheck the live bytecode and Zama configuration without spending gas. See the [Sepolia guide](fhe/README.md) for changing deployments.

The pinned Hardhat plugin uses `@zama-fhe/relayer-sdk` 0.4.1. npm marks it deprecated. The automated local tests use mocks. Repeat a live relayer check before releases because the network and SDK can change independently.

## Sign-in and hosting

The [Privy integration](auth/README.md) loads on demand. The provided public app ID is configured in `auth/client.jsx`. To switch apps, set `PRIVY_APP_ID` at build time. The dashboard controls enabled login methods and allowed domains. Users without a wallet can create an embedded Ethereum wallet. A signed message connects the profile. Regular games have no per-action wallet prompts.

Sponsorship defaults to off. Eligible Privy embedded wallets can request sponsored Sepolia game actions after you configure a shared address, enable a budgeted policy in Privy and set `PRIVY_SPONSOR_GAS=true` at build time. Denied requests stop without automatically charging the player. Wallet confirmation is still required. [Sponsorship setup](auth/README.md) covers requirements, limitations and local tests.

### GitHub and Vercel

1. Make the **contents** of the extracted project the root of a new repository. Include the dotfiles, all three lockfiles, `api/`, `engine/`, `src/`, `auth/`, `fhe/`, `test/` and the public manifest. Use the entire repo as the Vercel root.
2. Import the repo into Vercel with the **Other** framework preset and Node 24. Keep [vercel.json](vercel.json) in control of installation, build and output. It builds the frontend into `dist/` and serves [the live endpoint](api/live.js) through [Vercel Functions with WebSockets](https://vercel.com/docs/functions/websockets). Use Fluid compute. The local Hardhat playground is excluded from hosting.
3. Connect a Redis database that supports hashes and Lua EVAL. Use a dedicated database per environment. Supply **one** of the configurations below through server environment variables. Keep secrets out of client code. The app reads runtime environment variables directly. It does not automatically load a local .env file.
4. Add the final domain to Privy’s allowed origins. Check the displayed app name, email login, embedded wallet settings and any desired social providers. Redeploy after changes to build variables or the manifest.
5. Check `/api/live` on the deployed domain for `"ok":true` and `"storage":"redis"`. Open two independent browsers and test poker, reconnect and chip history. Confirm a real sign-in and a full Sepolia ticket before recording the live demo.

| Redis connection | Environment variables |
| --- | --- |
| Vercel KV-compatible REST | `KV_REST_API_URL` and `KV_REST_API_TOKEN` |
| Upstash REST | `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` |
| Redis over TCP or TLS | `REDIS_URL` or `KV_URL` |

With no Redis connection, a Vercel instance keeps temporary state in memory. Players on separate instances can then see different rooms and lose progress. With Redis, all instances update one shared room atomically. The browser reconnects after a connection ends. This build targets small groups. Monitor Redis commands and function usage before scaling up.

## Tests

After the first install, use the following command from the project root. It builds the game, runs the game, authentication, adapter and contract suites, then starts an isolated local simulator for the 20-player integration test. This leaves any open practice session untouched.

```sh
npm run verify
```

The two-server integration test needs a disposable Redis instance and skips itself unless `MIRAGE_TEST_REDIS_URL` is set. For example, with a test database on port 6379, use the following command.

```sh
MIRAGE_TEST_REDIS_URL=redis://127.0.0.1:6379 npm run verify
```

For browser checks, install Python Playwright and Chromium, then run these in another terminal while `npm run practice` is running. Use an idle test room for the two-player check.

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
