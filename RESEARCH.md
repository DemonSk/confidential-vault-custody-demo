# Research: Zama confidential vaults on Sepolia

Findings from 2026-12-11. No transactions were sent. On-chain facts come from read-only calls to Sepolia.

**Evidence labels**

| Label | Meaning |
| --- | --- |
| **[S]** | Read in source code: SDK tag `v3.9.2`, its `@fhevm/sdk` 0.13.9 dependency, or contract source verified on Blockscout |
| **[C]** | Observed on Sepolia with a read-only call or in an existing transaction |
| **[D]** | Stated in official documentation, not independently checked |
| **[?]** | Must be confirmed during our own Sepolia run |

## 1. Versions

| Package | Version | Note |
| --- | --- | --- |
| `@zama-fhe/sdk` | **3.9.2** | npm `latest`, released 2026-12-04, commit [`08b9771`](https://github.com/zama-ai/sdk/tree/v3.9.2) |
| `@zama-fhe/react-sdk` | **3.9.2** | Must match the core SDK. Peers: React ≥18, wagmi ≥2, viem ≥2, TanStack Query ≥5 |
| `@fhevm/sdk` | 0.13.9 | Pinned by the core SDK. Contains the WASM and the ACL pre-check |

Not used: `3.10.0-beta.*` and `4.0.0-alpha.*`. The older `@zama-fhe/relayer-sdk` is a separate package that this project does not need.

## 2. Sepolia configuration

SDK preset `sepolia` from `@zama-fhe/sdk/chains` **[S]** ([source](https://github.com/zama-ai/sdk/blob/v3.9.2/packages/sdk/src/chains/configs.ts)):

| Item | Value |
| --- | --- |
| Chain ID / gateway chain ID | `11155111` / `10901` |
| Relayer | `https://relayer.testnet.zama.org` |
| ACL | `0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D` |
| KMS verifier | `0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A` |
| Input verifier | `0xBBC1fFCdc7C316aAAd72E807D9b0272BE8F84DA0` |
| Wrappers registry | `0x2f0750Bbb0A246059d80e94c454586a7F27a128e` |
| Vault router | `0xD5BBFF95F3401aeC3B111664F6b72EdAe73814e8` |

- The Sepolia relayer needs **no API key** **[D]** ([authentication](https://docs.zama.org/protocol/sdk/guides/authentication)). It also accepts browser requests from a `*.pages.dev` origin **[C]**, so Sepolia needs no backend proxy. Mainnet requires a key and therefore a server-side proxy.
- React setup: `createConfig` from `@zama-fhe/react-sdk/wagmi`, the `web()` transport from `@zama-fhe/sdk/web`, and `ZamaProvider` inside the wagmi and React Query providers **[D]** ([ZamaProvider](https://docs.zama.org/protocol/sdk/api-references/react/zamaprovider)).

## 3. Selected vault

Sepolia lists 18 confidential vaults **[D]** ([addresses](https://docs.zama.org/protocol/confidential-vault/reference/addresses#sepolia)). This project uses **`steakhouse-usdc-high-yield`**, the vault from the official quickstart. Its wiring was confirmed on-chain through `vault()`, `fromToken()` and `toToken()` **[C]**.

| Contract | Address | On-chain name |
| --- | --- | --- |
| Underlying | `0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF` | `USDCMock`, 6 decimals |
| Confidential asset (cAsset) | `0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639` | `cUSDCMock`, 6 decimals |
| Deposit batcher | `0x5964855395836727Cf62E32d534B54Ccd855eB03` | `DepositVaultBatcherConfidential` |
| Confidential share (cShare) | `0x9A4Ae4951A756B4742ba3a330911af6c1502eA70` | `cbbqUSDC`, 6 decimals |
| ERC-4626 vault | `0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74` | Steakhouse High Yield USDC |
| Redeem batcher (required by `defineVault`, unused) | `0xd06F2a95A810F25745f9dCC1EBb8755877A81726` | |

## 4. Lifecycle

### Obtain and shield stablecoins

- `USDCMock.mint(address,uint256)` is open to anyone, up to 1,000,000 USDC per call **[S]**.
- `useShield` picks the path automatically **[S]**. `USDCMock` does not support ERC-1363 **[C]**, so expect **two transactions**: `approve`, then `wrap`.
- Shielding is public. The amount is visible; confidentiality starts at the join.
- **No operator approval is needed for a deposit.** The user pushes tokens with `confidentialTransferAndCall`. Operator approvals apply only to group redemptions **[S]**.

### Encrypt and join

- `useDeposit` from `@zama-fhe/react-sdk/vaults` checks the confidential balance, encrypts, sends the join, and reads the batch ID from the `Joined` event **[S]** ([client.ts](https://github.com/zama-ai/sdk/blob/v3.9.2/packages/sdk/src/vaults/client.ts)).
- Encryption happens in the browser. The ciphertext and its zero-knowledge proof are validated by the Gateway and coprocessors, which return a signed attestation, `inputProof` **[D]** ([Gateway](https://docs.zama.org/protocol/protocol/overview/gateway)).
- The proof is bound to one contract and one user address. For a single-vault deposit, that contract is cUSDC **[S]**.
- The balance check decrypts the balance, so the first deposit also prompts for a decryption permit signature **[S]**.
- A transfer above the balance does not revert. It moves an encrypted zero **[S]**.
- If `VaultJoinUnconfirmedError` is thrown, the join was mined. **Do not retry**, or the deposit happens twice **[S]**.

### Settlement

States: `Pending → Dispatched → Finalized`, or `Canceled` **[S]**. Dispatch, finalize and claim are permissionless; a Zama-operated keeper normally performs all three.

Observed on the selected batcher **[C]**:

| Measure | Value |
| --- | --- |
| Minimum batch age | 3,480 s (58 min) |
| Actual time from opening to dispatch | 3,588–3,612 s in four sampled batches |
| Dispatch to finalization | about 2 min |
| Finalization to shares delivered by the keeper | about 2–2.5 min (three batches) |
| Callback deadline | 21,600 s (6 h) |

**Joining late shortens the wait.** In batch 2210, a deposit joined 48 seconds before dispatch and received its shares [5 minutes after joining](https://eth-sepolia.blockscout.com/tx/0x72313ac43c85fdab8b993c825aa60fd698f5a2461f275f779143a3bf44e50800).

### Claim

Shares are `deposit × exchangeRate`, rounded down, computed on encrypted values **[S]**. The keeper delivered shares in batches 2208, 2209 and 2210; in batch 2205 the depositor claimed first **[C]**. `useClaim` is the fallback, and a repeated claim transfers zero. Recent batches settled at exactly 1:1 **[C]**, so decrypted shares should equal the deposited amount. **No yield is shown or implied.**

## 5. On-chain steps

Contract-level facts are **[S]** and the permissions marked ✓ were also confirmed on a real settled batch with `ACL.persistAllowed` **[C]**. "Keeper" means the Zama-operated service, which batches calls through Multicall3.

| # | Sender | Target and function | Public | Encrypted | ACL permissions granted | Who can decrypt, and when |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | User | USDCMock `mint(address,uint256)` | Everything | Nothing | None | Not applicable |
| 2 | User | USDCMock `approve(address,uint256)` | Everything | Nothing | None | Not applicable |
| 3 | User | cUSDC `wrap(address,uint256)` | User, **amount** | Resulting cUSDC balance | Balance: user, cUSDC | User, once mined. A first-time balance can be inferred from the public amount |
| 4 | User | cUSDC `confidentialTransferAndCall(address,bytes32,bytes,bytes)`, which calls the batcher's `onConfidentialTransferReceived` | User, batcher (so the chosen vault), batch ID, time | Deposit amount, batch position, batch total, new cUSDC balance | Position and joined amount: user ✓, batcher ✓. Batch total: batcher only ✓ | User, once mined. Nobody can decrypt the running total |
| 5 | Keeper, or anyone after 58 min | Batcher `dispatchBatch()`, which calls cUSDC `unwrap` | Batch closed | Individual positions stay encrypted | **Aggregate: publicly decryptable** ✓ | **Anyone** can decrypt the batch aggregate after dispatch |
| 6 | Keeper, or anyone with the KMS proof | Batcher `dispatchBatchCallback(uint256,uint64,bytes)` | **Batch total**, vault deposit, exchange rate | Individual positions stay encrypted | No new user permissions | Not applicable |
| 7 | Keeper, or anyone | Batcher `claim(uint256,address)`, which calls cShare `confidentialTransfer` | Recipient, batch ID, time | Shares received, new cShare balance | Shares received: user ✓, batcher ✓, cShare ✓. Balance: user ✓, cShare ✓ | **User**, once mined, with a signed permit |

Off-chain steps: encryption and proof generation (before 4), public decryption of the aggregate (between 5 and 6), and user decryption (after 4 and 7).

**Decryption needs two permissions.** The SDK requires both the user *and* the contract named in the request to be allowed on the handle **[S]**. Use the right pairing:

| Encrypted value | `contractAddress` to pass |
| --- | --- |
| Batch position (`Joined` amount, `deposits()`) | Batcher. cUSDC has **no** permission on it ✓ |
| cUSDC balance | cUSDC |
| Shares received (`Claimed` amount), cShare balance | cShare |

## 6. Decryption

**User decryption.** The wallet signs an EIP-712 permit (no gas) covering up to 10 contracts for 30 days by default. The KMS re-encrypts the value to the user's transport key and the browser decrypts it locally **[D]** ([permit model](https://docs.zama.org/protocol/sdk/concepts/permit-model)).

**Public decryption.** Only for handles marked publicly decryptable. In this flow that is the batch aggregate and nothing else **[S]**. A token holder can also choose to disclose their own value through `requestDiscloseEncryptedAmount` **[S]**.

**Unauthorized decryption.** In SDK 3.9.2, when wallet B requests wallet A's handle **[S]**:

1. Wallet B signs its own permit, which succeeds.
2. The SDK reads `ACL.persistAllowed(handle, walletB)` on-chain and gets `false`.
3. The SDK throws `NotEntitledError` (code `NOT_ENTITLED`) **before contacting the relayer**.

The SDK error alone is therefore a client-side check of on-chain state. Enforcement does not depend on it: the Gateway keeps its own ACL copy and verifies permissions before triggering the KMS **[D]**. We confirmed an independent refusal on 2026-12-11: with the SDK check forced to pass, a wallet without permission signed a request for a batch 2212 share balance, and the relayer rejected it with `not_allowed_on_host_acl` **[C]**. The demo should show the on-chain ACL result next to the SDK error.

## 7. Confidentiality boundary

**Sepolia batches are often nearly empty, so a lone deposit is revealed at settlement.**

- The batch total becomes public. With one depositor, the total *is* that deposit. Zama documents this ([confidentiality model](https://docs.zama.org/protocol/confidential-vault/understand/confidentiality)).
- In about three days (blocks 12,294,856–12,316,456), the selected batcher recorded 29 joins and 61 canceled batches. An empty batch is canceled **[C]**.
- In an 18-hour sample (blocks 12,305,700–12,311,099), 4 of the 5 batches with deposits had a single depositor **[C]**.
- The model working as intended: batch 2209 had two depositors and [a public total of 45 USDC](https://eth-sepolia.blockscout.com/tx/0x91837f258cac09487b5cdff0c6f5f23b08f0a396e9e6b5555562c7f0052e932e), with neither amount revealed **[C]**.

**Mitigation for the demo:** a second project-controlled wallet joins the same batch with a different amount.

## 8. Browser and hosting

- The WASM files are at most 5.1 MB **[S]**, below the [25 MiB Cloudflare Pages limit](https://developers.cloudflare.com/pages/platform/limits/).
- COOP/COEP headers are optional. They enable multi-threaded encryption; without them the SDK runs single-threaded **[D]**.
- Vite's dev-mode pre-bundling can break the SDK's encryption worker. The documented fix is the `offloadWorker` option **[D]** ([web transport](https://docs.zama.org/protocol/sdk/api-references/sdk/relayerweb)).
- A Content Security Policy must allow the key storage host that the relayer's `/v2/keyurl` returns, currently `https://zama-mpc-testnet-public-efd88e2b.s3.eu-west-1.amazonaws.com` **[C]**.

## 9. Open questions

| # | Question | Resolved by |
| --- | --- | --- |
| 1 | ~~How long does encryption take in a browser, single-threaded?~~ **Answered:** 8 to 11 seconds in three runs, including the relayer proof (headless Chrome, development machine). The two real deposits took 10.3 and 9.9 seconds | First deposit |
| 2 | ~~Does the SDK worker run under our Vite version without `offloadWorker`?~~ **Answered:** yes, under Vite 8.4.2 in development and production builds | Milestone 2 |
| 3 | ~~Do the latest wagmi 3, React 19 and Vite 8 work together with the SDK?~~ **Answered:** yes for connecting, signing a permit and encrypting. Minting, wrapping and depositing also work with a real wallet | First deposit |
| 4 | How many wallet prompts does a first deposit show? Expected: mint, approve, wrap, permit, join | First deposit |
| 5 | ~~Does the relayer independently reject an unauthorized request that bypasses the SDK check?~~ **Answered:** yes, with `not_allowed_on_host_acl`. See section 6 | Milestone 5 |
| 6 | Will the keeper be running during the recording? Every step has a manual fallback | Milestone 4 |
| 7 | Is the public RPC reliable enough? `eth_getLogs` timed out on 5,400-block ranges during this research | Narrow scans work: 2,000 blocks filtered by the batcher took under 0.3 seconds. The app scans from the dispatch block only |

## Sources

- SDK: [repository at v3.9.2](https://github.com/zama-ai/sdk/tree/v3.9.2), [documentation](https://docs.zama.org/protocol/sdk), [vault guide](https://docs.zama.org/protocol/sdk/vaults/deposits), [vault UI guide](https://docs.zama.org/protocol/sdk/vaults/building-a-ui)
- Vaults: [documentation](https://docs.zama.org/protocol/confidential-vault), [Sepolia quickstart](https://docs.zama.org/protocol/confidential-vault/build/getting-started), [batch lifecycle](https://docs.zama.org/protocol/confidential-vault/understand/batch-lifecycle), [batcher interface](https://docs.zama.org/protocol/confidential-vault/reference/batcher-interface)
- Verified contract source: [deposit batcher](https://eth-sepolia.blockscout.com/address/0x5964855395836727Cf62E32d534B54Ccd855eB03?tab=contract), [cUSDC implementation](https://eth-sepolia.blockscout.com/address/0xAe37b998d453E1FaBE85DD46cf04295ca4A3af04?tab=contract), [USDCMock](https://eth-sepolia.blockscout.com/address/0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF?tab=contract)
