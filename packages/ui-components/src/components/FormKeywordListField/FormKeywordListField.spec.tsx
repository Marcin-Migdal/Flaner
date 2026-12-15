import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormProvider, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { FormKeywordListField } from "./FormKeywordListField";

type FormValues = { keywords: string[] };

const TestForm = ({ onSubmit }: { onSubmit: (data: FormValues) => void }) => {
  const methods = useForm<FormValues>({ defaultValues: { keywords: ["uber"] } });
  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit((data) => onSubmit(data))}>
        <FormKeywordListField<FormValues, "keywords"> name="keywords" label="Keywords" />
        <button type="submit">Submit</button>
      </form>
    </FormProvider>
  );
};

describe("FormKeywordListField", () => {
  it("binds the keywords to the form, also one still being typed on submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TestForm onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "keywordList.add" }));
    await user.type(screen.getByRole("textbox", { name: "keywordList.field" }), "eats");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(onSubmit).toHaveBeenCalledWith({ keywords: ["uber", "eats"] });
  });

  it("does not submit while a typed keyword is rejected; a new one left blank is dropped", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TestForm onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "uber" }));
    await user.clear(screen.getByRole("textbox", { name: "keywordList.field" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("keywordList.invalid")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "keywordList.field" })).toHaveFocus();

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "keywordList.add" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith({ keywords: ["uber"] });
  });
});
