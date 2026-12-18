import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FormProvider, useForm } from "react-hook-form";
import { renderWithProviders } from "@flaner/test-utils";
import type { GroupSchema } from "../../../utils/schemas/groups";
import { GroupFormFields } from "./GroupFormFields";

const TestForm = ({ name }: { name: string }) => {
  const methods = useForm<GroupSchema>({
    defaultValues: { name, description: "", type: "private", requiresApproval: false, avatarUrl: "" },
  });
  return (
    <FormProvider {...methods}>
      <GroupFormFields />
    </FormProvider>
  );
};

describe("GroupFormFields photo", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is one row with the group's initials on a phone", () => {
    vi.stubGlobal("innerWidth", 375);
    renderWithProviders(<TestForm name="wyjazd w góry" />);

    expect(screen.getByText("WY")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /groupForm\.photoLabel/ })).toBeInTheDocument();
    expect(screen.queryByText("groupForm.avatarLabel")).not.toBeInTheDocument();
  });

  it("shows a question mark until the new group has a name", () => {
    vi.stubGlobal("innerWidth", 375);
    renderWithProviders(<TestForm name=" " />);

    expect(screen.getByText("?")).toBeInTheDocument();
  });

  it("keeps the two boxes on desktop", () => {
    vi.stubGlobal("innerWidth", 1440);
    renderWithProviders(<TestForm name="Wyjazd" />);

    expect(screen.getByText("groupForm.avatarLabel")).toBeInTheDocument();
    expect(screen.queryByText("groupForm.photoLabel")).not.toBeInTheDocument();
  });
});
