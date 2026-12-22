import { describe, expect, it } from "vitest";
import { windingRadius } from "./SpoolDrawing.utils";

describe("windingRadius", () => {
  // Radii drawn in the design (docs/design/redesign-2026-12/spooler)
  it.each([
    [86, 28.6],
    [412, 45.6],
    [742, 57.9],
    [1000, 66],
  ])("draws %i g of 1000 g with radius %f", (grams, radius) => {
    expect(windingRadius(grams, 1000)).toBeCloseTo(radius, 1);
  });

  it("stays between an empty and a full spool", () => {
    expect(windingRadius(0, 1000)).toBe(22);
    expect(windingRadius(-5, 1000)).toBe(22);
    expect(windingRadius(1200, 1000)).toBe(66);
    expect(windingRadius(500, 0)).toBe(22);
  });
});
