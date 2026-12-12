import { useDeposit, useOpenBatches } from "@zama-fhe/react-sdk/vaults";
import { useState, type FormEvent } from "react";
import type { Address } from "viem";
import { contracts, TOKEN_DECIMALS, vault } from "../config/vault";
import { mayBeMined } from "../lib/errors";
import { formatTime, parseAmount } from "../lib/format";
import { resetSdkActivity, useSdkActivity, type SdkActivity } from "../records/sdkEvents";
import { useRecord } from "../records/store";
import { useDecryptedHandle } from "./EncryptedValue";
import { AddressLink, TxLink } from "../ui/links";
import { ErrorNote, Row } from "./ui";
import { useBalances } from "./useBalances";
import { useVaultCheck } from "./useVaultCheck";

const PROGRESS: Record<SdkActivity, string> = {
  idle: "Checking your balance. Your wallet may ask for a signature…",
  encrypting: "Encrypting the amount in your browser…",
  encrypted: "Encrypted. Confirm the transaction in your wallet…",
  submitted: "Submitted. Waiting for confirmation…",
};

export function DepositForm({ account }: { account: Address }) {
  const [input, setInput] = useState("");
  const vaultCheck = useVaultCheck();
  const balances = useBalances(account);
  const cUsdcHandle = balances.data?.cUsdcHandle;
  const balance = useDecryptedHandle(cUsdcHandle, contracts.cUsdc);
  const openBatch = useOpenBatches(vault, "deposit").data?.[0];
  const activity = useSdkActivity();
  const { transactions } = useRecord();
  const deposit = useDeposit({
    onSuccess: () => setInput(""),
    onError: (error) => {
      if (mayBeMined(error)) setInput("");
    },
  });

  const unconfirmed = transactions.find(
    (tx) => tx.type === "deposit" && tx.status === "submitted" && tx.sender === account,
  );
  const amount = parseAmount(input, TOKEN_DECIMALS);
  const reason = vaultCheck.isError
    ? "The vault could not be read. Reload the page to try again"
    : !vaultCheck.data
      ? "Checking the vault contracts…"
      : !vaultCheck.data.verified
        ? "The vault contracts do not match the expected configuration"
        : openBatch?.paused
          ? "The vault is paused"
          : balances.data && !balance.exists
            ? "Wrap some test USDC first"
            : !amount.ok
              ? amount.reason
              : balance.value !== undefined && amount.value > balance.value
                ? "This is more than your confidential USDC balance"
                : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!amount.ok || reason) return;
    resetSdkActivity();
    deposit.mutate({ vault, amount: amount.value });
  }

  const joined = deposit.data?.batches[0];
  const joinHash = deposit.data?.txHashes.at(-1);

  return (
    <>
      <p>
        Your browser encrypts the amount before it reaches the network. The vault collects encrypted
        deposits into a batch and settles them together about once an hour.
      </p>
      <dl>
        <Row label="Vault">
          {vaultCheck.data?.name ?? "Loading…"} <AddressLink address={contracts.erc4626Vault} />
        </Row>
        <Row label="Deposit contract">
          <AddressLink address={contracts.depositBatcher} />
        </Row>
        <Row label="Accepts cUSDC">
          {vaultCheck.data
            ? vaultCheck.data.verified
              ? "Yes, verified on-chain"
              : "No. Deposits are disabled"
            : "Checking…"}
        </Row>
        <Row label="Open batch">
          {openBatch
            ? `${openBatch.batchId}, settles at the earliest ${formatTime(openBatch.dispatchableAt)}`
            : "Loading…"}
        </Row>
      </dl>
      <form onSubmit={submit}>
        <label htmlFor="deposit">Amount in cUSDC, encrypted before sending</label>
        <div className="field">
          <input
            id="deposit"
            inputMode="decimal"
            placeholder="25"
            value={input}
            disabled={deposit.isPending}
            onChange={(event) => setInput(event.target.value)}
          />
          <button disabled={deposit.isPending || reason !== null}>
            {deposit.isPending ? "Depositing…" : "Encrypt and deposit"}
          </button>
        </div>
        {deposit.isPending ? (
          <p role="status">{PROGRESS[activity]}</p>
        ) : (
          <p className="muted">
            {reason ??
              "One transaction. The encrypted transfer itself authorizes the deposit, so there is no separate approval."}
          </p>
        )}
      </form>
      {unconfirmed && !deposit.isPending && (
        <p className="note warn">
          An earlier deposit from this wallet is still confirming:{" "}
          <TxLink hash={unconfirmed.hash} />. Wait for it before you deposit again.
        </p>
      )}
      {joined && joinHash && (
        <p role="status">
          Deposit queued in batch {joined.batchId.toString()}. It reaches the vault when the batch
          settles. <TxLink hash={joinHash}>View transaction</TxLink>
        </p>
      )}
      <ErrorNote error={deposit.error} />
    </>
  );
}
