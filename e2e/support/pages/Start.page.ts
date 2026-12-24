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
  /** The dialog (a bottom sheet on a phone) opened by "Unlock" in a locked Budget widget. */
  readonly unlockDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: "Start", exact: true });
    this.tooltip = page.getByRole("tooltip");
    this.editButton = page.getByRole("button", { name: "Edit", exact: true });
    this.editBar = page.getByRole("region", { name: "Editing the dashboard" });
    const strip = page.getByRole("group", { name: "Quick actions" });
    this.addEventAction = strip.getByRole("button", { name: "Add an event" });
    this.addTransactionAction = strip.getByRole("link", { name: "Add a transaction" });
    this.moreActionsButton = strip.getByRole("button", { name: "More" });
    this.moreActions = page.getByRole("menu", { name: "More" }).getByRole("menuitem");
    this.eventForm = page.getByRole("dialog", { name: "Create event" });
    const failedForm = page.getByRole("dialog", { name: "Add an event" });
    this.formLoadError = failedForm.getByText("The form could not be loaded");
    this.tryAgainButton = failedForm.getByRole("button", { name: "Try again" });
    this.unlockDialog = page.getByRole("dialog", { name: "Unlock your Budget" });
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

  /** Opens a widget's ⋮ menu; outside edit mode only the Budget widgets have one. */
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

  /** Unlocks the Budget from a locked widget, without remembering the device. */
  async unlockBudget(widget: string, passphrase: string) {
    await this.widget(widget).getByRole("button", { name: "Unlock" }).click();
    await this.unlockDialog.getByLabel("Budget passphrase").fill(passphrase);
    await this.unlockDialog.getByRole("button", { name: "Unlock" }).click();
  }

  /** The eye in the header of an unlocked Budget widget. */
  hideAmountsButton(widget: string): Locator {
    return this.widget(widget).getByRole("button", { name: "Hide amounts" });
  }

  /** A link of a widget: its title or the button of an empty one. */
  widgetLink(widget: string, name: string): Locator {
    return this.widget(widget).getByRole("link", { name, exact: true });
  }

  /** The totals of the Budget Summary: balance, income, expenses. */
  get budgetTotals(): Locator {
    return this.widget("Budget").getByRole("definition");
  }
}
