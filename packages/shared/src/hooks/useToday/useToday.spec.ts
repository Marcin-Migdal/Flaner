import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToday } from "./useToday";

describe("useToday", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 23, 59, 30) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("changes when midnight passes while the page stays open", () => {
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe("2026-12-24");

    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current).toBe("2026-12-25");
  });

  it("changes at once when the app comes back from the background on another day", () => {
    const { result } = renderHook(() => useToday());

    vi.setSystemTime(new Date(2026, 11, 27, 8));
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current).toBe("2026-12-27");
  });
});
