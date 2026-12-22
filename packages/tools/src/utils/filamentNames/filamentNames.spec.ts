import { beforeAll, describe, expect, it } from "vitest";
import { createInstance } from "i18next";
import pl from "../../../public/locales/pl/tools.json";
import { filamentLabel, filamentName, filamentTypeLabel } from "./filamentNames";

describe("filament names", () => {
  // The real i18next: a custom name can hold the characters it treats as separators
  const i18n = createInstance();
  beforeAll(() => i18n.init({ lng: "pl", defaultNS: "tools", resources: { pl: { tools: pl } } }));

  it("translates catalog names", () => {
    expect(filamentTypeLabel(i18n.t, { material: "PLA", type: "Matte" })).toBe("PLA Matowy");
    expect(filamentLabel(i18n.t, { material: "PLA", type: "Basic", colorName: "Jade White" })).toBe(
      "PLA Podstawowy · Jadeitowa biel",
    );
  });

  it("keeps a custom name as typed, separators included", () => {
    expect(filamentName(i18n.t, "types", "HF: v1.75")).toBe("HF: v1.75");
  });
});
