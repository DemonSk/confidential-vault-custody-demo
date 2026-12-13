# Halverd Custody × Zama: Confidential Vault Integration

> **Hosted application:** _pending deployment_
> **Presentation video:** _pending recording_

A web application that lets an institutional custody customer deposit stablecoins into a yield vault on Ethereum Sepolia while keeping the individual deposit amount and position encrypted on-chain.

**Status:** a minimal live mode runs locally, and a test run has taken two wallets' deposits through settlement in Sepolia batch 2212. The demo page works and currently replays that test run. The final recorded run and deployment are pending. See [PLAN.md](PLAN.md).

| Document | Contents |
| --- | --- |
| [RESEARCH.md](RESEARCH.md) | Verified technical findings, with evidence and open questions |
| [APPROACH.md](APPROACH.md) | Decisions, risks, SDK feedback and AI usage |
| [PLAN.md](PLAN.md) | Milestones, acceptance criteria and presentation outline |

## The partner

**Halverd Custody** is a fictional institutional digital asset custodian. Its customers are funds, corporate treasuries and market makers. The name was checked against existing companies and is used only for this demonstration.

## Problem and solution

Halverd customers want to earn yield on idle stablecoins. On a public blockchain, a normal vault deposit publishes the customer's address, exact amount and resulting position to competitors and counterparties.

With Zama confidential vaults, the customer encrypts the amount in the browser. Deposits are pooled into a batch, and only the batch total is decrypted and sent to the vault. Each customer receives encrypted vault shares that only they can decrypt.

## Two modes

**Live mode** requires a Sepolia wallet. The user mints test USDC, shields it into confidential cUSDC, submits an encrypted deposit, follows the batch to settlement, and decrypts the resulting shares. A second wallet then tries to decrypt the same value and is refused.

Decryption sends no transaction, so a refusal never appears on Etherscan by itself. The Decrypt tab offers two on-chain proofs instead:

- **The permission, read on Etherscan.** Decryption depends on the ACL's `persistAllowed(handle, account)`. Etherscan's Read as Proxy tab on the ACL returns `true` for the owner and `false` for the other wallet.
- **A transfer attempt that fails on-chain.** The other wallet asks the share contract to transfer the owner's encrypted shares to itself. The contract reverts with `ERC7984UnauthorizedUseOfEncryptedAmount`. The app simulates the call first and sends it only if it fails with exactly that error, so no shares can move. This proves the same ACL rule, but for using a value, not decrypting it.

**Demo mode** requires no wallet. It replays one completed Sepolia deposit from recorded data. Every on-chain step links to its real transaction. No data is simulated.

## Deposit lifecycle

| Step | Performed by | Amount visible on-chain? |
| --- | --- | --- |
| 1. Mint test USDC | Customer | Yes |
| 2. Shield USDC into cUSDC | Customer | Yes |
| 3. Encrypt the deposit amount | Customer's browser | Never leaves the browser unencrypted |
| 4. Join the deposit batch | Customer | **No** |
| 5. Dispatch and settle the batch, about hourly | Zama keeper | Only the batch total |
| 6. Receive confidential shares | Zama keeper | **No** |
| 7. Decrypt shares | Customer | **No**, only the customer sees the value |

## Who can decrypt what

Each contract that produces an encrypted value grants access to it on Zama's access control list (ACL, `0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D`). The ACL logs every grant as an `Allowed` or `AllowedForDecryption` event. The app records these events from each receipt, and the demo shows them step by step. In the test run:

| Encrypted value | Access granted to | Granted by, in which transaction | How and when it is decrypted |
| --- | --- | --- | --- |
| Deposit amount | The customer, and the batch contract | Batch contract, in the deposit | The customer, at any time, with a free signature. Zama's network checks the ACL, then re-encrypts the value for the customer's browser |
| Batch total | Anyone, plus the batch and cUSDC contracts | cUSDC contract, in the dispatch | Anyone, from dispatch onwards. The decrypted total and its proof are checked on-chain in the finalize transaction |
| Shares received | The customer, plus the batch and share contracts | Share contract, in the claim | The customer, at any time, with a free signature |

