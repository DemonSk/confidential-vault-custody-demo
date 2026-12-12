import { useMutation } from "@tanstack/react-query";
import { useZamaSDK } from "@zama-fhe/react-sdk";
import { NotEntitledError, persistAllowedContract } from "@zama-fhe/sdk";
import { sepolia as sepoliaFhe } from "@zama-fhe/sdk/chains";
import { useState } from "react";
import { isAddress, getAddress, zeroHash, type Address, type Hex } from "viem";
import { sepolia } from "viem/chains";
import { useReadContract, useReadContracts } from "wagmi";
import { confidentialTokenAbi } from "../config/abis";
import { contracts, TOKEN_DECIMALS } from "../config/vault";
import { formatAmount } from "../lib/format";
import { saveAccessCheck, useRecord } from "../records/store";
import { useDecryptionPermit } from "./DecryptionPermit";
import { AclCheck } from "../ui/AclCheck";
import { Sealed } from "../ui/Ledger";
import { AddressLink } from "../ui/links";
import { TransferAttempt } from "./TransferAttempt";
import { ErrorNote, Row } from "./ui";

/** Lets the connected wallet try to decrypt the shares of every wallet that deposited here. */
export function AccessTest({ account }: { account: Address }) {
  const { transactions } = useRecord();
  const [input, setInput] = useState("");
  const typed = isAddress(input.trim()) ? getAddress(input.trim()) : null;
  const owners = [
    ...new Set([
      account,
      ...transactions
        .filter((tx) => tx.type === "deposit" && tx.status === "confirmed")
        .flatMap((tx) => (tx.sender ? [tx.sender] : [])),
      ...(typed ? [typed] : []),
    ]),
  ];

  return (
    <>
      <label htmlFor="lookup">Check another wallet's shares</label>
      <div className="field">
        <input
          id="lookup"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="0x… wallet address"
          spellCheck={false}
          autoComplete="off"
        />
      </div>
      {input.trim() !== "" && !typed && <p className="muted">That is not a valid address.</p>}
      {owners.map((owner) => (
        <ShareAccess key={owner} owner={owner} account={account} />
      ))}
    </>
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
        <Row label="Shares on-chain">
          <Sealed handle={handle} />
        </Row>
        <Row label="On-chain permission: owner">{answer(allowed.data?.[0])}</Row>
        {owner !== account && (
          <Row label="On-chain permission: connected wallet">{answer(allowed.data?.[1])}</Row>
        )}
      </dl>
      <button
        className="quiet"
        disabled={attempt.isPending || !authorized || !allowed.data}
        onClick={() => attempt.mutate()}
      >
        {attempt.isPending
          ? "Requesting…"
          : owner === account
            ? "Decrypt my shares"
            : "Try to decrypt with the connected wallet"}
      </button>
      {authorized === false && (
        <p className="muted">
          Click Authorize decryption in your position panel first, so the request carries a valid
          signature.
        </p>
      )}
      {attempt.data && (
        <p role="status" className={attempt.data.refused ? "note bad" : "note good"}>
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
      {allowed.data && (
        <AclCheck
          handle={handle}
          accounts={[
            {
              label: owner === account ? "This wallet, the owner" : "The owner",
              address: owner,
              allowed: allowed.data[0],
            },
            ...(owner === account
              ? []
              : [
                  {
                    label: "The connected wallet",
                    address: account,
                    allowed: allowed.data[1],
                  },
                ]),
          ]}
        />
      )}
      {owner !== account && allowed.data?.[1] === false && (
        <TransferAttempt owner={owner} handle={handle} account={account} />
      )}
    </>
  );
}
