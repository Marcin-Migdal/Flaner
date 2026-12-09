import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@flaner/test-utils";
import { OverflowTooltip } from "./OverflowTooltip";

// jsdom does no layout: give the text a width and a box to fit it in
const sized = (element: HTMLElement, scrollWidth: number, clientWidth: number) => {
  Object.defineProperty(element, "scrollWidth", { value: scrollWidth });
  Object.defineProperty(element, "clientWidth", { value: clientWidth });
};

describe("OverflowTooltip", () => {
  it("shows the full text only while it is cut off", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <OverflowTooltip content="A very long payee name">
          <span>A very long…</span>
        </OverflowTooltip>
        <OverflowTooltip content="Short">
          <span>Short</span>
        </OverflowTooltip>
      </>,
    );
    sized(screen.getByText("A very long…"), 200, 80);
    sized(screen.getByText("Short"), 40, 80);

    await user.hover(screen.getByText("Short"));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(screen.getByText("A very long…"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A very long payee name");
  });
});
