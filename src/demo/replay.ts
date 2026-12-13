import type { Address, Hex } from "viem";
import { formatAmount } from "../lib/format";
import type {
  AccessCheck,
  AccessGrant,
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
  vault: { contracts: { cUsdc: Address; depositBatcher: Address; cShare: Address } };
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

/** One account that may use an encrypted value, and the on-chain grant that allowed it. */
export interface Holder {
  /** `null` for a value that anyone may decrypt. */
  address: Address | null;
  name: string;
  /** Wallets decrypt with a signature. Contracts only calculate with the value. */
  canDecrypt: boolean;
  grantedBy: string;
  grantedIn: TransactionRecord;
}

export interface ValueAccess {
  value: string;
  holders: Holder[];
  /** How and when the value can be decrypted. */
  how: string;
}

export interface ReplayStep {
  id: string;
  /** Short name for the step list. */
  name: string;
  title: string;
  text: string;
  facts: Fact[];
  transactions: TransactionRecord[];
  /** Who may use the encrypted value this step is about. Absent when the run has no grants. */
  access?: ValueAccess;
  /** The permission to look up on Etherscan, as read when the refused request was made. */
  aclCheck?: { handle: Hex; accounts: { label: string; address: Address; allowed: boolean }[] };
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

/** Who sent a transaction, in the words the demo uses. */
export function senderName(replay: Replay, tx: TransactionRecord): string {
  if (tx.sender === replay.customer) return "the customer";
  if (tx.sender && replay.otherWallets.includes(tx.sender as Address))
    return "the second depositor";
  return tx.origin === "keeper" ? "Zama's settlement service" : "another wallet";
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
  /**
   * A refused decryption request: another wallet asking for the customer's shares or, when the
   * recording has none, the customer asking for another depositor's shares.
   */
  refusal: AccessCheck | undefined;
  /** Another wallet's on-chain attempt to move the customer's shares, which failed. */
  transferAttempt: TransactionRecord | undefined;
  /** False for an export made before access grants were recorded. */
  hasGrants: boolean;
}

function partsFor(run: ExportedRun, deposit: TransactionRecord): Parts {
  const customer = deposit.sender as Address;
  const batchId = deposit.batchId as string;
  const { depositBatcher, cShare } = run.vault.contracts;
  const confirmed = run.transactions.filter((tx) => tx.status === "confirmed");
  const ofBatch = confirmed.filter((tx) => tx.batchId === batchId);
  const byCustomer = (item: RecordedEvent) => item.args.account === customer;
  const claim = ofBatch.find((tx) => event(tx, "Claimed", byCustomer));
  const refused = (run.accessChecks ?? []).filter((check) => check.outcome === "refused");
  const otherDepositors = new Set(
    ofBatch.filter((tx) => tx.type === "deposit" && tx.sender !== customer).map((tx) => tx.sender),
  );
  const refusal =
    refused.find((check) => check.owner === customer && check.requester !== customer) ??
    refused.find((check) => check.requester === customer && otherDepositors.has(check.owner));
  const depositHandle = deposit.handles.find((item) => item.event === "Joined")?.handle;
  const disclosed = run.voluntarilyDisclosedDemoData.values.filter(
    (item) => item.account === customer,
  );

  return {
    customer,
    batchId,
    own: (type) => confirmed.find((tx) => tx.type === type && tx.sender === customer),
    settlement: (type) => (type === "claim" ? claim : ofBatch.find((tx) => tx.type === type)),
    batch: run.batches.find((item) => item.batchId === batchId && item.batcher === depositBatcher),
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
    transferAttempt: run.transactions.find(
      (tx) =>
        tx.type === "transferAttempt" && tx.status === "reverted" && tx.attempt?.owner === customer,
    ),
    hasGrants: ofBatch.every((tx) => tx.grants !== undefined),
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
  need(parts.disclosedDeposit, "Decrypt the deposit amount in recording mode");
  need(parts.disclosedShares, "Decrypt the vault shares in recording mode");
  need(parts.refusal, "Let one depositor try to decrypt the other depositor's shares");
  need(parts.hasGrants, "Keep the live page open until it has read the access grants");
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
  const { cUsdc, depositBatcher, cShare } = run.vault.contracts;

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

  const names = new Map<string, string>([
    [customer, "The customer"],
    ...parts.otherWallets.map((address) => [address, "The second depositor"] as const),
    [cUsdc, "The confidential USDC contract"],
    [depositBatcher, "The batch contract"],
    [cShare, "The vault share contract"],
  ]);
  const contractNames = new Set([cUsdc, depositBatcher, cShare] as string[]);
  const confirmed = run.transactions.filter((tx) => tx.status === "confirmed");

  /** Every grant recorded for a handle, one per account, wallets first. */
  const accessTo = (
    handle: Hex | undefined,
    value: string,
    how: string,
  ): ValueAccess | undefined => {
    if (!handle || !parts.hasGrants) return undefined;
    const holders = new Map<string, Holder>();
    for (const tx of confirmed) {
      for (const grant of tx.grants ?? []) {
        const key = grant.grantedTo ?? "anyone";
        if (grant.handle !== handle || holders.has(key)) continue;
        holders.set(key, holderOf(grant, tx));
      }
    }
    const order = (holder: Holder) => (holder.address === null ? 1 : holder.canDecrypt ? 0 : 2);
    return {
      value,
      holders: [...holders.values()].sort((a, b) => order(a) - order(b)),
      how,
    };
  };
  const holderOf = (grant: AccessGrant, tx: TransactionRecord): Holder => {
    const name = (address: string) => names.get(address) ?? "Another account";
    const grantedBy =
      grant.grantedBy === grant.grantedTo
        ? "itself"
        : name(grant.grantedBy).replace("The ", "the ");
    return grant.grantedTo === null
      ? { address: null, name: "Anyone", canDecrypt: true, grantedBy, grantedIn: tx }
      : {
          address: grant.grantedTo,
          name: name(grant.grantedTo),
          canDecrypt: !contractNames.has(grant.grantedTo),
          grantedBy,
          grantedIn: tx,
        };
  };

  const byCustomer = (it: string) =>
    `The customer can decrypt ${it} at any time with a free signature. Zama's network checks this list on-chain, then re-encrypts the amount so that only the customer's browser can read it. The contracts calculate with ${it} but never see the amount.`;
  const shareAccess = (how: string) => accessTo(parts.shareHandle, "the encrypted shares", how);
  const totalHandle = event(
    finalize,
    "UnwrapFinalized",
    (item) => item.args.receiver === depositBatcher,
  )?.args.encryptedAmount as Hex | undefined;

  /** The refusal, told from whichever side the recording has. */
  function refuseStep(): ReplayStep {
    const refusal = parts.refusal;
    const customerAsked = refusal?.requester === customer;
    const attempt = parts.transferAttempt
      ? " The second wallet also tried to move the shares on-chain. The share contract rejected that transaction."
      : "";
    if (refusal && customerAsked) {
      return {
        id: "refuse",
        name: "Refuse",
        title: "The customer asks for someone else's shares, and is refused",
        text: "The customer signed a valid request for the second depositor's encrypted shares. The blockchain does not list the customer as allowed, so the request was refused. Depositors in the same batch cannot read each other's amounts, and the rule lives on-chain, not in this website.",
        aclCheck: {
          handle: refusal.handle,
          accounts: [
            {
              label: "The second depositor",
              address: refusal.owner,
              allowed: refusal.ownerAllowed,
            },
            { label: "The customer", address: customer, allowed: refusal.requesterAllowed },
          ],
        },
        facts: [readShares],
        access: accessTo(
          refusal.handle,
          "the second depositor's encrypted shares",
          "Only wallets on this list can decrypt these shares. The customer is not on it, so Zama's network will not decrypt them for the customer, whatever this website does.",
        ),
        refusal,
        transactions: [],
      };
    }
    return {
      id: "refuse",
      name: "Refuse",
      title: "Another wallet asks, and is refused",
      text: `${
        refusal
          ? "A second wallet signed a valid request for the same encrypted shares. The blockchain does not list it as allowed, so the request was refused. The rule lives on-chain, not in this website."
          : "A second wallet can request the same encrypted shares, but the blockchain does not list it as allowed. This recording does not include that attempt."
      }${attempt}`,
      aclCheck: refusal && {
        handle: refusal.handle,
        accounts: [
          { label: "The customer", address: customer, allowed: refusal.ownerAllowed },
          {
            label: "The second wallet",
            address: refusal.requester,
            allowed: refusal.requesterAllowed,
          },
        ],
      },
      facts: [readShares],
      access: shareAccess(
        "Only wallets on this list can decrypt the shares. The second wallet is not on it, so Zama's network will not decrypt them for it, whatever this website does.",
      ),
      refusal,
      transactions: list(parts.transferAttempt),
    };
  }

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
      access: accessTo(parts.depositHandle, "the encrypted deposit", byCustomer("it")),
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
      access: accessTo(
        totalHandle,
        "the encrypted batch total",
        "When the batch closed, the confidential USDC contract made the total public. Anyone could then ask Zama's network to decrypt it. The decrypted total came back with a proof, which the contract checked on-chain before investing it.",
      ),
      transactions: list(dispatch, finalize),
    },
    {
      id: "deliver",
      name: "Deliver",
      title: "Vault shares arrive, still encrypted",
      text: "Zama's settlement service sent each customer their vault shares. Everyone can see that shares arrived, but not how many. Anyone may send these settlement transactions, so settlement does not depend on Zama alone.",
      facts: [
        {
          id: "shares",
          label: "Vault shares",
          everyone: sealed(parts.shareHandle),
          owner: sealed(parts.shareHandle),
        },
      ],
      access: shareAccess(byCustomer("them")),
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
    refuseStep(),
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
