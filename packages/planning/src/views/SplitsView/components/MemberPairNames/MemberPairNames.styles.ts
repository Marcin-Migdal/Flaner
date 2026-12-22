export const memberPairNamesStyles = {
  // The two names share the width: a short one keeps its full text, the long one is cut off
  root: "grid min-w-0 grid-cols-[minmax(0,max-content)_max-content_minmax(0,max-content)] gap-x-1 text-sm font-semibold text-foreground",
  name: "truncate",
};
