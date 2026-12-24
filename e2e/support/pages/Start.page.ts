import { type Locator, type Page } from "@playwright/test";

/** Start (`/`): the heading and the dashboard of widgets. */
export class StartPage {
  readonly page: Page;
  readonly heading: Locator;
  /** The full text of a clipped name, while it is hovered. */
  readonly tooltip: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: "Start", exact: true });
    this.tooltip = page.getByRole("tooltip");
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

  /** "Try again" in a widget that could not be loaded. */
  async retry(name: string) {
    await this.widget(name).getByRole("button", { name: "Try again" }).click();
  }
}
