import type { Address } from "viem";
import { contracts, TOKEN_DECIMALS } from "../config/vault";
import { formatAmount } from "../lib/format";
import { useDecryptionPermit } from "./DecryptionPermit";
import { EncryptedValue } from "./EncryptedValue";
import { ErrorNote, Row, Section } from "./ui";
import { useBalances } from "./useBalances";
import { useVaultCheck } from "./useVaultCheck";

export function TokenBalances({ account }: { account: Address }) {
  const balances = useBalances(account);
  const vaultCheck = useVaultCheck();
  const permit = useDecryptionPermit();

  return (
    <Section title="Token balances">
      <dl>
        <Row label="Test USDC" kind="public">
          {balances.data ? `${formatAmount(balances.data.usdc, TOKEN_DECIMALS)} USDC` : "Loading…"}
        </Row>
        <Row label="Confidential USDC" kind="confidential">
          <EncryptedValue
            account={account}
            label="Confidential USDC balance"
            handle={balances.data?.cUsdcHandle}
            contractAddress={contracts.cUsdc}
            symbol="cUSDC"
          />
        </Row>
        <Row label="Vault shares" kind="confidential">
          <EncryptedValue
            account={account}
            label="Confidential vault share balance"
            handle={balances.data?.cShareHandle}
            contractAddress={contracts.cShare}
            symbol={vaultCheck.data?.shareSymbol ?? "shares"}
          />
        </Row>
      </dl>
      {permit.authorized === false && (
        <>
          <button disabled={permit.isGranting} onClick={permit.grant}>
            {permit.isGranting ? "Confirm in your wallet…" : "Authorize decryption"}
          </button>
          <p className="muted">
            One free signature, no transaction. It lets this browser decrypt your balances, your
            queued deposit and your shares. It is kept in memory only, so a page reload or an
            account switch asks again.
          </p>
        </>
      )}
      {permit.authorized === true && <p className="muted">Decryption is authorized for this session.</p>}
      <ErrorNote error={balances.error ?? permit.error} />
      {(balances.isError || (permit.error && permit.authorized === undefined)) && (
        <button
          className="secondary"
          onClick={() => {
            void balances.refetch();
            permit.recheck();
          }}
        >
          Try again
        </button>
      )}
    </Section>
  );
}
