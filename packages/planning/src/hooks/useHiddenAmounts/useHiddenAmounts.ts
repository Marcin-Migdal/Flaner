import { useSyncExternalStore } from "react";

// Hide amounts (GLOSSARY): one choice for every Budget widget, kept on this device. Only the choice is stored.
const STORAGE_KEY = "flaner-budget-amounts-hidden";

const read = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    // Storage blocked (private browsing): the choice lasts until a reload
    return false;
  }
};

let isHidden = read();
const listeners = new Set<() => void>();

const show = (next: boolean) => {
  isHidden = next;
  listeners.forEach((listener) => listener());
};

// Another tab changed it (`key` is null when it cleared the whole storage)
window.addEventListener("storage", ({ key }) => {
  if (key === STORAGE_KEY || key === null) show(read());
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setAmountsHidden = (hidden: boolean) => {
  try {
    if (hidden) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // As above
  }
  show(hidden);
};

/** Whether the Budget widgets on Start show "•••" instead of amounts. It guards against a glance, not an attacker. */
export const useHiddenAmounts = () => useSyncExternalStore(subscribe, () => isHidden);
