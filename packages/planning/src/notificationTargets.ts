import type { NotificationTargets } from "@flaner/shared/api";
import { MFE_NAMES } from "@flaner/shared/constants";

const base = `/${MFE_NAMES.PLANNING}`;

/** Where planning's notifications link to (loaded by core through the `./notificationTargets` expose). */
export const notificationTargets: NotificationTargets = {
  event_invitation: ({ eventId }) => ({ pathname: `${base}/scheduling`, hash: eventId ?? "" }),
  event_reopened: ({ eventId }) => ({ pathname: `${base}/scheduling`, hash: eventId ?? "" }),
  split_group_invitation: ({ splitGroupId }) => ({ pathname: `${base}/splits`, hash: splitGroupId ?? "" }),
  split_settlement_pending: ({ splitGroupId }) => ({ pathname: `${base}/splits`, hash: splitGroupId ?? "" }),
  // The invitation banner shows in Budget Settings (unlocked: the account name is encrypted)
  budget_invitation: () => ({ pathname: `${base}/budget/settings` }),
  // The new member shows in the account's member list
  budget_invitation_accepted: () => ({ pathname: `${base}/budget/settings` }),
  // The member list changed: shown in Budget Settings
  budget_member_left: () => ({ pathname: `${base}/budget/settings` }),
  budget_member_removed: () => ({ pathname: `${base}/budget/settings` }),
  // The new owner manages the account in Budget Settings
  budget_ownership_transferred: () => ({ pathname: `${base}/budget/settings` }),
  // The account is gone: the Budget asks for a new main account if it was the member's main one
  budget_account_deleted: () => ({ pathname: `${base}/budget` }),
};
