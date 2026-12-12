import type { ReactNode } from "react";
import { addressUrl, shorten, txUrl } from "../lib/format";

export function TxLink({ hash, children }: { hash: string; children?: ReactNode }) {
  return (
    <a href={txUrl(hash)} target="_blank" rel="noreferrer">
      {children ?? shorten(hash)}
    </a>
  );
}

export function AddressLink({ address }: { address: string }) {
  return (
    <a href={addressUrl(address)} target="_blank" rel="noreferrer" title={address}>
      {shorten(address)}
    </a>
  );
}
