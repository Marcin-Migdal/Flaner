import { renderWithProviders } from "@flaner/test-utils";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DebtRow, type DebtRowProps } from "./DebtRow";

const renderRow = (props: Partial<DebtRowProps> = {}) =>
  renderWithProviders(
    <ul>
      <DebtRow
        from={{ id: "u2", name: "Bob", isCurrentUser: false }}
        to={{ id: "u1", name: "Alice", isCurrentUser: true }}
        fromName="Bob"
        toName="You"
        amount="€25.00"
        {...props}
      />
    </ul>,
  );

describe("DebtRow", () => {
  it("shows who pays whom and how much, without a button for someone else's debt", () => {
    renderRow();

    expect(screen.getByRole("listitem")).toHaveTextContent(/Bob.*You.*€25\.00/);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/splits\.balances\.pending/)).not.toBeInTheDocument();
  });

  it("settles the user's own debt and shows the part that waits for a confirmation", async () => {
    const user = userEvent.setup();
    const onSettle = vi.fn();
    renderRow({ pendingAmount: "€5.00", onSettle });

    expect(screen.getByText(/splits\.balances\.pending/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "splits.balances.settle" }));
    expect(onSettle).toHaveBeenCalledTimes(1);
  });
});
