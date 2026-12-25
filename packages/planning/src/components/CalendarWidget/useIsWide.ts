import { useLayoutEffect, useRef, useState } from "react";

/** In rem: the month (14rem), a gap and a list whose rows still show the days left */
const WIDE_FROM = 35;

/** Whether the month fits beside the events, known before the first paint. */
export const useIsWide = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [isWide, setIsWide] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setIsWide(element.clientWidth / fontSize >= WIDE_FROM);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, isWide };
};
