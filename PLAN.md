# Plan

**Run strategy:** the batch 2212 deposits are a rehearsal. The final run starts from scratch while recording the presentation, and demo mode is published from that run. Demo mode is built against the rehearsal export first, so the final export only replaces one data file. Deployment comes last, with both the live page and the demo page.

Target: about **five focused hours**, excluding batch waiting time.

**Priority: submit the first deposit as early as possible.** Sepolia batches settle about once per hour, so milestones 4 to 8 depend on a deposit being in flight.

| # | Milestone | Estimate | Depends on |
| --- | --- | --- | --- |
| 1 | Research and environment preparation | 20 min remaining | None |
| 2 | Minimal live frontend | 45 min | 1 |
| 3 | First successful Sepolia deposit | 30 min | 2 |
| 4 | Batch settlement and share decryption | 30 min + up to 70 min waiting | 3 |
| 5 | Access control and unauthorized decryption | 20 min | 4 |
| 6 | Institutional dashboard improvements | 40 min | 3 (build while waiting) |
| 7 | Recording actual transaction data | 20 min | 4, 5 |
| 8 | Wallet-free demo mode | 40 min | 7 |
| 9 | Deployment and documentation | 30 min | 6, 8 |
| 10 | Presentation recording and final review | 25 min + batch wait | 9 |

---

## 1. Research and environment preparation

- [x] Identify the latest stable SDK and read its source at the release tag
- [x] Verify the vault contracts, permissions and batch timing on Sepolia
- [x] Document findings and open questions
- [x] Create two dedicated Sepolia test wallets: A (customer) and B (second depositor and unauthorized viewer)
- [x] Fund both with Sepolia ETH
- [ ] Choose a Sepolia RPC endpoint

**Outcome:** everything needed for the first transaction is ready.

**Acceptance criteria**
- Both wallets hold at least 0.02 Sepolia ETH. The 0.005 the official quickstart recommends was not enough: wallet 2 spent 0.0063 on its four transactions at 1.5 gwei
- Neither wallet has ever held real funds

## 2. Minimal live frontend

- [x] Scaffold React, TypeScript and Vite
- [x] Install exact versions of the Zama SDK packages, Wagmi, Viem and TanStack Query
- [x] Configure Wagmi, the Zama `sepolia` preset and `ZamaProvider`
- [x] Add wallet connection and a Sepolia network check
- [x] Define the vault once with `defineVault`
- [x] Add plain buttons: mint, shield, deposit
- [x] Confirm the encryption worker starts. It does under Vite 8.4.2, in development and in the production build, so `offloadWorker` is not needed

**Outcome:** an unstyled page that can perform a deposit.

**Acceptance criteria**
- Type check and production build pass
- The wallet connects, and the app prompts for Sepolia when on another network
- The SDK initializes without console errors

## 3. First successful Sepolia deposit

_The app supports every step below, and the settlement steps of milestone 4. Items are ticked only after the real run._

- [x] Mint and shield test USDC with wallet A (done manually, before the app existed)
- [x] Deposit an amount that differs from the public wrapped amount
- [x] Save the transaction hash when submitted, and the batch reference when confirmed, to local storage
- [x] With wallet B, deposit a different amount into the **same batch** (2212)
- [ ] Handle `VaultJoinUnconfirmedError` without offering a retry
- [ ] Record encryption time and the number of wallet prompts

**Outcome:** two encrypted deposits in one live batch.

**Acceptance criteria**
- Both `Joined` events show the same batch ID
- The deposited amount does not appear in the join transaction
- The batch reference survives a page reload

## 4. Batch settlement and share decryption

- [x] Track the batch with `useBatch`, with a view for every state
- [x] Show the earliest dispatch time, worded as "at the earliest"
- [ ] Offer manual claim when the keeper is late
- [x] Request one decryption permit covering cUSDC, the batcher and cShare
- [x] Decrypt wallet A's shares, started by a click. Both wallets showed the expected amounts

**Outcome:** a complete deposit lifecycle.

**Acceptance criteria**
- The batch reaches `Finalized` and the shares arrive
- Decrypted shares equal `deposit × exchange rate`, using the on-chain rate precision
- The public batch total differs from wallet A's deposit

## 5. Access control and unauthorized decryption

- [x] Read `persistAllowed` on the ACL for wallet A, wallet B and an unrelated address
- [x] With wallet B, try to decrypt wallet A's share balance
- [x] Show the `NotEntitledError` and the on-chain ACL result side by side
- [x] Optional: bypass the SDK check and confirm that the relayer refuses on its own
- [x] Record the ACL grants from each receipt and show who may decrypt each value in the demo
- [x] Decrypt tab with a short intro, its own authorize button, and two collapsible proofs: an Etherscan `persistAllowed` check and an optional transfer attempt that reverts on-chain

