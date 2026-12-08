import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import { RecurringStatusBadge } from "./RecurringStatusBadge";

const i18n = createTestI18n({ en: { planning: en } });

describe("RecurringStatusBadge", () => {
  it("shows the status, or a custom label", () => {
    const { rerender } = renderWithProviders(<RecurringStatusBadge status="overdue" />, { i18nInstance: i18n });
    expect(screen.getByText("Overdue")).toBeInTheDocument();

    rerender(<RecurringStatusBadge status="paid" label="Received" />);
    expect(screen.getByText("Received")).toBeInTheDocument();
  });

  it("shows a spinner instead of the status while the sync is pending", () => {
    renderWithProviders(<RecurringStatusBadge status="upcoming" pending />, { i18nInstance: i18n });

    expect(screen.getByRole("img", { name: "Syncing…" })).toBeInTheDocument();
    expect(screen.queryByText("Upcoming")).not.toBeInTheDocument();
  });
});