Contracts on the list can calculate with a value, but never see the amount. A wallet that is not on the list is refused, both by the SDK and, independently, by Zama's relayer.

## Confidentiality: guarantees and limits

**Encrypted:** each customer's deposit amount, batch position, shares received, and confidential balances.

**Public:** wallet addresses, timing, the chosen vault, shielded amounts, each batch's total, and the exchange rate.

**Limits to be aware of:**

- **A batch with one depositor reveals that deposit,** because the batch total is public. This is common on Sepolia, where activity is low. The demo uses a second project-controlled wallet in the same batch.
- **Shielding just before depositing hints at the amount,** because the shielded amount is public. Shielding in advance avoids this.
- **Depositing into a single vault reveals which vault was chosen.** Zama's multi-vault router can hide this; it is outside the scope of this demo.
- This is confidentiality of amounts, not anonymity of participants.

## Architecture

```mermaid
flowchart LR
    subgraph App["Static web app (Cloudflare Pages)"]
        Live["Live mode<br/>React · Wagmi · Viem"]
        Demo["Demo mode<br/>recorded data"]
        SDK["Zama SDK<br/>local encryption and decryption"]
        Live --> SDK
    end
    subgraph Sepolia["Ethereum Sepolia"]
        Token["cUSDC"] --> Batcher["Deposit batcher"]
        Batcher --> Vault["ERC-4626 vault"]
        Batcher --> Share["cShare"]
        ACL["ACL: who may decrypt"]
    end
    SDK <--> Relayer["Zama relayer<br/>Gateway · KMS"]
    Live -->|wallet transactions| Token
    SDK -->|permission check| ACL
    Keeper["Zama keeper"] -->|dispatch, settle, claim| Batcher
```

There is no project backend. The Sepolia relayer needs no API key. A mainnet deployment would need a small server-side proxy to protect one.

## Technology

| Area | Choice |
| --- | --- |
| Application | React, TypeScript, Vite |
| Blockchain | Viem, Wagmi |
| Confidentiality | `@zama-fhe/sdk` and `@zama-fhe/react-sdk` 3.9.2 |
| Network | Ethereum Sepolia (`11155111`) |
| Hosting | Cloudflare Pages |

## Setup

Requirements: Node.js 22.12 or later, a browser wallet, and Sepolia ETH for gas.

```bash
npm ci
cp .env.example .env.local   # optional: set your own Sepolia RPC endpoint
npm run dev                  # http://localhost:5173
```

