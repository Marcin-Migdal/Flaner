import { describe, expect, it } from "vitest";
import { arrangeWidgets, getContentHeight, getGridMode, type DashboardWidget } from "./arrangement";

const widget = (id: string, phone: number[], desktop: number[]): DashboardWidget => {
  const place = ([x, y, w, h]: number[]) => ({ x, y, w, h });
  return { id, phone: place(phone), desktop: place(desktop) };
};

describe("getGridMode", () => {
  // Widths in rem: 700 px and 280 px at the default 16 px font
  it.each([
    [72, "desktop"],
    [43.75, "desktop"],
    [43.7, "phone"],
    [17.5, "phone"],
    [17.4, "single"],
  ])("a dashboard %s rem wide uses the %s grid", (width, mode) => {
    expect(getGridMode(width)).toBe(mode);
  });
});

describe("arrangeWidgets", () => {
  const widgets = [
    widget("budget", [0, 5, 2, 3], [3, 3, 3, 3]),
    widget("splits", [1, 3, 1, 2], [0, 3, 2, 3]),
    widget("calendar", [0, 3, 1, 2], [2, 0, 4, 2]),
  ];

  it("takes each grid's own places, in reading order", () => {
    expect(arrangeWidgets(widgets, "desktop").map(({ id, place }) => [id, place.x, place.y])).toEqual([
      ["calendar", 2, 0],
      ["splits", 0, 3],
      ["budget", 3, 3],
    ]);
    expect(arrangeWidgets(widgets, "phone").map(({ id, place }) => [id, place.x, place.y])).toEqual([
      ["calendar", 0, 3],
      ["splits", 1, 3],
      ["budget", 0, 5],
    ]);
  });

  it("stands widgets in one column in the order of the phone arrangement, with the phone's variants and heights", () => {
    expect(arrangeWidgets(widgets, "single").map(({ id, size, place }) => [id, size, place.h])).toEqual([
      ["calendar", "small", 2],
      ["splits", "small", 2],
      ["budget", "large", 3],
    ]);
  });

  it.each([
    ["phone", 1, "small"],
    ["phone", 2, "large"],
    ["desktop", 2, "small"],
    ["desktop", 3, "medium"],
    ["desktop", 4, "large"],
  ] as const)("on the %s grid %s column(s) make the %s variant, whatever the height", (mode, columns, size) => {
    const sizes = [2, 6].map((rows) => {
      const place = [0, 0, columns, rows];
      return arrangeWidgets([widget("calendar", place, place)], mode)[0].size;
    });
    expect(sizes).toEqual([size, size]);
  });
});

describe("getContentHeight", () => {
  // The approved designs: 3 desktop rows are 272 px and 2 phone rows 172 px high; the header takes 48 px, the bottom padding 16 px
  it.each([
    ["desktop", 3, 208],
    ["phone", 2, 108],
    ["single", 2, 108],
  ] as const)("%s, %s rows: %s px for the content", (mode, rows, pixels) => {
    expect(getContentHeight(rows, mode) * 16).toBe(pixels);
  });
});
