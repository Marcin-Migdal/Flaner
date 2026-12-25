import { useCallback, useState } from "react";

/** The height in rem of the element the ref is on, known before the first paint; 0 while there is none. */
export const useHeight = () => {
  const [height, setHeight] = useState(0);

  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const update = () => setHeight(element.offsetHeight / parseFloat(getComputedStyle(document.documentElement).fontSize));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      setHeight(0);
    };
  }, []);

  return { ref, height };
};
