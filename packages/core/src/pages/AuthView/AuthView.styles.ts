export const authViewStyles = {
  root: "flex min-h-dvh bg-background text-foreground",
  // Desktop: half of the screen says what Flaner is for
  pitch: "hidden w-1/2 flex-col border-r bg-card px-16 py-10 md:flex",
  pitchBody: "my-auto flex max-w-xl flex-col gap-10",
  headline: "text-4xl leading-tight font-black tracking-tight text-balance",
  features: "flex flex-col gap-6",
  feature: "flex items-start gap-4",
  featureIcon: "flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-text [&_svg]:size-5",
  featureTitle: "block text-base font-semibold",
  featureDescription: "block text-sm text-muted-foreground",
  // The form half; on a phone the whole screen. Scrolls when the content is taller than the screen.
  main: "flex min-h-dvh min-w-0 flex-1 flex-col px-5 py-4 md:px-10 md:py-8",
  topBar: "flex items-center justify-between gap-2 md:justify-end",
  wordmark: "flex items-center gap-2.5 select-none",
  wordmarkIcon: "size-10 shrink-0 rounded-lg shadow-md shadow-brand/15",
  wordmarkText: "text-2xl font-black tracking-wider text-brand-text",
  // Near the vertical middle, slightly above it (the bottom padding lifts it); on a short screen from the top
  content: "mx-auto my-auto flex w-full max-w-sm flex-col gap-5 pt-8 pb-20",
  header: "flex flex-col gap-1",
  title: "font-heading text-2xl font-black tracking-tight sm:text-3xl",
  subtitle: "text-sm text-muted-foreground",
  divider: "flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border",
  form: "flex flex-col gap-4",
  toggle: "text-center text-sm text-muted-foreground",
  toggleButton: "cursor-pointer font-semibold text-brand-text hover:underline focus-visible:underline focus-visible:outline-none",
};
