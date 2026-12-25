import { useLayoutEffect, useRef, useState } from "react";

/** A widget 300 px wide without its frame's padding and borders, in rem */
const NARROW_BELOW = 16.625;

/** Whether the widget, or the full list, is too narrow for actions beside the text, known before the first paint. */
export const useIsNarrow = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setIsNarrow(element.clientWidth / rem < NARROW_BELOW);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, isNarrow };
};
