import { type Locator, type Page } from "@playwright/test";

/** `/planning/budget/planner` once the budget is unlocked. */
export class BudgetPlannerPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly addLimitButton: Locator;
  readonly addLimitDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole("main");
    this.heading = main.getByRole("heading", { level: 1, name: /^(planner|planer)$/i });
    this.addLimitButton = main.getByRole("button", { name: /^(add limit|dodaj limit)$/i }).first();
    this.addLimitDialog = page.getByRole("dialog", { name: /^(add limit|dodaj limit)$/i });
  }

  /** The empty month's start (Copy from <last planned month> / Start empty; the first month: Start planning). */
  get startCard(): Locator {
    return this.page
      .getByRole("main")
      .getByRole("region", { name: /^((no plan for|brak planu na) .+|plan your first month|zaplanuj pierwszy miesiąc)$/i });
  }

  /** Starts the empty month without copying: Start empty, or Start planning on the first month. */
  async startWithoutCopy() {
    await this.startCard
      .getByRole("button", { name: /^(start empty|zacznij od zera|start planning|zacznij planować)$/i })
      .click();
  }

  async nextMonth() {
    await this.page.getByRole("button", { name: /^(next month|następny miesiąc)$/i }).click();
  }

  /** A category card, found by the category's name. */
  card(category: RegExp): Locator {
    return this.page.getByRole("main").getByRole("region", { name: category });
  }

  /** Shows a category card's subcategory rows (cards open collapsed). */
  async expandCard(category: RegExp) {
    await this.card(category).getByRole("button", { name: category, expanded: false }).click();
  }

  /** The inline limit field of a category or subcategory. */
  limitField(name: RegExp): Locator {
    return this.page.getByRole("spinbutton", { name: new RegExp(`^(limit for|limit dla:) ${name.source}$`, "i") });
  }

  /** Add limit from the Expenses header: picks the category from the picker's list. */
  async addLimit({ category, amount }: { category: RegExp; amount: string }) {
    await this.addLimitButton.click();
    await this.addLimitDialog.getByLabel(/^(category|kategoria)$/i).click();
    // Categories open collapsed: show every one's subcategories first
    const showSubcategories = this.page.getByRole("button", { name: /^(show the subcategories of|pokaż podkategorie:) /i });
    // dispatchEvent: the menu can open below the viewport, where a pointer click never lands
    while ((await showSubcategories.count()) > 0) await showSubcategories.first().dispatchEvent("click");
    await this.page.getByRole("option", { name: category }).click();
    await this.addLimitDialog.getByLabel(/^limit$/i).fill(amount);
    await this.addLimitDialog.getByRole("button", { name: /^(save|zapisz)$/i }).click();
  }
}
