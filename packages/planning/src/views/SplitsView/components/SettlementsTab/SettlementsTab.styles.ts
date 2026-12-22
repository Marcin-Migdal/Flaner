export const settlementsTabStyles = {
  // One grid for the whole list (its rows are subgrids): avatars | names | ✕ ✓ | amount | "⋮", so the buttons line up
  list: "grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] divide-y",
  skeletons: "divide-y",
  skeleton: "m-3.5 h-9 animate-pulse rounded-xl bg-surface-subtle",
};
