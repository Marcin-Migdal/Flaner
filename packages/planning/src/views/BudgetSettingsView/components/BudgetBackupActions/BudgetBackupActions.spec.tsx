import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import * as budgetApi from "../../../../api/budget";
import type { BudgetCategoryTree, BudgetRule, UnlockedBudget } from "../../../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../../../context/BudgetContext";
import { toBudgetBackup } from "../../../../utils/budgetBackup";
import { BudgetBackupActions } from "./BudgetBackupActions";

vi.mock("../../../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof budgetApi>()),
  getBudgetCategories: vi.fn(),
  getBudgetRules: vi.fn(),
  restoreBudgetCategoriesAndRules: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en } });

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

const categories: BudgetCategoryTree = {
  expense: [
    { id: "shopping", name: "Shopping", icon: "shopping-bag", color: 1, subcategories: [{ id: "groceries", name: "Groceries" }] },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};
const rules: BudgetRule[] = [{ type: "expense", payeeKeywords: ["biedronka"], descriptionKeywords: [], categoryId: "groceries" }];

// Stands in for the Budget gate: the actions render once the budget is unlocked
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const renderActions = async () => {
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <BudgetBackupActions />
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }) },
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Export" })).toBeEnabled());
  return userEvent.setup();
};

// jsdom's File has no text(): the picked file answers it as a browser's would
const fileOf = (text: string) => Object.assign(new File([text], "backup.json", { type: "application/json" }), { text: async () => text });

const textOf = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });

describe("BudgetBackupActions", () => {
  beforeEach(() => {
    vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(categories);
    vi.mocked(budgetApi.getBudgetRules).mockResolvedValue(rules);
    vi.mocked(budgetApi.restoreBudgetCategoriesAndRules).mockResolvedValue();
  });
  afterEach(() => vi.clearAllMocks());

  it("exports what is picked in the dialog: both by default, never neither", async () => {
    const created = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:backup");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const user = await renderActions();

    await user.click(screen.getByRole("button", { name: "Export" }));
    const dialog = await screen.findByRole("dialog", { name: "Export categories and rules" });
    const exportButton = within(dialog).getByRole("button", { name: "Export" });
    const categoriesBox = within(dialog).getByRole("checkbox", { name: /^Categories/ });
    const rulesBox = within(dialog).getByRole("checkbox", { name: "Categorization rules" });
    expect(categoriesBox).toBeChecked();
    expect(rulesBox).toBeChecked();

    await user.click(categoriesBox);
    await user.click(rulesBox);
    expect(exportButton).toBeDisabled();
    await user.click(rulesBox);
    await user.click(exportButton);

    expect(clicked).toHaveBeenCalled();
    const blob = created.mock.calls[0][0];
    if (!(blob instanceof Blob)) throw new Error("no blob");
    const saved = JSON.parse(await textOf(blob));
    expect(saved).toMatchObject({ format: "flaner-budget-categories-rules", rules });
    expect(saved.categories).toBeUndefined();
  });

  it("imports a backup after a confirmation that names what it holds", async () => {
    const user = await renderActions();

    await user.upload(
      screen.getByLabelText("Categories and rules backup file"),
      fileOf(JSON.stringify(toBudgetBackup({ categories, rules }))),
    );
    const dialog = await screen.findByRole("dialog", { name: "Replace with the file's contents?" });
    expect(dialog).toHaveTextContent("3 categories and subcategories, 1 rule");
    await user.click(within(dialog).getByRole("button", { name: "Replace" }));

    await waitFor(() =>
      expect(budgetApi.restoreBudgetCategoriesAndRules).toHaveBeenCalledWith(budget, { categories, rules }),
    );
  });
  it("refuses a file that is not a backup", async () => {
    const user = await renderActions();

    await user.upload(screen.getByLabelText("Categories and rules backup file"), fileOf("{}"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(budgetApi.restoreBudgetCategoriesAndRules).not.toHaveBeenCalled();
  });
});
