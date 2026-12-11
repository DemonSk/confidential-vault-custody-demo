import { formatUnits, parseUnits } from "viem";

const UINT64_MAX = 2n ** 64n - 1n;

export function shorten(hex: string): string {
  return `${hex.slice(0, 6)}…${hex.slice(-4)}`;
}

export function formatAmount(value: bigint, decimals: number): string {
  const [whole = "0", fraction] = formatUnits(value, decimals).split(".");
  const grouped = BigInt(whole).toLocaleString("en-US");
  return fraction ? `${grouped}.${fraction}` : grouped;
}

/**
 * Parses a decimal amount strictly. `parseUnits` rounds extra decimals instead of rejecting them,
 * so the precision is checked here first. Confidential amounts are `euint64`.
 */
export function parseAmount(
  input: string,
  decimals: number,
): { ok: true; value: bigint } | { ok: false; reason: string } {
  const text = input.trim();
  if (text === "") return { ok: false, reason: "Enter an amount" };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, reason: "Enter a plain number" };
  if ((text.split(".")[1]?.length ?? 0) > decimals) {
    return { ok: false, reason: `Use at most ${decimals} decimals` };
  }
  const value = parseUnits(text, decimals);
  if (value === 0n) return { ok: false, reason: "Enter an amount above zero" };
  if (value > UINT64_MAX) return { ok: false, reason: "Amount is too large" };
  return { ok: true, value };
}

export function formatTime(value: bigint | string): string {
  const date = typeof value === "bigint" ? new Date(Number(value) * 1000) : new Date(value);
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
}

export const txUrl = (hash: string) => `https://sepolia.etherscan.io/tx/${hash}`;
export const addressUrl = (address: string) => `https://sepolia.etherscan.io/address/${address}`;
