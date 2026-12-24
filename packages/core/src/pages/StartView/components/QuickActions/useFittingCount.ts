import { useLayoutEffect, useRef, useState } from "react";

const countFitting = (rowWidth: number, widths: number[], moreWidth: number, gap: number) => {
  const widthOf = (items: number[]) => items.reduce((sum, width) => sum + width + gap, -gap);
  if (widthOf(widths) <= rowWidth) return widths.length;
  let count = widths.length - 1;
  while (count > 0 && widthOf([...widths.slice(0, count), moreWidth]) > rowWidth) count--;
  return count;
};

/**
 * How many of the row's buttons fit in it, known before the first paint. The row's children are the `count` buttons,
 * the ones that do not fit included, and then "More", which needs room only when something does not fit.
 */
export const useFittingCount = (count: number) => {
  const ref = useRef<HTMLDivElement>(null);
  const [fittingCount, setFittingCount] = useState(count);

  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const children = [...row.children];
    const update = () => {
      const widths = children.map((child) => child.getBoundingClientRect().width);
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      setFittingCount(countFitting(row.getBoundingClientRect().width, widths.slice(0, -1), widths.at(-1) ?? 0, gap));
    };
    update();
    // The buttons too: another language, a font that has just loaded
    const observer = new ResizeObserver(update);
    [row, ...children].forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [count]);

  return { ref, fittingCount };
};
