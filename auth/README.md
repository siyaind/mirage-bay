# Mirage Bay sign-in

The game loads the Privy bridge only for players who request sign-in. The public Privy app ID in `client.jsx` is intentionally visible. This client needs no app secret.

Use `npm ci`, `npm test` and `npm run build` in this directory to work on sign-in separately. The root project build automatically bundles this bridge and copies `dist/privy.js` to the website root. The SDK creates an Ethereum wallet for a player who has none, or restores their linked wallet on Ethereum Sepolia.

```js
const session = await window.bayAuth.connect()
// Pass the complete session to the lounge so it can use the appropriate signer.
await window.bayAuth.logout()
```

Call `connect()` after the classic script loads. Cancellation rejects the promise and allows retry. If the URL includes a Privy OAuth callback, remount the bridge on return so the SDK can finish authentication. For a production hostname, configure Privy's allowed domains and desired login methods in the app dashboard. The login modal follows the dashboard's active providers.

## Check the wallet connection

Open [the local wallet check](http://localhost:3000/?play=cup&checkWallet=1) with the game running on port 3000. For another host, add `?play=cup&checkWallet=1` to its root URL. This runs `window.bayAuth.check()` and waits for the SDK wallet connection. It never calls login, wallet creation, signing or game transactions. A successful check confirms the wallet service is ready in that tab. Account recovery and signature approval still require the player.

| Result | What to check |
| --- | --- |
| MB-LOAD | The bridge or Privy did not initialize. Confirm the game serves `/privy.js` and the browser can reach Privy. |
| MB-POLICY | The browser reported a page policy blocking the Privy frame. Check the deployed site's allowed frame origins. |
| MB-ISOLATED | The page enforces cross-origin isolation or a restrictive embedder policy and Privy did not respond. Check the host's response headers and test on the configured localhost origin. |
| MB-WINDOW | The expected secure wallet frame was missing. Test in a fresh browser profile. |
| MB-FRAME | The wallet frame did not answer in time. Check the exact app origin, any surrounding frames, network filters and browser extensions. |
| MB-SDK | The frame answered but the SDK is still waiting on wallet initialization. Refresh to retry. |
| MB-CREATE | Authentication completed but wallet creation was not confirmed. Reconnect with the same account so the bridge can refresh linked wallets. |

The browser shows the category locally. Share only the MB code and whether the check ran embedded or in a browser tab. Keep personal details and account messages private. Open the game directly when possible. Privy's framing policy applies to every ancestor. Keep the origin list restricted to the domains you control.

The app sets `createOnLogin` to `off` to let Privy finish email verification first. It then checks the signed-in user's linked Ethereum wallets and calls Privy's `createWallet` only for a refreshed walletless account. A competing creation triggers another account refresh. The game's sign-in message is separate from wallet creation and costs no gas.

## Returning players

Mirage Bay prefers the selected linked wallet. For a signable embedded wallet, if the browser connector list is empty or the provider stalls, the bridge can request the same wallet's signature directly through Privy. In this path, `session.provider` handles accounts, chain ID and the resort sign-in message. The lounge uses read-only Sepolia RPC calls and Privy's native hooks for viewing permits and approved game actions. This requires a configured game contract. No wallet request is replayed automatically.

When no Ethereum wallet is visible, the bridge refreshes the account before attempting creation. Players who previously linked only an external wallet can reconnect it. If the saved session cannot be restored, select **Sign out of Privy** in the Lounge and reconnect with the original login method. This leaves the linked wallet and chips intact. For email and Google, use a browser with site storage enabled. Do not send login codes or recovery material to anyone.

## Optional sponsorship on Ethereum Sepolia

The default build leaves sponsorship off. Guest sessions, resort games and local contract practice use no blockchain gas. A standard wallet session pays for onchain actions with Sepolia test ETH. A deployment always requires a separate wallet confirmation and test gas.

To offer sponsored game actions with the embedded wallet, complete these steps.

1. Deploy or attach one shared contract using the [Sepolia guide](../fhe/README.md). The checked address goes into the root `miragecup.json`. Without a shared address the build disables sponsorship and prints a warning.
2. In Privy, check that Ethereum Sepolia sponsorship is available for your app and embedded wallet configuration. Enable it only after reviewing provider costs. Restrict the sponsor policy to chain 11155111, the shared contract, zero-value game calls, per-user usage limits and an overall budget. The wallet provider must enforce this policy. A browser restriction alone cannot protect sponsor funds.
3. Set `PRIVY_SPONSOR_GAS=true` at build time and rebuild from the game root. This is a public opt-in flag. Never put a private key, app secret or policy credential in the browser bundle.
4. Use a Privy TEE embedded Ethereum wallet with a wallet ID, signing access and the `privy-v2` recovery method. Connected external wallets and older on-device wallets continue to use regular Sepolia gas.

When eligible, the session includes `await sponsor({to,data})`, which resolves to the transaction hash. Privy's native `sendTransaction` hook preserves the sender address used for Zama input encryption. Every request explicitly sets the wallet address, Sepolia chain, gas sponsorship, zero value and a cancellable wallet confirmation. The bridge accepts only game methods present in the built manifest. These include ticket entry, self-settlement, private spins, private quick games, poker actions and chip refills.

Sponsorship is a request. Privy's final approval depends on network support, account configuration, policy and budget. A declined or uncertain request stops. Check the wallet activity and refreshed game state before retrying, as a lost response can follow a successful broadcast. The bridge never falls back to a user-paid transaction on a sponsor error.

## Local checks

`npm test` runs isolated login and transaction tests with SDK stand-ins. They cover app opt-in, approved methods, signer and network changes, confirmation, concurrent requests, denial and cancellation. These tests neither sign nor broadcast a transaction. With Python Playwright and Chromium installed, run `npm run build` and then `python smoke.py --offline` to check the compiled bridge in a browser while blocking network access.

For the online UI test, build and start the game from the project root on `http://localhost:3000`. Add that exact origin in Privy for development. In this directory run `python smoke.py` with Chromium and Python Playwright installed. The test uses a separate, unlisted localhost port to reproduce a blocked outer frame. It checks the recovery link and opens, cancels and reopens the real sign-in form on two viewport sizes. It sends no verification email, signs no message and never creates a wallet. An authenticated wallet session, sponsor approval, sender verification, fee coverage and settlement still require a live Sepolia check by an account holder.
