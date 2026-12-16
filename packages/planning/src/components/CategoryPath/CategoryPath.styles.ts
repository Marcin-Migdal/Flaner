export const categoryPathStyles = {
  // As wide as it can get, so the parts below are cut off only once the line is full
  root: "flex min-w-0 flex-1",
  // The category gives way first, down to a few letters; then the subcategory
  category: "min-w-0 truncate",
  subcategory: "max-w-[calc(100%-3rem)] shrink-0 truncate",
};
