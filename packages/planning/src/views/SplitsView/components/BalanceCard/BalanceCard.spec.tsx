import { renderWithProviders } from "@flaner/test-utils";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { UserStanding } from "../../../../utils/splitLedger";
import { BalanceCard } from "./BalanceCard";

const ME = "me";

const renderCard = (standing: UserStanding) =>
  renderWithProviders(
    <BalanceCard
      currentUserId={ME}
      defaultCurrency="EUR"
      standing={standing}
      totalSpent={{ EUR: 40000 }}
      getMemberName={(id) => id}
    />,
  );

const owedBy = (from: string, amount: number, currency = "EUR") => ({ from, to: ME, amount, currency });
const owedTo = (to: string, amount: number, currency = "EUR") => ({ from: ME, to, amount, currency });
const personRows = () => screen.queryAllByRole("listitem").map((row) => row.textContent);

describe("BalanceCard", () => {
  it("shows what the user is owed, by whom (largest first), a bar of the shares and the total spent", () => {
    const { container } = renderCard({ plus: { EUR: 3000 }, minus: {}, debts: [owedBy("anna", 1000), owedBy("jan", 2000)] });

    expect(screen.getByText("splits.balanceCard.onPlus")).toBeInTheDocument();
    expect(screen.getByText("splits.balanceCard.totalSpent")).toBeInTheDocument();
    expect(personRows()).toEqual([expect.stringMatching(/^jan.*20/), expect.stringMatching(/^anna.*10/)]);
    expect(container.querySelectorAll("[aria-hidden=true] > span")).toHaveLength(2);
  });

  it("shows one amount per currency, the group's own first, and no bar", () => {
    const { container } = renderCard({
      plus: { CHF: 500 },
      minus: { EUR: 2000 },
      debts: [owedTo("anna", 2000), owedBy("jan", 500, "CHF")],
    });

    const [first, second] = [screen.getByText("splits.balanceCard.onMinus"), screen.getByText("splits.balanceCard.andOnPlus")];
    expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(container.querySelector("[aria-hidden=true] > span")).not.toBeInTheDocument();
  });

  it("leaves the debts of a currency that cancels out off the bar", () => {
    const { container } = renderCard({
      plus: { EUR: 1000 },
      minus: {},
      debts: [owedBy("anna", 1000), owedBy("anna", 500, "CHF"), owedTo("jan", 500, "CHF")],
    });

    expect(container.querySelectorAll("[aria-hidden=true] > span")).toHaveLength(1);
  });

  it("puts signs on people's amounts when one currency has debts both ways", () => {
    renderCard({ plus: { EUR: 1000 }, minus: {}, debts: [owedBy("jan", 3000), owedTo("anna", 2000)] });

    expect(personRows()).toEqual([expect.stringMatching(/^jan\+/), expect.stringMatching(/^anna−/)]);
  });

  it("tells a settled user from one whose debts cancel out", () => {
    const { unmount } = renderCard({ plus: {}, minus: {}, debts: [] });
    expect(screen.getByText("splits.balanceCard.settled")).toBeInTheDocument();
    unmount();

    renderCard({ plus: {}, minus: {}, debts: [owedBy("jan", 2000), owedTo("anna", 2000)] });
    expect(screen.getByText("splits.balanceCard.even")).toBeInTheDocument();
  });

  it("lists five people and the number of the others", () => {
    renderCard({ plus: { EUR: 7000 }, minus: {}, debts: Array.from({ length: 7 }, (_, i) => owedBy(`user-${i}`, 1000)) });

    expect(personRows()).toHaveLength(6);
    expect(screen.getByText("splits.balanceCard.morePeople")).toBeInTheDocument();
  });
});
