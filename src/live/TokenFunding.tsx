import { useShield } from "@zama-fhe/react-sdk";
import { useState, type FormEvent } from "react";
import { parseUnits, type Address } from "viem";
import { sepolia } from "viem/chains";
import { useWriteContract } from "wagmi";
import { usdcAbi } from "../config/abis";
import { contracts, MAX_MINT_TOKENS, TOKEN_DECIMALS } from "../config/vault";
import { parseAmount } from "../lib/format";
import { resetSdkActivity } from "../records/sdkEvents";
import { addTransaction, useRecord } from "../records/store";
import { TxLink } from "../ui/links";
import { ErrorNote } from "./ui";
import { useBalances } from "./useBalances";

export function MintForm({ account }: { account: Address }) {
  const [input, setInput] = useState("1000");
  const write = useWriteContract();
  const { transactions } = useRecord();
  const amount = parseAmount(input, TOKEN_DECIMALS);
  const tooLarge = amount.ok && amount.value > parseUnits(String(MAX_MINT_TOKENS), TOKEN_DECIMALS);
  const reason = !amount.ok ? amount.reason : tooLarge ? "At most 1,000,000 USDC per mint" : null;
  const confirming =
    transactions.find((tx) => tx.hash === write.data)?.status === "submitted";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!amount.ok || reason) return;
    write.mutate(
      {
        chainId: sepolia.id,
        address: contracts.usdc,
        abi: usdcAbi,
        functionName: "mint",
        args: [account, amount.value],
      },
      {
        onSuccess: (hash) =>
          addTransaction({
            hash,
            type: "mint",
            origin: "app",
            sender: account,
            targetContract: contracts.usdc,
          }),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <p>
        USDC on Sepolia is a test token that anyone can mint. This transaction and its amount are
        public, like any normal token transfer.
      </p>
      <label htmlFor="mint">Amount in USDC</label>
      <div className="field">
        <input
          id="mint"
          inputMode="decimal"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button disabled={write.isPending || confirming || reason !== null}>
          {write.isPending ? "Confirm in your wallet…" : confirming ? "Confirming…" : "Mint"}
        </button>
      </div>
      {reason && <p className="muted">{reason}</p>}
      {write.data && (
        <p>
          Mint transaction: <TxLink hash={write.data} />
        </p>
      )}
      <ErrorNote error={write.error} />
    </form>
  );
}

type WrapStep = "approve" | "confirm-approve" | "confirm-wrap";

const WRAP_STEPS: Record<WrapStep, string> = {
  approve: "Step 1 of 2: approve in your wallet…",
  "confirm-approve": "Approval sent. When it confirms, your wallet asks for step 2 of 2…",
  "confirm-wrap": "Wrap sent. Waiting for confirmation…",
};

export function WrapForm({ account }: { account: Address }) {
  const [input, setInput] = useState("100");
  const [step, setStep] = useState<WrapStep>("approve");
  const balances = useBalances(account);
  const shield = useShield({ address: contracts.cUsdc });
  const amount = parseAmount(input, TOKEN_DECIMALS);
  const usdc = balances.data?.usdc;
  const reason = !amount.ok
    ? amount.reason
    : usdc === undefined
      ? "Loading your USDC balance…"
      : amount.value > usdc
        ? "This is more than your public USDC balance"
        : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!amount.ok || reason) return;
    setStep("approve");
    resetSdkActivity();
    shield.mutate({
      amount: amount.value,
      approvalStrategy: "exact",
      onApprovalSubmitted: () => setStep("confirm-approve"),
      onShieldSubmitted: () => setStep("confirm-wrap"),
    });
  }

  return (
    <form onSubmit={submit}>
      <p>
        Wrapping swaps public USDC for cUSDC, whose balances are encrypted. The wrapped amount is
        still public, so wrap more than you plan to deposit.
      </p>
      <label htmlFor="wrap">Amount in USDC</label>
      <div className="field">
        <input
          id="wrap"
          inputMode="decimal"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button disabled={shield.isPending || reason !== null}>
          {shield.isPending ? "Wrapping…" : "Approve and wrap"}
        </button>
      </div>
      {shield.isPending ? (
        <p role="status">{WRAP_STEPS[step]}</p>
      ) : (
        <p className="muted">
          {reason ??
            "Your wallet asks twice: once to approve the amount, once to wrap it."}
        </p>
      )}
      {shield.data && (
        <p role="status">
          Wrapped. <TxLink hash={shield.data.txHash}>View transaction</TxLink>
        </p>
      )}
      <ErrorNote error={shield.error} />
    </form>
  );
}
