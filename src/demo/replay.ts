import type { Address, Hex } from "viem";
import { formatAmount } from "../lib/format";
import type {
  AccessCheck,
  BatchRecord,
  DisclosedValue,
  RecordedEvent,
  TransactionRecord,
  TransactionType,
} from "../records/types";

// Turns an exported run into the demo's steps. Every figure comes from the file. A value that was
// not recorded or disclosed is shown as such and never filled in.

/** The part of an export the replay needs. `accessChecks` is absent in older exports. */
export interface ExportedRun {
  exportedAt: string;
  vault: { contracts: { depositBatcher: Address; cShare: Address } };
  transactions: TransactionRecord[];
  batches: BatchRecord[];
  accessChecks?: AccessCheck[];
  voluntarilyDisclosedDemoData: { values: DisclosedValue[] };
}

export type Cell =
  | { kind: "plain"; text: string }
  | { kind: "sealed"; handle: Hex }
  | { kind: "opened"; text: string }
  /** The owner can read it, but chose not to publish it in this recording. */
  | { kind: "undisclosed" }
  | { kind: "missing" };

export interface Fact {
  id: string;
  label: string;
  everyone: Cell;
  owner: Cell;
}

export interface ReplayStep {
  id: string;
  /** Short name for the step list. */
  name: string;
  title: string;
  text: string;
  facts: Fact[];
  transactions: TransactionRecord[];
  /** A request by another wallet that was refused. It happens off-chain, so it is no ledger fact. */
  refusal?: AccessCheck;
}

export interface Replay {
  customer: Address;
  otherWallets: Address[];
  batchId: string;
  recordedAt: string;
  steps: ReplayStep[];
}

const DECIMALS = 6;
const MISSING: Cell = { kind: "missing" };
const plain = (text: string): Cell => ({ kind: "plain", text });
const sealed = (handle: Hex | undefined): Cell => (handle ? { kind: "sealed", handle } : MISSING);

const usdc = (value: string | undefined): Cell =>
  value === undefined ? MISSING : plain(`${formatAmount(BigInt(value), DECIMALS)} USDC`);

const event = (
  tx: TransactionRecord | undefined,
  name: string,
  matches: (item: RecordedEvent) => boolean = () => true,
) => tx?.events.find((item) => item.name === name && matches(item));

interface Parts {
  customer: Address;
  batchId: string;
  own: (type: TransactionType) => TransactionRecord | undefined;
  settlement: (type: TransactionType) => TransactionRecord | undefined;
  batch: BatchRecord | undefined;
  otherWallets: Address[];
  depositHandle: Hex | undefined;
  shareHandle: Hex | undefined;
  disclosedDeposit: DisclosedValue | undefined;
  disclosedShares: DisclosedValue | undefined;
  refusal: AccessCheck | undefined;
}

function partsFor(run: ExportedRun, deposit: TransactionRecord): Parts {
  const customer = deposit.sender as Address;
  const batchId = deposit.batchId as string;
  const { depositBatcher, cShare } = run.vault.contracts;
  const confirmed = run.transactions.filter((tx) => tx.status === "confirmed");
  const ofBatch = confirmed.filter((tx) => tx.batchId === batchId);
  const byCustomer = (item: RecordedEvent) => item.args.account === customer;
  const claim = ofBatch.find((tx) => event(tx, "Claimed", byCustomer));
  const refusal = run.accessChecks?.find(
    (check) =>
      check.owner === customer && check.requester !== customer && check.outcome === "refused",
  );
  const depositHandle = deposit.handles.find((item) => item.event === "Joined")?.handle;
  const disclosed = run.voluntarilyDisclosedDemoData.values.filter(
    (item) => item.account === customer,
  );

  return {
    customer,
    batchId,
    own: (type) => confirmed.find((tx) => tx.type === type && tx.sender === customer),
    settlement: (type) => (type === "claim" ? claim : ofBatch.find((tx) => tx.type === type)),
    batch: run.batches.find(
      (item) => item.batchId === batchId && item.batcher === depositBatcher,
    ),
    otherWallets: [
      ...new Set(
        ofBatch
          .filter((tx) => tx.type === "deposit" && tx.sender !== null && tx.sender !== customer)
          .map((tx) => tx.sender as Address),
      ),
    ],
    depositHandle,
    shareHandle: event(claim, "Claimed", byCustomer)?.args.amount as Hex | undefined,
    disclosedDeposit: disclosed.find((item) => item.handle === depositHandle),
    disclosedShares: disclosed.findLast((item) => item.contract === cShare),
    refusal,
  };
}

