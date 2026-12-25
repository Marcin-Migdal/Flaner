import { describe, expect, it } from "vitest";
import {
  addToEnd,
  arrangeWidgets,
  getContentHeight,
  getGridHeight,
  getGridMode,
  getRowCount,
  getSizeOptions,
  getStretchCorner,
  limitMove,
  limitStretch,
  makeRoom,
  type DashboardWidget,
  type Grid,
  type Place,
} from "./arrangement";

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

describe("getSizeOptions", () => {
  it("names the sizes of each grid with their columns; a phone has no medium", () => {
    expect(getSizeOptions("desktop", { min: 2, max: 4 })).toEqual([
      { size: "small", columns: 2 },
      { size: "medium", columns: 3 },
      { size: "large", columns: 4 },
    ]);
    expect(getSizeOptions("phone", { min: 1, max: 2 })).toEqual([
      { size: "small", columns: 1 },
      { size: "large", columns: 2 },
    ]);
  });

  it("leaves out the sizes a widget does not allow", () => {
    expect(getSizeOptions("desktop", { min: 3, max: 3 })).toEqual([{ size: "medium", columns: 3 }]);
    expect(getSizeOptions("phone", { min: 2, max: 2 })).toEqual([{ size: "large", columns: 2 }]);
  });
});

describe("makeRoom", () => {
  const FAR = [0, 50, 2, 2];
  const onDesktop = (places: Record<string, number[]>) => Object.entries(places).map(([id, place]) => widget(id, FAR, place));
  const places = (widgets: DashboardWidget[], grid: Grid = "desktop") =>
    Object.fromEntries(widgets.map((entry) => [entry.id, [entry[grid].x, entry[grid].y, entry[grid].w, entry[grid].h]]));
  const everyWidget = () => true;
  const change = (widgets: DashboardWidget[], id: string, to: Partial<Place>, grid: Grid = "desktop") =>
    places(makeRoom(widgets, { grid, id, to, isShown: everyWidget }), grid);

  // The default desktop dashboard: two rows of two medium widgets
  const four = onDesktop({ waiting: [0, 0, 3, 3], calendar: [3, 0, 3, 3], splits: [0, 3, 3, 3], budget: [3, 3, 3, 3] });

  it("pushes the neighbours of a widget that grows wider down, each past everything in its way", () => {
    expect(change(four, "waiting", { w: 4 })).toEqual({
      waiting: [0, 0, 4, 3],
      calendar: [3, 3, 3, 3],
      splits: [0, 3, 3, 3],
      budget: [3, 6, 3, 3],
    });
  });

  it("pushes only the widgets below one that grows higher", () => {
    expect(change(four, "waiting", { h: 4 })).toEqual({
      waiting: [0, 0, 3, 4],
      calendar: [3, 0, 3, 3],
      splits: [0, 4, 3, 3],
      budget: [3, 3, 3, 3],
    });
  });

  it("moves a widget that grows at the right edge to the left, so that it stays on the grid", () => {
    expect(change(four, "calendar", { w: 4 })).toEqual({
      calendar: [2, 0, 4, 3],
      waiting: [0, 3, 3, 3],
      splits: [0, 6, 3, 3],
      budget: [3, 3, 3, 3],
    });
  });

  it("leaves the freed cells empty when a widget shrinks", () => {
    expect(change(four, "waiting", { w: 2, h: 2 })).toEqual({ ...places(four), waiting: [0, 0, 2, 2] });
  });

  it("gives a pushed widget the place the moved one left, when it fits there", () => {
    expect(change(four, "waiting", { x: 3 })).toEqual({ ...places(four), waiting: [3, 0, 3, 3], calendar: [0, 0, 3, 3] });
  });

  it("sends a pushed widget down when the place the moved one left is too small", () => {
    const widgets = onDesktop({ small: [0, 0, 2, 2], large: [2, 0, 4, 3], below: [0, 2, 2, 2] });
    expect(change(widgets, "small", { x: 2 })).toEqual({ small: [2, 0, 2, 2], large: [2, 2, 4, 3], below: [0, 2, 2, 2] });
  });

  it("returns a pushed widget when the moved one goes on, because each step starts from the same arrangement", () => {
    expect(change(four, "waiting", { x: 3 }).calendar).toEqual([0, 0, 3, 3]);
    expect(change(four, "waiting", { x: 0, y: 6 })).toEqual({ ...places(four), waiting: [0, 6, 3, 3] });
  });

  it("changes one grid only", () => {
    const widgets = [widget("a", [0, 0, 1, 2], [0, 0, 3, 3]), widget("b", [1, 0, 1, 2], [3, 0, 3, 3])];
    const changed = makeRoom(widgets, { grid: "phone", id: "a", to: { w: 2 }, isShown: everyWidget });

    expect(places(changed, "phone")).toEqual({ a: [0, 0, 2, 2], b: [1, 2, 1, 2] });
    expect(places(changed)).toEqual(places(widgets));
  });

  it("neither moves the widgets that are not shown nor makes the others go round them", () => {
    const changed = makeRoom(four, { grid: "desktop", id: "waiting", to: { w: 4 }, isShown: (id) => id !== "splits" && id !== "budget" });

    expect(places(changed)).toEqual({ ...places(four), waiting: [0, 0, 4, 3], calendar: [3, 3, 3, 3] });
  });
});

