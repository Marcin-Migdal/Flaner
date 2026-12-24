import type { GridMode, Place } from "../../../../utils/arrangement";

/** Where a widget stands in the CSS grid; a single column only keeps its height. */
export const getCell = ({ x, y, w, h }: Place, mode: GridMode) =>
  mode === "single"
    ? { gridColumn: "auto", gridRow: `span ${h}` }
    : { gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` };
