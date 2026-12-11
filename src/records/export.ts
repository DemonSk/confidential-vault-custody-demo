import { sepolia } from "viem/chains";
import { contracts, vault } from "../config/vault";
import type { DemoRecord } from "./types";

export function buildExport(record: DemoRecord, exportedAt = new Date()) {
  return {
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    network: { name: "Ethereum Sepolia", chainId: sepolia.id, testnet: true },
    vault: { id: vault.id, contracts },
    transactions: record.transactions,
    batches: record.batches,
    accessChecks: record.accessChecks,
    voluntarilyDisclosedDemoData: {
      notice:
        "These testnet values are encrypted on-chain. The wallet owner decrypted them and chose to publish them for this demo.",
      values: record.disclosed,
    },
  };
}

export function downloadExport(record: DemoRecord) {
  const json = JSON.stringify(buildExport(record), null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `sepolia-vault-run-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
