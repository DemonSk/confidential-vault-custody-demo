import { useQueryClient } from "@tanstack/react-query";
import { vaultQueryKeys } from "@zama-fhe/sdk/vaults";
import { useEffect, useRef, useState } from "react";
import type { Hex, PublicClient } from "viem";
import { sepolia } from "viem/chains";
import { usePublicClient } from "wagmi";
import { readReceipt } from "./receipt";
import { patchTransaction, useRecord } from "./store";

const RETRY_MS = 20_000;

async function syncTransaction(client: PublicClient, hash: Hex) {
  let replaced = false;
  const receipt = await client.waitForTransactionReceipt({
    hash,
    onReplaced: ({ reason, transaction }) => {
      replaced = true;
      // A speed-up keeps the same action under a new hash, which the next sync picks up.
      patchTransaction(
        hash,
        reason === "repriced" ? { hash: transaction.hash } : { status: "replaced" },
      );
    },
  });
  if (replaced) return;
  const block = await client.getBlock({ blockNumber: receipt.blockNumber });
  patchTransaction(hash, readReceipt(receipt, block));
}

/**
 * Completes every submitted transaction from its receipt, including those still pending from an
 * earlier page load. Refreshes balances and batch data when one confirms.
 */
export function useReceiptSync() {
  const client = usePublicClient({ chainId: sepolia.id });
  const queryClient = useQueryClient();
  const { transactions } = useRecord();
  const inFlight = useRef(new Set<Hex>());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!client) return;
    for (const { hash, status, grants } of transactions) {
      // Confirmed records saved before grants were recorded are read again once.
      const outdated = status === "confirmed" && grants === undefined;
      if ((status !== "submitted" && !outdated) || inFlight.current.has(hash)) continue;
      inFlight.current.add(hash);
      syncTransaction(client, hash)
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: ["readContracts"] });
          void queryClient.invalidateQueries({ queryKey: ["balance"] });
          void queryClient.invalidateQueries({ queryKey: vaultQueryKeys.all });
        })
        .catch((error: unknown) => {
          console.warn(`Receipt for ${hash} is not available yet`, error);
          setTimeout(() => setAttempt((value) => value + 1), RETRY_MS);
        })
        .finally(() => inFlight.current.delete(hash));
    }
  }, [client, queryClient, transactions, attempt]);
}
