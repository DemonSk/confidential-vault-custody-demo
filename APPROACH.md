# Approach

Technical evidence for the statements below is in [RESEARCH.md](RESEARCH.md).

## Why an institutional custodian

- **The pain is concrete.** Publishing treasury positions exposes strategy and size to competitors.
- **Custodians are a distribution channel.** One integration reaches many institutional customers.
- **The path beyond the demo exists.** Zama documents [offline signing](https://docs.zama.org/protocol/sdk/guides/offline) for platforms that sign with HSMs or policy engines, and [delegated decryption](https://docs.zama.org/protocol/sdk/guides/delegated-decryption) for reading balances on a customer's behalf. Both are out of scope here but answer the likely follow-up questions.

## Why a deposit

A deposit covers every concept the audience needs in one flow: shielding, client-side encryption, access control, batch settlement and user decryption. A withdrawal would repeat most of these concepts, needs existing shares first, and adds another hourly batch wait.

## Decisions

| Decision | Reasoning | Trade-off |
| --- | --- | --- |
| Use the SDK's React vault hooks (`useDeposit`, `useBatch`, `useClaim`) | Maintained by Zama, and they handle balance checks, batch tracking and double-deposit errors | Less visible low-level detail, so the UI must explain it |
| Use one vault, `steakhouse-usdc-high-yield` | It is the official quickstart vault, has recent activity, and its source is verified | The chosen vault is public. The multi-vault router would hide it |
| No backend | The Sepolia relayer needs no key and accepts browser requests | Mainnet would need a key-protecting proxy |
| Rely on the Zama keeper, with manual claim as a fallback | Matches the real product experience | We do not control settlement timing |
| Show the on-chain ACL result beside the SDK's refusal | The SDK refuses before contacting the relayer, so the error alone would look like a UI check | One extra contract read |
| Deposit from two wallets into the same batch | A lone deposit is revealed by the public batch total | A second funded wallet is needed |
| Demo mode reads a recorded JSON file and does not load the SDK | Fast, works without a wallet, and does not depend on Sepolia being available | The data must be recorded carefully once |
| Leave COOP/COEP headers off at first | They only speed up encryption and can interfere with some wallet popups | Slower encryption until measured |

## Strategy: live first, demo second

Demo mode replays real data, so a real deposit has to exist first. The order is:

1. Submit a first deposit from the smallest possible interface.
2. Continue building while the batch settles.
3. Prove decryption and refusal, then record the data.
4. Build demo mode from the recording.

For the presentation recording, join a few minutes before the batch can be dispatched. One observed deposit that joined 48 seconds before dispatch had its shares 5 minutes later. Leave a safety margin: missing the window costs an hour.

## Assumptions

- The keeper keeps dispatching about hourly and delivering claims. It delivered the claims in three of the four finalized batches examined; in the fourth, the depositor claimed first.
- Recent batches settled at 1:1, so decrypted shares should equal the deposit. The app will present this as a position, not as yield.
- The latest React, Vite and Wagmi releases work with the SDK. Version ranges allow it, but it is untested.

Open questions are tracked in [RESEARCH.md §9](RESEARCH.md#9-open-questions).

## Risks

| Risk | Impact | Response |
| --- | --- | --- |
| Our deposit is alone in its batch | **The amount becomes public, undermining the demo** | Join from a second wallet, and confirm both joins are in the same batch |
| The keeper or relayer is down | No settlement | Submit early. Dispatch, finalize and claim can also be called manually; finalize still needs the relayer |
| The encryption worker fails under Vite | Encryption blocked | Documented `offloadWorker` option, then main-thread encryption |
| The deposit is retried after an unclear result | Double deposit | Save the transaction hash immediately, and never auto-retry |
| Batch details are lost on page reload | Deposit cannot be tracked | Store the batch reference in local storage |
| The public RPC is slow or rate limited | Failed reads | Make the RPC URL configurable, and read receipts by hash |
| The unauthorized test returns a cached value | False result | Cached values are stored per wallet and cleared on account switch by default. Test with a wallet that has never been granted access |
| Scope grows beyond five hours | Late submission | Cut order: visual polish, demo animations, then CSP. The live deposit and decryption are never cut |

## SDK and documentation friction

Only issues actually encountered are recorded here, with evidence.

### Found during research (2026-12-11, SDK 3.9.2)

1. **The documented exchange rate precision is wrong for the Sepolia batchers checked.** The [batcher reference](https://docs.zama.org/protocol/confidential-vault/reference/batcher-interface) says `exchangeRateDecimals()` is "Always `9`". All seven Sepolia USDC deposit batchers checked return something else: six return `6`, including the quickstart's own batcher, and `gauntlet-usdc-frontier-v2` returns `12`. An integrator hard-coding 9 would miscalculate shares. The SDK avoids this by reading the value on-chain.
2. **The example Content Security Policy would block encryption.** The [security model page](https://docs.zama.org/protocol/sdk/concepts/security-model#content-security-policy-csp) lists only the relayer under `connect-src`. The SDK also downloads the FHE public key from the storage host that the relayer names. The SDK's own [example README](https://github.com/zama-ai/sdk/blob/v3.9.2/examples/react-wagmi/README.md) says this origin must be allowed "or every encryption fails".
3. **Two documented views are missing on the quickstart batcher.** `lastBatchId()` and `closed()` revert on it. An SDK source comment acknowledges this for older batchers; the reference page does not.

### Found during implementation

1. **Encryption is slow without cross-origin isolation.** One amount took 8 to 11 seconds in our browser tests, including the relayer proof. The SDK warns that threads are unavailable unless the server sends `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers. We have not yet measured how much the headers help. The interface shows encryption as its own step.
2. **One keeper transaction settles many vaults.** The finalize transaction for our batcher also contains batch events from other batchers, which number their batches independently. Code that reads the first batch event from a receipt gets another vault's batch. Filter by batcher address first.

3. **The recommended gas budget is too low at our gas price.** The quickstart suggests 0.005 Sepolia ETH. At 1.5 gwei, wallet 2 spent 0.0063 on mint, approve, wrap and deposit. The deposit alone used 3.0 million gas (0.0045 ETH).

4. **A granted permit does not update other components on the page.** `useGrantPermit` removes the cached `useHasPermit` result instead of refetching it. A second mounted `useHasPermit` keeps returning `false` until something re-renders it, so one section said "authorized" while another still asked for a signature. We check the permit once in a shared provider.

## AI assistance

| Phase | Tool | Use |
| --- | --- | --- |
| Research and planning | Claude Code (Claude Opus 5.5) | Read the SDK source, documentation and verified contracts, made read-only Sepolia calls, and drafted these documents |
| Minimal live app | Claude Code (Claude Opus 5.5) | Wrote the application and tests, and checked it in a browser with throwaway keys that never sent a transaction |

### AI mistakes and corrections

| Mistake | How it was found | Correction |
| --- | --- | --- |
| The first draft of these documents said the keeper delivered shares in every sampled batch | Checking the sender of each claim transaction before the first commit showed that the depositor had claimed batch 2205 | Corrected here and in RESEARCH.md. Manual claim stays in the plan as a fallback |
| The transaction recorder took the batch ID from the first batch event in a receipt. For the transaction that settled batch 2210 it recorded 2209, another vault's batch | Running the recorder against real Sepolia settlements, before any project deposit. The first unit test had passed because its sample contained only one vault | Only events from this vault's contracts are recorded. The test now includes another vault's event |

_Further mistakes will be added during development._
