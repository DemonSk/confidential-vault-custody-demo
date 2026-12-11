import { parseAbiItem, type Address, type Hex, type PublicClient } from "viem";
import { addTransaction } from "./store";

// Zama's keeper normally settles batches, so the app has to find those transactions on-chain.
// Public RPC nodes time out on wide log scans. The dispatch time is known, so the scan starts at
// that block and stays narrow.

const dispatched = parseAbiItem("event BatchDispatched(uint256 indexed batchId)");
const finalized = parseAbiItem("event BatchFinalized(uint256 indexed batchId, uint64 exchangeRate)");
const claimed = parseAbiItem(
  "event Claimed(uint256 indexed batchId, address indexed account, bytes32 amount)",
);

const SLOT_SECONDS = 12n;
const SCAN_STEP = 1_000n;
const MAX_SCAN = 5_000n;

/** The block mined at `timestamp`, or the closest one found. */
export async function findBlockAt(client: PublicClient, timestamp: bigint): Promise<bigint> {
  let block = await client.getBlock();
  for (let step = 0; step < 12 && block.timestamp !== timestamp; step++) {
    const distance = (block.timestamp - timestamp) / SLOT_SECONDS;
    if (distance === 0n) break;
    const blockNumber: bigint = block.number - distance;
    block = await client.getBlock({ blockNumber });
  }
  return block.number;
}

export interface SettlementTransactions {
  dispatch: Hex | null;
  finalize: Hex | null;
  claims: { account: Address; hash: Hex }[];
}

export async function findSettlement(
  client: PublicClient,
  batch: { batcher: Address; batchId: bigint; dispatchedAt: bigint },
): Promise<SettlementTransactions> {
  const { batcher: address, batchId, dispatchedAt } = batch;
  const result: SettlementTransactions = { dispatch: null, finalize: null, claims: [] };
  const start = (await findBlockAt(client, dispatchedAt)) - 3n;
  const latest = await client.getBlockNumber();
  const end = latest < start + MAX_SCAN ? latest : start + MAX_SCAN;

  for (let fromBlock = start; fromBlock <= end; fromBlock += SCAN_STEP) {
    const toBlock = fromBlock + SCAN_STEP - 1n < end ? fromBlock + SCAN_STEP - 1n : end;
    const logs = await client.getLogs({
      address,
      events: [dispatched, finalized, claimed],
      fromBlock,
      toBlock,
      strict: true,
    });
    for (const log of logs) {
      if (log.args.batchId !== batchId) continue;
      if (log.eventName === "BatchDispatched") result.dispatch = log.transactionHash;
      if (log.eventName === "BatchFinalized") result.finalize = log.transactionHash;
      if (log.eventName === "Claimed") {
        result.claims.push({ account: log.args.account, hash: log.transactionHash });
      }
    }
  }
  return result;
}

/** Adds the settlement transactions that concern this app's wallets to the record. */
export function recordSettlement(
  batchId: bigint,
  batcher: Address,
  found: SettlementTransactions,
  accounts: readonly Address[],
) {
  const shared = { origin: "keeper", targetContract: batcher, batchId: batchId.toString() } as const;
  if (found.dispatch) addTransaction({ ...shared, hash: found.dispatch, type: "dispatch" });
  if (found.finalize) addTransaction({ ...shared, hash: found.finalize, type: "finalize" });
  const known = new Set(accounts.map((account) => account.toLowerCase()));
  for (const claim of found.claims) {
    if (known.has(claim.account.toLowerCase())) {
      addTransaction({ ...shared, hash: claim.hash, type: "claim" });
    }
  }
}
