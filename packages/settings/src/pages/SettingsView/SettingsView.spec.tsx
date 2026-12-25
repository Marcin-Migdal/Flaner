import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FirebaseError } from "firebase/app";
import { createTestI18n, renderWithProviders, createMockUser } from "@flaner/test-utils";
import { updateUserProfile } from "@flaner/shared/api";
import { useUnsavedChangesWarning } from "@flaner/shared/hooks";
import { compressImage, uploadToCloudinary, toast } from "@flaner/shared/utils";
import { SettingsView } from "./SettingsView";

vi.mock("@flaner/shared/api", () => ({ updateUserProfile: vi.fn() }));

// The view's own part: the real hook has its own spec
vi.mock("@flaner/shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@flaner/shared/hooks")>()),
  useUnsavedChangesWarning: vi.fn(),
}));

vi.mock("@flaner/ui-components", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flaner/ui-components")>();
  const { useController } = await import("react-hook-form");
  return {
    ...actual,
    FormImagePicker: ({ name, children }: { name: string; children?: ReactNode }) => {
      const { field } = useController({ name });
      return (
        <div>
          {children}
          <input
            type="file"
            aria-label="profile.avatar"
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              field.onChange(file);
            }}
          />
          <button type="button" onClick={() => field.onChange(null)}>
            Remove Avatar
          </button>
        </div>
      );
    },
  };
});

vi.mock("@flaner/shared/utils", async () => {
  const actual = await vi.importActual<typeof import("@flaner/shared/utils")>("@flaner/shared/utils");
  return {
    ...actual,
    compressImage: vi.fn(),
    uploadToCloudinary: vi.fn(),
    toast: {
      failure: vi.fn(),
      success: vi.fn(),
    },
  };
});

