# Atlas Custody × Zama: Confidential Vault Integration

> **Hosted application:** _pending deployment_
> **Presentation video:** _pending recording_

A web application that lets an institutional custody customer deposit stablecoins into a yield vault on Ethereum Sepolia while keeping the individual deposit amount and position encrypted on-chain.

**Status:** research and planning complete. The application is not implemented yet. See [PLAN.md](PLAN.md).

| Document | Contents |
| --- | --- |
| [RESEARCH.md](RESEARCH.md) | Verified technical findings, with evidence and open questions |
| [APPROACH.md](APPROACH.md) | Decisions, risks, SDK feedback and AI usage |
| [PLAN.md](PLAN.md) | Milestones, acceptance criteria and presentation outline |

## The partner

**Atlas Custody** is a fictional institutional digital asset custody platform, inspired by Fireblocks. Its customers are funds, corporate treasuries and market makers. This project is not affiliated with Fireblocks and does not integrate with it.

## Problem and solution

Atlas customers want to earn yield on idle stablecoins. On a public blockchain, a normal vault deposit publishes the customer's address, exact amount and resulting position to competitors and counterparties.

With Zama confidential vaults, the customer encrypts the amount in the browser. Deposits are pooled into a batch, and only the batch total is decrypted and sent to the vault. Each customer receives encrypted vault shares that only they can decrypt.

## Two modes

**Live mode** requires a Sepolia wallet. The user mints test USDC, shields it into confidential cUSDC, submits an encrypted deposit, follows the batch to settlement, and decrypts the resulting shares. A second wallet then tries to decrypt the same value and is refused.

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

**Transaction record.** The app saves each transaction's public data in the browser's local storage and exports it as JSON. Decrypted values are added only when the user chooses to disclose them, in a separate section marked as voluntarily disclosed.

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

**Project transactions:** _none yet. To be filled in from the actual run._

| Step | Transaction |
| --- | --- |
| Mint | _pending_ |
| Approve | _pending_ |
| Shield (wrap) | _pending_ |
| Join batch | _pending_ |
| Dispatch | _pending_ |
| Finalize | _pending_ |
| Claim | _pending_ |
