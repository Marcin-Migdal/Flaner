import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FilterChips } from "./FilterChips";

const OPTIONS = [
  { value: "all", label: "All", count: 3 },
  { value: "event", label: "Events", count: 2 },
  { value: "other", label: "Other" },
];

const Example = () => {
  const [value, setValue] = useState("all");
  return <FilterChips label="Show" options={OPTIONS} value={value} onValueChange={setValue} />;
};

describe("FilterChips", () => {
  it("names the group and every chip, with its count when there is one", () => {
    render(<Example />);
    expect(screen.getByRole("group", { name: "Show" })).toBeInTheDocument();
    expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual(["All (3)", "Events (2)", "Other"]);
  });

  it("has one chip pressed: the last one picked", async () => {
    render(<Example />);
    expect(screen.getByRole("button", { pressed: true })).toHaveAccessibleName("All (3)");

    await userEvent.click(screen.getByRole("button", { name: "Events (2)" }));
    expect(screen.getByRole("button", { pressed: true })).toHaveAccessibleName("Events (2)");
  });
});