**Outcome:** proof that access is controlled by the blockchain, not by the interface.

**Acceptance criteria**
- Wallet A can decrypt the value; wallet B cannot decrypt **the same handle**
- The refusal is a typed `NOT_ENTITLED` error, not a generic failure or a cached value

## 6. Institutional dashboard improvements

- [x] Apply Halverd Custody branding and a clear step-by-step layout
- [x] Mark every value as public, encrypted or decrypted
- [x] Never show an undecrypted value as `0`
- [x] Write clear messages for a rejected signature, wrong network and missing permission
- [x] Say "queued" after a deposit, not "deposited"
- [x] State that the app runs on a testnet and shows no yield

**Outcome:** an interface a product manager can follow without narration.

**Acceptance criteria**
- Each step explains what is public and what is encrypted
- The main flow works with a keyboard and at laptop and mobile widths

## 7. Recording actual transaction data

- [x] Add a way to clear the saved record, so the final run starts with an empty history
- [x] Make the final run from scratch and export it (batch 2260: a new customer wallet, plus the rehearsal's first wallet as the second depositor)
- [x] Fetch all eight transaction receipts by hash
- [x] Record hashes, blocks, timestamps, senders, handles, the batch total and the exchange rate
- [x] Recording mode (`/live?record`): amounts decrypted there are saved as voluntarily disclosed demo data. Removed after the final run; last in commit `d8a2404`
- [x] Record wallet A's decrypted deposit and shares in recording mode
- [x] Record the unauthorized result, including the ACL reads
- [x] Add the transaction hashes to the README

**Outcome:** one JSON file that fully describes the real deposit.

**Acceptance criteria**
- Every hash opens on the block explorer and matches the recorded step
- The file contains no keys, permits, signatures or simulated values

## 8. Wallet-free demo mode

- [x] Build a step-by-step replay from one recorded file, using the rehearsal export until the final one exists
- [x] Replace the rehearsal export with the final run
- [x] Link each on-chain step to its transaction
- [x] Explain encryption, access control, settlement and decryption in plain language
- [x] Label the data as recorded, with its date
- [x] Load the Zama SDK only in live mode

**Outcome:** anyone can follow the deposit in a browser.

**Acceptance criteria**
- Works in a private window with no wallet extension
- Makes no wallet, relayer or SDK requests

## 9. Deployment and documentation

- [x] Deploy one site to Cloudflare Pages with a live page (connect, mint, wrap, deposit, decrypt) and a demo page
- [ ] Repeat a live deposit on the deployed site
- [ ] Optional: add a Content Security Policy that includes the RPC, relayer and FHE key storage hosts
- [ ] Replace every pending section in the README
- [ ] Complete the friction and AI sections in APPROACH.md

**Outcome:** a public application with accurate documentation.

**Acceptance criteria**
- Both modes work at the hosted URL
- Setup instructions work from a fresh clone
- No secrets exist in the repository or the built files

## 10. Presentation recording and final review

- [ ] Check the batch timing, then join a few minutes before dispatch becomes possible
- [x] Record the presentation
- [ ] Add the video link to the README
- [ ] Review the repository as if seeing it for the first time

**Outcome:** the submission is complete.

**Acceptance criteria**
- The video is at most eight minutes and the cut is clearly announced
- All links work from a signed-out browser

---

## Presentation outline (8 minutes)

Audience: Halverd Custody product managers, business stakeholders and engineers. Lead with the customer outcome, then explain the technology.

| Time | Section | Key message |
| --- | --- | --- |
| 0:00–0:50 | 1. Customer problem | A public vault deposit shows competitors a customer's size and strategy |
| 0:50–1:45 | 2. Zama's solution | Amounts are encrypted before they leave the browser, and only batch totals are revealed |
| 1:45–3:15 | 3. Live deposit | Shield, encrypt and submit. Show that the amount is missing from the transaction |
| 3:15–4:15 | 4. Encryption and access control | The blockchain records who may decrypt each value |
| 4:15–5:00 | 5. Batch settlement | Announce the recording cut. Show the public total and the private individual amounts |
| 5:00–5:45 | 6. Authorized decryption | The customer signs once, without gas, and sees their shares |
| 5:45–6:30 | 7. Unauthorized decryption | Another wallet requests the same value and is refused, matching the on-chain permission |
| 6:30–8:00 | 8. Demo mode and business value | Anyone can review the real transactions. Close with limitations and next steps for Halverd |

**State openly:** addresses and timing are public, a batch with one depositor reveals its amount, and the testnet shows no yield.

**Prepare answers for:** mainnet requirements (relayer API key, daily batches), signing with HSMs, auditor access through delegated decryption, and the trust assumptions of the KMS.