/** What a complete demo still needs, in words the person recording it can act on. */
function gapsOf(parts: Parts): string[] {
  const gaps: string[] = [];
  const need = (present: unknown, gap: string) => {
    if (!present) gaps.push(gap);
  };
  need(parts.own("mint"), "Mint test USDC in the app");
  need(parts.own("approve") && parts.own("wrap"), "Wrap USDC in the app");
  need(parts.otherWallets.length > 0, "Deposit from a second wallet into the same batch");
  need(
    parts.settlement("dispatch") && parts.settlement("finalize") && parts.settlement("claim"),
    "Wait for settlement until the shares are delivered",
  );
  need(parts.disclosedDeposit, "Disclose the deposit amount");
  need(parts.disclosedShares, "Disclose the vault shares");
  need(parts.refusal, "Let the second wallet try to decrypt these shares");
  return gaps;
}

/** Picks the deposit with the most complete recording as the customer's story. */
function choose(run: ExportedRun) {
  return run.transactions
    .filter((tx) => tx.type === "deposit" && tx.status === "confirmed" && tx.sender && tx.batchId)
    .map((deposit) => {
      const parts = partsFor(run, deposit);
      return { deposit, parts, gaps: gapsOf(parts) };
    })
    .sort((a, b) => a.gaps.length - b.gaps.length)[0];
}

export function findGaps(run: ExportedRun): { customer: Address | null; gaps: string[] } {
  const best = choose(run);
  return best
    ? { customer: best.parts.customer, gaps: best.gaps }
    : { customer: null, gaps: ["Make a confidential deposit"] };
}

function minutesBetween(from: string | null | undefined, to: string | null | undefined) {
  if (!from || !to) return undefined;
  return Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
}

