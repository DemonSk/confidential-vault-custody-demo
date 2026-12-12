import type { Address } from "viem";
import { AccessTest } from "./AccessTest";

/** How decryption works, then every wallet's shares to try it on. */
export function DecryptTab({ account }: { account: Address | undefined }) {
  return (
    <div className="decrypt">
      <section className="guide">
        <h2>Decrypt, and see who cannot</h2>
        <p>
          Vault shares are stored on-chain as an encrypted reference. Reading them sends no
          transaction and costs nothing. The wallet signs a free request. Zama's network checks the
          blockchain's access control list, then re-encrypts the amount so that only this browser
          can read it.
        </p>
        <ol className="guide-steps">
          <li>
            <span>
              <strong>Authorize decryption</strong> once, with the button in your position panel.
              The signature stays in this tab's memory and is never saved.
            </span>
          </li>
          <li>
            <span>
              <strong>Decrypt your own shares</strong> below.
            </span>
          </li>
          <li>
            <span>
              <strong>Switch to your other wallet</strong> with the wallet button at the top right.
              Authorize again, then try to decrypt the first wallet's shares. The request is
              refused.
            </span>
          </li>
          <li>
            <span>
              <strong>Check the rule on Etherscan.</strong> Each wallet below shows how to read its
              permission on the blockchain yourself.
            </span>
          </li>
          <li>
            <span>
              <strong>Optional: try it on-chain.</strong> The second wallet can try to move the
              first wallet's shares. The share contract rejects the transaction, and Etherscan shows
              it as failed.
            </span>
          </li>
        </ol>
      </section>
      {account ? (
        <AccessTest account={account} />
      ) : (
        <p className="note warn">Connect a wallet on Sepolia with the button at the top right.</p>
      )}
    </div>
  );
}
