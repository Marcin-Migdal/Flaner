import { type Locator, type Page } from "@playwright/test";
import { StartPage } from "./Start.page";

/** Moving and resizing the widgets of Start without dragging: "Move with arrows" and the keyboard. Edit mode only. */
export class StartArrowsPage {
  readonly page: Page;
  readonly start: StartPage;
  /** The arrows over the widget that is being moved. */
  readonly pad: Locator;

  constructor(page: Page) {
    this.page = page;
    this.start = new StartPage(page);
    this.pad = page.getByRole("application", { name: /^Moving the widget/ });
  }

  /** Picks a widget up from its ⋮ menu. */
  async open(widget: string) {
    await this.start.openWidgetMenu(widget);
    await this.start.menuItem("Move with arrows").click();
    await this.pad.waitFor();
  }

  button(name: "Up" | "Down" | "Left" | "Right" | "Drop here" | "Cancel moving"): Locator {
    return this.pad.getByRole("button", { name });
  }

  /** Clicks the arrows, then drops the widget. */
  async move(...directions: ("Up" | "Down" | "Left" | "Right")[]) {
    for (const direction of directions) await this.button(direction).click();
    await this.button("Drop here").click();
    await this.pad.waitFor({ state: "detached" });
  }

  /** Goes to a widget with Tab, as far as it takes. */
  async tabTo(widget: string) {
    const frame = this.start.widget(widget);
    for (let presses = 0; presses < 60; presses++) {
      if (await frame.evaluate((element) => element === document.activeElement)) return;
      await this.page.keyboard.press("Tab");
    }
    throw new Error(`Tab does not reach ${widget}`);
  }

  async press(...keys: string[]) {
    for (const key of keys) await this.page.keyboard.press(key);
  }

  /** The widget or a button of its own has the focus. */
  hasFocus(widget: string) {
    return this.start.widget(widget).evaluate((element) => element.contains(document.activeElement));
  }

  /** Where a widget stands in whole cells of the drawn grid: column, row, width, height. Waits until it stops gliding. */
  async placeOf(widget: string) {
    await (await this.start.widget(widget).elementHandle())?.waitForElementState("stable");
    return this.start.widget(widget).evaluate((element) => {
      const cells = [...document.querySelectorAll("[data-cell]")].map((cell) => cell.getBoundingClientRect());
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const count = (edges: number[], edge: number) => [...new Set(edges.map(Math.round))].sort((a, b) => a - b).findIndex((each) => Math.abs(each - edge) <= 2);
      const [column, row] = [count(cells.map((cell) => cell.left), left), count(cells.map((cell) => cell.top), top)];
      const lastColumn = count(cells.map((cell) => cell.right), right);
      const lastRow = count(cells.map((cell) => cell.bottom), bottom);
      return [column, row, lastColumn - column + 1, lastRow - row + 1];
    });
  }
}
