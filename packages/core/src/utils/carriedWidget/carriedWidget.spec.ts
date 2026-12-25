import { describe, expect, it } from "vitest";
import type { DashboardWidget, Grid, Place, WidgetSizes } from "../arrangement";
import { arrangeCarried, pickUp, stepCarried, type Direction } from "./carriedWidget";

const place = (x: number, y: number, w: number, h: number): Place => ({ x, y, w, h });
const widget = (id: string, desktop: Place, phone = desktop): DashboardWidget => ({ id, phone, desktop });
const SIZES: WidgetSizes = {
  phone: { columns: { min: 1, max: 2 }, rows: { min: 2, max: 6 } },
  desktop: { columns: { min: 2, max: 4 }, rows: { min: 2, max: 8 } },
};
const isShown = (id: string) => id !== "unknown";

/** Two medium widgets side by side and one below on the left, on a desktop; one under another on a phone */
const WIDGETS = [
  widget("a", place(0, 0, 3, 3), place(0, 0, 1, 2)),
  widget("b", place(3, 0, 3, 3), place(1, 0, 1, 2)),
  widget("c", place(0, 3, 3, 3), place(0, 2, 2, 3)),
];

type Step = Direction | `shift+${Direction}`;
/** Picks the widget up and does the steps */
const carry = (widgets: DashboardWidget[], id: string, steps: Step[], grid: Grid = "desktop") => {
  const start = pickUp(widgets, grid, id);
  if (!start) throw new Error("No such widget");
  return steps.reduce((carried, step) => {
    const isResize = step.startsWith("shift+");
    const direction = (["up", "down", "left", "right"] as const).find((name) => step.endsWith(name));
    if (!direction) throw new Error("No such direction");
    return stepCarried(carried, { direction, isResize }, { sizes: SIZES[grid], isShown });
  }, start);
};
const placesOf = (widgets: DashboardWidget[], grid: Grid = "desktop") => widgets.map((each) => Object.values(each[grid]).join(" "));

describe("carriedWidget", () => {
  it("does not pick up a widget that is not on the dashboard", () => {
    expect(pickUp(WIDGETS, "desktop", "z")).toBeNull();
  });

  it("moves cell by cell, pushing others only while it stands on them", () => {
    expect(carry(WIDGETS, "a", ["right"]).to).toEqual(place(1, 0, 3, 3));
    // "b" goes down past "a", which it cannot swap with yet
    expect(placesOf(arrangeCarried(carry(WIDGETS, "a", ["right"]), isShown))).toEqual(["1 0 3 3", "3 3 3 3", "0 3 3 3"]);
    expect(placesOf(arrangeCarried(carry(WIDGETS, "a", ["right", "right", "right"]), isShown))).toEqual([
      "3 0 3 3",
      "0 0 3 3",
      "0 3 3 3",
    ]);
    expect(placesOf(arrangeCarried(carry(WIDGETS, "a", ["right", "left"]), isShown))).toEqual(placesOf(WIDGETS));
  });

  it("stops at the edges and two rows below the others, and returns the same object then", () => {
    const atStart = carry(WIDGETS, "a", []);
    expect(stepCarried(atStart, { direction: "left", isResize: false }, { sizes: SIZES.desktop, isShown })).toBe(atStart);
    expect(stepCarried(atStart, { direction: "up", isResize: false }, { sizes: SIZES.desktop, isShown })).toBe(atStart);
    expect(carry(WIDGETS, "a", Array<Step>(20).fill("down")).to).toEqual(place(0, 8, 3, 3));
  });

  it("resizes within the sizes of the widget, right and down making it larger", () => {
    expect(carry(WIDGETS, "a", ["shift+right", "shift+right", "shift+down"]).to).toEqual(place(0, 0, 4, 4));
    expect(carry(WIDGETS, "a", ["shift+left", "shift+left", "shift+up", "shift+up"]).to).toEqual(place(0, 0, 2, 2));
  });

  it("keeps the right edge of a widget that touches it, like its left corner does, and comes back to the start", () => {
    expect(carry(WIDGETS, "b", ["shift+right"]).to).toEqual(place(2, 0, 4, 3));
    expect(carry(WIDGETS, "b", ["shift+left"]).to).toEqual(place(4, 0, 2, 3));
    expect(carry(WIDGETS, "b", ["shift+left", "shift+right"]).to).toEqual(place(3, 0, 3, 3));
    expect(carry(WIDGETS, "b", ["shift+right"], "phone").to).toEqual(place(0, 0, 2, 2));
  });

  it("moves with the new size after resizing", () => {
    expect(carry(WIDGETS, "a", ["shift+left", "right", "right", "right", "right", "right"]).to).toEqual(place(4, 0, 2, 3));
    expect(carry(WIDGETS, "a", ["shift+right", "right", "right", "right"]).to).toEqual(place(2, 0, 4, 3));
  });

  it("lets a widget that stood lower than the limit go back there", () => {
    const widgets = [widget("a", place(0, 0, 3, 3)), widget("b", place(0, 12, 3, 3))];
    expect(carry(widgets, "b", ["up", "down", "down"]).to).toEqual(place(0, 12, 3, 3));
  });
});
