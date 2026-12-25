import { useLayoutEffect, useRef, useState } from "react";

/** In rem: the month (14rem), a gap and a list whose rows still show the days left */
const WIDE_FROM = 35;

/** Whether the element is at least `from` rem wide (by default: the month fits beside the events), known before the first paint. */
export const useIsWide = (from = WIDE_FROM) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isWide, setIsWide] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setIsWide(element.clientWidth / fontSize >= from);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [from]);

  return { ref, isWide };
};
