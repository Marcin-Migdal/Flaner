import type { Page } from "@playwright/test";

/** A real finger through the DevTools protocol: Playwright's own touchscreen can only tap. */
export const useFinger = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  let at = { x: 0, y: 0 };
  return {
    down: async (x: number, y: number) => {
      at = { x, y };
      await send("touchStart", [at]);
    },
    moveBy: async (x: number, y: number) => {
      const from = at;
      for (let step = 1; step <= 10; step++) {
        at = { x: from.x + (x * step) / 10, y: from.y + (y * step) / 10 };
        await send("touchMove", [at]);
      }
    },
    up: () => send("touchEnd", []),
  };
};
