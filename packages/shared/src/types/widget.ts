import type { ReactNode } from "react";

/** A widget's form on Start: the columns it takes pick it, its height never does. A phone has no medium. */
export type WidgetSize = "small" | "medium" | "large";

/** A button or a menu entry of the widget's header; the label is already translated. */
export type WidgetHeaderAction = {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
};

/** What a widget puts in the header Start draws around it. Edit mode hides all of it. */
export type WidgetHeader = {
  /** Set while the widget's list does not fit: the length of the whole list, shown as "All (N)" leading to the app. */
  allCount?: number;
  /**
   * For a widget that has no app of its own to lead to: opens its whole list on Start. The title and "All (N)" become
   * buttons that call it, with the focus on the title to give back once the list is closed; stable between renders.
   */
  onOpenAll?: () => void;
  /** Things that wait for the user, as a badge next to the title */
  count?: number;
  /**
   * One icon button, for a widget without `allCount`. In a one-column widget on a phone Start shows it as the first
   * entry of the menu instead, with `menuIcon` when the icon there differs.
   */
  button?: WidgetHeaderAction & { menuIcon?: ReactNode };
  /** The widget's own entries of the ⋮ menu, which Start shows only when there are some */
  menu?: WidgetHeaderAction[];
};

/**
 * The contract between Start (`core`) and a widget, the default export of an app's own exposed module.
 * An older `core` runs with newer apps and the other way round, so every prop is optional and is never renamed,
 * removed or given another meaning.
 *
 * Start draws the frame: the header with the icon, the title and "All (N)" or the widget's own button and menu, and the box the content must fit in
 * without scrolling. The frame is the CSS container `widget`, so a widget styles its narrow form with
 * `@max-[18.75rem]/widget:` (300 px). Links are absolute: Start is under no app's route.
 *
 * What a widget does in each state; Start's frame draws the messages and the buttons:
 * - No data yet (loading, or a query paused offline): return `skeleton`. After 8 s it turns into "This is taking longer
 *   than usual", without a connection into "Not available offline". No timers and no checks of the paused state here.
 * - The data failed and there is nothing to show: throw the error in render. "Try again" mounts the widget anew, which
 *   fetches a failed query again (do not use `throwOnError`, it blocks that).
 * - Data is there but refreshing it failed: keep showing it.
 * - An empty answer while `isOffline`: return `skeleton`, because Firestore's cache cannot tell "none" from "not saved".
 *   Back online, Start resets the queries marked as the widget's (below), so they ask again.
 * - Nothing to show: the widget's own `EmptyState` with `size="compact"`, one sentence and at most one button.
 *
 * Its queries pass `meta: { widget: { id, remote } }`: no error toast, and the widget and its app as Sentry tags.
 */
export type WidgetProps = {
  size?: WidgetSize;
  /** Height in grid rows */
  rows?: number;
  /** Height for the content in rem, to work out how many whole list rows fit */
  contentHeight?: number;
  /** Returned while there is no data: a skeleton that turns into the slow or offline message by itself */
  skeleton?: ReactNode;
  /** The widget loads without a connection: an empty answer may only mean that nothing is saved on this device */
  isOffline?: boolean;
  /** Replaces what the widget has in the header; stable between renders */
  onHeaderChange?: (header: WidgetHeader) => void;
};
