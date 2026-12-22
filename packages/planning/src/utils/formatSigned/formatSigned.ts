/** "+220,00 zł" / "−62,00 zł" (a real minus sign); `format` turns the absolute amount into text. */
export const formatSigned = (amount: number, format: (absoluteAmount: number) => string): string => {
  if (amount === 0) return format(0);
  return `${amount > 0 ? "+" : "−"}${format(Math.abs(amount))}`;
};
