import { describe, it, expect } from "vitest";
import getSettingsSchema, { getSettingsSchema as namedGetSettingsSchema } from "./settings-schema";

describe("settings-schema", () => {
  const t = (key: string) => `translated:${key}`;
  const schema = getSettingsSchema(t);

  it("exports both default and named getSettingsSchema", () => {
    expect(getSettingsSchema).toBe(namedGetSettingsSchema);
  });

  it("validates valid settings with string avatar", () => {
    const validData = {
      username: "alice",
      avatar: "https://example.com/avatar.jpg",
    };

    const result = schema.safeParse(validData);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual(validData);
    }
  });

  it("validates valid settings with File avatar", () => {
    const mockFile = new File(["dummy content"], "avatar.png", { type: "image/png" });
    const validData = {
      username: "bob123",
      avatar: mockFile,
    };

    const result = schema.safeParse(validData);
    expect(result.success).toBe(true);
  });

  it("validates valid settings with null or omitted avatar", () => {
    const withNullAvatar = {
      username: "charlie",
      avatar: null,
    };
    expect(schema.safeParse(withNullAvatar).success).toBe(true);

    const withOmittedAvatar = {
      username: "charlie",
    };
    expect(schema.safeParse(withOmittedAvatar).success).toBe(true);
  });

  it("fails when username is empty", () => {
    const invalidData = {
      username: "",
    };

    const result = schema.safeParse(invalidData);
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path.includes("username"));
      expect(issue?.message).toBe(t("validation.usernameRequired"));
    }
  });

  it("fails when username is less than 3 characters", () => {
    const invalidData = {
      username: "ab",
    };

    const result = schema.safeParse(invalidData);
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path.includes("username"));
      expect(issue?.message).toBe(t("validation.usernameMin"));
    }
  });

  it("fails when avatar is invalid type (e.g. number)", () => {
    const invalidData = {
      username: "validuser",
      avatar: 12345,
    };

    const result = schema.safeParse(invalidData);
    expect(result.success).toBe(false);
  });
});
