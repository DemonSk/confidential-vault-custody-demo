import type { Address } from "viem";
import { AccessTest } from "./AccessTest";
import { useDecryptionPermit } from "./DecryptionPermit";

/** How decryption works, then every wallet's shares to try it on. */
export function DecryptTab({ account }: { account: Address | undefined }) {
  return (
    <div className="decrypt-tab">
      <section className="guide">
        <h2>Decrypt, and see who cannot</h2>
        <p>
          Decrypting sends no transaction. Your wallet signs a free request, and Zama's network
          checks the on-chain access list before it answers. Try it on your own shares, then switch
          wallets with the button at the top right and try again.
        </p>
      </section>
      {account ? (
        <>
          <Authorize />
          <AccessTest account={account} />
        </>
      ) : (
        <p className="note warn">Connect a wallet on Sepolia with the button at the top right.</p>
      )}
    </div>
  );
}

function Authorize() {
  const permit = useDecryptionPermit();
  if (permit.authorized === undefined) return null;
  if (permit.authorized)
    return (
      <p className="note good">
        Decryption is authorized for this wallet until you reload or switch accounts.
      </p>
    );
  return (
    <div className="unlock">
      <button disabled={permit.isGranting} onClick={permit.grant}>
        {permit.isGranting ? "Confirm in your wallet…" : "Authorize decryption"}
      </button>
      <p>
        One free signature, no transaction. It is kept in memory only, so a reload or an account
        switch asks again.
      </p>
    </div>
  );
}
