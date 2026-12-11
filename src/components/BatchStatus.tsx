import { useQuery } from "@tanstack/react-query";
import { useBatch, useClaim, useOpenBatches } from "@zama-fhe/react-sdk/vaults";
import type { Batch } from "@zama-fhe/sdk/vaults";
import { useEffect } from "react";
import { formatUnits, type Address } from "viem";
import { sepolia } from "viem/chains";
import { usePublicClient } from "wagmi";
import { contracts, vault } from "../config/vault";
import { formatTime } from "../lib/format";
import { findSettlement, recordSettlement } from "../records/settlement";
import { saveBatch, useRecord } from "../records/store";
import type { DemoRecord } from "../records/types";
import { EncryptedValue } from "./EncryptedValue";
import { AddressLink, ErrorNote, Row, Section } from "./ui";
import { useBalances } from "./useBalances";
import { useVaultCheck } from "./useVaultCheck";

/** The wallets this app recorded as depositors of a batch, from their `Joined` events. */
function depositorsOf(record: DemoRecord, batchId: string): Address[] {
  const accounts = record.transactions
    .filter((tx) => tx.type === "deposit" && tx.status === "confirmed" && tx.batchId === batchId)
    .flatMap((tx) => (tx.sender ? [tx.sender] : []));
  return [...new Set(accounts)];
}

function claimOf(record: DemoRecord, batchId: string, account: Address) {
  return record.transactions.find(
    (tx) =>
      tx.status === "confirmed" &&
      tx.batchId === batchId &&
      tx.events.some((event) => event.name === "Claimed" && event.args.account === account),
  );
}

export function BatchStatus({ account }: { account: Address }) {
  const record = useRecord();
  const open = useOpenBatches(vault, "deposit");
  const joined = [
    ...new Set(
      record.transactions
        .filter(
          (tx) =>
            tx.type === "deposit" &&
            tx.status === "confirmed" &&
            tx.sender === account &&
            tx.batchId !== null,
        )
        .map((tx) => tx.batchId as string),
    ),
  ].reverse();
  const openId = open.data?.[0]?.batchId.toString();
  const shown = joined.length > 0 ? joined : openId ? [openId] : [];

  return (
    <Section title="Batch status">
      {joined.length === 0 && (
        <p className="muted">
          This wallet has no recorded deposit yet. This is the batch a deposit would join now.
        </p>
      )}
      {shown.map((batchId) => (
        <BatchCard key={batchId} batchId={batchId} account={account} />
      ))}
      <ErrorNote error={open.error} />
    </Section>
  );
}

