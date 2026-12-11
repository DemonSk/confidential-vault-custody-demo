import { describe, expect, it } from "vitest";
import { formatAmount, parseAmount } from "./format";

describe("parseAmount", () => {
  it("converts to base units", () => {
    expect(parseAmount("25.5", 6)).toEqual({ ok: true, value: 25_500_000n });
    expect(parseAmount(" 0.000001 ", 6)).toEqual({ ok: true, value: 1n });
  });

  it.each(["", "0", "-1", "1e6", "1,000", "0.0000001", "abc", "18446744073709.551616"])(
    "rejects %j",
    (input) => expect(parseAmount(input, 6).ok).toBe(false),
  );
});

describe("formatAmount", () => {
  it("groups thousands and keeps every decimal", () => {
    expect(formatAmount(1_000_000_000n, 6)).toBe("1,000");
    expect(formatAmount(1_234_567_891n, 6)).toBe("1,234.567891");
    expect(formatAmount(1n, 6)).toBe("0.000001");
  });
});
