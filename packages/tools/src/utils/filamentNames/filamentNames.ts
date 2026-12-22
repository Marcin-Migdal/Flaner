import type { FilamentRef } from "../filamentCatalog";

/** `nsSeparator: false`: a custom name may hold a colon, which i18next would read as a namespace. */
type TranslateFn = (key: string, options: { nsSeparator: false }) => string;

/** A catalog material, filament type or colour in the user's language; a custom name as the user typed it. */
export const filamentName = (t: TranslateFn, kind: "materials" | "types" | "colors", name: string): string => {
  const key = `spooler.filaments.${kind}.${name}`;
  const translated = t(key, { nsSeparator: false });
  return translated === key ? name : translated;
};

/** "PLA Matte": the material and the filament type. */
export const filamentTypeLabel = (t: TranslateFn, { material, type }: Pick<FilamentRef, "material" | "type">): string =>
  `${filamentName(t, "materials", material)} ${filamentName(t, "types", type)}`;

/** "PLA Matte · Charcoal": the whole filament. */
export const filamentLabel = (t: TranslateFn, filament: FilamentRef): string =>
  `${filamentTypeLabel(t, filament)} · ${filamentName(t, "colors", filament.colorName)}`;
