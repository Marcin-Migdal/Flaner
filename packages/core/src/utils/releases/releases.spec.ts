import { describe, expect, it } from "vitest";
import type { DashboardWidget, WidgetSizes } from "../arrangement";
import { fitToCatalogue, getNewWidgets, moveTakenLast, pickDefault } from "./releases";

const widget = (id: string, phone: number[], desktop: number[]): DashboardWidget => {
  const place = ([x, y, w, h]: number[]) => ({ x, y, w, h });
  return { id, phone: place(phone), desktop: place(desktop) };
};

const ANY_SIZE: WidgetSizes = {
  phone: { columns: { min: 1, max: 2 }, rows: { min: 2, max: 6 } },
  desktop: { columns: { min: 2, max: 4 }, rows: { min: 2, max: 8 } },
};
const range = (min: number, max = min) => ({ min, max });

/** A fake catalogue: the sizes of the widgets it knows */
const catalogue = (sizes: Record<string, WidgetSizes>, withdrawn: string[] = []) => ({
  getSizes: (id: string): WidgetSizes | undefined => sizes[id],
  withdrawn,
});

describe("fitToCatalogue", () => {
  const A = widget("a", [0, 0, 2, 3], [0, 0, 3, 3]);
  const B = widget("b", [0, 3, 1, 2], [3, 0, 3, 3]);
  const C = widget("c", [1, 3, 1, 2], [0, 3, 3, 3]);

  it("leaves an arrangement that fits as it is, with its empty places", () => {
    const widgets = [A, widget("b", [1, 9, 1, 2], [2, 12, 2, 2])];
    expect(fitToCatalogue(widgets, catalogue({ a: ANY_SIZE, b: ANY_SIZE }))).toEqual(widgets);
  });

  it("shows a widget in the nearest size it still allows, and neighbours move down", () => {
    const wide = { ...ANY_SIZE, desktop: { columns: range(4), rows: range(4, 8) } };
    expect(fitToCatalogue([A, B, C], catalogue({ a: wide, b: ANY_SIZE, c: ANY_SIZE }))).toEqual([
      widget("a", [0, 0, 2, 3], [0, 0, 4, 4]),
      widget("b", [0, 3, 1, 2], [3, 4, 3, 3]),
      widget("c", [1, 3, 1, 2], [0, 4, 3, 3]),
    ]);
  });

  it("keeps the changed widget in place also when the neighbour comes before it", () => {
    const wide = { ...ANY_SIZE, desktop: { ...ANY_SIZE.desktop, columns: range(4) } };
    // No room to the right: it reaches to the left and the neighbour gives way
    expect(fitToCatalogue([A, B], catalogue({ a: ANY_SIZE, b: wide }))).toEqual([
      widget("a", [0, 0, 2, 3], [0, 3, 3, 3]),
      widget("b", [0, 3, 1, 2], [2, 0, 4, 3]),
    ]);
  });

  it("makes a widget smaller without pulling the others up", () => {
    const small: WidgetSizes = {
      phone: { columns: range(1), rows: range(2) },
      desktop: { columns: range(2), rows: range(2) },
    };
    expect(fitToCatalogue([A, B], catalogue({ a: small, b: ANY_SIZE }))).toEqual([
      widget("a", [0, 0, 1, 2], [0, 0, 2, 2]),
      B,
    ]);
  });

  it("drops a withdrawn widget, whose place stays empty", () => {
    expect(fitToCatalogue([A, B], catalogue({ b: ANY_SIZE }, ["a"]))).toEqual([B]);
  });

  it("keeps an unknown widget untouched and in nobody's way", () => {
    const unknown = widget("unknown", [0, 0, 2, 9], [0, 0, 6, 9]);
    expect(fitToCatalogue([unknown, A], catalogue({ a: ANY_SIZE }))).toEqual([unknown, A]);
  });

  it("gives a widget that is known again its place back when nobody took it", () => {
    expect(fitToCatalogue([A, B], catalogue({ a: ANY_SIZE, b: ANY_SIZE }))).toEqual([A, B]);
  });

  it("puts a widget that is known again at the end, on the grid where its place is taken", () => {
    const returned = widget("returned", [0, 9, 1, 2], [2, 1, 4, 3]);
    expect(fitToCatalogue([A, B, C, returned], catalogue({ a: ANY_SIZE, b: ANY_SIZE, c: ANY_SIZE, returned: ANY_SIZE }))).toEqual([
      A,
      B,
      C,
      widget("returned", [0, 9, 1, 2], [0, 6, 4, 3]),
    ]);
  });

  it("puts several returned widgets one under another, in sizes they allow", () => {
    const small = { ...ANY_SIZE, desktop: { columns: range(2), rows: range(2) } };
    const widgets = [A, widget("first", [0, 3, 2, 2], [0, 0, 3, 3]), widget("second", [0, 5, 2, 2], [1, 1, 3, 3])];
    expect(fitToCatalogue(widgets, catalogue({ a: ANY_SIZE, first: small, second: ANY_SIZE }))).toEqual([
      A,
      widget("first", [0, 3, 2, 2], [0, 3, 2, 2]),
      widget("second", [0, 5, 2, 2], [0, 5, 3, 3]),
    ]);
  });
});

