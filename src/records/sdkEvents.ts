import { ZamaSDKEvents, type ZamaSDKEvent } from "@zama-fhe/sdk";
import { useSyncExternalStore } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { getConnection } from "wagmi/actions";
import { contracts } from "../config/vault";
import { addTransaction } from "./store";
import type { TransactionType } from "./types";

// The SDK emits an event the moment a wallet returns a hash. Recording from this one place covers
// every SDK transaction, even when the component that started it is gone.

/** What the SDK is doing now, for progress messages. */
export type SdkActivity = "idle" | "encrypting" | "encrypted" | "submitted";

let activity: SdkActivity = "idle";
let lastEncryptionMs: number | null = null;
const listeners = new Set<() => void>();

function setActivity(next: SdkActivity) {
  activity = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useSdkActivity = () => useSyncExternalStore(subscribe, () => activity);

/** Call before starting an action, so its progress does not begin with the previous result. */
export const resetSdkActivity = () => setActivity("idle");

const VAULT_TYPES: Record<string, TransactionType> = {
  join: "deposit",
  claim: "claim",
  quit: "quit",
  dispatchBatch: "dispatch",
  finalize: "finalize",
};

export function recordSdkEvent(event: ZamaSDKEvent, config: Config) {
  const record = (hash: Hex, type: TransactionType, targetContract?: Hex) => {
    setActivity("submitted");
    addTransaction({
      hash,
      type,
      origin: "app",
      sender: getConnection(config).address,
      targetContract,
      encryptionMs: type === "deposit" ? lastEncryptionMs : null,
    });
  };

  switch (event.type) {
    case ZamaSDKEvents.EncryptStart:
      lastEncryptionMs = null;
      return setActivity("encrypting");
    case ZamaSDKEvents.EncryptEnd:
      lastEncryptionMs = Math.round(event.durationMs);
      return setActivity("encrypted");
    case ZamaSDKEvents.ApproveUnderlyingSubmitted:
      return record(event.txHash, "approve", contracts.usdc);
    case ZamaSDKEvents.ShieldSubmitted:
      return record(event.txHash, "wrap", contracts.cUsdc);
    case ZamaSDKEvents.VaultSubmitted:
      // A deposit is a transfer of cUSDC to the batcher. The receipt confirms the target.
      return record(event.txHash, VAULT_TYPES[event.vaultOperation] ?? "other");
    default:
      return;
  }
}