describe("addToEnd", () => {
  const ALL_SIZES = {
    phone: { columns: { min: 1, max: 2 }, rows: { min: 2, max: 6 } },
    desktop: { columns: { min: 2, max: 4 }, rows: { min: 2, max: 8 } },
  };
  // The lowest widget is another one on each grid, and neither is the last on the list
  const widgets = [
    widget("splits", [0, 0, 1, 2], [0, 3, 3, 4]),
    widget("budget", [0, 2, 2, 3], [3, 3, 3, 3]),
    widget("calendar", [1, 0, 1, 2], [0, 0, 6, 3]),
  ];

  it("starts a new row below the lowest widget of each grid and moves nothing", () => {
    const added = addToEnd(widgets, { id: "spooler", sizes: ALL_SIZES, isShown: () => true });

    expect(added).toEqual([...widgets, widget("spooler", [0, 5, 2, 3], [0, 7, 3, 3])]);
  });

  it("starts at the top when no widget is shown: one this version does not know is in nobody's way", () => {
    const added = addToEnd(widgets, { id: "spooler", sizes: ALL_SIZES, isShown: () => false });

    expect(added.at(-1)).toEqual(widget("spooler", [0, 0, 2, 3], [0, 0, 3, 3]));
  });

  it("keeps to the sizes the widget allows", () => {
    const sizes = {
      phone: { columns: { min: 1, max: 1 }, rows: { min: 4, max: 6 } },
      desktop: { columns: { min: 4, max: 4 }, rows: { min: 2, max: 2 } },
    };

    expect(addToEnd([], { id: "spooler", sizes, isShown: () => true })).toEqual([widget("spooler", [0, 0, 1, 4], [0, 0, 4, 2])]);
  });

  it("does not add the same widget twice", () => {
    expect(addToEnd(widgets, { id: "calendar", sizes: ALL_SIZES, isShown: () => true })).toEqual(widgets);
  });
});

