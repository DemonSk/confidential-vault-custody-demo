import { useState } from "react";
import { formatTime, shorten } from "../lib/format";
import { clearRecord, useRecord } from "../records/store";
import type { TransactionRecord, TransactionType } from "../records/types";
import { AddressLink, TxLink } from "../ui/links";

const TITLES: Record<TransactionType, string> = {
  mint: "Mint test USDC",
  approve: "Approve the wrap",
  wrap: "Wrap into cUSDC",
  deposit: "Encrypted deposit",
  dispatch: "Batch closed",
  finalize: "Batch settled",
  claim: "Shares delivered",
  quit: "Deposit withdrawn from the batch",
  transferAttempt: "Attempt to move another wallet's shares",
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
  const [confirmClear, setConfirmClear] = useState(false);
  const isEmpty = record.transactions.length === 0;

  return (
    <section className="history">
      <h2>Recorded transactions</h2>
      {isEmpty ? (
        <p>Transactions appear here as soon as your wallet sends them.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Transaction</th>
                <th scope="col">Status</th>
                <th scope="col">Sent by</th>
                <th scope="col">Batch</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {[...record.transactions].reverse().map((tx) => (
                <tr key={tx.hash}>
                  <td>
                    <TxLink hash={tx.hash}>
                      {TITLES[tx.type]} {shorten(tx.hash)}
                    </TxLink>
                  </td>
                  <td>{STATUS[tx.status]}</td>
                  <td>
                    {tx.sender ? <AddressLink address={tx.sender} /> : "Unknown"}
                    {tx.origin === "keeper" && " (settlement service)"}
                  </td>
                  <td>{tx.batchId ?? ""}</td>
                  <td>{tx.blockTimestamp ? formatTime(tx.blockTimestamp) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="actions">
        {confirmClear ? (
          <>
            <button
              className="danger"
              onClick={() => {
                clearRecord();
                setConfirmClear(false);
              }}
            >
              Clear it permanently
            </button>
            <button className="quiet" onClick={() => setConfirmClear(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button className="quiet" disabled={isEmpty} onClick={() => setConfirmClear(true)}>
            Clear history
          </button>
        )}
      </div>
      <p className="quiet-text">
        {confirmClear
          ? "This removes the list from this browser. Nothing changes on-chain."
          : "Saved in this browser only, for every wallet you use here. It never holds keys or signatures."}
      </p>
    </section>
  );
}
