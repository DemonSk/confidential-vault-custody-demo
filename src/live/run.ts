import type { Address, Hex } from "viem";
import { contracts } from "../config/vault";
import type { DemoRecord, TransactionRecord } from "../records/types";

/** The wallets this app recorded as depositors of a batch. */
export function depositorsOf(record: DemoRecord, batchId: string): Address[] {
  const accounts = depositsIn(record)
    .filter((tx) => tx.batchId === batchId)
    .flatMap((tx) => (tx.sender ? [tx.sender] : []));
  return [...new Set(accounts)];
}

const depositsIn = (record: DemoRecord) =>
  record.transactions.filter((tx) => tx.type === "deposit" && tx.status === "confirmed");

/** An account's confirmed deposits, newest first. */
export function depositsOf(record: DemoRecord, account: Address): TransactionRecord[] {
  return depositsIn(record)
    .filter((tx) => tx.sender === account && tx.batchId !== null)
    .reverse();
}

/** The encrypted amount of one deposit. Its owner can decrypt it even after settlement. */
export function depositHandle(deposit: TransactionRecord): Hex | undefined {
  return deposit.handles.find(
    (item) => item.event === "Joined" && item.contract === contracts.depositBatcher,
  )?.handle;
}

/** The transaction that paid an account's shares for a batch. */
export function claimOf(record: DemoRecord, batchId: string, account: Address) {
  return record.transactions.find(
    (tx) =>
      tx.status === "confirmed" &&
      tx.batchId === batchId &&
      tx.events.some((event) => event.name === "Claimed" && event.args.account === account),
  );
}
