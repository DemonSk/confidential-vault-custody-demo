import {
  encodeAbiParameters,
  encodeEventTopics,
  type Address,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { describe, expect, it } from "vitest";
import { aclEventsAbi, recordedEventsAbi } from "../config/abis";
import { contracts } from "../config/vault";
import { readReceipt } from "./receipt";

const account: Address = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const handle = `0x${"ab".repeat(32)}` as Hex;

function receiptWith(status: "success" | "reverted") {
  const transfer = {
    address: contracts.cUsdc.toLowerCase(),
    topics: encodeEventTopics({
      abi: recordedEventsAbi,
      eventName: "ConfidentialTransfer",
      args: { from: account, to: contracts.depositBatcher, amount: handle },
    }),
    data: "0x",
  };
  const joined = {
    address: contracts.depositBatcher.toLowerCase(),
    topics: encodeEventTopics({
      abi: recordedEventsAbi,
      eventName: "Joined",
      args: { batchId: 2211n, account },
    }),
    data: encodeAbiParameters([{ type: "bytes32" }], [handle]),
  };
  // Another vault's batcher in the same transaction, with its own batch number.
  const foreign = {
    address: "0xd12d000000000000000000000000000000000000",
    topics: encodeEventTopics({
      abi: recordedEventsAbi,
      eventName: "BatchCanceled",
      args: { batchId: 7n },
    }),
    data: "0x",
  };
  // A different batcher redeeming the same cUSDC token.
  const otherBatcher: Address = "0xF66Fc55060DF981449Fa746e8F58bD003370bE28";
  const foreignToken = {
    address: contracts.cUsdc.toLowerCase(),
    topics: encodeEventTopics({
      abi: recordedEventsAbi,
      eventName: "UnwrapFinalized",
      args: { receiver: otherBatcher, unwrapRequestId: handle },
    }),
    data: encodeAbiParameters([{ type: "bytes32" }, { type: "uint64" }], [handle, 999n]),
  };
  const foreignHandle = `0x${"cd".repeat(32)}` as Hex;
  const allowed = (caller: Address, grantee: Address, value: Hex) => ({
    address: contracts.acl.toLowerCase(),
    topics: encodeEventTopics({
      abi: aclEventsAbi,
      eventName: "Allowed",
      args: { caller, account: grantee },
    }),
    data: encodeAbiParameters([{ type: "bytes32" }], [value]),
  });
  const grants = [
    allowed(contracts.depositBatcher, account, handle),
    // Another vault's value, and a contract that is not part of this vault.
    allowed(contracts.cUsdc, otherBatcher, foreignHandle),
    allowed(otherBatcher, account, handle),
    {
      address: contracts.acl.toLowerCase(),
      topics: encodeEventTopics({
        abi: aclEventsAbi,
        eventName: "AllowedForDecryption",
        args: { caller: contracts.cUsdc },
      }),
      data: encodeAbiParameters([{ type: "bytes32[]" }], [[handle, foreignHandle]]),
    },
  ];
  return {
    status,
    from: account.toLowerCase(),
    to: contracts.cUsdc.toLowerCase(),
    blockNumber: 123n,
    gasUsed: 456n,
    logs: status === "success" ? [foreign, foreignToken, transfer, joined, ...grants] : [],
  } as unknown as TransactionReceipt;
}

describe("readReceipt", () => {
  it("records the batch, the handles and checksummed addresses of a deposit, ignoring other vaults", () => {
    const record = readReceipt(receiptWith("success"), { timestamp: 1_797_002_712n });
    expect(record).toMatchObject({
      status: "confirmed",
      sender: account,
      targetContract: contracts.cUsdc,
      blockNumber: "123",
      blockTimestamp: new Date(1_797_002_712_000).toISOString(),
      batchId: "2211",
      handles: [
        { event: "ConfidentialTransfer", contract: contracts.cUsdc, handle },
        { event: "Joined", contract: contracts.depositBatcher, handle },
      ],
    });
    expect(record.events?.map((event) => event.name)).toEqual(["ConfidentialTransfer", "Joined"]);
    expect(() => JSON.stringify(record)).not.toThrow();
  });

  it("records the access this vault granted, and not other vaults' grants", () => {
    const record = readReceipt(receiptWith("success"), { timestamp: 1n });
    expect(record.grants).toEqual([
      { handle, grantedBy: contracts.depositBatcher, grantedTo: account },
      { handle, grantedBy: contracts.cUsdc, grantedTo: null },
    ]);
  });

  it("keeps the known batch when a transaction reverts", () => {
    const record = readReceipt(receiptWith("reverted"), { timestamp: 1n });
    expect(record.status).toBe("reverted");
    expect(record).not.toHaveProperty("batchId");
  });
});
