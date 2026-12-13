import { describe, expect, it } from "vitest";
import type { AccessCheck, DisclosedValue, TransactionRecord } from "../records/types";
import { buildReplay, factsUpTo, findGaps, senderName, type ExportedRun } from "./replay";
import json from "./run.json";

const recorded = json as unknown as ExportedRun;

/** The recording plus the disclosures and the refused request that a complete run contains. */
function completeRun(): ExportedRun {
  const { customer } = buildReplay(recorded);
  const deposit = recorded.transactions.find(
    (tx) => tx.type === "deposit" && tx.sender === customer,
  )!;
  const { cShare, depositBatcher } = recorded.vault.contracts;
  const shared = { account: customer, decimals: 6, symbol: "x", label: "x", disclosedAt: "" };
  const values: DisclosedValue[] = [
    {
      ...shared,
      contract: depositBatcher,
      handle: deposit.handles.find((item) => item.event === "Joined")!.handle,
      value: "5000000",
    },
    { ...shared, contract: cShare, handle: "0x01", value: "6000000" },
  ];
  const refusal: AccessCheck = {
    owner: customer,
    requester: "0x02",
    contract: cShare,
    handle: "0x01",
    ownerAllowed: true,
    requesterAllowed: false,
    outcome: "refused",
    errorCode: "NOT_ENTITLED",
    checkedAt: "",
  };
  return {
    ...recorded,
    voluntarilyDisclosedDemoData: { values },
    accessChecks: [refusal],
  };
}

const ledgerAt = (run: ExportedRun, stepId: string) => {
  const replay = buildReplay(run);
  const index = replay.steps.findIndex((step) => step.id === stepId);
  return Object.fromEntries(factsUpTo(replay, index).map((fact) => [fact.id, fact]));
};

describe("the bundled recording", () => {
  it("contains a deposit, its settlement and a public batch total", () => {
    const replay = buildReplay(recorded);
    const byId = Object.fromEntries(replay.steps.map((step) => [step.id, step]));
    expect(byId.join!.transactions).toHaveLength(1);
    expect(byId.settle!.transactions).toHaveLength(2);
    expect(byId.deliver!.transactions).toHaveLength(1);
    expect(byId.settle!.facts[0]!.everyone.kind).toBe("plain");
  });

  it("is complete, so every step of the demo is filled from recorded data", () => {
    expect(findGaps(recorded).gaps).toEqual([]);
  });

  it("holds no key or signature material", () => {
    expect(JSON.stringify(json)).not.toMatch(/private.?key|mnemonic|signature|keypair/i);
  });
});

describe("buildReplay", () => {
  it("never shows an undisclosed amount", () => {
    const ledger = ledgerAt({ ...recorded, voluntarilyDisclosedDemoData: { values: [] } }, "read");
    expect(ledger.deposit!.owner).toEqual({ kind: "undisclosed" });
    expect(ledger.shares!.owner).toEqual({ kind: "undisclosed" });
  });

  it("shows disclosed amounts to the owner only", () => {
    const ledger = ledgerAt(completeRun(), "read");
    expect(ledger.deposit).toMatchObject({
      everyone: { kind: "sealed" },
      owner: { kind: "opened", text: "5 cUSDC" },
    });
    expect(ledger.shares).toMatchObject({
      everyone: { kind: "sealed" },
      owner: { kind: "opened", text: "6 shares" },
    });
  });

  it("takes the batch total from this vault, not another one in the same transaction", () => {
    const run = structuredClone(recorded);
    const finalize = run.transactions.find((tx) => tx.type === "finalize")!;
    const own = ledgerAt(run, "settle").total;
    finalize.events.unshift({
      contract: run.vault.contracts.cShare,
      name: "UnwrapFinalized",
      args: { receiver: "0x03", cleartextAmount: "1" },
    });
    expect(ledgerAt(run, "settle").total).toEqual(own);
  });
});

