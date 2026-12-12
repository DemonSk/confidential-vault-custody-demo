import { useSyncExternalStore } from "react";
import type { Address, Hex } from "viem";
import { sepolia } from "viem/chains";
import type {
  AccessCheck,
  BatchRecord,
  DemoRecord,
  DisclosedValue,
  TransactionRecord,
  TransactionType,
} from "./types";

// Holds public transaction data and values the user chose to disclose. Keys, permits and
// signatures are never passed to this module.

const STORAGE_KEY = "confidential-vault-demo:record";
const EMPTY: DemoRecord = { version: 1, transactions: [], batches: [], disclosed: [], accessChecks: [] };

const listeners = new Set<() => void>();
let state = load();

function load(): DemoRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as DemoRecord) : EMPTY;
    // Records saved before access checks existed have no such list.
    return parsed.version === 1 && parsed !== EMPTY ? { ...EMPTY, ...parsed } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

function update(change: (current: DemoRecord) => DemoRecord) {
  // Start from storage, so two open tabs do not overwrite each other.
  const stored = load();
  const next = change(stored === EMPTY ? state : stored);
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("The transaction record could not be saved. Export it before closing.", error);
  }
  notify();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = load();
    notify();
  });
}

export const getRecord = () => state;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRecord(): DemoRecord {
  return useSyncExternalStore(subscribe, getRecord);
}

/** Saves a hash the moment it is known, before waiting for the receipt. */
export function addTransaction(input: {
  hash: Hex;
  type: TransactionType;
  origin: TransactionRecord["origin"];
  sender?: Address | null;
  targetContract?: Address | null;
  batchId?: string | null;
  encryptionMs?: number | null;
  attempt?: TransactionRecord["attempt"];
}) {
  update((current) => {
    if (current.transactions.some((tx) => tx.hash === input.hash)) return current;
    const record: TransactionRecord = {
      hash: input.hash,
      chainId: sepolia.id,
      type: input.type,
      status: "submitted",
      origin: input.origin,
      sender: input.sender ?? null,
      targetContract: input.targetContract ?? null,
      submittedAt: input.origin === "app" ? new Date().toISOString() : null,
      blockNumber: null,
      blockTimestamp: null,
      gasUsed: null,
      batchId: input.batchId ?? null,
      handles: [],
      events: [],
      encryptionMs: input.encryptionMs ?? null,
      ...(input.attempt ? { attempt: input.attempt } : {}),
    };
    return { ...current, transactions: [...current.transactions, record] };
  });
}

export function patchTransaction(hash: Hex, patch: Partial<TransactionRecord>) {
  update((current) => ({
    ...current,
    transactions: current.transactions.map((tx) => (tx.hash === hash ? { ...tx, ...patch } : tx)),
  }));
}

export function saveBatch(batch: BatchRecord) {
  update((current) => {
    const same = (item: BatchRecord) =>
      item.batchId === batch.batchId && item.batcher === batch.batcher;
    const previous = current.batches.find(same);
    if (previous?.state === batch.state) return current;
    return { ...current, batches: [...current.batches.filter((item) => !same(item)), batch] };
  });
}

/** Keeps the latest check for each wallet and encrypted value. */
export function saveAccessCheck(check: AccessCheck) {
  update((current) => ({
    ...current,
    accessChecks: [
      ...current.accessChecks.filter(
        (item) => !(item.handle === check.handle && item.requester === check.requester),
      ),
      check,
    ],
  }));
}

export function discloseValue(value: DisclosedValue) {
  update((current) => ({
    ...current,
    disclosed: [
      ...current.disclosed.filter(
        (item) => !(item.handle === value.handle && item.account === value.account),
      ),
      value,
    ],
  }));
}

export function removeDisclosedValue(handle: Hex, account: Address) {
  update((current) => ({
    ...current,
    disclosed: current.disclosed.filter(
      (item) => !(item.handle === handle && item.account === account),
    ),
  }));
}

/** Starts an empty record. On-chain data is not affected. */
export function clearRecord() {
  update(() => ({ ...EMPTY }));
}