describe("SettingsView", () => {
  const mockUser = createMockUser({
    uid: "user-123",
    username: "tester",
    usernameLower: "tester",
    email: "tester@flaner.app",
    avatarUrl: "https://flaner.app/avatar.png",
    language: "en",
    darkMode: false,
  });

  const usernameInput = () => screen.getByRole("textbox", { name: "profile.username" });
  const saveButton = () => screen.getByRole("button", { name: "actions.save" });
  const querySaveButton = () => screen.queryByRole("button", { name: "actions.save" });
  const rename = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
    await user.clear(usernameInput());
    await user.type(usernameInput(), name);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(updateUserProfile).mockResolvedValue(undefined);
    vi.mocked(useUnsavedChangesWarning).mockReturnValue({
      state: "unblocked",
      proceed: undefined,
      reset: undefined,
      location: undefined,
    });
  });

  afterEach(() => {
    document.documentElement.classList.remove("dark");
  });

  it("shows the profile, preferences and account sections, without the save bar", () => {
    renderWithProviders(<SettingsView />, { user: mockUser });

    expect(screen.getByRole("heading", { level: 1, name: "title" })).toBeInTheDocument();
    for (const section of ["profile", "preferences", "account"]) {
      expect(screen.getByRole("heading", { level: 2, name: `${section}.sectionTitle` })).toBeInTheDocument();
    }
    expect(usernameInput()).toHaveValue("tester");
    expect(screen.getByText("profile.usernameHint")).toBeInTheDocument();
    expect(screen.getByText("tester")).toBeInTheDocument();
    expect(screen.getByText("tester@flaner.app")).toBeInTheDocument();
    expect(querySaveButton()).not.toBeInTheDocument();
  });

  it("renders without a user", () => {
    renderWithProviders(<SettingsView />, { user: null });
    expect(usernameInput()).toHaveValue("");
  });

  describe("theme and language", () => {
    it("applies the theme at once and saves only the theme", async () => {
      const user = userEvent.setup();
      const updateUser = vi.fn();
      renderWithProviders(<SettingsView />, { user: mockUser, auth: { updateUser } });

      const theme = screen.getByRole("group", { name: "preferences.theme" });
      expect(within(theme).getByRole("radio", { name: "preferences.themes.light" })).toBeChecked();
      await user.click(within(theme).getByRole("radio", { name: "preferences.themes.dark" }));

      expect(document.documentElement).toHaveClass("dark");
      await waitFor(() => expect(within(theme).getByRole("radio", { name: "preferences.themes.dark" })).toBeChecked());
      expect(updateUserProfile).toHaveBeenCalledWith("user-123", { darkMode: true }, "tester");
      await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ darkMode: true }));
      expect(querySaveButton()).not.toBeInTheDocument();
    });

    it("applies the language at once and saves only the language", async () => {
      const user = userEvent.setup();
      const i18nInstance = createTestI18n();
      renderWithProviders(<SettingsView />, { user: mockUser, i18nInstance });

      await user.click(screen.getByRole("radio", { name: "preferences.langs.pl" }));

      expect(i18nInstance.language).toBe("pl");
      expect(screen.getByRole("radio", { name: "preferences.langs.pl" })).toBeChecked();
      expect(updateUserProfile).toHaveBeenCalledWith("user-123", { language: "pl" }, "tester");
      expect(querySaveButton()).not.toBeInTheDocument();
    });

    it("goes back to the saved theme and language when the save fails", async () => {
      const user = userEvent.setup();
      vi.mocked(updateUserProfile).mockRejectedValue(new Error("denied"));
      renderWithProviders(<SettingsView />, { user: mockUser });

      await user.click(screen.getByRole("radio", { name: "preferences.themes.dark" }));
      await waitFor(() => expect(screen.getByRole("radio", { name: "preferences.themes.light" })).toBeChecked());
      expect(document.documentElement).not.toHaveClass("dark");

      await user.click(screen.getByRole("radio", { name: "preferences.langs.pl" }));
      await waitFor(() => expect(screen.getByRole("radio", { name: "preferences.langs.en" })).toBeChecked());
    });

    it("goes back to what is saved when quick changes all fail", async () => {
      const user = userEvent.setup();
      const failures: (() => void)[] = [];
      vi.mocked(updateUserProfile).mockImplementation(
        () => new Promise((_resolve, reject) => failures.push(() => reject(new Error("denied")))),
      );
      renderWithProviders(<SettingsView />, { user: mockUser });

      await user.click(screen.getByRole("radio", { name: "preferences.themes.dark" }));
      await user.click(screen.getByRole("radio", { name: "preferences.themes.light" }));
      await user.click(screen.getByRole("radio", { name: "preferences.themes.dark" }));
      await user.click(screen.getByRole("radio", { name: "preferences.langs.pl" }));
      await waitFor(() => expect(failures).toHaveLength(4));
      failures.forEach((fail) => fail());

      await waitFor(() => expect(screen.getByRole("radio", { name: "preferences.themes.light" })).toBeChecked());
      await waitFor(() => expect(screen.getByRole("radio", { name: "preferences.langs.en" })).toBeChecked());
    });

    it("keeps an unsaved name while a preference is saved", async () => {
      const user = userEvent.setup();
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "newname");
      await user.click(screen.getByRole("radio", { name: "preferences.themes.dark" }));

      expect(usernameInput()).toHaveValue("newname");
      expect(updateUserProfile).toHaveBeenCalledExactlyOnceWith("user-123", { darkMode: true }, "tester");
      expect(saveButton()).toBeInTheDocument();
    });
  });

  describe("name and photo", () => {
    it("saves a new name with the button in the bar, then hides the bar", async () => {
      const user = userEvent.setup();
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "newname");
      expect(screen.getByText("unsavedBar.title")).toBeInTheDocument();
      expect(updateUserProfile).not.toHaveBeenCalled();
      await user.click(saveButton());

      await waitFor(() => expect(querySaveButton()).not.toBeInTheDocument());
      expect(updateUserProfile).toHaveBeenCalledExactlyOnceWith(
        "user-123",
        { username: "newname", avatarUrl: "https://flaner.app/avatar.png" },
        "tester",
      );
    });

    it("locks the name and the photo while they are being saved", async () => {
      const user = userEvent.setup();
      let finish = () => {};
      vi.mocked(updateUserProfile).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "newname");
      await user.click(saveButton());
      const form = usernameInput().closest("form");
      await waitFor(() => expect(form).toHaveAttribute("inert"));

      finish();
      await waitFor(() => expect(form).not.toHaveAttribute("inert"));
    });

    it("undoes the name and the photo", async () => {
      const user = userEvent.setup();
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "newname");
      await user.click(screen.getByRole("button", { name: "Remove Avatar" }));
      await user.click(screen.getByRole("button", { name: "actions.undo" }));

      expect(usernameInput()).toHaveValue("tester");
      expect(querySaveButton()).not.toBeInTheDocument();
      expect(updateUserProfile).not.toHaveBeenCalled();
    });

    it("does not save on Enter when nothing changed", async () => {
      const user = userEvent.setup();
      renderWithProviders(<SettingsView />, { user: mockUser });

      await user.type(usernameInput(), "{Enter}");
      expect(updateUserProfile).not.toHaveBeenCalled();
    });

    it("rejects a name that is too short", async () => {
      const user = userEvent.setup();
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "ab");
      await user.click(saveButton());

      expect(await screen.findByText("validation.usernameMin")).toBeInTheDocument();
      expect(updateUserProfile).not.toHaveBeenCalled();
    });

    it("shows a field error when the new username is already taken", async () => {
      const user = userEvent.setup();
      vi.mocked(updateUserProfile).mockRejectedValueOnce(
        new FirebaseError("app/username-already-in-use", "This username is already taken"),
      );
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "taken");
      await user.click(saveButton());

      expect(await screen.findByText("validation.usernameInUse")).toBeInTheDocument();
      expect(saveButton()).toBeInTheDocument();
    });

    it("keeps the bar when the save fails for another reason", async () => {
      const user = userEvent.setup();
      vi.mocked(updateUserProfile).mockRejectedValueOnce(new Error("offline"));
      renderWithProviders(<SettingsView />, { user: mockUser });

      await rename(user, "newname");
      await user.click(saveButton());

      await waitFor(() => expect(saveButton()).toBeEnabled());
      expect(screen.queryByText("validation.usernameInUse")).not.toBeInTheDocument();
    });

    it("uploads a new photo on save, and notices the next one", async () => {
      const user = userEvent.setup();
      const compressed = new File(["compressed"], "avatar.jpg", { type: "image/jpeg" });
      vi.mocked(compressImage).mockResolvedValue(compressed);
      vi.mocked(uploadToCloudinary).mockResolvedValue("https://cloudinary.com/new-avatar.jpg");
      renderWithProviders(<SettingsView />, { user: mockUser });

      const photo = new File(["image-bytes"], "photo.png", { type: "image/png" });
      await user.upload(screen.getByLabelText("profile.avatar"), photo);
      expect(uploadToCloudinary).not.toHaveBeenCalled();
      await user.click(saveButton());

      await waitFor(() => expect(querySaveButton()).not.toBeInTheDocument());
      expect(compressImage).toHaveBeenCalledWith(photo, 1048576);
      expect(uploadToCloudinary).toHaveBeenCalledWith(compressed);
      expect(updateUserProfile).toHaveBeenCalledWith(
        "user-123",
        { username: "tester", avatarUrl: "https://cloudinary.com/new-avatar.jpg" },
        "tester",
      );

      await user.upload(screen.getByLabelText("profile.avatar"), new File(["other"], "b.png", { type: "image/png" }));
      expect(saveButton()).toBeInTheDocument();
    });

    it("removes the photo on save", async () => {
      const user = userEvent.setup();
      renderWithProviders(<SettingsView />, { user: mockUser });

      await user.click(screen.getByRole("button", { name: "Remove Avatar" }));
      await user.click(saveButton());

      await waitFor(() =>
        expect(updateUserProfile).toHaveBeenCalledWith("user-123", { username: "tester", avatarUrl: "" }, "tester"),
      );
    });

    it("saves nothing when the photo upload fails", async () => {
      const user = userEvent.setup();
      vi.mocked(compressImage).mockRejectedValueOnce(new Error("Compression error"));
      renderWithProviders(<SettingsView />, { user: mockUser });

      await user.upload(
        screen.getByLabelText("profile.avatar"),
        new File(["bad-bytes"], "bad.png", { type: "image/png" }),
      );
      await user.click(saveButton());

      await waitFor(() => expect(toast.failure).toHaveBeenCalledWith("notifications.avatarError"));
      expect(updateUserProfile).not.toHaveBeenCalled();
      expect(saveButton()).toBeEnabled();
    });
  });

  describe("sign-out", () => {
    it("signs out at once when nothing is unsaved", async () => {
      const user = userEvent.setup();
      const signOutUser = vi.fn();
      renderWithProviders(<SettingsView />, { user: mockUser, auth: { signOutUser } });

      await user.click(screen.getByRole("button", { name: "account.signOutAction" }));
      expect(signOutUser).toHaveBeenCalledOnce();
    });

    it("asks first when there are unsaved changes", async () => {
      const user = userEvent.setup();
      const signOutUser = vi.fn();
      renderWithProviders(<SettingsView />, { user: mockUser, auth: { signOutUser } });
      await rename(user, "newname");

      await user.click(screen.getByRole("button", { name: "account.signOutAction" }));
      await user.click(screen.getByRole("button", { name: "unsavedChanges.stay" }));
      expect(signOutUser).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: "account.signOutAction" }));
      await user.click(screen.getByRole("button", { name: "unsavedChanges.discard" }));
      expect(signOutUser).toHaveBeenCalledOnce();
    });
  });

  it("asks before leaving the page with unsaved changes", async () => {
    const user = userEvent.setup();
    const proceed = vi.fn();
    const reset = vi.fn();
    vi.mocked(useUnsavedChangesWarning).mockReturnValue({
      state: "blocked",
      proceed,
      reset,
      location: { pathname: "/next-route", search: "", hash: "", state: null, key: "mock-key" },
    });
    renderWithProviders(<SettingsView />, { user: mockUser });

    expect(screen.getByText("unsavedChanges.description")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "unsavedChanges.stay" }));
    expect(reset).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "unsavedChanges.discard" }));
    expect(proceed).toHaveBeenCalledOnce();
  });
});
