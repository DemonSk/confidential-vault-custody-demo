import { useGrantPermit, useHasPermit } from "@zama-fhe/react-sdk";
import { createContext, useContext, type ReactNode } from "react";
import { permitContracts } from "../config/vault";

interface DecryptionPermit {
  /** `undefined` while it is being checked. */
  authorized: boolean | undefined;
  isGranting: boolean;
  error: Error | null;
  grant: () => void;
  recheck: () => void;
}

const PermitContext = createContext<DecryptionPermit | null>(null);

/**
 * Checks the decryption permit once for the whole page. `useGrantPermit` removes the SDK's cached
 * permit check instead of refetching it, so a second `useHasPermit` elsewhere on the page would
 * keep its old answer until something else re-rendered it.
 */
export function DecryptionPermitProvider({ children }: { children: ReactNode }) {
  const permit = useHasPermit({ contractAddresses: permitContracts });
  const grant = useGrantPermit();
  return (
    <PermitContext
      value={{
        authorized: permit.data,
        isGranting: grant.isPending,
        error: permit.error ?? grant.error,
        grant: () => grant.mutate(permitContracts),
        recheck: () => void permit.refetch(),
      }}
    >
      {children}
    </PermitContext>
  );
}

export function useDecryptionPermit(): DecryptionPermit {
  const value = useContext(PermitContext);
  if (!value) throw new Error("useDecryptionPermit needs a DecryptionPermitProvider");
  return value;
}
