import type { ReactNode } from "react";

/** A widget's form on Start: the columns it takes pick it, its height never does. A phone has no medium. */
export type WidgetSize = "small" | "medium" | "large";

/** What a widget puts in the header Start draws around it; another button or menu entries are new optional fields here. */
export type WidgetHeader = {
  /** Set while the widget's list does not fit: the length of the whole list, shown as "All (N)" leading to the app. */
  allCount?: number;
};

/**
 * The contract between Start (`core`) and a widget, the default export of an app's own exposed module.
 * An older `core` runs with newer apps and the other way round, so every prop is optional and is never renamed,
 * removed or given another meaning.
 *
 * Start draws the frame: the header with the icon, the title and "All (N)", and the box the content must fit in
 * without scrolling. The frame is the CSS container `widget`, so a widget styles its narrow form with
 * `@max-[18.75rem]/widget:` (300 px). Links are absolute: Start is under no app's route.
 *
 * A widget that has nothing to show because its data failed throws; the frame shows the message.
 */
export type WidgetProps = {
  size?: WidgetSize;
  /** Height in grid rows */
  rows?: number;
  /** Height for the content in rem, to work out how many whole list rows fit */
  contentHeight?: number;
  /** Shown while the widget's data loads: the same skeleton as while its module loads */
  skeleton?: ReactNode;
  /** Replaces what the widget has in the header; stable between renders */
  onHeaderChange?: (header: WidgetHeader) => void;
};
