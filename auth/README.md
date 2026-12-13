# Mirage Bay sign-in

The game loads the Privy bridge only for players who request sign-in. The public Privy app ID in `client.jsx` is intentionally visible. This client needs no app secret.

Use `npm ci`, `npm test` and `npm run build` in this directory to work on sign-in separately. The root project build automatically bundles this bridge and copies `dist/privy.js` to the website root. After login the bridge looks for a linked Ethereum wallet. It requests creation only after refreshing the account and finding no Ethereum wallet.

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
| MB-REACH | A separate connection check to the public wallet URL failed too. Try another network or a mobile hotspot. |
| MB-FRAME | The wallet frame did not answer in time. Try a Chrome Guest window to isolate extensions, then check network filters and the exact app origin. |
| MB-SDK | The frame answered but the SDK is still waiting on wallet initialization. Refresh to retry. |
| MB-CREATE | Authentication completed but wallet creation was not confirmed. Reconnect with the same account so the bridge can refresh linked wallets. |

The bridge allows 55 seconds for the wallet window so Privy's own handshake retries can finish. After 10 seconds without a reply, it checks reachability with a credentialless HEAD request to the public frame URL. The check sends no wallet or account data. Only the SDK's readiness signal can unlock the sign-in flow.

The browser shows the category locally. Share only the MB code and whether the check ran embedded or in a browser tab. Keep personal details and account messages private. Open the game directly when possible. Privy's framing policy applies to every ancestor. Keep the origin list restricted to the domains you control.

The app sets `createOnLogin` to `off` to let Privy finish email verification first. It then checks the signed-in user's linked Ethereum wallets and calls Privy's `createWallet` only for a refreshed walletless account. A competing creation triggers another account refresh. The game's sign-in message is separate from wallet creation and costs no gas.

## Returning players

Mirage Bay prefers the selected linked wallet. For a signable embedded wallet, if the browser connector list is empty or the provider stalls, the bridge can request the same wallet's signature directly through Privy. In this path, `session.provider` handles accounts, chain ID and the resort sign-in message. The lounge reads Sepolia over RPC and uses Privy’s native hooks for viewing permits and eligible sponsored actions. This requires a configured game contract. No wallet request is replayed automatically.

When no Ethereum wallet is visible, the bridge refreshes the account before attempting creation. Players who previously linked only an external wallet can reconnect it. If the saved session cannot be restored, select **Sign out of Privy** in the Lounge and reconnect with the original login method. This leaves the linked wallet and chips intact. For email and Google, use a browser with site storage enabled. Do not send login codes or recovery material to anyone.

## Sponsored play on Ethereum Sepolia

The default build requests **App pays** sponsorship when [the manifest](../miragecup.json) contains the shared contract. Eligibility requires a Privy TEE embedded Ethereum wallet with an ID, signing access and `privy-v2` recovery. External and older on-device wallets have read-only game access in this build. A successful sign-in or wallet check alone does not confirm sponsorship.

### Configure the app

1. In the Privy dashboard, select the app matching the public ID in `client.jsx` or the build-time `PRIVY_APP_ID`. Configure the intended login methods, embedded Ethereum wallets and exact allowed origins. Use a dedicated development app for localhost.
2. Open [Fee sponsorship](https://dashboard.privy.io/apps?page=fee-sponsorship). Turn on **Sponsor gas fees** in **App pays** mode. Under **Supported chains**, select only **Ethereum Sepolia** (chain ID 11155111). Allow requests from the client SDK.
3. Apply provider-side restrictions for the shared [MirageCup contract](https://sepolia.etherscan.io/address/0xB91d89DCd9f70357F9F297e6584251E098627750), zero-value calls, per-user limits and an overall budget wherever available. Review [Privy's security guidance](https://docs.privy.io/wallets/gas-and-asset-management/gas/security). The browser's session limits cannot enforce provider spending limits. Privy [reports zero gas credits for sponsored testnet transactions](https://docs.privy.io/wallets/gas-and-asset-management/gas/gas-spend). Keep mainnets disabled.
4. Rebuild from the project root after changing the ID, manifest or build flags. Keep `PRIVY_SPONSOR_GAS` unset or `true` for the shared contract. Explicit `true` requires a shared address. With `PRIVY_SPONSOR_GAS=false` the hosted game is read-only. Only a developer running the practice server with this flag can opt into manual Sepolia gas in its wallet mode. Never embed a private key, app secret or policy credential.

### What the player approves

* **Sign in.** A wallet message proves ownership to the social server without gas.
* **Enable gasless play.** A click in the game starts an in-memory session for this account and contract. It lasts 30 minutes or 20 submissions, whichever comes first. A game action uses `sponsor: true` and suppresses the individual wallet confirmation. Reads and decryption do not consume submissions. The player can end the session at any time. Reloading the page or signing out also discards it.
* **Reveal private chips and results.** A separate EIP-712 Zama viewing permit authorizes decryption. The permit has one day of validity. The game keeps it and the temporary decryption key in memory for at most one hour and reuses them when changing games. A viewing permit grants no authority to submit game transactions.

[Privy’s native EVM sponsorship](https://docs.privy.io/wallets/gas-and-asset-management/gas/overview) can upgrade the embedded account on Sepolia with EIP-7702. The same address remains the Zama proof owner. A paymaster covers network fees for sponsored operations. Ending the browser session does not undo the account upgrade, invalidate an existing permit on the network or cancel submitted actions.

### Transaction checks

The bridge checks the current account, chain, contract and encoded call. It accepts only Derby entry, settlement for the connected account, private spins, quick games, poker actions and the test chip refill. Every call carries zero ETH. It serializes submissions. A declined sponsor request closes the session without retrying or charging the player through a fallback.

The relay checks a submitted transaction against the expected game call. For a supported ERC-4337 bundle it checks the individual operation, sender, paymaster, delegate and success event. A successful outer transaction alone is insufficient. If confirmation is missing or a bundle is unrecognized, check the wallet activity and refresh the contract records before deciding whether to try again. A lost response can follow a successful broadcast.

### Live check

Use an eligible test account on an allowed origin after the owner enables sponsorship.

1. Record the wallet address and its Sepolia ETH balance. Sign the profile message and enable the play session.
2. Spin once. Check the transaction link and confirm sponsorship in Privy. Verify the wallet's ETH balance stayed unchanged. Approve the viewing permit and reveal the private result.
3. Switch to a table and confirm the same chip balance. Play again while the session and permit are active. Check for a new confirmed transaction, an updated balance and no further wallet confirmation.
4. End the session. Confirm that another game action requires new consent. Never share a viewing permit, login code or private key while reporting a failure.

## Local checks

`npm test` runs isolated login and transaction tests with SDK stand-ins. They exercise the session limits, approved methods, account and network checks, concurrent requests and denials. These tests neither sign nor broadcast a transaction. With Python Playwright and Chromium installed, run `npm run build` and then `python smoke.py --offline` to check the compiled bridge in a browser while blocking network access.

For the online UI test, build and start the game from the project root on `http://localhost:3000`. Add that exact origin in Privy for development. In this directory run `python smoke.py` with Chromium and Python Playwright installed. The test uses a separate, unlisted localhost port to reproduce a blocked outer frame. It checks the recovery link and opens, cancels and reopens the real sign-in form on two viewport sizes. It sends no verification email, signs no message and never creates a wallet. An authenticated wallet session, sponsor approval, sender verification, fee coverage and settlement still require a live Sepolia check by an account holder.
