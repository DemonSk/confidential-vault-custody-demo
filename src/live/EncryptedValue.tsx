import { useDecryptValues } from "@zama-fhe/react-sdk";
import { useEffect } from "react";
import { zeroHash, type Address, type Hex } from "viem";
import { TOKEN_DECIMALS } from "../config/vault";
import { formatAmount } from "../lib/format";
import { discloseValue, useRecord } from "../records/store";
import { Opened } from "../ui/Ledger";
import { useDecryptionPermit } from "./DecryptionPermit";
import { recording } from "./recording";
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
  const isDisclosed =
    handle !== undefined &&
    disclosed.some((item) => item.handle === handle && item.account === account);

  // In recording mode, the owner opted in to disclose every amount they decrypt for the demo.
  useEffect(() => {
    if (!recording || value === undefined || handle === undefined || isDisclosed) return;
    discloseValue({
      label,
      account,
      contract: contractAddress,
      handle,
      value: value.toString(),
      decimals: TOKEN_DECIMALS,
      symbol,
      disclosedAt: new Date().toISOString(),
    });
  }, [value, handle, isDisclosed, label, account, contractAddress, symbol]);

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
