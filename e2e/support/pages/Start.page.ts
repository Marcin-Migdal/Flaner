import { expect, type Locator, type Page } from "@playwright/test";

/** Start (`/`): the heading and the dashboard of widgets. */
export class StartPage {
  readonly page: Page;
  readonly heading: Locator;
  /** The full text of a clipped name, while it is hovered. */
  readonly tooltip: Locator;
  readonly editButton: Locator;
  /** In place of the heading while editing: Cancel, Undo, Done. */
  readonly editBar: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: "Start", exact: true });
    this.tooltip = page.getByRole("tooltip");
    this.editButton = page.getByRole("button", { name: "Edit", exact: true });
    this.editBar = page.getByRole("region", { name: "Editing the dashboard" });
  }

  async goto() {
    await this.page.goto("/");
    await this.heading.waitFor();
  }

  /** A widget by its title. */
  widget(name: string): Locator {
    return this.page.getByRole("region", { name, exact: true });
  }

  /** The rows of a widget's list. */
  widgetRows(name: string): Locator {
    return this.widget(name).getByRole("listitem");
  }

  /** The link in a widget's header to the whole list, shown while the list does not fit. */
  allLink(name: string): Locator {
    return this.widget(name).getByRole("link", { name: /^all \(\d+\)$/i });
  }

  /** Opens a widget's ⋮ menu; only in edit mode. */
  async openWidgetMenu(name: string) {
    await this.widget(name).getByRole("button", { name: `Options of the widget ${name}` }).click();
  }

  /** Picks a size in the open menu of a widget. */
  sizeOption(size: "Small" | "Medium" | "Large"): Locator {
    return this.page.getByRole("menuitemradio", { name: size });
  }

  /** Any other entry of the open menu. */
  menuItem(name: string): Locator {
    return this.page.getByRole("menuitem", { name });
  }

  async closeMenu() {
    await this.page.keyboard.press("Escape");
  }

  /** Saves and leaves edit mode. */
  async done() {
    await this.editBar.getByRole("button", { name: "Done" }).click();
    await this.heading.waitFor();
  }

  /** The message shown after a widget is removed. */
  removedToast(name: string): Locator {
    return this.page.getByRole("listitem").filter({ hasText: `Removed: ${name}` });
  }

  /** Scrolls the page down with the wheel; an open menu locks the scroll until it has closed. */
  async scrollDown() {
    await expect(async () => {
      await this.page.mouse.wheel(0, 2000);
      expect(await this.page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    }).toPass();
  }

  /** "Try again" in a widget that could not be loaded. */
  async retry(name: string) {
    await this.widget(name).getByRole("button", { name: "Try again" }).click();
  }
}
