import type { ReactNode } from "react";
import { describeError } from "../lib/errors";

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="note bad" role="alert">
      {describeError(error)}
    </p>
  );
}
