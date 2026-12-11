import { useDecryptValues, useHasPermit } from "@zama-fhe/react-sdk";
import { zeroHash, type Address, type Hex } from "viem";
import { permitContracts, TOKEN_DECIMALS } from "../config/vault";
import { formatAmount, shorten } from "../lib/format";
import { discloseValue, removeDisclosedValue, useRecord } from "../records/store";
import { ErrorNote } from "./ui";

/**
 * Decrypts one ciphertext handle as the connected wallet. `contractAddress` is the contract that
 * holds the on-chain permission next to the user: the token for a balance, the batcher for a
 * deposit. The handle may belong to another wallet, in which case the request is refused.
 */
export function useDecryptedHandle(handle: Hex | undefined, contractAddress: Address) {
  const permit = useHasPermit({ contractAddresses: permitContracts });
  const exists = handle !== undefined && handle !== zeroHash;
  const query = useDecryptValues(exists ? [{ encryptedValue: handle, contractAddress }] : [], {
    enabled: exists && permit.data === true,
  });
  const value = exists ? query.data?.[handle] : undefined;
  return {
    exists,
    authorized: permit.data === true,
    value: typeof value === "bigint" ? value : undefined,
    error: query.error,
    isFetching: query.isFetching,
    retry: () => void query.refetch(),
  };
}

export function EncryptedValue({
  account,
  label,
  handle,
  contractAddress,
  symbol,
}: {
  account: Address;
  /** Names the value in the exported record. */
  label: string;
  handle: Hex | undefined;
  contractAddress: Address;
  symbol: string;
}) {
  const { exists, authorized, value, error, isFetching, retry } = useDecryptedHandle(
    handle,
    contractAddress,
  );
  const { disclosed } = useRecord();

  if (handle === undefined) return <>Loading…</>;
  if (!exists) return <>None yet</>;

  const isDisclosed = disclosed.some((item) => item.handle === handle && item.account === account);
  return (
    <div className="encrypted-value">
      {value !== undefined ? (
        <strong>
          {formatAmount(value, TOKEN_DECIMALS)} {symbol}
        </strong>
      ) : isFetching ? (
        <span>Decrypting…</span>
      ) : (
        <span>{authorized ? "Encrypted" : "Encrypted. Authorize decryption to view"}</span>
      )}
      <small className="muted" title={handle}>
        On-chain: {shorten(handle)}
      </small>
      {value !== undefined &&
        (isDisclosed ? (
          <button className="link" onClick={() => removeDisclosedValue(handle, account)}>
            Remove from demo record
          </button>
        ) : (
          <button
            className="link"
            onClick={() =>
              discloseValue({
                label,
                account,
                contract: contractAddress,
                handle,
                value: value.toString(),
                decimals: TOKEN_DECIMALS,
                symbol,
                disclosedAt: new Date().toISOString(),
              })
            }
          >
            Disclose in demo record
          </button>
        ))}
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
