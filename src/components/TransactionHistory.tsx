import { formatTime } from "../lib/format";
import { downloadExport } from "../records/export";
import { useRecord } from "../records/store";
import type { TransactionRecord, TransactionType } from "../records/types";
import { AddressLink, Section, TxLink } from "./ui";

const TITLES: Record<TransactionType, string> = {
  mint: "Mint test USDC",
  approve: "Approve USDC for wrapping",
  wrap: "Wrap USDC into cUSDC",
  deposit: "Confidential deposit",
  dispatch: "Batch dispatched",
  finalize: "Batch settled",
  claim: "Shares delivered",
  quit: "Deposit withdrawn from batch",
  other: "Other",
};

const STATUS: Record<TransactionRecord["status"], string> = {
  submitted: "Waiting for confirmation",
  confirmed: "Confirmed",
  reverted: "Failed on-chain",
  replaced: "Replaced in the wallet",
};

export function TransactionHistory() {
  const record = useRecord();
  return (
    <Section title="Transaction history">
      {record.transactions.length === 0 ? (
        <p className="muted">No transactions yet.</p>
      ) : (
        <ol className="history">
          {[...record.transactions].reverse().map((tx) => (
            <li key={tx.hash}>
              <strong>{TITLES[tx.type]}</strong> · {STATUS[tx.status]} · <TxLink hash={tx.hash} />
              <small className="muted">
                {tx.sender && (
                  <>
                    From <AddressLink address={tx.sender} />
                    {tx.origin === "keeper" && " (found on-chain)"}
                  </>
                )}
                {tx.blockNumber && ` · Block ${tx.blockNumber}`}
                {tx.batchId && ` · Batch #${tx.batchId}`}
                {tx.blockTimestamp && ` · ${formatTime(tx.blockTimestamp)}`}
              </small>
            </li>
          ))}
        </ol>
      )}
      <button
        className="secondary"
        disabled={record.transactions.length === 0}
        onClick={() => downloadExport(record)}
      >
        Export JSON
      </button>
      <p className="muted">
        The record covers every wallet used in this browser. It holds public transaction data, plus{" "}
        {record.disclosed.length} decrypted value{record.disclosed.length === 1 ? "" : "s"} you
        chose to disclose. It never holds keys or signatures.
      </p>
    </Section>
  );
}
