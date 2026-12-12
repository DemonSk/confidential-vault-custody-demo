import type { Address, Hex } from "viem";

export type TransactionType =
  | "mint"
  | "approve"
  | "wrap"
  | "deposit"
  | "dispatch"
  | "finalize"
  | "claim"
  | "quit"
  /** Another wallet trying to move a customer's encrypted shares. It is expected to fail. */
  | "transferAttempt"
  | "other";

/** `replaced`: the wallet cancelled it or sent a different transaction with the same nonce. */
export type TransactionStatus = "submitted" | "confirmed" | "reverted" | "replaced";

export interface RecordedEvent {
  contract: Address;
  name: string;
  /** Decoded arguments. Integers are decimal strings. */
  args: Record<string, string>;
}

/** A reference to an encrypted value. It is public and reveals nothing about the amount. */
export interface RecordedHandle {
  event: string;
  contract: Address;
  handle: Hex;
}

/**
 * Access to an encrypted value, granted on-chain by the contract that produced it. A wallet that is
 * granted access can decrypt the value. A contract can use it in further encrypted computation.
 */
export interface AccessGrant {
  handle: Hex;
  grantedBy: Address;
  /** `null` when the value was made publicly decryptable. */
  grantedTo: Address | null;
}

/** What a `transferAttempt` tried to move, and the error a simulation predicted before sending. */
export interface TransferAttempt {
  owner: Address;
  handle: Hex;
  expectedError: string;
}

export interface TransactionRecord {
  hash: Hex;
  chainId: number;
  type: TransactionType;
  status: TransactionStatus;
  /** `keeper`: found on-chain, not sent from this app. */
  origin: "app" | "keeper";
  sender: Address | null;
  targetContract: Address | null;
  /** When this browser learned the hash. Absent for transactions found on-chain. */
  submittedAt: string | null;
  blockNumber: string | null;
  blockTimestamp: string | null;
  gasUsed: string | null;
  batchId: string | null;
  handles: RecordedHandle[];
  events: RecordedEvent[];
  attempt?: TransferAttempt;
  /** Access granted in this transaction. Absent in records made before grants were recorded. */
  grants?: AccessGrant[];
  /** Browser encryption time for a deposit. */
  encryptionMs: number | null;
}

export interface BatchRecord {
  batcher: Address;
  batchId: string;
  state: "pending" | "dispatched" | "finalized" | "canceled";
  createdAt: string;
  dispatchableAt: string;
  dispatchedAt: string | null;
  exchangeRate: { rate: string; decimals: number } | null;
  observedAt: string;
}

/** A decrypted testnet value the user chose to publish. Never written automatically. */
export interface DisclosedValue {
  label: string;
  account: Address;
  contract: Address;
  handle: Hex;
  value: string;
  decimals: number;
  symbol: string;
  disclosedAt: string;
}

/** One attempt to decrypt a wallet's vault shares. A decrypted value is never stored here. */
export interface AccessCheck {
  owner: Address;
  requester: Address;
  contract: Address;
  handle: Hex;
  /** `ACL.persistAllowed` for each wallet, read on-chain. */
  ownerAllowed: boolean;
  requesterAllowed: boolean;
  outcome: "decrypted" | "refused";
  /** The SDK error code of a refusal. */
  errorCode: string | null;
  checkedAt: string;
}

export interface DemoRecord {
  version: 1;
  transactions: TransactionRecord[];
  batches: BatchRecord[];
  disclosed: DisclosedValue[];
  accessChecks: AccessCheck[];
}
