import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import type { BudgetAccount, BudgetTransaction } from "../../../../api/budget";
import { RefundCandidates } from "./RefundCandidates";

const i18n = createTestI18n({ en: { planning: en } });

const accounts: BudgetAccount[] = [
  { id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 1 },
];
const income = (id: string, payee: string, description: string, amount: number): BudgetTransaction => ({
  id,
  accountId: "main",
  date: "2026-11-20",
  type: "income",
  amount,
  currency: "PLN",
  amountMain: amount,
  rate: 1,
  rateDate: "2026-11-20",
  rateOverridden: false,
  payee,
  description,
  categoryId: null,
  confirmed: false,
  excluded: false,
});
const candidates = [
  income("pkp", "PKP Intercity", "Online refund", 5400),
  income("anna", "Anna Nowak", "YT premium", 1000),
  income("jan", "Jan Kowalski", "Google", 2400),
];

const renderCandidates = () => {
  const onPick = vi.fn();
  const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
  const Wrapper = () => {
    const [value, setValue] = useState("");
    return (
      <form onSubmit={onSubmit}>
        <RefundCandidates
          candidates={candidates}
          accounts={accounts}
          name="refundId"
          limit="PLN 60.00"
          value={value}
          onPick={(candidate) => {
            setValue(candidate.id);
            onPick(candidate);
          }}
        />
        <button type="submit">Save</button>
      </form>
    );
  };
  renderWithProviders(<Wrapper />, { i18nInstance: i18n });
  return { onPick, onSubmit, user: userEvent.setup() };
};
const shown = () => screen.queryAllByRole("radio").map((radio) => radio.closest("label")?.textContent?.match(/PKP|Anna|Jan/)?.[0]);

describe("RefundCandidates", () => {
  it("searches the payee and the description with one field", async () => {
    const { user } = renderCandidates();
    const search = screen.getByRole("searchbox", { name: "Search payee or description" });
    expect(shown()).toEqual(["PKP", "Anna", "Jan"]);

    await user.type(search, "kowal");
    expect(shown()).toEqual(["Jan"]);
    await user.clear(search);
    await user.type(search, "PREMIUM");
    expect(shown()).toEqual(["Anna"]);
  });

  it("narrows the list to an amount range, either end optional and included", async () => {
    const { user } = renderCandidates();

    await user.type(screen.getByRole("spinbutton", { name: "Amount from" }), "24");
    expect(shown()).toEqual(["PKP", "Jan"]);
    await user.type(screen.getByRole("spinbutton", { name: "Amount to" }), "53.99");
    expect(shown()).toEqual(["Jan"]);
    await user.clear(screen.getByRole("spinbutton", { name: "Amount from" }));
    expect(shown()).toEqual(["Anna", "Jan"]);
  });

  it("says when nothing matches", async () => {
    const { user } = renderCandidates();

    await user.type(screen.getByRole("searchbox"), "zalando");

    expect(shown()).toEqual([]);
    expect(screen.getByText(/^No income matches.* above PLN 60\.00/)).toBeInTheDocument();
  });

  it("keeps the picked one in sight, and Enter in a filter links nothing", async () => {
    const { user, onPick, onSubmit } = renderCandidates();

    await user.click(screen.getByRole("radio", { name: /PKP/ }));
    await user.type(screen.getByRole("searchbox"), "anna{Enter}");

    expect(onPick).toHaveBeenCalledWith(candidates[0]);
    expect(shown()).toEqual(["PKP", "Anna"]);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
