export const categoryPickerStyles = {
  option: "flex items-center gap-2 min-w-0",
  subOption: "pl-6",
  icon: "size-4 shrink-0",
  label: "truncate",
  // react-select lays its (invisible) search input over the value: lifted above it, the name gets the hover its
  // tooltip opens on; a click still reaches the control
  valueLabel: "relative z-10 truncate",
  trailing: "ml-auto flex shrink-0 items-center gap-1",
  expand:
    "-my-1 flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
  expandIcon: "size-4 transition-transform",
  expandIconOpen: "rotate-180",
  inline: "flex min-w-0 items-center gap-1",
  // A 22 px tile; unconfirmed it is the confirm button, marked by a "?" at its corner
  inlineIcon:
    "relative flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 enabled:cursor-pointer enabled:hover:bg-current/20 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60 [&_svg]:size-3.5",
  unconfirmedMark: "absolute -top-1.5 -right-1 text-3xs leading-none font-extrabold text-warning-text",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  inlineSelect: "min-w-0",
  chipControl:
    "flex min-h-7 cursor-pointer items-center rounded-lg border border-transparent text-sm text-muted-foreground hover:bg-muted focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/50",
  chipValue: "flex min-w-0 items-center px-1.5 whitespace-nowrap",
  chipIndicators: "pr-1 [&_svg]:size-3.5",
  // The static chip (StaticCategoryChip): react-select's own layout styles (Emotion, unlayered, so they win over these
  // classes in the real control) written as utilities, then the same classNames the real control gets
  staticField: "data-[disabled=true]:opacity-60 data-[disabled=true]:cursor-not-allowed",
  staticBox: "relative w-full",
  staticContainer: "relative",
  staticContainerDisabled: "pointer-events-none",
  staticControl:
    "relative min-h-[38px] cursor-default flex-wrap justify-between outline-0! transition-all duration-100 ease-[ease]",
  staticValue: "relative grid flex-1 flex-wrap items-center overflow-hidden",
  staticSingleValue: "max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-foreground [grid-area:1/1/2/3]",
  staticPlaceholder: "text-muted-foreground [grid-area:1/1/2/3]",
  staticInputContainer:
    "visible m-0 inline-grid flex-auto grid-cols-[0_min-content] p-0 text-foreground [grid-area:1/1/2/3] after:invisible after:m-0 after:min-w-[2px] after:border-0 after:p-0 after:whitespace-pre after:outline-0 after:[font:inherit] after:[grid-area:1/2] after:content-['_']",
  staticInputHidden: "invisible",
  staticInput:
    "m-0 w-full min-w-[2px] border-0 bg-transparent p-0 text-inherit opacity-100 outline-0 [font:inherit] [grid-area:1/2]",
  staticIndicators: "flex shrink-0 items-center self-stretch",
  staticSeparator: "w-px self-stretch",
  staticIndicator: "flex cursor-pointer text-muted-foreground transition-[color] duration-150 ease-[ease] hover:text-foreground",
  staticSvg: "inline-block fill-current stroke-current stroke-0 leading-none",
};
