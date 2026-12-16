import { type Page, expect } from "@playwright/test";

/**
 * Asserts that the page does not exhibit horizontal scrolling / viewport overflow on mobile.
 */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const isOverflowing = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(isOverflowing).toBe(false);
}

/**
 * Asserts that no control or text of the page sticks out past the right edge. The shell clips such overflow, so
 * `expectNoHorizontalScroll` alone would not notice it.
 */
export async function expectNothingCutOff(page: Page): Promise<void> {
  const cutOff = await page.getByRole("main").evaluate((main) =>
    [...main.querySelectorAll("button, input, a, li, h2, h3, p")]
      .filter((child) => !child.closest(".sr-only") && child.getBoundingClientRect().right > window.innerWidth)
      .map((child) => child.getAttribute("aria-label") ?? child.textContent),
  );
  expect(cutOff, page.url()).toEqual([]);
}
