const format = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(value);

/** "742 g", "24,5 g" (PL): at most two decimals, the precision weights are stored with. */
export const formatGrams = (grams: number, locale: string): string => `${format(grams, locale)} g`;

/** A sum of spools: kilograms from 1000 g up ("2,21 kg"), grams below. */
export const formatTotalWeight = (grams: number, locale: string): string =>
  grams >= 1000 ? `${format(grams / 1000, locale)} kg` : formatGrams(grams, locale);
