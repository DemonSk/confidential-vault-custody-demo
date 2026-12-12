import type { ReactNode } from "react";
import { shorten } from "../lib/format";

/** A value that is encrypted on-chain. Yellow is used for nothing else in the app. */
export function Sealed({ handle }: { handle: string }) {
  return (
    <span className="sealed" title={`Encrypted reference ${handle}`}>
      Encrypted <span className="reference">{shorten(handle)}</span>
    </span>
  );
}

/** An encrypted value its owner has decrypted. */
export function Opened({ children }: { children: ReactNode }) {
  return <span className="opened">{children}</span>;
}

export interface LedgerRow {
  id: string;
  label: ReactNode;
  everyone: ReactNode;
  owner: ReactNode;
  isNew?: boolean;
}

/** The same facts from two viewpoints: the public blockchain, and the wallet that owns them. */
export function Ledger({
  caption,
  ownerTitle,
  rows,
}: {
  caption: string;
  ownerTitle: string;
  rows: LedgerRow[];
}) {
  return (
    <table className="ledger">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">Everyone sees</th>
          <th scope="col">{ownerTitle}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className={row.isNew ? "new" : undefined}>
            <th scope="row">{row.label}</th>
            <td data-viewer="Everyone sees">{row.everyone}</td>
            <td data-viewer={ownerTitle}>{row.owner}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