describe("access", () => {
  const replay = buildReplay(recorded);
  const byId = Object.fromEntries(replay.steps.map((step) => [step.id, step]));
  const deposit = byId.join!.transactions[0]!;

  it("lists who may use each encrypted value, from the grants recorded on-chain", () => {
    const holders = byId.join!.access!.holders;
    expect(holders[0]).toMatchObject({
      address: replay.customer,
      canDecrypt: true,
      grantedBy: "the batch contract",
      grantedIn: { hash: deposit.hash },
    });
    expect(holders.slice(1).every((holder) => !holder.canDecrypt)).toBe(true);
  });

  it("shows the batch total as public, and the shares as the customer's alone", () => {
    expect(byId.settle!.access!.holders).toContainEqual(
      expect.objectContaining({ address: null, grantedBy: "the confidential USDC contract" }),
    );
    const readers = byId.deliver!.access!.holders.filter((holder) => holder.canDecrypt);
    expect(readers.map((holder) => holder.address)).toEqual([replay.customer]);
  });

  it("names who sent each transaction", () => {
    expect(senderName(replay, deposit)).toBe("the customer");
    expect(senderName(replay, byId.deliver!.transactions[0]!)).toBe("Zama's settlement service");
  });

  it("leaves access out of a run recorded without grants", () => {
    const run = structuredClone(completeRun());
    for (const tx of run.transactions) delete tx.grants;
    expect(buildReplay(run).steps.some((step) => step.access)).toBe(false);
    expect(findGaps(run).gaps).toEqual([
      "Keep the live page open until it has read the access grants",
    ]);
  });
});

describe("the refused wallet", () => {
  it("links its failed on-chain attempt and the permission to check on Etherscan", () => {
    const run = completeRun();
    const { customer } = buildReplay(run);
    const failed: TransactionRecord = {
      ...run.transactions.find((tx) => tx.type === "mint")!,
      hash: `0x${"12".repeat(32)}`,
      type: "transferAttempt",
      status: "reverted",
      sender: "0x02",
      attempt: {
        owner: customer,
        handle: "0x01",
        expectedError: "ERC7984UnauthorizedUseOfEncryptedAmount",
      },
    };
    const refuse = buildReplay({ ...run, transactions: [...run.transactions, failed] }).steps.at(
      -1,
    )!;
    expect(refuse.transactions.map((tx) => tx.hash)).toEqual([failed.hash]);
    expect(refuse.aclCheck).toEqual({
      handle: "0x01",
      accounts: [
        { label: "The customer", address: customer, allowed: true },
        { label: "The second wallet", address: "0x02", allowed: false },
      ],
    });
    expect(findGaps({ ...run, transactions: [...run.transactions, failed] }).gaps).toEqual([]);
  });
});

describe("the refused customer", () => {
  it("tells the refusal from the customer's side when the customer asked for another depositor's shares", () => {
    const run = completeRun();
    const { customer, otherWallets } = buildReplay(run);
    const other = otherWallets[0]!;
    const asked: AccessCheck = {
      ...run.accessChecks![0]!,
      owner: other,
      requester: customer,
      handle: "0x03",
    };
    const refuse = buildReplay({ ...run, accessChecks: [asked] }).steps.at(-1)!;
    expect(refuse.title).toBe("The customer asks for someone else's shares, and is refused");
    expect(refuse.refusal).toEqual(asked);
    expect(refuse.aclCheck).toEqual({
      handle: "0x03",
      accounts: [
        { label: "The second depositor", address: other, allowed: true },
        { label: "The customer", address: customer, allowed: false },
      ],
    });
    expect(findGaps({ ...run, accessChecks: [asked] }).gaps).toEqual([]);
  });

  it("ignores a refusal between wallets that did not deposit in the batch", () => {
    const run = completeRun();
    const { customer } = buildReplay(run);
    const unrelated: AccessCheck = { ...run.accessChecks![0]!, owner: "0x09", requester: customer };
    expect(findGaps({ ...run, accessChecks: [unrelated] }).gaps).toHaveLength(1);
  });
});

describe("findGaps", () => {
  it("reports nothing for a complete run", () => {
    expect(findGaps(completeRun()).gaps).toEqual([]);
  });

  it("names what is missing", () => {
    const run = { ...completeRun(), accessChecks: [] };
    expect(findGaps(run).gaps).toEqual([
      "Let one depositor try to decrypt the other depositor's shares",
    ]);
    expect(findGaps({ ...run, transactions: [] })).toEqual({
      customer: null,
      gaps: ["Make a confidential deposit"],
    });
  });
});
