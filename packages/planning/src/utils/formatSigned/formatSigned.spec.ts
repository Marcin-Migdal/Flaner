import { describe, expect, it } from "vitest";
import { formatSigned } from "./formatSigned";

const format = (amount: number) => `${amount} zł`;

describe("formatSigned", () => {
  it("puts the sign before the absolute amount, and none before zero", () => {
    expect(formatSigned(220, format)).toBe("+220 zł");
    expect(formatSigned(-62, format)).toBe("−62 zł");
    expect(formatSigned(0, format)).toBe("0 zł");
  });
});
