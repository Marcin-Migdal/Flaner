import { type Locator, type Page } from "@playwright/test";

/** Start (`/`): the heading and the dashboard of widgets. */
export class StartPage {
  readonly page: Page;
  readonly heading: Locator;
  /** The full text of a clipped name, while it is hovered. */
  readonly tooltip: Locator;
  /** Quick actions in the strip; one that does not fit is hidden there and listed under More. */
  readonly addEventAction: Locator;
  readonly addTransactionAction: Locator;
  readonly moreActionsButton: Locator;
  /** The actions listed in the open More menu. */
  readonly moreActions: Locator;
  readonly eventForm: Locator;
  /** Start's own dialog when a quick action's form could not be loaded. */
  readonly formLoadError: Locator;
  readonly tryAgainButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: "Start", exact: true });
    this.tooltip = page.getByRole("tooltip");
    const strip = page.getByRole("group", { name: "Quick actions" });
    this.addEventAction = strip.getByRole("button", { name: "Add an event" });
    this.addTransactionAction = strip.getByRole("link", { name: "Add a transaction" });
    this.moreActionsButton = strip.getByRole("button", { name: "More" });
    this.moreActions = page.getByRole("menu", { name: "More" }).getByRole("menuitem");
    this.eventForm = page.getByRole("dialog", { name: "Create event" });
    const failedForm = page.getByRole("dialog", { name: "Add an event" });
    this.formLoadError = failedForm.getByText("The form could not be loaded");
    this.tryAgainButton = failedForm.getByRole("button", { name: "Try again" });
  }

  async goto() {
    await this.page.goto("/");
    await this.heading.waitFor();
  }

  /** Fills in the open event form with one slot in the middle of the next month and saves it (desktop layout). */
  async createEvent(name: string) {
    await this.eventForm.getByLabel("Name").fill(name);
    await this.eventForm.getByRole("button", { name: "Next", exact: true }).click();
    await this.eventForm.getByText("15", { exact: true }).click();
    await this.eventForm.getByText("16", { exact: true }).click();
    await this.eventForm.getByRole("button", { name: "Create event" }).click();
  }

  async closeMoreActions() {
    await this.page.keyboard.press("Escape");
    await this.moreActions.first().waitFor({ state: "hidden" });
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
}
