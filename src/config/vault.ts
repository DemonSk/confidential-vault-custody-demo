import { defineVault } from "@zama-fhe/sdk/vaults";
import type { Address } from "viem";
import { sepolia } from "viem/chains";

/** Contracts of the official `steakhouse-usdc-high-yield` Sepolia vault. See RESEARCH.md. */
export const contracts = {
  usdc: "0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF",
  cUsdc: "0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639",
  depositBatcher: "0x5964855395836727Cf62E32d534B54Ccd855eB03",
  redeemBatcher: "0xd06F2a95A810F25745f9dCC1EBb8755877A81726",
  cShare: "0x9A4Ae4951A756B4742ba3a330911af6c1502eA70",
  erc4626Vault: "0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74",
  /** Zama's access control list: which account may use or decrypt each encrypted value. */
  acl: "0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D",
} as const satisfies Record<string, Address>;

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