| Page | Contents |
| --- | --- |
| `/` | Recorded demo. Needs no wallet and makes no blockchain, relayer or SDK requests |
| `/live` | Live deposit on Sepolia with your own wallet. The wallet button at the top right connects, switches account and disconnects |
| `/live#decrypt` | Decrypt your shares, try another wallet's shares and be refused, check the permission on Etherscan, and optionally send a transfer attempt that fails on-chain |
| `/live?record` | Recording mode for the person recording the demo run: amounts decrypted there are saved as voluntarily disclosed demo data, and the readiness check and Export JSON are shown. It lasts for the browser tab's session; `/live?record=off` ends it |

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Type check |
| `npm test` | Unit tests |
| `npm run build` | Type check and production build |
| `npm run preview` | Serve the production build locally |

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SEPOLIA_RPC_URL` | No | Sepolia RPC endpoint. It is compiled into the public bundle, so never use an unrestricted key |

Use test wallets that never held real funds. The application never asks for a private key. The SDK's decryption key and signed permits stay in memory, so a page reload asks for one new signature.

**Transaction record.** The app saves each transaction's public data in the browser's local storage and exports it as JSON. Decrypted values are saved only in recording mode (`/live?record`), which the person recording the demo opens on purpose: every amount the wallet decrypts there goes into a separate section marked as voluntarily disclosed. Visitors on `/live` never have amounts saved, and do not see the export tools.

**Replacing the recorded demo.** The demo reads one file, `src/demo/run.json`, which is an unedited export from the live page. Under the transaction list, the live page shows what a recording still needs. When nothing is missing:

```bash
cp path/to/export.json src/demo/run.json
npm test
```

## Verified reference

**SDK version:** 3.9.2, the latest stable release on npm as of 2026-12-11.

**Contracts** (vault `steakhouse-usdc-high-yield`, [official list](https://docs.zama.org/protocol/confidential-vault/reference/addresses#sepolia)):

| Contract | Address |
| --- | --- |
| Mock USDC | [`0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF`](https://eth-sepolia.blockscout.com/address/0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF) |
| cUSDC | [`0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639`](https://eth-sepolia.blockscout.com/address/0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639) |
| Deposit batcher | [`0x5964855395836727Cf62E32d534B54Ccd855eB03`](https://eth-sepolia.blockscout.com/address/0x5964855395836727Cf62E32d534B54Ccd855eB03) |
| cShare | [`0x9A4Ae4951A756B4742ba3a330911af6c1502eA70`](https://eth-sepolia.blockscout.com/address/0x9A4Ae4951A756B4742ba3a330911af6c1502eA70) |
| ERC-4626 vault | [`0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74`](https://eth-sepolia.blockscout.com/address/0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74) |
| ACL | [`0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D`](https://eth-sepolia.blockscout.com/address/0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D) |

**Test run transactions** (2026-12-11, batch 2212). These are a rehearsal. The final run, made while recording the presentation, will replace them and supply the demo mode data. Wallet 1 was funded manually before the app existed. Every other wallet transaction was sent from the app.

| Step | Wallet 1 | Wallet 2 |
| --- | --- | --- |
| Mint | [`0x8a6c…6848`](https://sepolia.etherscan.io/tx/0x8a6ca4f88b3b11c5c33776e4ef0cccebce4817096160fc3f0a698b58b7e06848) | [`0x2443…c032`](https://sepolia.etherscan.io/tx/0x24432635bd8b5b1eaf40e67515feb56f2e783004ee2016891a379bfed652c032) |
| Approve | [`0xc8b8…a2a4`](https://sepolia.etherscan.io/tx/0xc8b83535d074adf303c2803f37c9211cf225cc6e2b36358f7434c36b92dea2a4) | [`0xf589…9482`](https://sepolia.etherscan.io/tx/0xf58912c18cabfd9370f79bde92531c6e7964b2c3fbbd7f993099e2afcc319482) |
| Shield (wrap) | [`0x055a…811c`](https://sepolia.etherscan.io/tx/0x055ad8d33f3e4ad507bbea134929e8fedc1f15cfd82bdf65242826ac9f10811c) | [`0x8e3d…c98e`](https://sepolia.etherscan.io/tx/0x8e3da61097187c7b9d2e0a981e2bd41445274213a8bdd9aa2d3ead89387ac98e) |
| Join batch | [`0x8f91…d169`](https://sepolia.etherscan.io/tx/0x8f91b4c30d4ba35b9bf0e8cffba692373dd91cf4e167e1f0dd7ea676d8b1d169) | [`0x5b39…beda`](https://sepolia.etherscan.io/tx/0x5b39a0a1ae8bd119279ca9e48db46f1846066d64bfbf44d87def6bb6a876beda) |
| Dispatch (both wallets) | [`0x1a6b…c001`](https://sepolia.etherscan.io/tx/0x1a6b649958624156dd15c3c893b3ae51f3e112f83c962790d34c0eb44ebcc001) | same |
| Finalize (both wallets) | [`0xaf9a…8632`](https://sepolia.etherscan.io/tx/0xaf9a9fde04e8ade9b122b6c5e2af9b993e0cb4350db6276f1b1ec8827ea88632) | same |
| Claim (both wallets) | [`0x8a19…588a`](https://sepolia.etherscan.io/tx/0x8a19c50911b34060b2ee2adfd240c845ed0f6feac645c411730667c38f9d588a) | same |
