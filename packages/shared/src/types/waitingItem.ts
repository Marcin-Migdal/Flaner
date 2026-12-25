import type { ComponentType } from "react";
import type { To } from "react-router";
import type { NotificationSender } from "../api/notifications/types";

/** The filters of the "Waiting for you" list */
export type WaitingItemKind = "invitation" | "event" | "settlement";

/** Answers an item as the signed-in user (`me`) and removes its unread notification */
export type WaitingAnswer = (me: NotificationSender) => Promise<void>;

/** Something another person waits for: one row of the "Waiting for you" widget. Texts are already translated. */
export type WaitingItem = {
  /** Unique among the items of every app, e.g. `friend_request_{uid}` */
  id: string;
  kind: WaitingItemKind;
  /** The person who waits, or the icon of the thing itself (a group, an event, a budget account) */
  leading: { avatar: { name: string; url?: string | null } } | { Icon: ComponentType<{ "aria-hidden"?: "true" }> };
  /** Who or what waits: clipped when long, and part of the buttons' accessible names */
  title: string;
  /** A formatted sum drawn right after the title; never clipped */
  amount?: string;
  /** What about, in one line */
  description: string;
  /** Since when it waits (ms): the newest comes first */
  date: number;
  /** Until when it can be answered (ms) */
  deadline?: number;
  /** Its details, opened by the row; absolute, as Start is under no app's route */
  to: To;
  /** ✕ and ✓ answered in the row, or one button that leads to the details */
  action: { type: "answer"; accept: WaitingAnswer; decline: WaitingAnswer } | { type: "open"; label: string };
};

/**
 * The contract between the "Waiting for you" widget (`core`) and an app's `./WaitingItems` expose: a default export
 * that draws nothing and reports the app's items. An older `core` runs with newer apps and the other way round, so
 * every prop is optional and is never renamed, removed or given another meaning.
 *
 * It reads the requests and invitations themselves, live, never the notifications: an item stays until it is dealt
 * with. Its queries pass `meta: { widget: { id: "waiting", remote } }`, and it throws in render when they failed and
 * there is nothing to report, like every widget (see `WidgetProps`).
 */
export type WaitingItemsProps = {
  /** Gets the app's whole list on every change, `undefined` while it is not known yet; stable between renders */
  onItemsChange?: (items: WaitingItem[] | undefined) => void;
};
