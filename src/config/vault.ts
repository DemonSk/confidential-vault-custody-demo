import { defineVault } from "@zama-fhe/sdk/vaults";
import type { Address } from "viem";
import { sepolia } from "viem/chains";
import { contracts } from "./contracts";

export { contracts };

export const vault = defineVault({
  id: "steakhouse-usdc-high-yield",
  chainId: sepolia.id,
  batchers: { deposit: contracts.depositBatcher, redeem: contracts.redeemBatcher },
});

/**
 * The contracts one decryption permit must name: the two confidential tokens for balances, and
 * the batcher for the amount waiting in a batch.
 */
export const permitContracts: Address[] = [
  contracts.cUsdc,
  contracts.cShare,
  contracts.depositBatcher,
];

/** USDCMock, cUSDC and cShare all use 6 decimals. The app checks this on-chain before a deposit. */
export const TOKEN_DECIMALS = 6;

/** `USDCMock.MAX_MINT_AMOUNT_TOKENS`, in whole tokens per call. */
export const MAX_MINT_TOKENS = 1_000_000n;