describe("moveTakenLast", () => {
  const isShown = (id: string) => !id.startsWith("unknown");
  const A = widget("a", [0, 0, 2, 3], [0, 0, 3, 3]);

  it("moves an unknown widget whose place was taken behind the ones that took it", () => {
    const taken = widget("unknown", [0, 9, 1, 2], [2, 2, 3, 3]);
    expect(moveTakenLast([taken, A], isShown)).toEqual([A, taken]);
  });

  it("keeps the order when nothing is taken", () => {
    const widgets = [widget("unknown", [0, 9, 1, 2], [3, 0, 3, 3]), A];
    expect(moveTakenLast(widgets, isShown)).toEqual(widgets);
  });
});

describe("pickDefault", () => {
  const defaults = [
    { since: "2026-12-24", name: "first" },
    { since: "2027-03-01", name: "second" },
    { since: "2027-06-01", name: "third" },
  ];

  it.each([
    ["before Start had a dashboard", "2025-01-01T10:00:00.000Z", "first"],
    ["between two releases", "2027-04-10T10:00:00.000Z", "second"],
    // Whether before or after the release is not known: the older one never changes a dashboard already seen
    ["on the day of a release", "2027-06-01T23:00:00.000Z", "second"],
    ["after the newest one", "2027-06-02T00:00:00.000Z", "third"],
    ["at an unknown time", undefined, "first"],
  ])("an account created %s", (_name, createdAt, name) => {
    expect(pickDefault(defaults, createdAt).name).toBe(name);
  });
});

describe("getNewWidgets", () => {
  const WIDGETS = [
    { id: "calendar", addedAt: "2099-01-01" },
    { id: "old", addedAt: "2027-01-01" },
    { id: "shopping", addedAt: "2027-03-01" },
    { id: "recipes", addedAt: "2027-06-01" },
  ];
  const getIds = (options: Partial<Parameters<typeof getNewWidgets>[1]> = {}) =>
    getNewWidgets(WIDGETS, { neverNew: ["calendar"], createdAt: "2027-02-01T10:00:00.000Z", onDashboard: [], dismissed: [], ...options }).map(
      ({ id }) => id,
    );

  it("are the ones added after the account was created", () => {
    expect(getIds()).toEqual(["shopping", "recipes"]);
    expect(getIds({ createdAt: "2027-03-02T00:00:00.000Z" })).toEqual(["recipes"]);
  });

  it("include one added on the day the account was created, which got the older default", () => {
    expect(getIds({ createdAt: "2027-06-01T08:00:00.000Z" })).toEqual(["recipes"]);
  });

  it("are none when it is not known when the account was created", () => {
    expect(getIds({ createdAt: undefined })).toEqual([]);
  });

  it("leave out the ones on the dashboard and the dismissed ones", () => {
    expect(getIds({ onDashboard: ["shopping"] })).toEqual(["recipes"]);
    expect(getIds({ dismissed: ["recipes", "from-the-future"] })).toEqual(["shopping"]);
  });
});
