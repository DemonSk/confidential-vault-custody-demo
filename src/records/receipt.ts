import { getAddress, parseEventLogs, type Block, type Hex, type TransactionReceipt } from "viem";
import { recordedEventsAbi } from "../config/abis";
import { contracts } from "../config/vault";
import type { RecordedEvent, RecordedHandle, TransactionRecord } from "./types";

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
    ...(batchId === undefined ? {} : { batchId }),
  };
}
