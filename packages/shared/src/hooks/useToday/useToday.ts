import { format } from "date-fns";
import { useSyncExternalStore } from "react";

// A phone pauses timers in the background, so coming back to the app checks the date as well
const subscribe = (onChange: () => void) => {
  const timer = window.setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
};

const getToday = () => format(new Date(), "yyyy-MM-dd");

/** Today as "yyyy-MM-dd" (local time); re-renders when the date changes while the page stays open. */
export const useToday = () => useSyncExternalStore(subscribe, getToday);
