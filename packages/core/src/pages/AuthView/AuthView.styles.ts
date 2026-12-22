export const authViewStyles = {
  root: "flex min-h-dvh bg-background text-foreground",
  // Desktop: half of the screen says what Flaner is for. The halves fill the screen, their content stays by the centre line
  // (on a big one the gap grows with the window).
  pitch: "hidden w-1/2 flex-col items-end border-r bg-card px-10 py-10 *:w-full *:max-w-lg md:flex lg:px-16 2xl:pr-[10vw]",
  // Starts level with the form, a bit above the middle; a fixed start, so a taller form (sign-up, errors) moves neither
  pitchBody: "mt-[max(2rem,calc(50dvh-21rem))] mb-auto flex flex-col gap-10",
  // The negative margin levels its letters (not only its line box) with the smaller form title
  headline: "text-4xl leading-tight font-black tracking-tight text-balance xl:-mt-1.5 xl:text-5xl xl:leading-tight",
  features: "flex flex-col gap-6",
  feature: "flex items-start gap-4",
  featureIcon: "flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-text [&_svg]:size-5",
  featureTitle: "block text-base font-semibold xl:text-lg",
  featureDescription: "block text-sm text-muted-foreground xl:text-base",
  // The form half; on a phone the whole screen. Scrolls when the content is taller than the screen.
  main: "flex min-h-dvh min-w-0 flex-1 flex-col px-5 py-4 md:px-10 md:py-10 lg:px-16 2xl:pl-[10vw]",
  topBar: "flex items-center justify-between gap-2 md:h-10 md:w-full md:max-w-md md:justify-end",
  wordmark: "flex items-center gap-2.5 select-none",
  wordmarkIcon: "size-10 shrink-0 rounded-lg shadow-md shadow-brand/15",
  wordmarkText: "text-2xl font-black tracking-wider text-brand-text",
  // Phone: near the vertical middle, slightly above it (the bottom padding lifts it); on a short screen from the top.
  // Desktop: the same start as the pitch.
  content: "mx-auto my-auto flex w-full max-w-sm flex-col gap-5 pt-8 pb-20 md:mx-0 md:mt-[max(2rem,calc(50dvh-21rem))] md:max-w-md md:py-0",
  header: "flex flex-col gap-1",
  title: "font-heading text-2xl font-black tracking-tight sm:text-3xl",
  subtitle: "text-sm text-muted-foreground",
  divider: "flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border",
  form: "flex flex-col gap-4",
  toggle: "text-center text-sm text-muted-foreground",
  toggleButton: "cursor-pointer font-semibold text-brand-text hover:underline focus-visible:underline focus-visible:outline-none",
};
