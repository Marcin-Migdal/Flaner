import { useLayoutEffect, useRef } from "react";

/**
 * A ref to the latest `value`, updated after each commit. For stable handlers (memoised rows) that call the latest
 * props when they run: never read it during render.
 */
export const useLatest = <T,>(value: T) => {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
};
