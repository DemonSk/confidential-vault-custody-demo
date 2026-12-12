import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { BaseError, ContractFunctionRevertedError, type Address, type Hex } from "viem";
import { sepolia } from "viem/chains";
import { usePublicClient, useWriteContract } from "wagmi";
import { confidentialTokenAbi } from "../config/abis";
import { contracts } from "../config/vault";
import { addTransaction, useRecord } from "../records/store";
import { TxLink } from "../ui/links";
import { ErrorNote } from "./ui";

const EXPECTED_ERROR = "ERC7984UnauthorizedUseOfEncryptedAmount";
/** Enough for the contract to reach its permission check. Only the gas actually used is paid. */
const GAS_LIMIT = 300_000n;

/**
 * Lets a wallet without access try to move another wallet's encrypted shares on-chain, so the
 * refusal can be seen as a failed transaction on Etherscan. The call is simulated first and is
 * sent only if the share contract rejects it for lack of permission, so nothing can ever move.
 */
export function TransferAttempt({
  owner,
  handle,
  account,
}: {
  owner: Address;
  handle: Hex;
  account: Address;
}) {
  const client = usePublicClient({ chainId: sepolia.id });
  const write = useWriteContract();
  const { transactions } = useRecord();
  const previous = transactions.findLast(
    (tx) => tx.type === "transferAttempt" && tx.sender === account && tx.attempt?.handle === handle,
  );

  const [open, setOpen] = useState(previous !== undefined);

  const attempt = useMutation({
    mutationFn: async () => {
      if (!client) throw new Error("Sepolia is not reachable.");
      const call = {
        address: contracts.cShare,
        abi: confidentialTokenAbi,
        functionName: "confidentialTransfer",
        args: [account, handle],
      } as const;
      // Ask the chain first what would happen. Anything but the permission error stops here.
      try {
        await client.simulateContract({ ...call, account });
      } catch (error) {
        const reverted =
          error instanceof BaseError
            ? error.walk((cause) => cause instanceof ContractFunctionRevertedError)
            : null;
        const name =
          reverted instanceof ContractFunctionRevertedError ? reverted.data?.errorName : undefined;
        if (name !== EXPECTED_ERROR) throw error;
        const hash = await write.mutateAsync({
          ...call,
          chainId: sepolia.id,
          gas: GAS_LIMIT,
        });
        addTransaction({
          hash,
          type: "transferAttempt",
          origin: "app",
          sender: account,
          targetContract: contracts.cShare,
          attempt: { owner, handle, expectedError: name },
        });
        return;
      }
      throw new Error("This wallet is allowed to use these shares, so nothing was sent.");
    },
  });

  return (
    // Open from the start when this wallet already tried, so the result is not hidden.
    <details
      className="disclosure transfer-attempt"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Optional: try to move these shares on-chain</summary>
      <div className="disclosure-body">
        <p className="muted">
          This is a transaction, not a decryption. The connected wallet asks the share contract to
          transfer these shares to itself. Your wallet will warn that it is likely to fail: that is
          the point. It costs a little Sepolia ETH.
        </p>
        <button
          className="quiet"
          disabled={attempt.isPending || previous?.status === "submitted"}
          onClick={() => attempt.mutate()}
        >
          {attempt.isPending ? "Check your wallet…" : "Try to move these shares"}
        </button>
        {previous && (
          <p role="status" className={previous.status === "reverted" ? "note good" : "note"}>
            {previous.status === "submitted" && "Sent. Waiting for Sepolia to include it…"}
            {previous.status === "reverted" && (
              <>
                <strong>Failed on-chain, as expected.</strong> Simulated before sending, the share
                contract gave the reason <code>{previous.attempt?.expectedError}</code>.{" "}
                <TxLink hash={previous.hash}>See the failed transaction on Etherscan</TxLink>
              </>
            )}
            {previous.status === "confirmed" &&
              "The transaction did not fail. Check it on Etherscan."}
            {previous.status === "replaced" && "The wallet replaced this transaction."}
          </p>
        )}
        <ErrorNote error={attempt.error} />
      </div>
    </details>
  );
}
