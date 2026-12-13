import { useDecryptValues } from "@zama-fhe/react-sdk";
import { zeroHash, type Address, type Hex } from "viem";
import { TOKEN_DECIMALS } from "../config/vault";
import { formatAmount } from "../lib/format";
import { Opened } from "../ui/Ledger";
import { useDecryptionPermit } from "./DecryptionPermit";
import { ErrorNote } from "./ui";

/**
 * Decrypts one ciphertext handle as the connected wallet. `contractAddress` is the contract that
 * holds the on-chain permission next to the user: the token for a balance, the batcher for a
 * deposit. The handle may belong to another wallet, in which case the request is refused.
 */
export function useDecryptedHandle(handle: Hex | undefined, contractAddress: Address) {
  const authorized = useDecryptionPermit().authorized === true;
  const exists = handle !== undefined && handle !== zeroHash;
  const query = useDecryptValues(exists ? [{ encryptedValue: handle, contractAddress }] : [], {
    enabled: exists && authorized,
  });
  const value = exists ? query.data?.[handle] : undefined;
  return {
    exists,
    authorized,
    value: typeof value === "bigint" ? value : undefined,
    error: query.error,
    isFetching: query.isFetching,
    retry: () => void query.refetch(),
  };
}

export function EncryptedValue({
  handle,
  contractAddress,
  symbol,
}: {
  handle: Hex | undefined;
  contractAddress: Address;
  symbol: string;
}) {
  const { exists, authorized, value, error, isFetching, retry } = useDecryptedHandle(
    handle,
    contractAddress,
  );
  if (handle === undefined) return <>Loading…</>;
  if (!exists) return <>Nothing yet</>;

  return (
    <div className="encrypted-value">
      {value !== undefined ? (
        <Opened>
          {formatAmount(value, TOKEN_DECIMALS)} {symbol}
        </Opened>
      ) : isFetching ? (
        <span>Decrypting…</span>
      ) : (
        <span>{authorized ? "Encrypted" : "Needs your authorization"}</span>
      )}
      {error && !isFetching && (
        <>
          <ErrorNote error={error} />
          <button className="link" onClick={retry}>
            Try again
          </button>
        </>
      )}
    </div>
  );
}
