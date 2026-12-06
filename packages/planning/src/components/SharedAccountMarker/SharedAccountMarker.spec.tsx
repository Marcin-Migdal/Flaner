import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import type { BudgetAccount } from "../../api/budget";
import { SharedAccountMarker } from "./SharedAccountMarker";

const i18n = createTestI18n({ en: { planning: en } });
const user = createMockUser({ uid: "me" });

const account = (overrides: Partial<BudgetAccount> = {}): BudgetAccount => ({
  id: "household",
  name: "Household",
  defaultCurrency: "PLN",
  hidden: false,
  shared: true,
  ownerId: "me",
  members: [
    { uid: "me", username: "Marta Lis" },
    { uid: "tomek", username: "Tomek Nowak" },
    { uid: "ania", username: "Ania Kowalska" },
  ],
  createdAt: 1,
  ...overrides,
});

const render = (ui: React.ReactElement) => renderWithProviders(ui, { i18nInstance: i18n, user });

describe("SharedAccountMarker", () => {
  it("renders nothing for a private account", () => {
    const { container } = render(<SharedAccountMarker account={account({ shared: false, members: [] })} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("names the other members, not the viewer, and explains on hover", async () => {
    render(<SharedAccountMarker account={account()} />);
    const text =
      "Shared account. Tomek Nowak and Ania Kowalska see and edit its transactions; your category, confirmation and exclusions are yours alone.";

    const marker = screen.getByRole("button", { name: text });
    await userEvent.hover(marker);

    expect(await screen.findByRole("tooltip")).toHaveTextContent(text);
  });

  it("uses the singular for one other member and a generic name when no profile is left", () => {
    render(
      <>
        <SharedAccountMarker account={account({ members: [{ uid: "me", username: "Marta" }, { uid: "tomek", username: "Tomek" }] })} />
        <SharedAccountMarker account={account({ members: [{ uid: "me", username: "Marta" }, { uid: "gone", username: "" }] })} />
      </>,
    );

    expect(screen.getByRole("button", { name: /^Shared account\. Tomek sees and edits/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Shared account\. Other members see and edit/ })).toBeInTheDocument();
  });

  it("explains what sharing means for a dialog's action", () => {
    render(<SharedAccountMarker account={account()} tip="delete" />);

    expect(
      screen.getByRole("button", {
        name: "Shared account. Deleting removes it for every member; Exclude hides it only for you.",
      }),
    ).toBeInTheDocument();
  });

  it("is not a control of its own when static", () => {
    render(<SharedAccountMarker account={account()} tip="recurring" interactive={false} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText(/Every member sees the recurring transaction/)).toBeInTheDocument();
  });
});
