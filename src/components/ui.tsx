import { useId, type ReactNode } from "react";
import { describeError } from "../lib/errors";
import { addressUrl, shorten, txUrl } from "../lib/format";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

export function Tag({ kind }: { kind: "public" | "confidential" }) {
  return <span className={`tag ${kind}`}>{kind === "public" ? "Public" : "Confidential"}</span>;
}

export function Row({
  label,
  kind,
  children,
}: {
  label: string;
  kind?: "public" | "confidential";
  children: ReactNode;
}) {
  return (
    <div className="row">
      <dt>
        {label} {kind && <Tag kind={kind} />}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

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

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="error" role="alert">
      {describeError(error)}
    </p>
  );
}
