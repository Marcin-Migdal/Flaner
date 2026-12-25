import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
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

  it("shows the full text of a shortened one, which is not cut off", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <OverflowTooltip content="-5312,48 zł" isShortened>
        <span>-5312 zł</span>
      </OverflowTooltip>,
    );
    sized(screen.getByText("-5312 zł"), 40, 80);

    await user.hover(screen.getByText("-5312 zł"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("-5312,48 zł");
  });

  it("shows the full text of a part cut off after a number of lines", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <OverflowTooltip content="A very long event name">
        <a href="/event">
          <span style={{ WebkitLineClamp: 2 }}>A very long event…</span>
        </a>
      </OverflowTooltip>,
    );
    const name = screen.getByText("A very long event…");
    Object.defineProperty(name, "scrollHeight", { value: 60 });
    Object.defineProperty(name, "clientHeight", { value: 40 });

    await user.hover(name);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A very long event name");
  });

  it("mounts no tooltip until a cut-off text is hovered", () => {
    renderWithProviders(
      <OverflowTooltip content="A very long payee name">
        <span>A very long…</span>
      </OverflowTooltip>,
    );

    expect(document.querySelector("[data-radix-popper-content-wrapper]")).toBeNull();
    expect(document.body.querySelectorAll("[aria-hidden='true']")).toHaveLength(0);
  });

  it("opens on keyboard focus when cut off, and closes on Escape", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <OverflowTooltip content="A very long payee name">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a focusable text, as a keyboard user meets it */}
        <span tabIndex={0}>A very long…</span>
      </OverflowTooltip>,
    );
    sized(screen.getByText("A very long…"), 200, 80);

    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A very long payee name");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("opens on a tap and closes on the next one, but not inside a button", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <OverflowTooltip content="A very long payee name">
          <span>A very long…</span>
        </OverflowTooltip>
        <button type="button">
          <OverflowTooltip content="A very long button name">
            <span>A long button…</span>
          </OverflowTooltip>
        </button>
      </>,
    );
    sized(screen.getByText("A very long…"), 200, 80);
    sized(screen.getByText("A long button…"), 200, 80);
    const tap = (text: string) => user.pointer({ keys: "[TouchA]", target: screen.getByText(text) });

    await tap("A long button…");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await tap("A very long…");
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A very long payee name");

    await tap("A very long…");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("stays open while the pointer moves onto it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithProviders(
      <OverflowTooltip content="A very long payee name">
        <span>A very long…</span>
      </OverflowTooltip>,
    );
    sized(screen.getByText("A very long…"), 200, 80);

    await user.hover(screen.getByText("A very long…"));
    const tooltip = await screen.findByRole("tooltip");
    await user.unhover(screen.getByText("A very long…"));
    await user.hover(tooltip);
    // Past the time to reach the tooltip
    act(() => vi.advanceTimersByTime(500));

    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("keeps an inline field's text and focus when it opens", async () => {
    const user = userEvent.setup();
    const Field = () => {
      const [value, setValue] = useState("A very long payee name");
      return (
        <OverflowTooltip content={value}>
          <span>
            <input aria-label="Payee" value={value} onChange={(event) => setValue(event.target.value)} />
          </span>
        </OverflowTooltip>
      );
    };
    renderWithProviders(<Field />);
    const input = screen.getByRole("textbox", { name: "Payee" });
    sized(input, 200, 80);

    await user.hover(input);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A very long payee name");
    await user.click(input);
    await user.type(input, "!");

    expect(screen.getByRole("textbox", { name: "Payee" })).toBe(input);
    expect(input).toHaveFocus();
    expect(input).toHaveValue("A very long payee name!");
  });
});
