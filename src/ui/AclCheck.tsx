import { useState } from "react";
import { contracts } from "../config/contracts";
import { addressUrl } from "../lib/format";

function CopyValue({ label, value, result }: { label: string; value: string; result?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-value">
      <span className="label">{label}</span>
      <code>{value}</code>
      <button
        type="button"
        className="quiet small"
        onClick={() =>
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })
        }
      >
        {copied ? "Copied" : "Copy"}
      </button>
      {result && <span className="result">{result}</span>}
    </div>
  );
}

export interface AclAccount {
  label: string;
  address: string;
  /** What `persistAllowed` returned when this page read it. */
  allowed?: boolean;
}

/** Shows how to read, on Etherscan, the same on-chain permission that decryption depends on. */
export function AclCheck({ handle, accounts }: { handle: string; accounts: AclAccount[] }) {
  return (
    <details className="disclosure acl-check">
      <summary>Check the permission on Etherscan</summary>
      <ol>
        <li>
          Open{" "}
          <a
            href={`${addressUrl(contracts.acl)}#readProxyContract`}
            target="_blank"
            rel="noreferrer"
          >
            Zama's access control list on Etherscan
          </a>
          , on the Read as Proxy tab.
        </li>
        <li>
          Open <code>persistAllowed</code>. Paste the encrypted reference, then one of the wallets.
          <CopyValue label="Encrypted reference (bytes32)" value={handle} />
          {accounts.map((account) => (
            <CopyValue
              key={account.address}
              label={`${account.label} (address)`}
              value={account.address}
              result={
                account.allowed === undefined
                  ? undefined
                  : `Etherscan answers ${account.allowed ? "true" : "false"}`
              }
            />
          ))}
        </li>
        <li>
          Click Query. The answer comes from the blockchain, so this website cannot change it.
          Decryption reads the same answer, and is refused when it is false.
        </li>
      </ol>
    </details>
  );
}
