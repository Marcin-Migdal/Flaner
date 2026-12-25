import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

// A phone pauses timers in the background, so coming back to the app checks the time as well
const subscribe = (onChange: () => void) => {
  const timer = window.setInterval(onChange, MINUTE);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
};

const getMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE;

/** The current time (ms) to the minute; re-renders as it passes. */
export const useMinute = () => useSyncExternalStore(subscribe, getMinute);