function BatchCard({ batchId, account }: { batchId: string; account: Address }) {
  const record = useRecord();
  const ref = {
    chainId: sepolia.id,
    batcher: contracts.depositBatcher,
    batchId: BigInt(batchId),
  };
  const batch = useBatch(ref, { account });
  const balances = useBalances(account);
  const vaultCheck = useVaultCheck();
  const claim = useClaim();
  const depositors = depositorsOf(record, batchId);
  const claimRecord = claimOf(record, batchId, account);
  const settlement = useSettlementLookup(batch.data, depositors, record);

  const data = batch.data;
  useEffect(() => {
    if (!data || depositors.length === 0) return;
    const dispatched = data.state === "pending" ? null : data.dispatchedAt;
    saveBatch({
      batcher: data.batcher,
      batchId: data.batchId.toString(),
      state: data.state,
      createdAt: toIso(data.createdAt),
      dispatchableAt: toIso(data.dispatchableAt),
      dispatchedAt: dispatched === null ? null : toIso(dispatched),
      exchangeRate:
        data.state === "finalized"
          ? {
              rate: data.exchangeRate.rate.toString(),
              decimals: data.exchangeRate.decimals,
            }
          : null,
      observedAt: toIso(data.observedAt),
    });
  }, [data, depositors.length]);

  const isDepositor = depositors.includes(account);
  const canClaim = isDepositor && !claimRecord && data?.actions.includes("claim") === true;

  return (
    <article>
      <h3>Batch #{batchId}</h3>
      <dl>
        <Row label="Status" kind="public">
          {data ? describeState(data, claimRecord !== undefined) : "Loading…"}
        </Row>
        {data?.state === "finalized" && (
          <Row label="Exchange rate" kind="public">
            {formatUnits(data.exchangeRate.rate, data.exchangeRate.decimals)} shares per cUSDC
          </Row>
        )}
        {depositors.length > 0 && (
          <Row label="Your wallets in this batch" kind="public">
            {depositors.map((depositor) => (
              <span key={depositor} className="spaced">
                <AddressLink address={depositor} />
              </span>
            ))}
          </Row>
        )}
        {isDepositor && !claimRecord && (
          <Row label="Your deposit" kind="confidential">
            <EncryptedValue
              account={account}
              label={`Deposit in batch ${batchId}`}
              handle={data?.deposit ?? undefined}
              contractAddress={contracts.depositBatcher}
              symbol="cUSDC"
            />
          </Row>
        )}
        {claimRecord && (
          <Row label="Your vault shares" kind="confidential">
            <EncryptedValue
              account={account}
              label="Confidential vault share balance"
              handle={balances.data?.cShareHandle}
              contractAddress={contracts.cShare}
              symbol={vaultCheck.data?.shareSymbol ?? "shares"}
            />
          </Row>
        )}
      </dl>
      {depositors.length === 1 && data?.state === "pending" && (
        <p className="warning">
          Only one recorded wallet is in this batch. If nobody else joins, the public batch total
          reveals your deposit. Deposit a different amount from your second wallet before it
          settles.
        </p>
      )}
      <div className="actions">
        <button
          className="secondary"
          disabled={batch.isFetching || settlement.isFetching}
          onClick={() => {
            void batch.refetch();
            void balances.refetch();
            if (data && data.state !== "pending") void settlement.refetch();
          }}
        >
          {batch.isFetching ? "Refreshing…" : "Refresh"}
        </button>
        {canClaim && (
          <button disabled={claim.isPending} onClick={() => claim.mutate({ ...ref, account })}>
            {claim.isPending ? "Claiming…" : "Claim shares now"}
          </button>
        )}
      </div>
      {canClaim && (
        <p className="muted">
          The Zama keeper usually delivers the shares within a few minutes. Claim yourself only if
          it does not.
        </p>
      )}
      <ErrorNote error={batch.error ?? claim.error ?? settlement.error} />
    </article>
  );
}

const toIso = (seconds: bigint) => new Date(Number(seconds) * 1000).toISOString();

function describeState(batch: Batch, claimed: boolean): string {
  switch (batch.state) {
    case "pending":
      return `Pending. Settles at the earliest ${formatTime(batch.dispatchableAt)}`;
    case "dispatched":
      return `Settling since ${formatTime(batch.dispatchedAt)}. The batch total is being decrypted`;
    case "finalized":
      return claimed ? "Settled. Shares delivered" : "Settled. Shares are not delivered yet";
    case "canceled":
      return "Canceled. The deposit can be withdrawn with the batcher's quit function";
  }
}

/** Finds the dispatch, settlement and claim transactions until every recorded depositor is paid. */
function useSettlementLookup(
  batch: Batch | undefined,
  depositors: readonly Address[],
  record: DemoRecord,
) {
  const client = usePublicClient({ chainId: sepolia.id });
  const batchId = batch?.batchId.toString() ?? "";
  const recorded = (type: "dispatch" | "finalize") =>
    record.transactions.some((tx) => tx.type === type && tx.batchId === batchId);
  const complete =
    recorded("dispatch") &&
    recorded("finalize") &&
    depositors.every((account) => claimOf(record, batchId, account));
  const settling = batch !== undefined && batch.state !== "pending" && batch.state !== "canceled";

  return useQuery({
    queryKey: ["settlement", batchId, batch?.state, depositors],
    enabled: client !== undefined && settling && depositors.length > 0 && !complete,
    refetchInterval: complete ? false : 30_000,
    queryFn: async () => {
      if (!client || !batch || batch.state === "pending") return null;
      const found = await findSettlement(client, batch);
      recordSettlement(batch.batchId, batch.batcher, found, depositors);
      return found.claims.length;
    },
  });
}
