export const statementImportSheetStyles = {
  // Full width on the phone (the sheet is full height on every screen), 960px from `sm`
  // The body scrolls, which clips at its edges: 4 px of side room keep borders and focus rings whole
  panel:
    "data-[side=right]:w-full data-[side=right]:sm:max-w-265 sm:max-w-265 [&_[data-slot=side-panel-body]]:-mx-1 [&_[data-slot=side-panel-body]]:px-1",
  stepper: "shrink-0",
};
