# Halverd Custody × Zama: Confidential Vault Integration

> **Hosted application:** https://halverd-custody-demo.pages.dev (recorded demo) · [/live](https://halverd-custody-demo.pages.dev/live) (live on Sepolia)
>
> The site is new, so MetaMask may show a phishing warning for it. The recorded demo needs no wallet; for the live page, Rabby showed no warning.

A web application that lets an institutional custody customer deposit stablecoins into a yield vault on Ethereum Sepolia while keeping the individual deposit amount and position encrypted on-chain.

**Status:** deployed. The demo page replays the final run, recorded on 13 December 2026: two wallets' deposits settled together in Sepolia batch 2260. See [PLAN.md](PLAN.md).

| Document | Contents |
| --- | --- |
| [RESEARCH.md](RESEARCH.md) | Verified technical findings, with evidence and open questions |
| [APPROACH.md](APPROACH.md) | Decisions, risks, SDK feedback and AI usage |
| [PLAN.md](PLAN.md) | Milestones, acceptance criteria and presentation outline |

## The partner, and what was adapted for them

**Halverd Custody** is a fictional institutional digital asset custodian. Its customers are funds, corporate treasuries and market makers. The name was checked against existing companies and is used only for this demonstration.

What was adapted for Halverd, and why:

- **Amounts are hidden; identities are not, and the app says so.** A fund or treasury mostly needs its position sizes and the size of its moves kept from competitors and counterparties. Confidential vaults hide amounts, but addresses, timing and the chosen vault stay public. Every step of the demo shows both columns, "Everyone sees" and "The customer sees", so no customer is surprised by what is public.
- **Two depositors share the recorded batch.** The batch total is decrypted publicly, so a batch with a single depositor reveals that deposit. The recorded run puts a second wallet in the same batch, and [the limits section](#confidentiality-guarantees-and-limits) explains why.
- **Who can decrypt each value is shown, not just claimed.** A custodian's risk and compliance teams ask this first. For every encrypted value, the demo lists the access grants recorded on-chain and the transaction that made them, shows a second wallet being refused, and explains how to check the same permission on Etherscan.
- **It speaks Halverd's language.** Deposit, settle and shares replace protocol terms, and "encrypted reference" replaces "handle". The technical detail sits one click away, in the Etherscan links.
- **A browser wallet stands in for Halverd's signer.** In production, Halverd's customers would not hold a wallet. Halverd's custody infrastructure would sign the deposit from an address Halverd controls, so Halverd's address, not the customer's, would receive the shares and hold the decryption right on the access list. Halverd's backend would sign the decryption request itself, Zama's network would still check the access list, and each customer would simply see their balance in Halverd's app. If Halverd pooled customers in one omnibus address, the chain would show only Halverd's total, and Halverd's own records would split it between customers. The demo uses a browser wallet instead, so that every transaction is the presenter's own and can be checked on Etherscan. A custody backend, with its key management, gas funding and abuse protection, is outside the scope of this assignment.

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

Each contract that produces an encrypted value grants access to it on Zama's access control list (ACL, `0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D`). The ACL logs every grant as an `Allowed` or `AllowedForDecryption` event. The app records these events from each receipt, and the demo shows them step by step. In the recorded run:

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

**Transaction record.** The live page saves each transaction's public data in the browser's local storage, so the history survives a reload. It never saves keys, signatures or decrypted amounts.

**The recorded demo.** The demo reads one file, `src/demo/run.json`. It is the unedited export of the final run, also kept as [`transactions/sepolia-vault-run-2026-12-13T18-13-34.json`](transactions/sepolia-vault-run-2026-12-13T18-13-34.json). It was made with a recording mode of the live page, which saved the amounts the wallets decrypted in a separate section marked as voluntarily disclosed, and exported the record as JSON. That mode was removed after the final run so that visitors never see it. It is in the git history up to commit `d8a2404`. A unit test checks that the file fills every step of the demo.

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

**Final run transactions** (13 December 2026, batch 2260). The customer is a new wallet; every one of its transactions was sent from the app. The second depositor is the first wallet from an earlier rehearsal (batch 2212, kept in [`transactions/`](transactions/)), and it deposited cUSDC it already held.

| Step | Sent by | Transaction |
| --- | --- | --- |
| Mint 10,000 test USDC | Customer `0x4558…cc5a` | [`0x1bb1…60b4`](https://sepolia.etherscan.io/tx/0x1bb1b3df191041421eb9b420babd7b8a4f87ca55609eaacdddadaba61ece60b4) |
| Approve the wrap | Customer | [`0xe0c4…1cdf`](https://sepolia.etherscan.io/tx/0xe0c4407199d805eab5f6db8042f865fbc5b5c82bf9a04f5c6788d95273fa1cdf) |
| Wrap 5,000 USDC into cUSDC | Customer | [`0x7a00…fc48`](https://sepolia.etherscan.io/tx/0x7a00b5f9eda159da59cdaffac77e3459b1d727b762f8c3f984de8135d752fc48) |
| Encrypted deposit into batch 2260 | Customer | [`0x5e2f…bd81`](https://sepolia.etherscan.io/tx/0x5e2fb066e07f1ffcaa30fde64c735000abb3efac1b68c9fda9a13424d2ffbd81) |
| Encrypted deposit into batch 2260 | Second depositor `0x6BC9…07eA` | [`0xf339…24cb`](https://sepolia.etherscan.io/tx/0xf3399caa0c6baac60b0512ca856fd985ca9f2c4a6b9bc8bf56242632459f24cb) |
| Close the batch (dispatch) | Zama's settlement service `0xA90b…78B7` | [`0x8c06…1a31`](https://sepolia.etherscan.io/tx/0x8c069f1fe431c2da7d3e959fe3ec2954a19f0aa1eac36a4d832505df02181a31) |
| Invest the batch total, 12,500 USDC (finalize) | Zama's settlement service `0x974b…f828` | [`0x8f5e…43a1`](https://sepolia.etherscan.io/tx/0x8f5e545db9164e517082879b298e1b8644c225bfd1e739588056da65a94a43a1) |
| Deliver both wallets' shares (claim) | Zama's settlement service `0xA90b…78B7` | [`0x63a8…7fbe`](https://sepolia.etherscan.io/tx/0x63a8eda4548ed33b1627d6b9b117cd7ca9947ee17f4e5b8cdb8b4995d77f7fbe) |

The refusals are not transactions: each wallet asked Zama's network to decrypt the other's shares, and both requests were refused (`NOT_ENTITLED`). The export records them with the on-chain permissions read at the time.

**Voluntarily disclosed demo data.** These amounts are encrypted on-chain. The wallet owners decrypted them and chose to publish them for this demo: the customer deposited 2,500 cUSDC and received 2,500 vault shares; the second depositor deposited 10,000 cUSDC.
