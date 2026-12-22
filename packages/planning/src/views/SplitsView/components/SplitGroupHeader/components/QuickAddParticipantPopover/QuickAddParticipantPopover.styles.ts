export const quickAddParticipantPopoverStyles = {
  // As large as the avatars and overlapping the last one, like one more person
  trigger:
    "relative -ml-2.5 size-9 shrink-0 rounded-full border border-dashed border-muted-foreground bg-surface-subtle text-muted-foreground ring-2 ring-card transition-colors hover:border-brand hover:bg-brand-subtle hover:text-brand-text dark:bg-muted",
  content: "w-80 p-3",
  title: "text-xs font-semibold text-muted-foreground uppercase tracking-wider px-1",
  resultRow: "flex items-center gap-3",
  resultAvatar: "size-8 shrink-0",
  resultAvatarFallback: "text-xs font-semibold",
  resultName: "text-sm font-medium truncate",
};
