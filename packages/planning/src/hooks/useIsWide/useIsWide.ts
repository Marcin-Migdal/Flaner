import { useLayoutEffect, useRef, useState } from "react";

/** Whether the element with `ref` is at least `from` rem wide, known before the first paint. */
export const useIsWide = (from: number) => {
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
