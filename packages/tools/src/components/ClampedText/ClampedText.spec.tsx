import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ClampedText } from "./ClampedText";

// jsdom has no layout: the text's height is set by hand
const mockTextHeight = (scrollHeight: number) => {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(40);
};

describe("ClampedText", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the full text in a tooltip when it is cut off", async () => {
    mockTextHeight(60);
    render(<ClampedText>A very long spool name</ClampedText>);

    await userEvent.click(screen.getByText("A very long spool name"));

    expect(await screen.findByRole("tooltip")).toHaveTextContent("A very long spool name");
  });

  it("shows no tooltip while the whole text is visible", async () => {
    mockTextHeight(40);
    render(<ClampedText>Short</ClampedText>);

    await userEvent.click(screen.getByText("Short"));

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
