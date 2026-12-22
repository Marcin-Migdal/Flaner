import { describe, expect, it } from "vitest";
import { formatGrams, formatTotalWeight } from "./weight";

describe("formatGrams", () => {
  it("uses the language's decimal separator and at most two decimals", () => {
    expect(formatGrams(24.5, "pl")).toBe("24,5 g");
    expect(formatGrams(24.5, "en")).toBe("24.5 g");
    expect(formatGrams(0.1 + 0.2, "en")).toBe("0.3 g");
  });

  it("does not group thousands", () => {
    expect(formatGrams(12500, "en")).toBe("12500 g");
  });
});

describe("formatTotalWeight", () => {
  it("switches to kilograms at 1000 g", () => {
    expect(formatTotalWeight(999.5, "pl")).toBe("999,5 g");
    expect(formatTotalWeight(1000, "pl")).toBe("1 kg");
    expect(formatTotalWeight(2205, "pl")).toBe("2,21 kg");
  });
});
