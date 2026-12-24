import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

/** Whether the browser has a connection. TanStack Query's `onlineManager` misses a page that was opened offline. */
export const useIsOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine);
