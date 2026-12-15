export const inlineEditStyles = {
  input:
    "w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 outline-none transition-colors placeholder:text-muted-foreground/70 enabled:hover:border-border focus:border-ring focus:bg-background focus:ring-2 focus:ring-ring/30 disabled:cursor-default",
  // With a prefix / suffix the group carries the border and focus ring, the input inside is bare
  group:
    "inline-flex min-w-0 items-center whitespace-pre rounded-md border border-transparent px-1.5 py-0.5 transition-colors has-[input:enabled]:hover:border-border focus-within:border-ring focus-within:bg-background focus-within:ring-2 focus-within:ring-ring/30",
  groupInput: "min-w-0 bg-transparent p-0 outline-none disabled:cursor-default",
};
