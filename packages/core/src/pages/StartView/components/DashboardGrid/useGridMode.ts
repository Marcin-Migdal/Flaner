import { useLayoutEffect, useRef, useState } from "react";
import { getGridMode, type GridMode } from "../../../../utils/arrangement";

const measure = (element: HTMLElement) =>
  getGridMode(element.clientWidth / parseFloat(getComputedStyle(document.documentElement).fontSize));

/** The grid that suits the element's own width (the menu can fold beside it), known before the first paint. */
export const useGridMode = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<GridMode | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setMode(measure(element));
    update();
    // A new font size changes the height of the rows, so it is noticed here too
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, mode };
};
