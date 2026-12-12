import { zeroHash, type Address, type Hex } from "viem";
import { contracts, TOKEN_DECIMALS } from "../config/vault";
import { formatAmount, shorten } from "../lib/format";
import { useRecord } from "../records/store";
import { Ledger, Sealed } from "../ui/Ledger";
import { useDecryptionPermit } from "./DecryptionPermit";
import { EncryptedValue } from "./EncryptedValue";
import { depositHandle, depositsOf } from "./run";
import { ErrorNote } from "./ui";
import { useBalances } from "./useBalances";
import { useVaultCheck } from "./useVaultCheck";

function PublicView({ handle }: { handle: Hex | undefined }) {
  if (handle === undefined) return <>Loading…</>;
  return handle === zeroHash ? <>Nothing yet</> : <Sealed handle={handle} />;
}

export function PositionLedger({
  account,
  authorizeHere = true,
}: {
  account: Address;
  /** False where the page shows its own authorize button, so there is only one. */
  authorizeHere?: boolean;
}) {
  const balances = useBalances(account);
  const vaultCheck = useVaultCheck();
  const permit = useDecryptionPermit();
  const record = useRecord();
  const deposit = depositsOf(record, account)[0];
  const joined = deposit && depositHandle(deposit);
  const usdc = balances.data
    ? `${formatAmount(balances.data.usdc, TOKEN_DECIMALS)} USDC`
    : "Loading…";

  return (
    <aside className="position">
      <Ledger
        caption={`Wallet ${shorten(account)}, from both sides`}
        ownerTitle="You see"
        rows={[
          { id: "usdc", label: "Test USDC", everyone: usdc, owner: usdc },
          {
            id: "cusdc",
            label: "Confidential USDC",
            everyone: <PublicView handle={balances.data?.cUsdcHandle} />,
            owner: (
              <EncryptedValue
                account={account}
                label="Confidential USDC balance"
                handle={balances.data?.cUsdcHandle}
                contractAddress={contracts.cUsdc}
                symbol="cUSDC"
              />
            ),
          },
          ...(deposit && joined
            ? [
                {
                  id: "deposit",
                  label: `Deposit in batch ${deposit.batchId}`,
                  everyone: <Sealed handle={joined} />,
                  owner: (
                    <EncryptedValue
                      account={account}
                      label={`Deposit in batch ${deposit.batchId}`}
                      handle={joined}
                      contractAddress={contracts.depositBatcher}
                      symbol="cUSDC"
                    />
                  ),
                },
              ]
            : []),
          {
            id: "shares",
            label: "Vault shares",
            everyone: <PublicView handle={balances.data?.cShareHandle} />,
            owner: (
              <EncryptedValue
                account={account}
                label="Confidential vault share balance"
                handle={balances.data?.cShareHandle}
                contractAddress={contracts.cShare}
                symbol={vaultCheck.data?.shareSymbol ?? "shares"}
              />
            ),
          },
        ]}
      />
      {authorizeHere && permit.authorized === false && (
        <div className="unlock">
          <button
            // Prominent only once there is something to decrypt.
            className={balances.data?.cUsdcHandle === zeroHash ? "quiet" : undefined}
            disabled={permit.isGranting}
            onClick={permit.grant}
          >
            {permit.isGranting ? "Confirm in your wallet…" : "Authorize decryption"}
          </button>
          <p>
            One free signature, no transaction. It is kept in memory only, so a reload or an account
            switch asks again.
          </p>
        </div>
      )}
      <ErrorNote error={balances.error ?? permit.error} />
      {(balances.isError || (permit.error && permit.authorized === undefined)) && (
        <button
          className="quiet"
          onClick={() => {
            void balances.refetch();
            permit.recheck();
          }}
        >
          Try again
        </button>
      )}
    </aside>
  );
}
