import { useMutation } from "@tanstack/react-query";
import { useZamaSDK } from "@zama-fhe/react-sdk";
import { NotEntitledError, persistAllowedContract } from "@zama-fhe/sdk";
import { sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { zeroHash, type Address, type Hex } from "viem";
import { sepolia } from "viem/chains";
import { useReadContract, useReadContracts } from "wagmi";
import { confidentialTokenAbi } from "../config/abis";
import { contracts, TOKEN_DECIMALS } from "../config/vault";
import { formatAmount, shorten } from "../lib/format";
import { saveAccessCheck, useRecord } from "../records/store";
import { useDecryptionPermit } from "./DecryptionPermit";
import { AddressLink, ErrorNote, Row, Section } from "./ui";

/** Lets the connected wallet try to decrypt the shares of every wallet that deposited here. */
export function AccessTest({ account }: { account: Address }) {
  const { transactions } = useRecord();
  const owners = [
    ...new Set(
      transactions
        .filter((tx) => tx.type === "deposit" && tx.status === "confirmed")
        .flatMap((tx) => (tx.sender ? [tx.sender] : [])),
    ),
  ];

  return (
    <Section title="Access control test">
      <p className="muted">
        Anyone can read the encrypted reference of any wallet's shares. Only a wallet with on-chain
        permission can decrypt it. Every wallet below gets the same request.
      </p>
      {owners.length === 0 && <p className="muted">Available after a deposit.</p>}
      {owners.map((owner) => (
        <ShareAccess key={owner} owner={owner} account={account} />
      ))}
    </Section>
  );
}

function ShareAccess({ owner, account }: { owner: Address; account: Address }) {
  const isOwner = owner === account;
  const handle = useReadContract({
    chainId: sepolia.id,
    address: contracts.cShare,
    abi: confidentialTokenAbi,
    functionName: "confidentialBalanceOf",
    args: [owner],
    query: { refetchInterval: 30_000 },
  });

  return (
    <article>
      <h3>
        Shares of <AddressLink address={owner} /> ({isOwner ? "this wallet" : "another wallet"})
      </h3>
      {handle.data === undefined ? (
        <p>{handle.isError ? "Could not be read." : "Loading…"}</p>
      ) : handle.data === zeroHash ? (
        <p className="muted">No shares yet. They arrive after the batch settles.</p>
      ) : (
        // The key drops an old result when the balance changes.
        <AccessAttempt key={handle.data} handle={handle.data} owner={owner} account={account} />
      )}
      <ErrorNote error={handle.error} />
    </article>
  );
}

function AccessAttempt({
  handle,
  owner,
  account,
}: {
  handle: Hex;
  owner: Address;
  account: Address;
}) {
  const sdk = useZamaSDK();
  const { authorized } = useDecryptionPermit();
  const acl = sepoliaFhe.aclContractAddress;
  const allowed = useReadContracts({
    allowFailure: false,
    contracts: [
      { ...persistAllowedContract(acl, handle, owner), chainId: sepolia.id },
      { ...persistAllowedContract(acl, handle, account), chainId: sepolia.id },
    ],
  });

  const attempt = useMutation({
    mutationFn: async () => {
      const permissions = allowed.data;
      if (!permissions) throw new Error("The on-chain permissions are not loaded yet.");
      const save = (outcome: "decrypted" | "refused", errorCode: string | null) =>
        saveAccessCheck({
          owner,
          requester: account,
          contract: contracts.cShare,
          handle,
          ownerAllowed: permissions[0],
          requesterAllowed: permissions[1],
          outcome,
          errorCode,
          checkedAt: new Date().toISOString(),
        });
      try {
        const values = await sdk.decryption.decryptValues([
          { encryptedValue: handle, contractAddress: contracts.cShare },
        ]);
        save("decrypted", null);
        return { refused: false, value: values[handle] } as const;
      } catch (error) {
        // Only a missing permission proves the point. Network or relayer failures do not.
        if (!(error instanceof NotEntitledError)) throw error;
        save("refused", error.code);
        return { refused: true, code: error.code } as const;
      }
    },
  });

  const answer = (value: boolean | undefined) =>
    value === undefined ? "Checking…" : value ? "Allowed" : "Not allowed";

  return (
    <>
      <dl>
        <Row label="Encrypted reference" kind="public">
          <code title={handle}>{shorten(handle)}</code>
        </Row>
        <Row label="On-chain permission: owner" kind="public">
          {answer(allowed.data?.[0])}
        </Row>
        {owner !== account && (
          <Row label="On-chain permission: connected wallet" kind="public">
            {answer(allowed.data?.[1])}
          </Row>
        )}
      </dl>
      <button
        className="secondary"
        disabled={attempt.isPending || !authorized || !allowed.data}
        onClick={() => attempt.mutate()}
      >
        {attempt.isPending ? "Requesting…" : "Try to decrypt with the connected wallet"}
      </button>
      {authorized === false && (
        <p className="muted">
          Click Authorize decryption under Token balances first, so the request carries a valid
          signature.
        </p>
      )}
      {attempt.data && (
        <p role="status" className={attempt.data.refused ? "refused" : "granted"}>
          {attempt.data.refused ? (
            <>
              <strong>Refused ({attempt.data.code}).</strong> The connected wallet signed a valid
              request, but the blockchain does not list it as allowed to decrypt this value.
            </>
          ) : (
            <>
              <strong>
                Decrypted:{" "}
                {typeof attempt.data.value === "bigint"
                  ? formatAmount(attempt.data.value, TOKEN_DECIMALS)
                  : String(attempt.data.value)}{" "}
                shares.
              </strong>{" "}
              The connected wallet has on-chain permission.
            </>
          )}
        </p>
      )}
      <ErrorNote error={allowed.error ?? attempt.error} />
    </>
  );
}
