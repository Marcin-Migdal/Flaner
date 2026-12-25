import { useLayoutEffect, useRef, useState } from "react";

/** Whether an element is at least `wideFrom` rem wide, known before the first paint; it must be there from the first render. */
export const useIsWide = (wideFrom: number) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isWide, setIsWide] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setIsWide(element.clientWidth / fontSize >= wideFrom);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [wideFrom]);

  return { ref, isWide };
};
