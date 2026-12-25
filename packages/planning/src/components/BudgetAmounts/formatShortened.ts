import { fromMinorUnits } from "@flaner/shared/utils";

/** How a group writes its amounts, from the best. `tight` also takes a smaller font; `short` is "2.9M". */
export const LEVELS = ["full", "rounded", "tight", "short"] as const;
export type Level = (typeof LEVELS)[number];

const SHORTENED: Record<Exclude<Level, "full">, Intl.NumberFormatOptions> = {
  rounded: { maximumFractionDigits: 0 },
  tight: { maximumFractionDigits: 0 },
  short: { notation: "compact" },
};

/** A shorter form of an amount in minor units, as a group writes it at `level` */
export const formatShortened = (value: number, currency: string, language: string, level: Exclude<Level, "full">) =>
  // `|| 0`: no "-0" for a few cents
  new Intl.NumberFormat(language, { style: "currency", currency, ...SHORTENED[level] }).format(Math.round(fromMinorUnits(value)) || 0);
