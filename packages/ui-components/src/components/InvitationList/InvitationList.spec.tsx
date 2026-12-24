import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../core/public/locales/en/ui.json";
import { InvitationList, InvitationRow, type InvitationListProps } from "./InvitationList";

const i18nInstance = createTestI18n({ en: { ui: en } });

const acceptAll = (onConfirm = vi.fn()) => ({ onConfirm, title: "Accept 2 people?", confirmLabel: "Yes, accept" });

const renderList = (props: Partial<InvitationListProps> = {}, rows = ["kasia_m", "magda"]) =>
  renderWithProviders(
    <InvitationList label={`Received · ${rows.length}`} count={rows.length} {...props}>
      {rows.map((name) => (
        <InvitationRow key={name} kind="respond" name={name} leading={null} meta="today" onAccept={vi.fn()} onDecline={vi.fn()} />
      ))}
    </InvitationList>,
    { i18nInstance },
  );

describe("InvitationList", () => {
  it("shows the label and every row", () => {
    renderList();

    expect(screen.getByText("Received · 2")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("accepts all only after the confirmation", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    renderList({ acceptAll: acceptAll(onConfirm) });

    await user.click(screen.getByRole("button", { name: "Accept all" }));
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Yes, accept" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("has no Accept all for a single row", () => {
    renderList({ acceptAll: acceptAll() }, ["kasia_m"]);

    expect(screen.queryByRole("button", { name: "Accept all" })).not.toBeInTheDocument();
  });

  it("shows the empty state instead of the list", () => {
    renderList({ empty: <p>No requests</p> }, []);

    expect(screen.getByText("No requests")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

describe("InvitationRow", () => {
  const renderRow = (props: Partial<React.ComponentProps<typeof InvitationRow>> = {}) => {
    const handlers = { onAccept: vi.fn(), onDecline: vi.fn(), onReview: vi.fn() };
    renderWithProviders(
      <InvitationList label="Received · 1" count={1}>
        <InvitationRow kind="respond" name="kasia_m" leading={null} {...handlers} {...props} />
      </InvitationList>,
      { i18nInstance },
    );
    return handlers;
  };

  it("accepts and declines with named buttons", async () => {
    const user = userEvent.setup();
    const { onAccept, onDecline } = renderRow();

    await user.click(screen.getByRole("button", { name: "Accept: kasia_m" }));
    await user.click(screen.getByRole("button", { name: "Decline: kasia_m" }));

    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it("disables the other button while one is busy", () => {
    renderRow({ busy: "accept" });

    expect(screen.getByRole("button", { name: "Decline: kasia_m" })).toBeDisabled();
  });

  it("only cancels a sent invitation", () => {
    renderRow({ kind: "sent" });

    expect(screen.getByRole("button", { name: "Cancel invitation: kasia_m" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accept: kasia_m" })).not.toBeInTheDocument();
  });

  it("names the button of a review row after what is waiting", () => {
    renderRow({ kind: "review", reviewLabel: "Vote" });

    expect(screen.getByRole("button", { name: "Vote" })).toBeInTheDocument();
  });

  it("opens the details from everything but the actions, in a link that names who and what about", () => {
    renderRow({ link: <a href="/details">Details</a>, name: "ola pays back", amount: "84.50 zł", meta: "Shared flat" });

    const link = screen.getByRole("link", { name: /ola pays back\s*84\.50 zł\s*Shared flat/ });
    expect(link).toHaveAttribute("href", "/details");
    expect(link).not.toContainElement(screen.getByRole("button", { name: "Accept: ola pays back 84.50 zł" }));
  });

  it("leaves the picture out when the actions are under the text", () => {
    renderRow({ layout: "stacked", leading: <span>picture</span> });

    expect(screen.queryByText("picture")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept: kasia_m" })).toBeInTheDocument();
  });

  it("opens the details of a review row instead of accepting", async () => {
    const user = userEvent.setup();
    const { onReview } = renderRow({ kind: "review" });

    await user.click(screen.getByRole("button", { name: "Check" }));

    expect(onReview).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Accept: kasia_m" })).not.toBeInTheDocument();
  });
});
