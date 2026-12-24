import { useRef, useState, type RefObject } from "react";
import { addToEnd } from "../../utils/arrangement";
import { findWidget, type WidgetEntry } from "../../widgetRegistry";
import type { useDashboardEditor } from "./useDashboardEditor";

/** The window that adds widgets. `dashboardRef` holds the drawn widgets. */
export const useAddWidget = (dashboardRef: RefObject<HTMLElement | null>, editor: ReturnType<typeof useDashboardEditor>) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const addedId = useRef<string>(undefined);

  return {
    isOpen,
    /** The edit bar's button that opens the window */
    buttonRef,
    /** From an empty dashboard outside edit mode it opens that too */
    open: () => {
      if (!editor.isEditing) editor.open();
      setIsOpen(true);
    },
    close: () => setIsOpen(false),
    add: ({ id, sizes }: WidgetEntry) => {
      const isShown = (other: string) => !!findWidget(other);
      editor.change((current) => ({ ...current, widgets: addToEnd(current.widgets, { id, sizes, isShown }) }));
      addedId.current = id;
      setIsOpen(false);
    },
    /** Once the window is gone: to the new widget, which is often out of sight, or back to the button. */
    moveFocus: () => {
      const added = addedId.current && dashboardRef.current?.querySelector<HTMLElement>(`[data-widget="${CSS.escape(addedId.current)}"]`);
      addedId.current = undefined;
      if (!added) return buttonRef.current?.focus();
      added.scrollIntoView({ block: "center" });
      added.focus({ preventScroll: true });
    },
  };
};
