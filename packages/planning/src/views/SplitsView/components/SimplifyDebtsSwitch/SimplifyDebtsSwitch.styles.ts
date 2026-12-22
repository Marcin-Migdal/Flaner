export const simplifyDebtsSwitchStyles = {
  root: "shrink-0 whitespace-nowrap flex items-center gap-1",
  label: "cursor-pointer text-sm font-medium text-foreground",
  // `Switch` is a full-width field with room for its own label; here only the toggle is needed
  switch: "ml-1 w-auto gap-0 py-0 [&>div:first-child]:hidden",
};
