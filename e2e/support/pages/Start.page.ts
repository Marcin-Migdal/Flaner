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
  readonly undoButton: Locator;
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
    this.editButton = page.getByRole("button", { name: "Edit", exact: true });
    this.editBar = page.getByRole("region", { name: "Editing the dashboard" });
    this.undoButton = this.editBar.getByRole("button", { name: "Undo" });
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

  /** Drags a widget with the mouse by whole cells, from the middle of its header. Only in edit mode. */
  async dragWidget(name: string, columns: number, rows: number) {
    await this.corner(name).waitFor();
    const box = await this.boxOf(this.widget(name));
    await this.dragWithMouse({ x: box.x + box.width / 2, y: box.y + 24 }, columns, rows);
  }

  /** Stretches a widget from its corner by whole cells. Only in edit mode. */
  async stretchWidget(name: string, columns: number, rows: number) {
    const box = await this.boxOf(this.corner(name));
    await this.dragWithMouse({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, columns, rows);
  }

  /** The corner a widget is stretched from; there once widgets can be dragged. */
  corner(name: string): Locator {
    return this.widget(name).locator("[data-stretch]");
  }

  /** The middle of a widget's title link, outside edit mode. */
  async titleOf(name: string) {
    return this.middleOfBox(await this.boxOf(this.widget(name).getByRole("link", { name, exact: true })));
  }

  /** The middle and width of a widget as it stands now, also under a finger, where it is a little larger. */
  async middleOf(name: string) {
    const box = await this.widget(name).boundingBox();
    if (!box) throw new Error("Not on the page");
    return this.middleOfBox(box);
  }

  scrollTop() {
    return this.page.evaluate(() => window.scrollY);
  }

  private middleOfBox({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
    return { x: x + width / 2, y: y + height / 2, width };
  }

  /** Where it stands once it has stopped gliding there. */
  private async boxOf(locator: Locator) {
    await (await locator.elementHandle())?.waitForElementState("stable");
    const box = await locator.boundingBox();
    if (!box) throw new Error("Not on the page");
    return box;
  }

  private async dragWithMouse(from: { x: number; y: number }, columns: number, rows: number) {
    const cell = await this.boxOf(this.page.locator("[data-cell]").first());
    // With the gap of the desktop grid
    const to = { x: from.x + columns * (cell.width + 16), y: from.y + rows * (cell.height + 16) };
    await this.page.mouse.move(from.x, from.y);
    await this.page.mouse.down();
    await this.page.mouse.move(to.x, to.y, { steps: 10 });
    await this.page.mouse.up();
  }
}
