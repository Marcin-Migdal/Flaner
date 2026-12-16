import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HelpTooltip } from "./HelpTooltip";

describe("HelpTooltip", () => {
  it("shows its text on click (touch has no hover), without submitting the form around it", async () => {
    const user = userEvent.setup();
    let submitted = false;
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted = true;
        }}
      >
        <HelpTooltip label="How it works" text="Every keyword must match." />
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "How it works" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Every keyword must match.");
    expect(submitted).toBe(false);
  });
});
