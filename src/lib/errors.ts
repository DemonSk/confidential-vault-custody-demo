import {
  InsufficientConfidentialBalanceError,
  InsufficientERC20BalanceError,
  NotEntitledError,
  RelayerRequestFailedError,
  SigningRejectedError,
  TransactionOutcomeUnknownError,
  VaultJoinUnconfirmedError,
} from "@zama-fhe/sdk";

function causeChain(error: unknown): unknown[] {
  const chain: unknown[] = [];
  let current = error;
  while (current != null && chain.length < 8 && !chain.includes(current)) {
    chain.push(current);
    current = current instanceof Error ? current.cause : undefined;
  }
  return chain;
}

/** EIP-1193 code 4001, wherever viem or the SDK wrapped it. */
export function isUserRejection(error: unknown): boolean {
  return causeChain(error).some(
    (item) =>
      item instanceof SigningRejectedError ||
      (typeof item === "object" && item !== null && "code" in item && item.code === 4001),
  );
}

/** The transaction was sent and may be mined, so the same action must not be offered again. */
export function mayBeMined(error: unknown): boolean {
  return (
    error instanceof VaultJoinUnconfirmedError || error instanceof TransactionOutcomeUnknownError
  );
}

/** What happened and what to do next. Keeps the underlying messages for anything unrecognized. */
export function describeError(error: unknown): string {
  if (isUserRejection(error)) return "You rejected the request in your wallet. Nothing was sent.";
  if (error instanceof VaultJoinUnconfirmedError) {
    return "Your deposit was mined, but its batch could not be identified yet. Do not submit it again. Check the transaction history below.";
  }
  if (error instanceof TransactionOutcomeUnknownError) {
    return "The transaction was sent, but its result could not be read. Do not submit it again until you have checked it on Etherscan. The history below keeps checking.";
  }
  if (error instanceof InsufficientConfidentialBalanceError) {
    return "Your confidential cUSDC balance is lower than this amount. Wrap more test USDC or enter less.";
  }
  if (error instanceof InsufficientERC20BalanceError) {
    return "Your public USDC balance is lower than this amount. Mint more test USDC first.";
  }
  if (error instanceof NotEntitledError) {
    return "This wallet is not permitted to decrypt this value (on-chain ACL check).";
  }
  const messages = causeChain(error)
    .slice(0, 4)
    .map((item) =>
      item instanceof Error
        ? ((item as { shortMessage?: string }).shortMessage ?? item.message)
        : String(item),
    );
  const detail = [...new Set(messages)].join(" — ");
  if (/insufficient funds/i.test(detail)) {
    return "This wallet does not have enough Sepolia ETH to pay for gas. Fund it from a faucet.";
  }
  if (causeChain(error).some((item) => item instanceof RelayerRequestFailedError)) {
    return `The Zama relayer request failed. Wait a moment and try again. ${detail}`;
  }
  return detail || "Unknown error.";
}
