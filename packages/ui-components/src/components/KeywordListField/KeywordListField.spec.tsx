import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { KeywordListField, type KeywordListFieldProps } from "./KeywordListField";

// Without translations loaded the `ui` keys are the texts
const setUp = (initial: string[], props: Partial<KeywordListFieldProps> = {}) => {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  const Harness = () => {
    const [value, setValue] = useState(initial);
    return (
      <form onSubmit={onSubmit}>
        <KeywordListField
          label="Keywords"
          emptyText="No keywords"
          {...props}
          value={value}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
        <button type="button">Elsewhere</button>
      </form>
    );
  };
  render(<Harness />);
  return { user: userEvent.setup(), onChange, onSubmit };
};

const addButton = () => screen.getByRole("button", { name: "keywordList.add" });
const field = () => screen.getByRole("textbox", { name: "keywordList.field" });

describe("KeywordListField", () => {
  it("names the group by its label and shows the empty text while there are no keywords", () => {
    setUp([]);
    expect(screen.getByRole("group", { name: "Keywords" })).toHaveTextContent("No keywords");
  });

  it("adds a normalized keyword with Enter, without submitting the form, and returns to the add button", async () => {
    const { user, onChange, onSubmit } = setUp(["uber"], { normalize: (text) => text.trim().toLowerCase() });

    await user.click(addButton());
    await user.type(field(), "  EATS {Enter}");

    expect(onChange).toHaveBeenCalledWith(["uber", "eats"]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(addButton()).toHaveFocus();
  });

  it("adds with the Add button, and keeps text typed before leaving the field", async () => {
    const { user, onChange } = setUp([]);

    await user.click(addButton());
    await user.type(field(), "uber");
    await user.click(screen.getByRole("button", { name: "keywordList.confirm" }));
    expect(onChange).toHaveBeenLastCalledWith(["uber"]);

    await user.click(addButton());
    await user.type(field(), "eats");
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));
    expect(onChange).toHaveBeenLastCalledWith(["uber", "eats"]);
  });

  it("rejects a keyword that is empty once normalized", async () => {
    const { user, onChange } = setUp([], { normalize: (text) => text.replace(/\d/g, "").trim() });

    await user.click(addButton());
    await user.type(field(), "12{Enter}");

    expect(screen.getByText("keywordList.invalid")).toBeInTheDocument();
    expect(field()).toBeInvalid();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("edits a keyword in place; Escape leaves it as it was", async () => {
    const { user, onChange } = setUp(["czynsz grudzien", "dom"]);

    await user.click(screen.getByRole("button", { name: "czynsz grudzien" }));
    await user.clear(field());
    await user.type(field(), "x{Escape}");
    expect(onChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "czynsz grudzien" }));
    await user.clear(field());
    await user.type(field(), "czynsz{Enter}");
    expect(onChange).toHaveBeenCalledWith(["czynsz", "dom"]);
  });

  it("Escape on the Add button also drops the typed keyword", async () => {
    const { user, onChange } = setUp([]);
    await user.click(addButton());
    await user.type(field(), "uber");
    await user.tab();
    expect(screen.getByRole("button", { name: "keywordList.confirm" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(addButton()).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("moves to another keyword picked while the typed one is rejected", async () => {
    const { user } = setUp(["uber", "eats"]);
    await user.click(screen.getByRole("button", { name: "uber" }));
    await user.clear(field());
    await user.click(screen.getByRole("button", { name: "eats" }));
    expect(field()).toHaveValue("eats");
    expect(field()).toHaveFocus();
    expect(field()).toBeValid();
  });

  it("does not repeat a keyword", async () => {
    const { user, onChange } = setUp(["uber"]);
    await user.click(addButton());
    await user.type(field(), "uber{Enter}");
    expect(onChange).toHaveBeenCalledWith(["uber"]);
  });

  it("removes a keyword and shows the error", async () => {
    const { user, onChange } = setUp(["uber", "eats"], { error: "Add a keyword" });

    expect(screen.getByText("Add a keyword")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "keywordList.remove" })[0]);
    expect(onChange).toHaveBeenCalledWith(["eats"]);
  });
});