describe("limitMove", () => {
  const everyWidget = () => true;
  const widgets = [widget("a", [0, 0, 1, 2], [0, 0, 3, 3]), widget("b", [1, 0, 1, 2], [3, 0, 2, 3]), widget("c", [0, 9, 2, 2], [0, 9, 3, 2])];

  it.each([
    [{ x: 1, y: 2 }, { x: 1, y: 2 }],
    [{ x: -1, y: -3 }, { x: 0, y: 0 }],
    // 6 columns, the widget takes 3
    [{ x: 5, y: 0 }, { x: 3, y: 0 }],
    // The last of the other widgets ends at row 11
    [{ x: 0, y: 13 }, { x: 0, y: 13 }],
    [{ x: 0, y: 20 }, { x: 0, y: 13 }],
  ])("keeps a widget moved to %o on the grid, at most two rows below the last one", (to, expected) => {
    expect(limitMove(widgets, { grid: "desktop", id: "a", isShown: everyWidget }, to)).toEqual(expected);
  });

  it("does not count the moved widget itself, nor the ones that are not shown", () => {
    expect(limitMove(widgets, { grid: "desktop", id: "c", isShown: everyWidget }, { x: 0, y: 20 })).toEqual({ x: 0, y: 9 });
    expect(limitMove(widgets, { grid: "desktop", id: "a", isShown: (id) => id !== "c" }, { x: 0, y: 20 })).toEqual({ x: 0, y: 5 });
  });

  it("never pulls up a widget that already stands lower", () => {
    const alone = [widget("a", [0, 6, 1, 2], [0, 6, 3, 3])];
    expect(limitMove(alone, { grid: "phone", id: "a", isShown: everyWidget }, { x: 1, y: 6 })).toEqual({ x: 1, y: 6 });
  });
});

describe("getStretchCorner", () => {
  it.each([
    ["desktop", [0, 0, 3, 3], "right"],
    ["desktop", [3, 0, 3, 3], "left"],
    ["phone", [1, 0, 1, 2], "left"],
    // As wide as the grid: both sides touch an edge
    ["phone", [0, 0, 2, 3], "right"],
  ] as const)("on the %s grid a widget at %o is stretched from the bottom %s", (grid, [x, y, w, h], corner) => {
    expect(getStretchCorner({ x, y, w, h }, grid)).toBe(corner);
  });
});

describe("limitStretch", () => {
  const sizes = { columns: { min: 2, max: 4 }, rows: { min: 2, max: 8 } };
  const stretch = ([x, y, w, h]: number[], corner: "left" | "right", to: { w: number; h: number }) => {
    const place = limitStretch({ x, y, w, h }, { grid: "desktop", corner, sizes }, to);
    return [place.x, place.y, place.w, place.h];
  };

  it("stops at the widget's smallest and largest size", () => {
    expect(stretch([0, 1, 3, 3], "right", { w: 1, h: 1 })).toEqual([0, 1, 2, 2]);
    expect(stretch([0, 1, 3, 3], "right", { w: 6, h: 12 })).toEqual([0, 1, 4, 8]);
  });

  it("stops at the edge of the grid", () => {
    expect(stretch([3, 0, 2, 3], "right", { w: 4, h: 3 })).toEqual([3, 0, 3, 3]);
    expect(stretch([1, 0, 2, 3], "left", { w: 4, h: 3 })).toEqual([0, 0, 3, 3]);
  });

  it("keeps the right side in place when stretched from the left corner", () => {
    expect(stretch([3, 0, 3, 3], "left", { w: 4, h: 4 })).toEqual([2, 0, 4, 4]);
    expect(stretch([3, 0, 3, 3], "left", { w: 2, h: 3 })).toEqual([4, 0, 2, 3]);
  });
});

describe("getRowCount, getGridHeight", () => {
  it("counts the rows down to the lowest widget", () => {
    expect(getRowCount([])).toBe(0);
    expect(getRowCount([{ x: 0, y: 0, w: 3, h: 6 }, { x: 3, y: 1, w: 3, h: 3 }])).toBe(6);
  });

  // Rows of 80 px with gaps of 16 px on the desktop and 12 px on the phone
  it.each([
    ["desktop", 4, 368],
    ["phone", 3, 264],
  ] as const)("%s: %s rows are %s px high", (mode, rows, pixels) => {
    expect(getGridHeight(rows, mode) * 16).toBe(pixels);
  });
});
