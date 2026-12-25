import type { ReactElement } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { toast as sonnerToast } from "sonner";
import { toast } from "./toast";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    custom: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

describe("toast utility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls sonnerToast.success with message and options", () => {
    toast.success("Success!", { description: "Item saved", duration: 3000 });
    expect(sonnerToast.success).toHaveBeenCalledWith("Success!", {
      id: "Success!",
      description: "Item saved",
      duration: 3000,
    });
  });

  it("calls sonnerToast.error with message and options", () => {
    toast.failure("Error occurred", { description: "Failed to save" });
    expect(sonnerToast.error).toHaveBeenCalledWith("Error occurred", {
      description: "Failed to save",
      duration: undefined,
      action: undefined,
    });
  });

  it("replaces a failure with the same id", () => {
    toast.failure("Not saved", { id: "save" });
    expect(sonnerToast.error).toHaveBeenCalledWith("Not saved", expect.objectContaining({ id: "save" }));
  });

  it("calls sonnerToast.warning with message and options", () => {
    toast.attention("Warning!", { description: "Check input" });
    expect(sonnerToast.warning).toHaveBeenCalledWith("Warning!", {
      description: "Check input",
      duration: undefined,
    });
  });

  it("calls sonnerToast direct function for standard messages", () => {
    toast.message("Hello");
    expect(sonnerToast).toHaveBeenCalledWith("Hello", {
      description: undefined,
      duration: undefined,
      action: undefined,
    });
  });

  it("passes an action button to sonner", () => {
    const onClick = vi.fn();
    toast.message("Update", { duration: Infinity, action: { label: "Refresh", onClick } });
    expect(sonnerToast).toHaveBeenCalledWith("Update", {
      description: undefined,
      duration: Infinity,
      action: { label: "Refresh", onClick },
    });
  });

  it("passes a custom render with its id and duration, and dismisses by id", () => {
    const render = vi.fn<(id: string | number) => ReactElement>();
    toast.custom(render, { id: "n-1", duration: 8000 });
    expect(sonnerToast.custom).toHaveBeenCalledWith(render, { id: "n-1", duration: 8000 });

    toast.dismiss("n-1");
    expect(sonnerToast.dismiss).toHaveBeenCalledWith("n-1");
  });
});