export function buildReplay(run: ExportedRun): Replay {
  const best = choose(run);
  if (!best) throw new Error("The recorded run has no confirmed deposit.");
  const { deposit, parts } = best;
  const { customer, batchId, batch } = parts;
  const { depositBatcher } = run.vault.contracts;

  const mint = parts.own("mint");
  const wrap = parts.own("wrap");
  const dispatch = parts.settlement("dispatch");
  const finalize = parts.settlement("finalize");
  const claim = parts.settlement("claim");
  const list = (...items: (TransactionRecord | undefined)[]) =>
    items.filter((item): item is TransactionRecord => item !== undefined);

  const opened = (value: DisclosedValue | undefined, unit: string): Cell =>
    value
      ? { kind: "opened", text: `${formatAmount(BigInt(value.value), value.decimals)} ${unit}` }
      : { kind: "undisclosed" };

  const minted = usdc(event(mint, "Transfer")?.args.value);
  const wrapped = usdc(event(wrap, "Wrap")?.args.roundedAmount);
  // The keeper settles several vaults at once, so match this vault's contract.
  const total = usdc(
    event(finalize, "UnwrapFinalized", (item) => item.args.receiver === depositBatcher)?.args
      .cleartextAmount,
  );
  const depositAmount = opened(parts.disclosedDeposit, "cUSDC");
  const shares = opened(parts.disclosedShares, "shares");
  const depositorCount = parts.otherWallets.length + 1;
  const wait = minutesBetween(deposit.blockTimestamp, finalize?.blockTimestamp);
  const seconds = deposit.encryptionMs === null ? null : Math.round(deposit.encryptionMs / 1000);

  const depositFact = (everyone: Cell): Fact => ({
    id: "deposit",
    label: "Vault deposit",
    everyone,
    owner: depositAmount,
  });

  const readShares: Fact = {
    id: "shares",
    label: "Vault shares",
    everyone: sealed(parts.shareHandle),
    owner: claim ? shares : MISSING,
  };

  const steps: ReplayStep[] = [
    {
      id: "mint",
      name: "Fund",
      title: "The customer holds ordinary USDC",
      text: "This is how stablecoins work today. The wallet's address, balance and every transfer are open to competitors and counterparties.",
      facts: [{ id: "mint", label: "USDC received", everyone: minted, owner: minted }],
      transactions: list(mint),
    },
    {
      id: "wrap",
      name: "Wrap",
      title: "Some of it becomes confidential USDC",
      text: "The customer swaps USDC for cUSDC, a token with encrypted balances. The amount going in is still public. What happens to it afterwards is not.",
      facts: [{ id: "wrap", label: "Wrapped into cUSDC", everyone: wrapped, owner: wrapped }],
      transactions: list(parts.own("approve"), wrap),
    },
    {
      id: "encrypt",
      name: "Encrypt",
      title: "The browser encrypts the deposit",
      text: `The customer chooses an amount and the browser encrypts it on the customer's own device${
        seconds === null ? "" : `, which took ${seconds} seconds here`
      }. The readable amount is never sent.`,
      facts: [depositFact(plain("Nothing yet"))],
      transactions: [],
    },
    {
      id: "join",
      name: "Deposit",
      title: "The encrypted deposit goes on-chain",
      text: "The transaction shows who deposited, when, and into which vault. Where the amount would be, it carries an encrypted reference.",
      facts: [depositFact(sealed(parts.depositHandle))],
      transactions: [deposit],
    },
    {
      id: "settle",
      name: "Settle",
      title: "Deposits settle together as one batch",
      text: `${
        wait === undefined ? "" : `After ${wait} minutes, `
      }${wait === undefined ? "Only" : "only"} the batch total was decrypted and invested in the vault. ${
        depositorCount > 1
          ? `${depositorCount} wallets share this total, so it does not show what each one deposited.`
          : "Only one wallet was recorded in this batch, so the total can reveal its deposit."
      }`,
      facts: [{ id: "total", label: "Batch total", everyone: total, owner: total }],
      transactions: list(dispatch, finalize),
    },
    {
      id: "deliver",
      name: "Deliver",
      title: "Vault shares arrive, still encrypted",
      text: "Zama's settlement service sent each customer their vault shares. Everyone can see that shares arrived, but not how many.",
      facts: [
        {
          id: "shares",
          label: "Vault shares",
          everyone: sealed(parts.shareHandle),
          owner: sealed(parts.shareHandle),
        },
      ],
      transactions: list(claim),
    },
    {
      id: "read",
      name: "Read",
      title: "The customer opens their own position",
      text: "One free signature lets the customer's browser decrypt the shares. Nothing is sent on-chain, and the public view does not change.",
      facts: [readShares],
      transactions: [],
    },
    {
      id: "refuse",
      name: "Refuse",
      title: "Another wallet asks, and is refused",
      text: parts.refusal
        ? "A second wallet signed a valid request for the same encrypted shares. The blockchain does not list it as allowed, so the request was refused. The rule lives on-chain, not in this website."
        : "A second wallet can request the same encrypted shares, but the blockchain does not list it as allowed. This recording does not include that attempt.",
      facts: [readShares],
      refusal: parts.refusal,
      transactions: [],
    },
  ];

  return {
    customer,
    otherWallets: parts.otherWallets,
    batchId,
    recordedAt: deposit.blockTimestamp ?? batch?.createdAt ?? run.exportedAt,
    steps,
  };
}

/** The ledger after a step: a later fact replaces an earlier one about the same thing. */
export function factsUpTo(replay: Replay, stepIndex: number): Fact[] {
  const facts = new Map<string, Fact>();
  for (const step of replay.steps.slice(0, stepIndex + 1)) {
    for (const fact of step.facts) facts.set(fact.id, fact);
  }
  return [...facts.values()];
}
