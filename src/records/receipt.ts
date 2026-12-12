import { getAddress, parseEventLogs, type Block, type Hex, type TransactionReceipt } from "viem";
import { aclEventsAbi, recordedEventsAbi } from "../config/abis";
import { contracts } from "../config/vault";
import type { AccessGrant, RecordedEvent, RecordedHandle, TransactionRecord } from "./types";

/** The event argument that holds a ciphertext handle. Other `bytes32` arguments are identifiers. */
const HANDLE_ARGUMENT: Record<string, string> = {
  ConfidentialTransfer: "amount",
  Wrap: "encryptedWrappedAmount",
  UnwrapRequested: "amount",
  UnwrapFinalized: "encryptedAmount",
  Joined: "amount",
  Claimed: "amount",
  Quit: "amount",
};

/**
 * Zama's keeper settles many vaults in one transaction, and each batcher numbers its own batches.
 * Only events from this vault's contracts are recorded, and only its batcher names the batch.
 */
const RECORDED_CONTRACTS = new Set<string>([
  contracts.usdc,
  contracts.cUsdc,
  contracts.depositBatcher,
  contracts.erc4626Vault,
  contracts.cShare,
]);

/**
 * Other vaults share these token contracts, so a token event counts only when this vault's batcher
 * or the transaction's sender takes part in it.
 */
function concernsThisRun(event: RecordedEvent, sender: string): boolean {
  if (!RECORDED_CONTRACTS.has(event.contract)) return false;
  if (event.contract === contracts.depositBatcher) return true;
  const values = Object.values(event.args);
  return values.includes(contracts.depositBatcher) || values.includes(sender);
}

/** Turns a mined receipt into the recorded fields. */
export function readReceipt(
  receipt: TransactionReceipt,
  block: Pick<Block, "timestamp">,
): Partial<TransactionRecord> {
  const logs = parseEventLogs({ abi: recordedEventsAbi, logs: receipt.logs });
  const events: RecordedEvent[] = logs
    .map((log) => ({
      contract: getAddress(log.address),
      name: log.eventName,
      args: Object.fromEntries(
        Object.entries(log.args).map(([key, value]) => [key, String(value)]),
      ),
    }))
    .filter((event) => concernsThisRun(event, getAddress(receipt.from)));

  const handles: RecordedHandle[] = [];
  for (const event of events) {
    const handle = event.args[HANDLE_ARGUMENT[event.name] ?? ""] as Hex | undefined;
    if (handle) handles.push({ event: event.name, contract: event.contract, handle });
  }

  const grants = readGrants(receipt, events, handles);
  const batchId = events.find((event) => event.contract === contracts.depositBatcher)?.args.batchId;
  return {
    status: receipt.status === "success" ? "confirmed" : "reverted",
    // Receipts carry lowercase addresses. The rest of the app compares checksummed ones.
    sender: getAddress(receipt.from),
    targetContract: receipt.to ? getAddress(receipt.to) : null,
    blockNumber: receipt.blockNumber.toString(),
    blockTimestamp: new Date(Number(block.timestamp) * 1000).toISOString(),
    gasUsed: receipt.gasUsed.toString(),
    handles,
    events,
    grants,
    ...(batchId === undefined ? {} : { batchId }),
  };
}

const OWN_CONTRACTS = new Set<string>([contracts.cUsdc, contracts.depositBatcher, contracts.cShare]);

/**
 * Reads the ACL grants this vault's contracts made. A keeper transaction also carries other vaults'
 * grants, so a grant is kept only when it concerns a value or an account of this run: a handle in
 * the recorded events, the sender, an account named in those events, or one of this vault's
 * contracts other than the granting one.
 */
function readGrants(
  receipt: TransactionReceipt,
  events: RecordedEvent[],
  handles: RecordedHandle[],
): AccessGrant[] {
  const logs = parseEventLogs({
    abi: aclEventsAbi,
    logs: receipt.logs.filter((log) => getAddress(log.address) === contracts.acl),
  });
  const participants = new Set<string>([getAddress(receipt.from), ...OWN_CONTRACTS]);
  for (const event of events) {
    for (const value of Object.values(event.args)) {
      if (/^0x[0-9a-fA-F]{40}$/.test(value)) participants.add(getAddress(value));
    }
  }

  const all = logs.flatMap((log): AccessGrant[] => {
    const grantedBy = getAddress(log.args.caller);
    if (!OWN_CONTRACTS.has(grantedBy)) return [];
    return log.eventName === "Allowed"
      ? [{ handle: log.args.handle, grantedBy, grantedTo: getAddress(log.args.account) }]
      : log.args.handlesList.map((handle) => ({ handle, grantedBy, grantedTo: null }));
  });

  const relevant = new Set<string>(handles.map((item) => item.handle));
  for (const grant of all) {
    if (grant.grantedTo !== null && grant.grantedTo !== grant.grantedBy) {
      if (participants.has(grant.grantedTo)) relevant.add(grant.handle);
    }
  }
  return all.filter(
    (grant) =>
      relevant.has(grant.handle) &&
      (grant.grantedTo === null || participants.has(grant.grantedTo)),
  );
}
