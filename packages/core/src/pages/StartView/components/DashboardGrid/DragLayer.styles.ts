export const dragLayerStyles = {
  // Under the widgets; only the place where the moved widget would land shows
  root: "pointer-events-none absolute inset-0 [&_.react-grid-placeholder]:absolute [&_.react-grid-placeholder]:top-0 [&_.react-grid-placeholder]:left-0 [&_.react-grid-placeholder]:rounded-2xl [&_.react-grid-placeholder]:border-2 [&_.react-grid-placeholder]:border-brand [&_.react-grid-placeholder]:bg-brand-subtle",
  box: "absolute top-0 left-0",
  corner: "react-resizable-handle absolute bottom-0 size-11",
  corners: { left: "left-0", right: "right-0" },
};
