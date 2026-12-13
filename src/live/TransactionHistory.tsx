import { useState } from "react";
import { findGaps } from "../demo/replay";
import { formatTime, shorten } from "../lib/format";
import { buildExport, downloadExport } from "../records/export";
import { clearRecord, useRecord } from "../records/store";
import type { TransactionRecord, TransactionType } from "../records/types";
import { AddressLink, TxLink } from "../ui/links";
import { recording } from "./recording";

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
      {recording && !isEmpty && <DemoReadiness />}
      <div className="actions">
        {recording && (
          <button disabled={isEmpty} onClick={() => downloadExport(record)}>
            Export JSON
          </button>
        )}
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
          ? recording
            ? "This removes the list and the amounts saved for the demo from this browser. Export them first if you need them. Nothing changes on-chain."
            : "This removes the list from this browser. Nothing changes on-chain."
          : recording
            ? `Saved in this browser only, for every wallet you use here. It holds public data and ${record.disclosed.length} amount${record.disclosed.length === 1 ? "" : "s"} decrypted in recording mode, never keys or signatures.`
            : "Saved in this browser only, for every wallet you use here. It holds public transaction data, never amounts, keys or signatures."}
      </p>
    </section>
  );
}

/** Tells the person recording a run whether the export can fill every step of the demo. */
function DemoReadiness() {
  const { customer, gaps } = findGaps(buildExport(useRecord()));
  if (gaps.length === 0 && customer) {
    return (
      <p className="note good">
        This run has everything the recorded demo needs. It will follow{" "}
        <AddressLink address={customer} />.
      </p>
    );
  }
  return (
    <details className="readiness">
      <summary>
        Recording a demo? {gaps.length} {gaps.length === 1 ? "thing is" : "things are"} missing
      </summary>
      {customer && (
        <p>
          The demo would follow <AddressLink address={customer} />. Still needed for that wallet:
        </p>
      )}
      <ul>
        {gaps.map((gap) => (
          <li key={gap}>{gap}</li>
        ))}
      </ul>
    </details>
  );
}
